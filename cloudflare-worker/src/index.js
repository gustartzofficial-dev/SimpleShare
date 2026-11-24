import { boundedMediaFetch } from './media-proxy.js';
import { dayKey, monthlyPeriod, summarizeUsage, addUsage } from './usage-period.js';
import { adminAuth } from './admin-auth.js';
import { handleAdmin } from './admin.js';

const ROOM_RE = /^[A-Za-z0-9_-]{20,80}$/;
const PARTICIPANT_RE = /^[a-f0-9-]{20,80}$/i;
// Media session and track identifiers are opaque values from the SFU; bound their shape so
// they cannot carry markup, paths, or oversized payloads into stored room state.
const SESSION_RE = /^[A-Za-z0-9_-]{1,128}$/;
const TRACK_RE = /^[A-Za-z0-9_.:-]{1,128}$/;
const PROFILES = ['720p30', '720p60', '1080p60'];
// Each participant may publish one screen and one camera. Stream ids are derived from the
// owner so nobody can pre-claim another participant's id.
const STREAM_KINDS = { screen: 'share', camera: 'camera' };
const MAX_PARTICIPANTS = 10;
const SOCKET_WINDOW_MS = 10_000;
const SOCKET_MESSAGES_PER_WINDOW = 60;
const JOINS_PER_MINUTE = 30;
const RTC_BASE = 'https://rtc.live.cloudflare.com/v1/apps';
const GRACE_MS = 60_000;
const NEVER_CONNECTED_MS = 45_000;
const TICK_ACTIVE_MS = 15_000;
const TICK_IDLE_MS = 60_000;
const TICK_MS = TICK_ACTIVE_MS;
const BUDGET_IDLE_REFRESH_MS = 15_000;
const fallbackTurn = (env) => {
  if (String(env.FALLBACK_TURN_DISABLED || '') === '1') return [];
  const urls = String(
    env.FALLBACK_TURN_URLS ||
      'turn:openrelay.metered.ca:443,turn:openrelay.metered.ca:443?transport=tcp,turns:openrelay.metered.ca:443?transport=tcp',
  )
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);
  if (!urls.length) return [];
  return [
    {
      urls,
      username: String(env.FALLBACK_TURN_USER || 'openrelayproject'),
      credential: String(env.FALLBACK_TURN_PASS || 'openrelayproject'),
    },
  ];
};

const quotaHint = (m) =>
  /exceeded allowed volume|daily request limit|free tier|too many subrequests/i.test(
    String(m || ''),
  );

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'x-content-type-options': 'nosniff',
      ...extra,
    },
  });

// Constant-time comparison for participant tokens.
function sameToken(expected, provided) {
  if (typeof expected !== 'string' || typeof provided !== 'string' || !expected) return false;
  let difference = expected.length ^ provided.length;
  for (let i = 0; i < expected.length; i++)
    difference |= expected.charCodeAt(i) ^ (provided.charCodeAt(i) || 0);
  return difference === 0;
}

// Builds the stored announcement from untrusted input, or returns why it was refused.
function buildStream(participant, raw, sessions) {
  if (!raw || typeof raw !== 'object') return { error: 'Invalid stream.', status: 400 };
  const kind = raw.kind === 'camera' ? 'camera' : 'screen';
  const id = `${participant.id}-${STREAM_KINDS[kind]}`;
  if (raw.id !== id) return { error: 'Invalid stream.', status: 400 };
  if (
    typeof raw.sessionId !== 'string' ||
    !SESSION_RE.test(raw.sessionId) ||
    sessions[raw.sessionId] !== participant.id
  )
    return { error: 'Media session does not belong to you.', status: 403 };
  const track = (value) => (typeof value === 'string' && TRACK_RE.test(value) ? value : null);
  const videoTrackName = track(raw.videoTrackName);
  if (raw.videoTrackName != null && !videoTrackName)
    return { error: 'Invalid stream.', status: 400 };
  const audioTrackName = kind === 'camera' ? null : track(raw.audioTrackName);
  return {
    stream: {
      id,
      kind,
      ownerId: participant.id,
      ownerName: participant.name,
      mode: participant.mode,
      sessionId: raw.sessionId,
      videoTrackName,
      audioTrackName,
      profile:
        kind === 'camera' ? '720p30' : PROFILES.includes(raw.profile) ? raw.profile : '720p30',
      audio: Boolean(audioTrackName) && Boolean(raw.audio),
      startedAt: Date.now(),
    },
  };
}

function corsHeaders(request) {
  const origin = request.headers.get('Origin') || '*';
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
    'Access-Control-Allow-Headers':
      'Content-Type,Authorization,X-Room,X-Participant-Id,X-Participant-Token',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function randomId(bytes = 16) {
  const b = new Uint8Array(bytes);
  crypto.getRandomValues(b);
  return [...b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

// Control, zero-width, and bidirectional-override characters can disguise a name.
const INVISIBLE =
  /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u17b4\u17b5\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff0-\ufff8]/g;
function safeName(value) {
  const s = Array.from(
    String(value || '')
      .normalize('NFC')
      .replace(INVISIBLE, '')
      .replace(/\s+/g, ' ')
      .trim(),
  )
    .slice(0, 28)
    .join('')
    .trim();
  return s || `Guest ${randomId(2).toUpperCase()}`;
}

async function readJson(request, { allowEmpty = false } = {}) {
  if (!request.body) return {};
  const reader = request.body.getReader();
  let length = 0;
  const chunks = [];
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > 65536) {
      await reader.cancel();
      throw Object.assign(new Error('Request too large.'), { status: 413 });
    }
    chunks.push(value);
  }
  if (allowEmpty && length === 0) return {};
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    const body = JSON.parse(new TextDecoder().decode(bytes));
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body;
  } catch {
    throw Object.assign(new Error('Expected a JSON object.'), { status: 400 });
  }
}
const PROFILE_BPS = {
  '720p30': 2_500_000,
  '720p60': 4_000_000,
  '1080p60': 8_000_000,
};

const budgetStub = (env) => env.BUDGET.get(env.BUDGET.idFromName('global'));

export class BudgetTracker {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }
  static dayKey = dayKey;
  async fetch(request) {
    return this.ctx.blockConcurrencyWhile(() => this.handleRequest(request));
  }
  async handleRequest(request) {
    const url = new URL(request.url);
    const body = request.method === 'POST' ? await readJson(request) : {};
    if (['/admin/login', '/admin/authorize', '/admin/logout'].includes(url.pathname))
      return adminAuth(this.ctx.storage, this.env, url.pathname, body);
    const configuredCap = Number(this.env.MONTHLY_EGRESS_CAP_GB || 900);
    const capGb = Number.isFinite(configuredCap) && configuredCap > 0 ? configuredCap : 900;
    const now = Date.now();
    const control = (await this.ctx.storage.get('usage-control')) || {};
    let daily = (await this.ctx.storage.get('daily')) || {};
    const audit = (action) => {
      control.audit = [...(control.audit || []), { action, at: now }].slice(-20);
      control.revision = (control.revision || 0) + 1;
    };
    if (url.pathname === '/settings' && request.method === 'POST') {
      if (!Number.isInteger(body.resetDay) || body.resetDay < 1 || body.resetDay > 31)
        return json({ error: 'Choose a reset day from 1 to 31.' }, 400);
      control.resetDay = body.resetDay;
      audit('billing-day-changed');
      await this.ctx.storage.put('usage-control', control);
    }
    const period = monthlyPeriod(now, control.resetDay ?? this.env.BILLING_RESET_DAY);
    if (url.pathname === '/add' && request.method === 'POST') {
      addUsage(daily, body, now, period, control.resetAt || 0);
      const keepFrom = dayKey(now - 62 * 86_400_000);
      for (const day of Object.keys(daily)) if (day < keepFrom) delete daily[day];
      await this.ctx.storage.put('daily', daily);
    }
    if (url.pathname === '/reset' && request.method === 'POST') {
      if (body.confirm !== 'RESET') return json({ error: 'Type RESET to confirm.' }, 400);
      daily = {};
      control.resetAt = now;
      audit('usage-reset');
      await this.ctx.storage.put({ daily, 'usage-control': control });
    }
    if (url.pathname === '/maintenance' && request.method === 'POST') {
      if (
        typeof body.enabled !== 'boolean' ||
        typeof body.text !== 'string' ||
        body.text.trim().length > 1000 ||
        (body.enabled && !body.text.trim())
      )
        return json(
          {
            error: 'Choose a maintenance state and a warning of 1–1000 characters.',
          },
          400,
        );
      control.maintenance = {
        enabled: body.enabled,
        text: body.text.trim(),
        id: crypto.randomUUID(),
        updatedAt: now,
      };
      audit(body.enabled ? 'maintenance-enabled' : 'maintenance-disabled');
      await this.ctx.storage.put('usage-control', control);
    }
    if (url.pathname === '/announcement' && request.method === 'POST') {
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      if (
        !text ||
        text.length > 1000 ||
        !Number.isInteger(body.minutes) ||
        body.minutes < 1 ||
        body.minutes > 1440
      )
        return json(
          {
            error: 'Use a message of 1–1000 characters and a duration of 1–1440 minutes.',
          },
          400,
        );
      control.announcement = {
        id: crypto.randomUUID(),
        text,
        createdAt: now,
        expiresAt: now + body.minutes * 60_000,
      };
      audit('announcement-published');
      await this.ctx.storage.put('usage-control', control);
    }
    if (url.pathname === '/clear-announcement' && request.method === 'POST') {
      delete control.announcement;
      audit('announcement-cleared');
      await this.ctx.storage.put('usage-control', control);
    }
    const { bytes, ...window } = summarizeUsage(daily, now, period, control.resetAt || 0);
    const usedGb = bytes / 1e9;
    return json({
      usedGb: Math.round(usedGb * 1000) / 1000,
      capGb,
      remainingGb: Math.max(0, Math.round((capGb - usedGb) * 1000) / 1000),
      percent: Math.min(100, Math.round((usedGb / capGb) * 1000) / 10),
      blocked: usedGb >= capGb,
      ...window,
      basis: 'monthly',
      controlRevision: control.revision || 0,
      maintenance: control.maintenance || { enabled: false, text: '', id: '' },
      resetDay: period.resetDay,
      cycleStart: new Date(period.start).toISOString(),
      nextResetAt: new Date(period.end).toISOString(),
      lastManualResetAt: control.resetAt ? new Date(control.resetAt).toISOString() : null,
      announcement: control.announcement?.expiresAt > now ? control.announcement : null,
      ...(url.pathname === '/admin/status' ? { audit: control.audit || [] } : {}),
    });
  }
}

export class RoomHub {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    try {
      this.ctx.setWebSocketAutoResponse(
        new WebSocketRequestResponsePair(
          JSON.stringify({ type: 'ping' }),
          JSON.stringify({ type: 'pong' }),
        ),
      );
    } catch {}
  }
  // Removes the owner's other announcements of the same kind (for example, legacy ids).
  evictOtherStreams(state, ownerId, keepStreamId, kind = 'screen') {
    const dropped = [];
    for (const [id, stream] of Object.entries(state.streams)) {
      if (id === keepStreamId || stream.ownerId !== ownerId) continue;
      if ((stream.kind === 'camera' ? 'camera' : 'screen') !== kind) continue;
      delete state.streams[id];
      dropped.push(id);
    }
    return dropped;
  }

  // In-memory limits reset when the object is evicted; they bound bursts, not long-term use.
  allowJoin() {
    const now = Date.now();
    this.joins = (this.joins || []).filter((at) => now - at < 60_000);
    if (this.joins.length >= JOINS_PER_MINUTE) return false;
    this.joins.push(now);
    return true;
  }
  socketRate(participantId) {
    const now = Date.now();
    this.rates ||= new Map();
    let entry = this.rates.get(participantId);
    if (!entry || now - entry.start > SOCKET_WINDOW_MS) {
      entry = { start: now, count: 0 };
      this.rates.set(participantId, entry);
      if (this.rates.size > 64)
        for (const [id, value] of this.rates)
          if (now - value.start > SOCKET_WINDOW_MS) this.rates.delete(id);
    }
    entry.count += 1;
    if (entry.count > SOCKET_MESSAGES_PER_WINDOW * 3) return 'close';
    if (entry.count > SOCKET_MESSAGES_PER_WINDOW) return 'drop';
    return 'ok';
  }

  async getState() {
    const state = (await this.ctx.storage.get('state')) || {
      participants: {},
      streams: {},
      sessions: {},
    };
    for (const key of ['participants', 'streams', 'sessions'])
      state[key] = Object.assign(Object.create(null), state[key] || {});
    if (typeof state.rev !== 'number') state.rev = 0;
    return state;
  }
  async putState(state) {
    state.rev = (state.rev || 0) + 1;
    await this.ctx.storage.put('state', state);
    return state.rev;
  }
  async armAlarm(ms) {
    try {
      const at = Date.now() + ms;
      const current = await this.ctx.storage.getAlarm();
      if (current === null || current > at) await this.ctx.storage.setAlarm(at);
    } catch {}
  }

  sockets() {
    return this.ctx.getWebSockets();
  }

  send(ws, payload) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {}
  }

  broadcast(payload, exceptId = null) {
    const message = JSON.stringify(payload);
    for (const ws of this.sockets()) {
      const attachment = ws.deserializeAttachment() || {};
      if (exceptId && attachment.participantId === exceptId) continue;
      try {
        ws.send(message);
      } catch {}
    }
  }

  publicSnapshot(state) {
    return {
      rev: state.rev || 0,
      participants: Object.values(state.participants).map(({ token, ...p }) => p),
      streams: Object.values(state.streams),
    };
  }

  async fetch(request) {
    const url = new URL(request.url);
    const method = request.method.toUpperCase();

    if (method === 'POST' && url.pathname === '/join') {
      const body = await readJson(request);
      const state = await this.getState();
      const now = Date.now();
      const liveSocketIds = new Set(
        this.sockets()
          .map((ws) => (ws.deserializeAttachment() || {}).participantId)
          .filter(Boolean),
      );
      for (const [id, p] of Object.entries(state.participants)) {
        if (liveSocketIds.has(id)) continue;
        const expired = p.disconnectedAt
          ? now - p.disconnectedAt > GRACE_MS
          : now - p.joinedAt > NEVER_CONNECTED_MS;
        if (!expired) continue;
        delete state.participants[id];
        for (const [streamId, stream] of Object.entries(state.streams))
          if (stream.ownerId === id) delete state.streams[streamId];
        for (const [sid, owner] of Object.entries(state.sessions))
          if (owner === id) delete state.sessions[sid];
      }
      const resumeId = typeof body.participantId === 'string' ? body.participantId : '';
      const resumeToken = typeof body.token === 'string' ? body.token : '';
      const existing = resumeId ? state.participants[resumeId] : null;
      if (existing && sameToken(existing.token, resumeToken)) {
        existing.joinedAt = now;
        delete existing.disconnectedAt;
        if (body.name) existing.name = safeName(body.name);
        await this.putState(state);
        return json({
          participantId: resumeId,
          token: resumeToken,
          resumed: true,
          mode: 'cloud',
          snapshot: this.publicSnapshot(state),
        });
      }
      const active = Object.keys(state.participants).length;
      const roomMode = 'cloud';
      const limit = MAX_PARTICIPANTS;
      if (active >= limit)
        return json(
          {
            error: `Room is full (${limit} participants maximum in ${roomMode} mode).`,
          },
          409,
        );
      // Only brand-new memberships are rate limited; resuming with a valid token never is.
      if (!this.allowJoin()) return json({ error: 'Too many joins. Try again shortly.' }, 429);
      const participantId = crypto.randomUUID();
      const token = randomId(24);
      state.participants[participantId] = {
        id: participantId,
        token,
        name: safeName(body.name),
        joinedAt: now,
        mode: roomMode,
      };
      await this.putState(state);
      await this.armAlarm(TICK_ACTIVE_MS);
      return json({
        participantId,
        token,
        mode: roomMode,
        snapshot: this.publicSnapshot(state),
      });
    }

    if (method === 'POST' && url.pathname === '/leave') {
      const body = await readJson(request);
      return this.ctx.blockConcurrencyWhile(async () => {
        try {
          const state = await this.getState(),
            participant = state.participants[body.participantId];
          if (!participant || !sameToken(participant.token, body.token))
            return json({ error: 'Unauthorized' }, 401);
          await this.accountEgress(state);
          await this.ctx.storage.put('state', state);
          await this.removeParticipant(participant.id);
          for (const socket of this.sockets())
            if (socket.deserializeAttachment()?.participantId === participant.id)
              try {
                socket.close(1000, 'left room');
              } catch {}
          return json({ ok: true });
        } catch {
          return json({ error: 'Could not leave the room cleanly.' }, 503);
        }
      });
    }

    if (method === 'POST' && url.pathname === '/auth') {
      const body = await readJson(request);
      const state = await this.getState();
      const p = state.participants[body.participantId];
      const ok = Boolean(p && sameToken(p.token, body.token));
      const ownsSession = !body.sessionId || state.sessions[body.sessionId] === body.participantId;
      return json({
        ok: ok && ownsSession,
        participant: ok ? { id: p.id, name: p.name, mode: p.mode } : null,
      });
    }

    if (method === 'POST' && url.pathname === '/release-session') {
      const body = await readJson(request),
        state = await this.getState();
      const participant = state.participants[body.participantId];
      if (!participant || !sameToken(participant.token, body.token))
        return json({ error: 'Unauthorized' }, 401);
      if (typeof body.sessionId !== 'string' || !SESSION_RE.test(body.sessionId))
        return json({ error: 'Invalid session' }, 400);
      const owner = state.sessions[body.sessionId];
      if (owner && owner !== participant.id)
        return json({ error: 'Session belongs to another participant' }, 403);
      if (Object.values(state.streams).some((stream) => stream.sessionId === body.sessionId))
        return json({ error: 'Session is still advertised' }, 409);
      delete state.sessions[body.sessionId];
      await this.ctx.storage.put('state', state);
      return json({ ok: true });
    }
    if (method === 'POST' && url.pathname === '/register-session') {
      const body = await readJson(request);
      const state = await this.getState();
      const p = state.participants[body.participantId];
      if (!p || !sameToken(p.token, body.token)) return json({ error: 'Unauthorized' }, 401);
      if (typeof body.sessionId !== 'string' || !SESSION_RE.test(body.sessionId))
        return json({ error: 'Invalid session' }, 400);
      if (state.sessions[body.sessionId] && state.sessions[body.sessionId] !== body.participantId)
        return json({ error: 'Session belongs to another participant.' }, 403);
      const owned = Object.keys(state.sessions).filter(
        (id) => state.sessions[id] === body.participantId,
      );
      if (owned.length >= 12)
        return json({ error: 'Too many media sessions. Leave and rejoin the room.' }, 429);
      state.sessions[body.sessionId] = body.participantId;
      await this.putState(state);
      return json({ ok: true });
    }

    if (method === 'POST' && url.pathname === '/can-pull') {
      const body = await readJson(request);
      const state = await this.getState();
      const p = state.participants[body.participantId];
      if (!p || !sameToken(p.token, body.token)) return json({ ok: false }, 401);
      const allowed = new Set(
        Object.values(state.streams)
          .map((s) => s.sessionId)
          .filter(Boolean),
      );
      const sessions = Array.isArray(body.remoteSessionIds) ? body.remoteSessionIds : [];
      return json({
        ok:
          sessions.length <= 64 &&
          sessions.every((id) => typeof id === 'string' && allowed.has(id)),
      });
    }

    if (method === 'POST' && url.pathname === '/stream-upsert') {
      const body = await readJson(request);
      const state = await this.getState();
      const participant = state.participants[body.participantId];
      if (!participant || !sameToken(participant.token, body.token))
        return json({ error: 'Unauthorized' }, 401);
      const built = buildStream(participant, body.stream, state.sessions);
      if (built.error) return json({ error: built.error }, built.status);
      const stream = built.stream;
      const streamId = stream.id;
      if (state.streams[streamId] && state.streams[streamId].ownerId !== participant.id)
        return json({ error: 'Stream belongs to another participant.' }, 403);
      const superseded = this.evictOtherStreams(state, participant.id, streamId, stream.kind);
      state.streams[streamId] = stream;
      const rev = await this.putState(state);
      for (const id of superseded) this.broadcast({ type: 'stream-remove', streamId: id, rev });
      this.broadcast({ type: 'stream-upsert', stream, rev });
      await this.armAlarm(TICK_ACTIVE_MS);
      return json({ ok: true, stream, rev, superseded });
    }

    if (method === 'POST' && url.pathname === '/stream-remove') {
      const body = await readJson(request);
      const state = await this.getState();
      const participant = state.participants[body.participantId];
      if (!participant || !sameToken(participant.token, body.token))
        return json({ error: 'Unauthorized' }, 401);
      const streamId = String(body.streamId || '').slice(0, 100);
      if (state.streams[streamId]?.ownerId !== participant.id)
        return json({ error: 'Stream not found.' }, 404);
      delete state.streams[streamId];
      const rev = await this.putState(state);
      this.broadcast({ type: 'stream-remove', streamId, rev });
      return json({ ok: true, rev });
    }

    if (url.pathname === '/socket') {
      if (request.headers.get('Upgrade') !== 'websocket')
        return new Response('Expected websocket', { status: 426 });
      const participantId = url.searchParams.get('id') || '';
      const token = url.searchParams.get('token') || '';
      const state = await this.getState();
      const participant = state.participants[participantId];
      if (!participant || !sameToken(participant.token, token))
        return new Response('Unauthorized', { status: 401 });

      if (participant.disconnectedAt) {
        delete participant.disconnectedAt;
        await this.putState(state);
      }
      if (!state.lastAccountedAt) {
        state.lastAccountedAt = Date.now();
        await this.putState(state);
      }
      await this.armAlarm(TICK_ACTIVE_MS);
      for (const old of this.sockets()) {
        if ((old.deserializeAttachment() || {}).participantId !== participantId) continue;
        try {
          old.close(4001, 'superseded by a newer connection');
        } catch {}
      }

      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      server.serializeAttachment({ participantId });
      this.ctx.acceptWebSocket(server);
      this.send(server, {
        type: 'snapshot',
        ...this.publicSnapshot(state),
        budget: await this.budgetSummary(),
      });
      this.broadcast(
        {
          type: 'participant-joined',
          rev: state.rev || 0,
          participant: {
            id: participant.id,
            name: participant.name,
            joinedAt: participant.joinedAt,
            mode: participant.mode,
          },
        },
        participantId,
      );
      return new Response(null, { status: 101, webSocket: client });
    }

    if (method === 'GET' && url.pathname === '/snapshot') {
      const state = await this.getState();
      const participant = state.participants[request.headers.get('x-participant-id')];
      if (!participant || !sameToken(participant.token, request.headers.get('x-participant-token')))
        return json({ error: 'Unauthorized' }, 401);
      return json(this.publicSnapshot(state));
    }

    return new Response('Not found', { status: 404 });
  }

  async webSocketMessage(ws, raw) {
    const attachment = ws.deserializeAttachment() || {};
    const participantId = attachment.participantId;
    if (!participantId) return;
    let msg;
    if ((typeof raw === 'string' ? raw.length : raw.byteLength) > 65536) {
      try {
        ws.close(1009, 'message too large');
      } catch {}
      return;
    }
    try {
      msg = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw));
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'ping') {
      this.send(ws, { type: 'pong', at: Date.now() });
      return;
    }
    const rate = this.socketRate(participantId);
    if (rate === 'close') {
      try {
        ws.close(1008, 'too many messages');
      } catch {}
      return;
    }
    if (rate === 'drop') return;
    const state = await this.getState();
    const participant = state.participants[participantId];
    if (!participant) return;

    if (msg.type === 'watching') {
      const ids = Array.isArray(msg.streamIds)
        ? [
            ...new Set(
              msg.streamIds
                .slice(0, 20)
                .map((v) => String(v).slice(0, 100))
                .filter((id) => Object.hasOwn(state.streams, id)),
            ),
          ]
        : [];
      const before = new Set(Array.isArray(participant.watching) ? participant.watching : []);
      const after = new Set(ids);
      const opened = ids.filter((id) => !before.has(id));
      const closed = [...before].filter((id) => !after.has(id));
      participant.watching = ids;
      if (!opened.length && !closed.length) return;
      const rev = await this.putState(state);
      this.broadcast(
        {
          type: 'watching-changed',
          rev,
          participantId: participant.id,
          participantName: participant.name,
          opened,
          closed,
        },
        participant.id,
      );
      if (opened.length) await this.armAlarm(TICK_ACTIVE_MS);
      return;
    }

    if (msg.type === 'rename') {
      participant.name = safeName(msg.name);
      const rev = await this.putState(state);
      this.broadcast({
        type: 'participant-updated',
        rev,
        participant: {
          id: participant.id,
          name: participant.name,
          joinedAt: participant.joinedAt,
          mode: participant.mode,
        },
      });
      return;
    }

    if (msg.type === 'stream-upsert') {
      const built = buildStream(participant, msg.stream, state.sessions);
      if (built.error) return;
      const stream = built.stream;
      const streamId = stream.id;
      if (state.streams[streamId] && state.streams[streamId].ownerId !== participantId) return;
      const superseded = this.evictOtherStreams(state, participant.id, streamId, stream.kind);
      state.streams[streamId] = stream;
      const rev = await this.putState(state);
      for (const id of superseded) this.broadcast({ type: 'stream-remove', streamId: id, rev });
      this.broadcast({ type: 'stream-upsert', stream, rev });
      await this.armAlarm(TICK_ACTIVE_MS);
      return;
    }

    if (msg.type === 'stream-remove') {
      const streamId = String(msg.streamId || '').slice(0, 100);
      if (state.streams[streamId]?.ownerId !== participantId) return;
      delete state.streams[streamId];
      const rev = await this.putState(state);
      this.broadcast({ type: 'stream-remove', streamId, rev });
      return;
    }

    if (msg.type === 'signal' && PARTICIPANT_RE.test(String(msg.target || ''))) {
      if (JSON.stringify(msg.signal ?? null).length > 16384) return;
      const target = String(msg.target);
      const packet = {
        type: 'signal',
        from: participantId,
        signal: msg.signal,
      };
      for (const peer of this.sockets()) {
        const a = peer.deserializeAttachment() || {};
        if (a.participantId === target) this.send(peer, packet);
      }
      return;
    }

    if (msg.type === 'quality-request' && PARTICIPANT_RE.test(String(msg.target || ''))) {
      const target = String(msg.target);
      const packet = {
        type: 'quality-request',
        from: participantId,
        quality: ['auto', ...PROFILES].includes(msg.quality) ? msg.quality : 'auto',
      };
      for (const peer of this.sockets()) {
        const a = peer.deserializeAttachment() || {};
        if (a.participantId === target) this.send(peer, packet);
      }
    }
  }

  async removeParticipant(participantId) {
    const state = await this.getState();
    if (!state.participants[participantId]) return;
    delete state.participants[participantId];
    const removedStreams = [];
    for (const [id, stream] of Object.entries(state.streams)) {
      if (stream.ownerId === participantId) {
        removedStreams.push(id);
        delete state.streams[id];
      }
    }
    for (const [sid, owner] of Object.entries(state.sessions))
      if (owner === participantId) delete state.sessions[sid];
    const rev = await this.putState(state);
    this.broadcast({
      type: 'participant-left',
      participantId,
      removedStreams,
      rev,
    });
  }
  async markDisconnected(participantId, closingWs = null) {
    const stillLive = this.sockets().some(
      (ws) =>
        ws !== closingWs &&
        ws.readyState === 1 && // OPEN
        (ws.deserializeAttachment() || {}).participantId === participantId,
    );
    if (stillLive) return;
    const state = await this.getState();
    const p = state.participants[participantId];
    if (!p || p.disconnectedAt) return;
    p.disconnectedAt = Date.now();
    await this.putState(state);
    await this.armAlarm(TICK_MS);
  }
  async accountEgress(state) {
    const now = Date.now();
    const last = state.lastAccountedAt || now;
    state.lastAccountedAt = now;
    const seconds = Math.max(0, (now - last) / 1000);
    if (seconds <= 0) return;

    let bitsPerSecond = 0;
    for (const stream of Object.values(state.streams)) {
      if (!stream.sessionId || !stream.videoTrackName) continue;
      let viewers = 0;
      for (const p of Object.values(state.participants)) {
        if (p.id === stream.ownerId) continue;
        viewers += 1;
      }
      if (!viewers) continue;
      bitsPerSecond +=
        ((PROFILE_BPS[stream.profile] || PROFILE_BPS['720p30']) + (stream.audio ? 128000 : 0)) *
        viewers;
    }
    this.billing = bitsPerSecond > 0;
    state.pendingEgressBytes =
      (Number(state.pendingEgressBytes) || 0) + (bitsPerSecond / 8) * seconds;
    if (state.pendingEgressBytes <= 0) return;
    if (!state.pendingEgressFrom) state.pendingEgressFrom = last;
    const bytes = state.pendingEgressBytes;
    try {
      const response = await budgetStub(this.env).fetch('https://budget/add', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ bytes, from: state.pendingEgressFrom, to: now }),
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) throw new Error('Usage accounting unavailable.');
      this.budgetCache = await response.json();
      state.pendingEgressBytes = 0;
      delete state.pendingEgressFrom;
      this.budgetCacheAt = Date.now();
    } catch {
      this.budgetCache = {
        blocked: true,
        unavailable: true,
        usedGb: 0,
        capGb: 0,
        percent: 0,
        windowDays: 31,
      };
      this.budgetCacheAt = Date.now();
    }
  }
  async budgetSummary() {
    const now = Date.now();
    if (
      this.budgetCache &&
      !this.budgetCache.blocked &&
      now < Date.parse(this.budgetCache.nextResetAt || 0) &&
      now - (this.budgetCacheAt || 0) < BUDGET_IDLE_REFRESH_MS
    )
      return this.budgetCache;
    try {
      const response = await budgetStub(this.env).fetch('https://budget/state');
      if (!response.ok) throw new Error('Usage protection unavailable.');
      this.budgetCache = await response.json();
      this.budgetCacheAt = now;
    } catch {}
    return this.budgetCache || null;
  }

  async alarm() {
    return this.ctx.blockConcurrencyWhile(async () => {
      try {
        await this.runAlarm();
      } catch (error) {
        console.error('Room alarm failed:', error.message);
        await this.armAlarm(TICK_ACTIVE_MS);
      }
    });
  }

  async runAlarm() {
    const state = await this.getState();
    await this.accountEgress(state);
    await this.ctx.storage.put('state', state);
    this.broadcast({
      type: 'server-ping',
      at: Date.now(),
      rev: state.rev || 0,
      budget: await this.budgetSummary(),
    });

    const liveIds = new Set(
      this.sockets()
        .map((ws) => (ws.deserializeAttachment() || {}).participantId)
        .filter(Boolean),
    );
    const cutoff = Date.now() - GRACE_MS;
    let changed = false,
      stillPending = false;
    for (const [id, p] of Object.entries(state.participants)) {
      if (liveIds.has(id)) {
        if (p.disconnectedAt) {
          delete p.disconnectedAt;
          changed = true;
        }
        continue;
      }
      if (!p.disconnectedAt) {
        if (Date.now() - p.joinedAt > NEVER_CONNECTED_MS) {
          p.disconnectedAt = Date.now() - GRACE_MS - 1;
        } else {
          stillPending = true;
          continue;
        }
      }
      if (p.disconnectedAt < cutoff) {
        delete state.participants[id];
        const removedStreams = [];
        for (const [sid, stream] of Object.entries(state.streams)) {
          if (stream.ownerId === id) {
            removedStreams.push(sid);
            delete state.streams[sid];
          }
        }
        for (const [sid, owner] of Object.entries(state.sessions))
          if (owner === id) delete state.sessions[sid];
        this.broadcast({
          type: 'participant-left',
          participantId: id,
          removedStreams,
          rev: (state.rev || 0) + 1,
        });
        changed = true;
      } else stillPending = true;
    }
    if (changed) await this.putState(state);
    if (
      Object.keys(state.participants).length === 0 &&
      this.sockets().length === 0 &&
      !(state.pendingEgressBytes > 0)
    ) {
      await this.ctx.storage.deleteAll();
      return;
    }
    const occupied = Object.keys(state.participants).length > 0 || this.sockets().length > 0;
    const next = this.billing || stillPending ? TICK_ACTIVE_MS : TICK_IDLE_MS;
    if (occupied || stillPending || state.pendingEgressBytes > 0) await this.armAlarm(next);
  }

  async webSocketClose(ws) {
    const { participantId } = ws.deserializeAttachment() || {};
    if (participantId) await this.markDisconnected(participantId, ws);
  }

  async webSocketError(ws) {
    const { participantId } = ws.deserializeAttachment() || {};
    if (participantId) await this.markDisconnected(participantId, ws);
  }
}

async function roomStub(env, room) {
  const id = env.ROOMS.idFromName(room);
  return env.ROOMS.get(id);
}

async function verify(env, room, participantId, token, sessionId = null) {
  const stub = await roomStub(env, room);
  const response = await stub.fetch('https://room/auth', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ participantId, token, sessionId }),
  });
  return response.json();
}

async function publishRealtimeSdp(request, env, room, participantId, token) {
  const appId = String(env.CF_REALTIME_APP_ID || env.CALLS_APP_ID || '').trim();
  const appToken = String(
    env.CF_REALTIME_APP_TOKEN || env.CF_REALTIME_APP_SECRET || env.CALLS_APP_SECRET || '',
  ).trim();
  if (!appId || !appToken)
    return json(
      {
        error: 'Cloudflare Realtime credentials are not configured on this Worker.',
      },
      500,
    );

  const auth = await verify(env, room, participantId, token);
  if (!auth.ok) return json({ error: 'Unauthorized' }, 401);

  const offerSdp = await request.text();
  if (!offerSdp || !offerSdp.startsWith('v=0')) {
    return json({ error: 'Invalid WebRTC SDP offer.', sdpLength: offerSdp.length }, 400);
  }

  const base = `${RTC_BASE}/${encodeURIComponent(appId)}`;
  const headers = { Authorization: `Bearer ${appToken}` };

  const sessionResponse = await boundedMediaFetch(`${base}/sessions/new`, {
    method: 'POST',
    headers,
  });
  const sessionText = await sessionResponse.text();
  let sessionData;
  try {
    sessionData = JSON.parse(sessionText);
  } catch {
    sessionData = {
      error: sessionText || `Cloudflare Realtime returned ${sessionResponse.status}`,
    };
  }
  if (!sessionResponse.ok || !sessionData.sessionId) {
    const upstream =
      sessionData.errorDescription ||
      sessionData.error ||
      sessionData.message ||
      `Cloudflare Realtime returned ${sessionResponse.status}`;
    return json(
      {
        error: `Realtime session ${sessionResponse.status}: ${upstream}`,
        upstreamStatus: sessionResponse.status,
      },
      sessionResponse.status || 502,
    );
  }

  const publishBody = {
    sessionDescription: { type: 'offer', sdp: offerSdp },
    autoDiscover: true,
  };
  const trackResponse = await boundedMediaFetch(
    `${base}/sessions/${encodeURIComponent(sessionData.sessionId)}/tracks/new`,
    {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(publishBody),
    },
  );
  const trackText = await trackResponse.text();
  let trackData;
  try {
    trackData = JSON.parse(trackText);
  } catch {
    trackData = {
      error: trackText || `Cloudflare Realtime returned ${trackResponse.status}`,
    };
  }
  if (!trackResponse.ok) {
    const upstream =
      trackData.errorDescription ||
      trackData.error ||
      trackData.message ||
      `Cloudflare Realtime returned ${trackResponse.status}`;
    return json(
      {
        ...trackData,
        error: `Realtime publish ${trackResponse.status}: ${upstream}`,
        upstreamStatus: trackResponse.status,
        requestShape: {
          sessionDescriptionType: 'offer',
          sdpLength: offerSdp.length,
          autoDiscover: true,
        },
      },
      trackResponse.status,
    );
  }

  const stub = await roomStub(env, room);
  await stub.fetch('https://room/register-session', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      participantId,
      token,
      sessionId: sessionData.sessionId,
    }),
  });

  return json({ sessionId: sessionData.sessionId, ...trackData });
}

async function proxyRealtime(
  request,
  env,
  room,
  participantId,
  token,
  operation,
  sessionId = null,
) {
  const appId = String(env.CF_REALTIME_APP_ID || env.CALLS_APP_ID || '').trim();
  const appToken = String(
    env.CF_REALTIME_APP_TOKEN || env.CF_REALTIME_APP_SECRET || env.CALLS_APP_SECRET || '',
  ).trim();
  if (!appId || !appToken)
    return json(
      {
        error: 'Cloudflare Realtime credentials are not configured on this Worker.',
      },
      500,
    );
  const auth = await verify(env, room, participantId, token, sessionId);
  if (!auth.ok) return json({ error: 'Unauthorized' }, 401);

  const body = request.method === 'GET' ? null : await readJson(request);
  if (operation === 'tracks-new' && Array.isArray(body?.tracks)) {
    const remotes = body.tracks
      .filter((t) => t.location === 'remote')
      .map((t) => t.sessionId)
      .filter(Boolean);
    if (remotes.length) {
      const stub = await roomStub(env, room);
      const check = await stub
        .fetch('https://room/can-pull', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            participantId,
            token,
            remoteSessionIds: remotes,
          }),
        })
        .then((r) => r.json());
      if (!check.ok) return json({ error: 'Requested track is not available in this room.' }, 403);
    }
  }

  let path = '';
  let method = request.method;
  if (operation === 'new-session') {
    path = '/sessions/new';
    method = 'POST';
  } else if (operation === 'tracks-new') path = `/sessions/${sessionId}/tracks/new`;
  else if (operation === 'renegotiate') path = `/sessions/${sessionId}/renegotiate`;
  else if (operation === 'tracks-update') path = `/sessions/${sessionId}/tracks/update`;
  else if (operation === 'tracks-close') path = `/sessions/${sessionId}/tracks/close`;
  else return json({ error: 'Unsupported SFU operation.' }, 400);

  const realtimeUrl = `${RTC_BASE}/${encodeURIComponent(appId)}${path}`;
  const upstreamBody =
    body && method !== 'GET' && !(operation === 'new-session' && Object.keys(body).length === 0)
      ? JSON.stringify(body)
      : undefined;
  const cfResponse = await boundedMediaFetch(realtimeUrl, {
    method,
    headers: {
      Authorization: `Bearer ${appToken}`,
      ...(upstreamBody === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: upstreamBody,
  });
  const text = await cfResponse.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = {
      error: text || `Cloudflare Realtime returned ${cfResponse.status}`,
    };
  }
  if (!cfResponse.ok) {
    const upstream =
      data.errorDescription ||
      data.error ||
      data.message ||
      `Cloudflare Realtime returned ${cfResponse.status}`;
    const requestShape = body
      ? {
          hasSessionDescription: Boolean(body.sessionDescription),
          sessionDescriptionType: body.sessionDescription?.type || null,
          sdpLength:
            typeof body.sessionDescription?.sdp === 'string'
              ? body.sessionDescription.sdp.length
              : null,
          trackCount: Array.isArray(body.tracks) ? body.tracks.length : 0,
          autoDiscover: body.autoDiscover === true,
        }
      : null;
    data = {
      ...data,
      error: `Realtime API ${cfResponse.status}: ${upstream}`,
      upstreamStatus: cfResponse.status,
      operation,
      requestShape,
    };
  }

  if (operation === 'new-session' && cfResponse.ok && data.sessionId) {
    const stub = await roomStub(env, room);
    await stub.fetch('https://room/register-session', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ participantId, token, sessionId: data.sessionId }),
    });
  }
  return json(data, cfResponse.status);
}
async function budgetState(env) {
  try {
    const response = await budgetStub(env).fetch('https://budget/state');
    if (!response.ok) throw new Error('Usage protection unavailable.');
    return await response.json();
  } catch {
    return {
      blocked: true,
      unavailable: true,
      usedGb: 0,
      capGb: 0,
      percent: 0,
      remainingGb: 0,
    };
  }
}

async function budgetRestriction(env, cors) {
  const budget = await budgetState(env);
  if (!budget.blocked) return null;
  return json(
    {
      error: budget.unavailable
        ? 'Usage protection is temporarily unavailable. New media is paused.'
        : 'Bandwidth cap reached: ' +
          budget.usedGb +
          ' GB of ' +
          budget.capGb +
          ' GB this billing cycle. New media is paused. Next reset: ' +
          budget.nextResetAt +
          '. This is an estimate; check Cloudflare usage for actual billing.',
      budgetBlocked: true,
      usedGb: budget.usedGb,
      capGb: budget.capGb,
    },
    503,
    cors,
  );
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request);

    const url = new URL(request.url);
    if (url.pathname === '/admin' || url.pathname.startsWith('/admin/'))
      return handleAdmin(request, env, budgetStub(env), readJson);
    const allowed = String(env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    const origin = request.headers.get('Origin');
    if (origin && allowed.length && !allowed.includes(origin))
      return json({ error: 'Origin not allowed.' }, 403);
    if (Number(request.headers.get('content-length') || 0) > 65536)
      return json({ error: 'Request too large.' }, 413, cors);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const parts = url.pathname.split('/').filter(Boolean);

    try {
      if (parts[0] === 'partytracks') {
        const appId = String(env.CF_REALTIME_APP_ID || env.CALLS_APP_ID || '').trim();
        const appToken = String(
          env.CF_REALTIME_APP_TOKEN || env.CF_REALTIME_APP_SECRET || env.CALLS_APP_SECRET || '',
        ).trim();
        if (!appId || !appToken)
          return json({ error: 'Cloudflare Realtime credentials are not configured.' }, 500, cors);
        const isIceServers = url.pathname === '/partytracks/generate-ice-servers';
        const allowedRoute =
          isIceServers ||
          /^\/partytracks\/sessions\/(?:new|[A-Za-z0-9_-]+\/(?:renegotiate|tracks\/(?:new|update|close)))$/.test(
            url.pathname,
          );
        if (!allowedRoute) return json({ error: 'Unknown media endpoint.' }, 404, cors);
        if (isIceServers ? request.method !== 'GET' : !['POST', 'PUT'].includes(request.method))
          return json({ error: 'Method not allowed.' }, 405, cors);
        const opensMedia =
          parts[1] === 'sessions' &&
          (parts[2] === 'new' || (parts[3] === 'tracks' && parts[4] === 'new'));
        if (opensMedia) {
          const limited = await budgetRestriction(env, cors);
          if (limited) return limited;
        }

        const room = request.headers.get('x-room') || '';
        const participantId = request.headers.get('x-participant-id') || '';
        const token = request.headers.get('x-participant-token') || '';
        if (!ROOM_RE.test(room)) return json({ error: 'Invalid room.' }, 400, cors);
        const sessionId = parts[1] === 'sessions' && parts[2] !== 'new' ? parts[2] : null;
        const auth = await verify(env, room, participantId, token, sessionId);
        if (!auth.ok) return json({ error: 'Unauthorized (SimpleShare room auth)' }, 401, cors);
        if (parts[3] === 'tracks' && parts[4] === 'new') {
          const body = await readJson(request.clone());
          const remoteSessionIds = Array.isArray(body.tracks)
            ? body.tracks
                .filter((track) => track?.location === 'remote')
                .map((track) => track.sessionId)
            : [];
          if (remoteSessionIds.length) {
            const stub = await roomStub(env, room);
            const check = await stub
              .fetch('https://room/can-pull', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({
                  participantId,
                  token,
                  remoteSessionIds,
                }),
              })
              .then((response) => response.json());
            if (!check.ok)
              return json({ error: 'Requested stream is not in this room.' }, 403, cors);
          }
        }
        let response;
        if (isIceServers) {
          const turnId = String(env.CF_TURN_APP_ID || '').trim(),
            turnToken = String(env.CF_TURN_APP_TOKEN || '').trim();
          response =
            turnId && turnToken
              ? await boundedMediaFetch(
                  `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(turnId)}/credentials/generate-ice-servers`,
                  {
                    method: 'POST',
                    headers: {
                      Authorization: `Bearer ${turnToken}`,
                      'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ ttl: 86400 }),
                  },
                )
              : json({ iceServers: [{ urls: ['stun:stun.cloudflare.com:3478'] }] }, 200);
        } else {
          const body = await readJson(request.clone(), {
            allowEmpty: parts[1] === 'sessions' && parts[2] === 'new',
          });
          const emptySession =
            parts[1] === 'sessions' && parts[2] === 'new' && Object.keys(body).length === 0;
          response = await boundedMediaFetch(
            `${RTC_BASE}/${encodeURIComponent(appId)}${url.pathname.slice('/partytracks'.length)}`,
            {
              method: request.method,
              headers: {
                Authorization: `Bearer ${appToken}`,
                ...(emptySession ? {} : { 'Content-Type': 'application/json' }),
              },
              body: emptySession ? undefined : JSON.stringify(body),
            },
          );
        }
        if (parts[1] === 'sessions' && parts[2] === 'new' && response.ok) {
          const created = await response.clone().json();
          if (!created.sessionId)
            return json({ error: 'Media service returned no session.' }, 502, cors);
          const stub = await roomStub(env, room);
          const registered = await stub.fetch('https://room/register-session', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              participantId,
              token,
              sessionId: created.sessionId,
            }),
          });
          if (!registered.ok)
            return json(
              { error: 'Could not register the media session.' },
              registered.status,
              cors,
            );
        }
        if (isIceServers && !response.ok) {
          console.warn('[partytracks] TURN discovery failed:', response.status);
          const out = json(
            {
              iceServers: [
                {
                  urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'],
                },
                ...fallbackTurn(env),
              ],
              ...{
                iceWarning: [401, 403, 404].includes(response.status)
                  ? 'Configured TURN credentials were rejected. Correct CF_TURN_APP_ID and CF_TURN_APP_TOKEN in Cloudflare.'
                  : 'TURN discovery is temporarily unavailable. Existing secrets are still configured; retry and check the media service.',
                iceUpstreamStatus: response.status,
              },
            },
            200,
            cors,
          );
          out.headers.set('x-ss-relay', 'unavailable');
          return out;
        }
        if (!response.ok) {
          let peek = '';
          try {
            peek = (await response.clone().text()).slice(0, 400);
          } catch {}
          console.log(
            `[partytracks] ${request.method} ${url.pathname} -> ${response.status} :: ${peek}`,
          );
          const out = new Response(response.body, response);
          for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
          out.headers.set('x-ss-pt-status', String(response.status));
          out.headers.set('x-ss-pt-origin', 'upstream-or-partytracks');
          return out;
        }
        if (isIceServers) {
          const extra = fallbackTurn(env);
          if (extra.length) {
            try {
              const data = await response.clone().json();
              const existing = Array.isArray(data?.iceServers) ? data.iceServers : [];
              const hasRelay = existing.some((entry) =>
                [].concat(entry?.urls || []).some((u) => String(u).startsWith('turn')),
              );
              const merged = hasRelay ? existing : [...existing, ...extra];
              const patched = json({ ...data, iceServers: merged }, 200, cors);
              patched.headers.set('x-ss-relay', hasRelay ? 'cloudflare' : 'fallback');
              return patched;
            } catch {}
          }
        }
        let relaySource;
        if (isIceServers) {
          const data = await response.clone().json();
          const hasRelay = (data.iceServers || []).some((entry) =>
            [].concat(entry.urls || []).some((url) => /^turns?:/.test(url)),
          );
          relaySource = hasRelay ? 'cloudflare' : 'none';
        }
        const out = new Response(response.body, response);
        for (const [key, value] of Object.entries(cors)) out.headers.set(key, value);
        if (relaySource) out.headers.set('x-ss-relay', relaySource);
        return out;
      }

      if (parts[0] === 'api' && parts[1] === 'rooms' && ROOM_RE.test(parts[2] || '')) {
        const room = parts[2];
        const stub = await roomStub(env, room);
        let path = '/';
        if (parts[3] === 'join') path = '/join';
        else if (parts[3] === 'leave') path = '/leave';
        else if (parts[3] === 'socket') path = `/socket${url.search}`;
        else if (parts[3] === 'snapshot') path = '/snapshot';
        else if (parts[3] === 'media' && parts[4] === 'release') path = '/release-session';
        else if (parts[3] === 'stream' && parts[4] === 'upsert') path = '/stream-upsert';
        else if (parts[3] === 'stream' && parts[4] === 'remove') path = '/stream-remove';
        const forwarded = new Request(`https://room${path}`, request);
        const response = await stub.fetch(forwarded);
        if (response.status === 101) return response;
        const out = new Response(response.body, response);
        for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
        return out;
      }

      if (parts[0] === 'api' && parts[1] === 'sfu' && parts[2] === 'publish') {
        const limited = await budgetRestriction(env, cors);
        if (limited) return limited;
        const room = request.headers.get('x-room') || '';
        const participantId = request.headers.get('x-participant-id') || '';
        const token = request.headers.get('x-participant-token') || '';
        if (!ROOM_RE.test(room)) return json({ error: 'Invalid room.' }, 400, cors);
        const response = await publishRealtimeSdp(request, env, room, participantId, token);
        const out = new Response(response.body, response);
        for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
        return out;
      }

      if (parts[0] === 'api' && parts[1] === 'sfu') {
        const bodyForAuth = await readJson(request.clone());
        const room = bodyForAuth.room || request.headers.get('x-room') || '';
        const participantId =
          bodyForAuth.participantId || request.headers.get('x-participant-id') || '';
        const token = bodyForAuth.token || request.headers.get('x-participant-token') || '';
        if (!ROOM_RE.test(room))
          return new Response(JSON.stringify({ error: 'Invalid room.' }), {
            status: 400,
            headers: { ...cors, 'content-type': 'application/json' },
          });

        let operation = null,
          sessionId = null;
        if (parts[2] === 'session') operation = 'new-session';
        else if (parts[2] === 'sessions' && parts[3]) {
          if (!SESSION_RE.test(parts[3])) return json({ error: 'Invalid session.' }, 400, cors);
          sessionId = parts[3];
          if (parts[4] === 'tracks' && parts[5] === 'new') operation = 'tracks-new';
          if (parts[4] === 'tracks' && parts[5] === 'update') operation = 'tracks-update';
          if (parts[4] === 'tracks' && parts[5] === 'close') operation = 'tracks-close';
          if (parts[4] === 'renegotiate') operation = 'renegotiate';
        }
        if (!operation)
          return new Response(JSON.stringify({ error: 'Unknown SFU endpoint.' }), {
            status: 404,
            headers: { ...cors, 'content-type': 'application/json' },
          });
        if (['new-session', 'tracks-new'].includes(operation)) {
          const limited = await budgetRestriction(env, cors);
          if (limited) return limited;
        }
        const cleanBody = { ...bodyForAuth };
        delete cleanBody.room;
        delete cleanBody.participantId;
        delete cleanBody.token;
        const proxiedRequest = new Request(request.url, {
          method: request.method,
          headers: { 'content-type': 'application/json' },
          body: request.method === 'GET' ? undefined : JSON.stringify(cleanBody),
        });
        const response = await proxyRealtime(
          proxiedRequest,
          env,
          room,
          participantId,
          token,
          operation,
          sessionId,
        );
        const out = new Response(response.body, response);
        for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
        return out;
      }
      if (url.pathname === '/api/announcements') {
        const budget = await budgetState(env);
        if (budget.unavailable) return json({ error: 'Announcements unavailable.' }, 503, cors);
        return json(
          {
            announcement: budget.announcement,
            maintenance: budget.maintenance,
            controlRevision: budget.controlRevision,
          },
          200,
          {
            ...cors,
            'cache-control': 'no-store',
          },
        );
      }
      if (url.pathname === '/api/budget') {
        return json(await budgetState(env), 200, {
          ...cors,
          'cache-control': 'no-store',
        });
      }

      if (url.pathname === '/debug/realtime') {
        if (
          !env.DEBUG_TOKEN ||
          request.headers.get('Authorization') !== `Bearer ${env.DEBUG_TOKEN}`
        )
          return json({ error: 'Not found' }, 404, cors);
        const appId = String(env.CF_REALTIME_APP_ID || env.CALLS_APP_ID || '').trim();
        const appToken = String(
          env.CF_REALTIME_APP_TOKEN || env.CF_REALTIME_APP_SECRET || env.CALLS_APP_SECRET || '',
        ).trim();
        if (!appId || !appToken)
          return json(
            {
              ok: false,
              reason: 'missing-credentials',
              hasAppId: Boolean(appId),
              hasAppToken: Boolean(appToken),
            },
            200,
            cors,
          );
        const r = await boundedMediaFetch(`${RTC_BASE}/${encodeURIComponent(appId)}/sessions/new`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${appToken}` },
        });
        const text = await r.text();
        let parsed;
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = { raw: text.slice(0, 300) };
        }
        return json(
          {
            ok: r.ok && Boolean(parsed.sessionId),
            upstreamStatus: r.status,
            gotSessionId: Boolean(parsed.sessionId),
            appIdLength: appId.length,
            appTokenLength: appToken.length,
            upstream: parsed.sessionId ? '(session created)' : parsed,
          },
          200,
          cors,
        );
      }

      if (url.pathname === '/health')
        return json(
          {
            ok: true,
            worker: 'simpleshare-room-api',
            build: 'simpleshare-6.3.0',
            reliabilityRevision: 'session-body-v2-2026-10-05',
            turnConfigurationCheck: 'secret-presence-only',
            mediaBridge: 'partytracks',
            sessionLock: false,
            iceServersAuthExempt: false,
            roomsBinding: Boolean(env.ROOMS),
            managedRoomMode: 'cloud',
            socketGracePeriodSeconds: GRACE_MS / 1000,
            roomTickSeconds: TICK_ACTIVE_MS / 1000,
            roomIdleTickSeconds: TICK_IDLE_MS / 1000,
            budgetPushedOverSocket: true,
            snapshotPolling: 'socket-recovery-only',
            p2pFallback: 'explicit-direct-link',
            revisionedSnapshots: true,
            serverKeepalive: true,
            resumableSessions: true,
            oneStreamPerParticipant: false,
            streamKinds: Object.keys(STREAM_KINDS),
            streamsPerParticipant: { screen: 1, camera: 1 },
            socketRateLimit: SOCKET_MESSAGES_PER_WINDOW,
            watcherEvents: true,
            budgetBinding: Boolean(env.BUDGET),
            budgetBasis: 'monthly-utc',
            administrationRevision: 'notices-audio-2026-11-01',
            adminConfigured: String(env.ADMIN_PASSWORD || '').length >= 20,
            fallbackRelay: fallbackTurn(env).length > 0,
            turnConfigured: Boolean(
              String(env.CF_TURN_APP_ID || '').trim() && String(env.CF_TURN_APP_TOKEN || '').trim(),
            ),
            realtimeConfigured: Boolean(
              String(env.CF_REALTIME_APP_ID || env.CALLS_APP_ID || '').trim() &&
              String(
                env.CF_REALTIME_APP_TOKEN ||
                  env.CF_REALTIME_APP_SECRET ||
                  env.CALLS_APP_SECRET ||
                  '',
              ).trim(),
            ),
          },
          200,
          cors,
        );
      if (url.pathname.startsWith('/api/'))
        return json({ error: 'Unknown SimpleShare API route.' }, 404, cors);
      return new Response('SimpleShare room API', {
        status: 200,
        headers: cors,
      });
    } catch (error) {
      const message = error?.message || 'Unexpected error';
      if (quotaHint(message)) {
        return new Response(JSON.stringify({ error: message, code: 'do-quota', fallback: 'p2p' }), {
          status: 503,
          headers: { ...cors, 'content-type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({
          error: error.status ? message : 'The room service encountered an error. Try again.',
        }),
        {
          status: error.status || 500,
          headers: { ...cors, 'content-type': 'application/json' },
        },
      );
    }
  },
};
