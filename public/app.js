import { describeLinuxRtc } from './lib/linux-rtc-fix.js';
import { createStreamAudioPreferences, effectiveStreamAudio } from './lib/stream-audio.js';
import { createAnnouncements } from './lib/announcements.js';
import { createShareAudioMixer } from './lib/share-audio.js';
import { serialUpdates } from './lib/media-request.js';
import { retireSession } from './lib/media-session.js';
import { setPlaybackVolume, resumePlayback, releasePlayback } from './lib/audio-volume.js';
import { createDirectTransport } from './lib/direct.js';
import 'webrtc-adapter';
import { PartyTracks, setLogLevel } from './vendor/partytracks.js';
import { ReplaySubject, BehaviorSubject, of } from 'rxjs';

import { storage, parseRoomInvite, canonicalInvite, ROOM_RE } from './lib/room.js';
import {
  playSound,
  quietSounds,
  unlockSounds,
  setSoundsEnabled,
  soundsEnabled,
} from './lib/sounds.js';
import { icon, setupAppearance } from './lib/ui.js';
import {
  t,
  setupI18n,
  applyTranslations,
  onLanguageChange,
  currentLanguage,
  relativeTime,
} from './lib/i18n.js';
import { createSavedRooms } from './lib/saved-rooms.js';
import { setupDesktopAppCard, isDesktopApp } from './lib/desktop-card.js';
import { cleanDisplayName, PEER_ID_RE } from './lib/safety.js';
setupI18n(storage);
const streamAudioPreferences = createStreamAudioPreferences(storage);
const savedRooms = createSavedRooms(storage);
const $ = (id) => document.getElementById(id);
const announcements = createAnnouncements(
  $('globalAnnouncement'),
  $('globalAnnouncementText'),
  $('dismissAnnouncement'),
  {
    card: $('maintenanceNotice'),
    text: $('maintenanceNoticeText'),
    close: $('dismissMaintenance'),
  },
);
const openLog = () => setLogVisible(true);
let capturePending = false;
let booting = false;
function setLogVisible(on) {
  $('logPanel').hidden = !on;
  $('logBtn').setAttribute('aria-expanded', String(on));
  if (on) $('logClose').focus();
}

const QUALITY = {
  '720p30': {
    label: '720p 30fps',
    width: 1280,
    height: 720,
    fps: 30,
    bitrate: 2_500_000,
  },
  '720p60': {
    label: '720p 60fps',
    width: 1280,
    height: 720,
    fps: 60,
    bitrate: 4_000_000,
  },
  '1080p60': {
    label: '1080p 60fps',
    width: 1920,
    height: 1080,
    fps: 60,
    bitrate: 8_000_000,
  },
};
// Cameras are announced with the lightest room profile so usage estimates stay conservative.
const CAMERA = {
  profile: '720p30',
  width: 1280,
  height: 720,
  fps: 30,
  bitrate: 1_500_000,
};
const MAX_WATCHED = { screen: 3, camera: 4 };
const streamKind = (ann) => (ann?.kind === 'camera' ? 'camera' : 'screen');
const slotOf = (share) => (share?.kind === 'camera' ? 'camera' : 'share');
const isCurrent = (share) => Boolean(share) && state[slotOf(share)] === share;
const outgoing = () => [state.share, state.camera].filter(Boolean);
const isOwnStreamId = (id) => outgoing().some((share) => share.streamId === id);

// Stream ids are derived from the participant id, and a reconnect after the
// room's disconnected-grace sweep assigns a NEW participant id. A share that
// keeps its capture-time streamId then announces under the dead identity and
// the Worker rejects every announcement with "Invalid stream." while local
// capture keeps running -- watchers lose the stream, the sharer sees nothing
// wrong. Re-derive the id from the current identity whenever it may have
// changed, and move the local tile with it.
const streamIdFor = (share) =>
  `${state.participantId}-${share?.kind === 'camera' ? 'camera' : 'share'}`;
function syncShareStreamId(share) {
  if (!share || !state.participantId) return share?.streamId;
  const next = streamIdFor(share);
  if (share.streamId === next) return next;
  const previous = share.streamId;
  const wasFocused = state.focusedId === previous;
  share.streamId = next;
  share.announcedSessionId = null;
  state.streams.delete(previous);
  if (state.tiles.has(previous)) {
    removeTile(previous);
    restoreLocalTile(share);
  }
  if (wasFocused) state.focusedId = next;
  log(`stream identity updated after reconnect (${previous} -> ${next})`, 'warn');
  return next;
}

const state = {
  focusedId: null,
  tilePage: 0,
  apiBase: '',
  roomId: '',
  participantId: '',
  token: '',
  name: '',
  ws: null,
  socketSeq: 0,
  heartbeat: null,
  reconnectTimer: null,
  reconnectAttempts: 0,
  pollTimer: null,
  watchdogTimer: null,
  budgetTimer: null,
  publisher: { tracks: null, sessionId: '', mediaPc: null, mediaWaitSince: 0 },
  tracks: null,
  tracksSessionSub: null,
  pcStateSub: null,
  leaving: false,
  demo: false,
  share: null,
  camera: null,
  cameraSupported: false,
  statusKey: 'status.connecting',
  statusTone: '',
  sessionId: '',
  people: new Map(),
  streams: new Map(),
  subs: new Map(),
  joining: new Set(),
  streamUpdates: new Map(),
  watching: new Set(),
  // Watch intent for streams lost to a sharer reconnect (identity sweep),
  // keyed by kind + owner name because both participant and stream ids
  // change when the sharer rejoins under a new identity.
  pendingRewatch: new Map(),
  tiles: new Map(),
  subAttempts: new Map(),
  budget: null,
  budgetBlocked: false,
  audioUnlocked: false,
  audioMuted: false,
  volume: 0.8,
  pollInFlight: false,
  peopleRenderKey: '',
  lastSnapshotAt: 0,
  appliedRev: 0,
  lastInboundAt: 0,
  livenessTimer: null,
  pcRecoverTimer: null,
  pcFailures: 0,
  mediaPc: null,
  mediaWaitSince: 0,
  retiredSessions: new Set(),
  resettingTracks: false,
  hiddenTicks: 0,
  probeTimer: null,
  hiddenAt: 0,
};

function log(message, level = 'info') {
  const body = $('logBody');
  if (body) {
    const line = document.createElement('div');
    line.className = `log-line log-${level}`;
    line.textContent = `${new Date().toLocaleTimeString()}  ${message}`;
    body.appendChild(line);
    while (body.children.length > 200) body.firstElementChild.remove();
    body.scrollTop = body.scrollHeight;
  }
  const fn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
  fn(`[SimpleShare] ${message}`);
}
function toast(message) {
  const el = $('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), 4500);
}
// Status values are translation keys so a language change can re-render the current status.
function setStatus(key, tone = '') {
  state.statusKey = key;
  state.statusTone = tone;
  const el = $('status');
  if (el) {
    el.textContent = t(key);
    el.className = `status ${tone}`;
  }
}
const sharingStatus = () => (outgoing().length ? 'status.sharing' : 'status.connected');
function randomId(bytes = 8) {
  const b = new Uint8Array(bytes);
  crypto.getRandomValues(b);
  return [...b].map((v) => v.toString(16).padStart(2, '0')).join('');
}
function normalizeBase(value) {
  const raw = String(value || '')
    .trim()
    .replace(/\/+$/, '');
  if (!raw) return '';
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
      throw new Error();
    return url.origin + url.pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
}
function escapeHtml(s) {
  return String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
}
async function apiCall(path, { method = 'GET', body = null } = {}) {
  const response = await fetch(`${state.apiBase}${path}`, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(state.participantId && !P2P.active
        ? {
            'x-participant-id': state.participantId,
            'x-participant-token': state.token,
          }
        : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(12000),
  });
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  if (!response.ok) {
    const err = new Error(data.error || `${path} failed (${response.status})`);
    err.code = data.code || null;
    err.status = response.status;
    err.fallback = data.fallback || null;
    throw err;
  }
  return data;
}
const envelope = (extra = {}) => ({
  room: state.roomId,
  participantId: state.participantId,
  token: state.token,
  ...extra,
});
const sessionKey = () => `simpleshare-session-${state.roomId}`;
function savedSession() {
  try {
    const p = JSON.parse(sessionStorage.getItem(sessionKey()) || 'null');
    return p?.participantId && p?.token ? p : null;
  } catch {
    return null;
  }
}
function streamName(ann) {
  return state.people.get(ann?.ownerId)?.name || ann?.ownerName || t('common.someone');
}
function tileLabel(ann) {
  if (ann?.ownerId === state.participantId || isOwnStreamId(ann?.id))
    return streamKind(ann) === 'camera'
      ? t('tile.yourCamera', { name: state.name })
      : t('tile.you', { name: state.name });
  return streamKind(ann) === 'camera'
    ? t('tile.camera', { name: streamName(ann) })
    : streamName(ann);
}
function activePeople() {
  return [...state.people.values()].filter((p) => !p.disconnectedAt);
}
function scheduleImmediateSync(reason = 'event') {
  clearTimeout(scheduleImmediateSync._t);
  scheduleImmediateSync._t = setTimeout(
    () => syncSnapshot(reason).catch((err) => log(`snapshot sync: ${err.message}`, 'warn')),
    80,
  );
}
async function joinRoom() {
  sfxQuiet(1800);
  const previous = savedSession();
  const result = await apiCall(`/api/rooms/${state.roomId}/join`, {
    method: 'POST',
    body: {
      name: state.name,
      mode: 'cloud',
      participantId: previous?.participantId,
      token: previous?.token,
    },
  });
  const changed = Boolean(state.participantId) && state.participantId !== result.participantId;
  state.participantId = result.participantId;
  state.token = result.token;
  try {
    sessionStorage.setItem(
      sessionKey(),
      JSON.stringify({
        participantId: state.participantId,
        token: state.token,
      }),
    );
  } catch {}
  if (changed) {
    state.retiredSessions.clear();
    state.appliedRev = 0;
    state.people = new Map((result.snapshot?.participants || []).map((p) => [p.id, p]));
    // The old identity (and its stream ids) are gone server-side; adopt the
    // new one before anything republishes or re-announces.
    for (const share of outgoing()) syncShareStreamId(share);
  } else {
    await reconcileSnapshot(result.snapshot || {}, result.resumed ? 'rejoin' : 'join');
  }
  log(result.resumed ? `rejoined room as ${state.name}` : `joined room as ${state.name}`);
  renderPeople();
  await purgeOrphanedOwnStreams();
  return changed;
}
async function purgeOrphanedOwnStreams() {
  if (!state.participantId) return;
  for (const [id, ann] of [...state.streams]) {
    if (ann.ownerId !== state.participantId || isOwnStreamId(id)) continue;
    log(`clearing a stale stream left over from a previous session (${id})`, 'warn');
    try {
      await apiCall(`/api/rooms/${state.roomId}/stream/remove`, {
        method: 'POST',
        body: envelope({ streamId: id }),
      });
    } catch (err) {
      log(`could not clear ${id}: ${err.message}`, 'warn');
    }
    await dropStream(id, { silent: true });
  }
}

function reportWatching() {
  if (state.ws?.readyState === WebSocket.OPEN)
    state.ws.send(JSON.stringify({ type: 'watching', streamIds: [...state.watching] }));
}
function clearSocketTimers() {
  clearInterval(state.heartbeat);
  state.heartbeat = null;
  clearInterval(state.livenessTimer);
  state.livenessTimer = null;
  clearTimeout(state.reconnectTimer);
  state.reconnectTimer = null;
  clearTimeout(state.probeTimer);
  state.probeTimer = null;
}
function probeSocket(reason = 'wake') {
  if (P2P.active) {
    if (!P2P.mq) p2pBrokerLost();
    else p2pHello().catch(() => {});
    return;
  }
  if (state.leaving || !state.participantId || !state.apiBase) return;
  const ws = state.ws;
  if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
    if (state.reconnectTimer) return;
    state.reconnectAttempts = 0;
    log(`socket is not open after ${reason} — reconnecting now`, 'warn');
    recoverConnection().catch((err) => {
      log(`reconnect failed: ${err.message}`, 'warn');
      scheduleReconnect();
    });
    return;
  }
  if (ws.readyState !== WebSocket.OPEN) return;
  state.lastInboundAt = Date.now();
  try {
    ws.send(JSON.stringify({ type: 'ping' }));
  } catch {
    try {
      ws.close(4000, 'send-failed');
    } catch {}
    return;
  }
  clearTimeout(state.probeTimer);
  state.probeTimer = setTimeout(() => {
    if (state.ws !== ws || ws.readyState !== WebSocket.OPEN) return;
    if (Date.now() - state.lastInboundAt < 6000) return;
    log(`no reply to the ${reason} ping — cycling the socket`, 'warn');
    try {
      ws.close(4000, 'stale-after-wake');
    } catch {}
  }, 7000);
}
function grantWatchdogGrace() {
  const now = Date.now();
  for (const tile of state.tiles.values()) if (tile.lastFrameAt) tile.lastFrameAt = now;
  for (const entry of state.subs.values()) entry.subscribedAt = now;
}
function connectSocket() {
  const seq = ++state.socketSeq;
  return new Promise((resolve, reject) => {
    const base = state.apiBase.replace(/^http/i, 'ws');
    const url = `${base}/api/rooms/${state.roomId}/socket?id=${encodeURIComponent(state.participantId)}&token=${encodeURIComponent(state.token)}`;
    const ws = new WebSocket(url);
    state.ws = ws;
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled && state.ws === ws) {
        settled = true;
        try {
          ws.close();
        } catch {}
        reject(new Error('Room socket timed out.'));
      }
    }, 10000);
    ws.onopen = () => {
      if (state.ws !== ws || seq !== state.socketSeq) {
        try {
          ws.close();
        } catch {}
        return;
      }
      clearTimeout(timer);
      settled = true;
      state.reconnectAttempts = 0;
      clearInterval(state.heartbeat);
      clearInterval(state.livenessTimer);
      state.lastInboundAt = Date.now();
      state.heartbeat = setInterval(() => {
        if (state.ws === ws && ws.readyState === WebSocket.OPEN)
          ws.send(JSON.stringify({ type: 'ping' }));
      }, 15000);
      state.livenessTimer = setInterval(() => {
        if (state.ws !== ws || ws.readyState !== WebSocket.OPEN) return;
        if (Date.now() - state.lastInboundAt <= 50000) return;
        log('socket went silent for 50s — forcing a reconnect', 'warn');
        try {
          ws.close(4000, 'stale');
        } catch {}
      }, 5000);
      log('room socket connected');
      reportWatching();
      setStatus(sharingStatus(), 'ok');
      updateCaptureAvailability();
      resolve();
    };
    ws.onmessage = (e) => {
      if (state.ws !== ws) return;
      state.lastInboundAt = Date.now();
      let msg;
      try {
        msg = JSON.parse(e.data);
      } catch {
        return;
      }
      handleMessage(msg, seq).catch((err) => log(`socket handler: ${err.message}`, 'error'));
    };
    ws.onerror = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error('Room socket failed.'));
      }
    };
    ws.onclose = (e) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        reject(new Error('Room connection closed before it opened.'));
      }
      if (state.ws !== ws || seq !== state.socketSeq || state.leaving) return;
      clearInterval(state.heartbeat);
      state.heartbeat = null;
      clearInterval(state.livenessTimer);
      state.livenessTimer = null;
      updateCaptureAvailability();
      log(`room socket closed (code ${e.code}${e.reason ? `, ${e.reason}` : ''})`, 'warn');
      setStatus('status.reconnecting', 'warn');
      scheduleReconnect();
    };
  });
}
function scheduleReconnect() {
  if (state.leaving || state.reconnectTimer || P2P.active) return;
  state.reconnectAttempts += 1;
  const n = state.reconnectAttempts;
  const delay = Math.min(600 * 2 ** Math.min(n - 1, 5), 15000) + Math.floor(Math.random() * 400);
  log(`reconnecting in ${(delay / 1000).toFixed(1)}s (attempt ${n})`);
  if (n === 8) toast(t('toast.stillReconnecting'));
  state.reconnectTimer = setTimeout(() => {
    state.reconnectTimer = null;
    recoverConnection().catch((err) => {
      if (isQuotaFailure(err)) {
        showRoomError(t('error.capacity'));
        return;
      }
      log(`reconnect failed: ${err.message}`, 'warn');
      scheduleReconnect();
    });
  }, delay);
}
let recoveryPromise = null;
function recoverConnection() {
  if (recoveryPromise) return recoveryPromise;
  recoveryPromise = performRecovery().finally(() => {
    recoveryPromise = null;
  });
  return recoveryPromise;
}
async function performRecovery() {
  if (P2P.active) return;
  if (state.leaving) return;
  const identityChanged = await joinRoom();
  if (identityChanged) {
    log('previous identity was swept — rebuilding the media session', 'warn');
    await resetTracks({ silent: true });
  }
  await connectSocket();
  await resumeAfterReconnect();
  $('roomError').classList.add('hidden');
}

function reannounceAll() {
  return Promise.all(
    outgoing().map((share) =>
      announceShare(share).catch((err) => log(`re-announce failed: ${err.message}`, 'warn')),
    ),
  );
}
async function resumeAfterReconnect() {
  await reannounceAll();
  for (const id of [...state.watching]) {
    if (state.subs.has(id)) continue;
    const ann = state.streams.get(id);
    if (ann) await addStream(ann).catch((err) => log(`resubscribe failed: ${err.message}`, 'warn'));
  }
  reportWatching();
}

const sfxQuiet = quietSounds;
const sfxPlay = playSound;

const {
  P2P,
  p2pShutdown,
  p2pHello,
  p2pRebuild,
  p2pBrokerLost,
  p2pAnnounceShare,
  subscribeP2P,
  p2pCloseAllOutbound,
  enterP2PMode,
} = createDirectTransport({
  state,
  $,
  log,
  randomId,
  setStatus,
  toast,
  updateCaptureAvailability,
  QUALITY,
  escapeHtml,
  showLocalTile,
  showLiveTile,
  showIdleTile,
  ensureTile,
  renderPeople,
  renderGrid,
  dropStream,
  addStream,
  removeTile,
  reportWatching,
  startTileStats,
  receiveSharedAudio,
  reconcileSnapshot,
  t,
  cleanName: cleanDisplayName,
  PEER_ID_RE,
});

const isQuotaFailure = (err) =>
  err?.code === 'do-quota' ||
  /exceeded allowed volume|daily request limit|durable objects free tier/i.test(
    String(err?.message || ''),
  );

const queueRoomUpdate = serialUpdates();
function reconcileSnapshot(snapshot, reason = 'snapshot') {
  return queueRoomUpdate(() => applySnapshot(snapshot, reason));
}
async function applySnapshot(snapshot, reason = 'snapshot') {
  if (P2P.active && reason !== 'p2p') {
    log(`ignored ${reason} snapshot — peer-to-peer roster is authoritative`, 'debug');
    return;
  }
  const rev = Number(snapshot.rev || 0);
  if (rev && state.appliedRev && rev <= state.appliedRev) return;
  state.appliedRev = Math.max(state.appliedRev || 0, rev);
  state.lastSnapshotAt = Date.now();
  const peopleBefore = new Set(state.people.keys());
  state.people = new Map((snapshot.participants || []).map((p) => [p.id, p]));
  for (const id of state.people.keys())
    if (!peopleBefore.has(id) && id !== state.participantId) sfxPlay('room-join');
  for (const id of peopleBefore)
    if (!state.people.has(id) && id !== state.participantId) sfxPlay('room-leave');
  const incoming = new Map((snapshot.streams || []).map((s) => [s.id, s]));
  for (const id of [...state.streams.keys()])
    if (!incoming.has(id) && !isOwnStreamId(id)) await dropStream(id, { silent: true });
  for (const ann of incoming.values()) {
    const previous = state.streams.get(ann.id);
    const sub = state.subs.get(ann.id);
    const watched = state.watching.has(ann.id);
    const mediaChanged = watched && (!sub || !sameTarget(sub.target, ann));
    const announcementChanged =
      !previous ||
      previous.sessionId !== ann.sessionId ||
      previous.videoTrackName !== ann.videoTrackName ||
      previous.audioTrackName !== ann.audioTrackName ||
      previous.profile !== ann.profile ||
      previous.kind !== ann.kind ||
      previous.ownerName !== ann.ownerName;
    if (mediaChanged || announcementChanged || !state.tiles.has(ann.id)) await addStream(ann);
    else state.streams.set(ann.id, ann);
  }
  for (const share of outgoing()) {
    syncShareStreamId(share);
    if (!state.tiles.has(share.streamId)) restoreLocalTile(share);
    // Self-heal: we announced this session successfully, but room state no
    // longer lists our stream (swept or lost). Announce it again instead of
    // staying invisible to watchers until the share is restarted.
    if (
      !state.leaving &&
      share.videoMeta?.sessionId &&
      share.announcedSessionId === share.videoMeta.sessionId &&
      !incoming.has(share.streamId)
    ) {
      log('own stream missing from room state -- re-announcing', 'warn');
      scheduleAnnounce(share);
    }
  }
  renderPeople();
  refreshVisibleNames();
  if (reason !== 'poll') log(`room state synchronized (${reason})`);
}
function handleMessage(msg, sequence = state.socketSeq) {
  return queueRoomUpdate(() =>
    sequence === state.socketSeq && !state.leaving ? applyRoomMessage(msg) : undefined,
  );
}
async function applyRoomMessage(msg) {
  if (msg.type === 'pong') return;
  if (msg.type === 'server-ping') {
    if (msg.budget) applyBudget(msg.budget);
    if (typeof msg.rev === 'number' && msg.rev > (state.appliedRev || 0)) {
      log(
        `room revision drift (have ${state.appliedRev || 0}, server ${msg.rev}) — resyncing`,
        'debug',
      );
      syncSnapshot('rev-drift').catch(() => {});
    }
    return;
  }
  if (msg.type === 'snapshot') {
    if (msg.budget) applyBudget(msg.budget);
    await applySnapshot(msg, 'socket');
    return;
  }
  if (typeof msg.rev === 'number') state.appliedRev = Math.max(state.appliedRev || 0, msg.rev);
  if (msg.type === 'watching-changed') {
    const relevant = (id) => {
      const st = state.streams.get(id);
      return Boolean(st && (st.ownerId === state.participantId || state.watching.has(id)));
    };
    if (msg.participantId !== state.participantId) {
      if ((msg.opened || []).some(relevant)) sfxPlay('viewer-join');
      if ((msg.closed || []).some(relevant)) sfxPlay('viewer-leave');
    }
    const person = state.people.get(msg.participantId);
    if (person) {
      const closed = new Set(msg.closed || []);
      person.watching = [
        ...new Set([
          ...(person.watching || []).filter((id) => !closed.has(id)),
          ...(msg.opened || []),
        ]),
      ];
      renderPeople();
    }
    return;
  }
  if (msg.type === 'participant-joined' || msg.type === 'participant-updated') {
    const isNew = msg.type === 'participant-joined' && !state.people.has(msg.participant.id);
    state.people.set(msg.participant.id, msg.participant);
    if (isNew && msg.participant.id !== state.participantId) sfxPlay('room-join');
    renderPeople();
    refreshVisibleNames();
    return;
  }
  if (msg.type === 'participant-left') {
    const known = state.people.has(msg.participantId);
    state.people.delete(msg.participantId);
    if (known && msg.participantId !== state.participantId) sfxPlay('room-leave');
    for (const id of msg.removedStreams || []) await dropStream(id, { viaOwnerLeaving: true });
    renderPeople();
    refreshVisibleNames();
    return;
  }
  if (msg.type === 'stream-upsert') {
    await addStream(msg.stream);
    return;
  }
  if (msg.type === 'stream-remove') {
    await dropStream(msg.streamId);
  }
}
async function reportIceOutcome(pc) {
  if (
    !pc ||
    pc.connectionState === 'closed' ||
    pc.iceConnectionState === 'closed' ||
    pc.iceConnectionState === 'connected' ||
    pc.iceConnectionState === 'completed'
  )
    return;
  if (pc.iceGatheringState !== 'complete' && pc.connectionState !== 'failed') {
    log('ICE gathering is still in progress; network candidate diagnostics are pending', 'debug');
    // Run the diagnostics once gathering finishes instead of dropping them.
    if (!pc.__ssIceReportPending) {
      pc.__ssIceReportPending = true;
      const retry = () => {
        if (pc.iceGatheringState !== 'complete') return;
        pc.removeEventListener('icegatheringstatechange', retry);
        setTimeout(() => reportIceOutcome(pc), 3000);
      };
      pc.addEventListener('icegatheringstatechange', retry);
    }
    return;
  }
  try {
    const stats = await pc.getStats();
    if (pc.connectionState === 'closed' || pc.iceConnectionState === 'closed') return;
    const local = new Map(),
      remote = new Map(),
      pairs = [];
    stats.forEach((r) => {
      if (r.type === 'local-candidate') local.set(r.id, r);
      else if (r.type === 'remote-candidate') remote.set(r.id, r);
      else if (r.type === 'candidate-pair') pairs.push(r);
    });
    const mine = [...new Set([...local.values()].map((c) => c.candidateType))];
    log(`local candidates gathered: ${mine.join(', ') || 'NONE'}`, 'error');
    if (!mine.includes('srflx') && !mine.includes('relay')) {
      log(
        'No server-reflexive or relay candidate is available in this connection yet. Check gathering and connection state before diagnosing the network.',
        'error',
      );
    }
    if (!pairs.length) {
      log('no candidate pairs were formed at all', 'error');
      return;
    }
    const tally = {};
    for (const p of pairs) tally[p.state] = (tally[p.state] || 0) + 1;
    log(
      `candidate pairs: ${Object.entries(tally)
        .map(([k, v]) => `${v} ${k}`)
        .join(', ')}`,
      'error',
    );
    for (const p of pairs.slice(0, 5)) {
      const l = local.get(p.localCandidateId),
        r = remote.get(p.remoteCandidateId);
      log(
        `  ${l?.candidateType || '?'}/${l?.protocol || '?'} -> ${r?.candidateType || '?'} : ${p.state}` +
          (p.requestsSent ? ` (sent ${p.requestsSent}, received ${p.responsesReceived || 0})` : ''),
        'error',
      );
    }
    if (pairs.every((p) => !p.responsesReceived)) {
      log(
        'every path sent checks and got nothing back — a relay (TURN) is required for this network',
        'error',
      );
    }
    openLog();
  } catch (err) {
    log(`could not read ICE stats: ${err.message}`, 'debug');
  }
}
function watchMediaCalls() {
  if (window.__ssFetchWrapped) return;
  window.__ssFetchWrapped = true;
  const original = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input?.url || '';
    if (!url.includes('/partytracks/')) return original(input, init);
    {
      // PartyTracks captures auth headers when its engine is created; after
      // an identity change those go stale and media calls 401. Always send
      // the current identity, not only for ICE-server generation.
      const headers = new Headers(init?.headers);
      headers.set('x-room', state.roomId);
      headers.set('x-participant-id', state.participantId);
      headers.set('x-participant-token', state.token);
      init = { ...init, headers };
    }
    const label = url.split('/partytracks/')[1]?.split('?')[0] || 'partytracks';
    try {
      const response = await original(input, init);
      if (!response.ok) {
        let detail = '';
        try {
          detail = (await response.clone().text()).slice(0, 200);
        } catch {}
        // Closing tracks of a session the room already swept is expected
        // cleanup noise, not a failure.
        const alreadyGone =
          label.includes('/tracks/close') && [401, 410].includes(response.status);
        log(
          `media call ${label} -> ${response.status} ${detail}`,
          alreadyGone ? 'warn' : 'error',
        );
      } else {
        log(`media call ${label} -> ${response.status}`, 'debug');
        if (url.includes('/generate-ice-servers')) {
          const data = await response
            .clone()
            .json()
            .catch(() => ({}));
          if (data.iceWarning) log(data.iceWarning, 'error');
        }
      }
      return response;
    } catch (err) {
      log(`media call ${label} failed: ${err.message}`, 'error');
      throw err;
    }
  };
}
const connMode = () => (new URLSearchParams(location.search).get('p2p') === '1' ? 'p2p' : 'auto');
function renderConnModeNote() {
  const note = $('connModeNote');
  if (!note) return;
  note.textContent = t(connMode() === 'p2p' ? 'settings.directNote' : 'settings.cloudNote');
}

let flushSessionsRunning = false;
async function flushRetiredSessions() {
  if (flushSessionsRunning || state.demo || state.leaving || !state.participantId || P2P.active)
    return;
  flushSessionsRunning = true;
  try {
    for (const sessionId of [...state.retiredSessions].slice(0, 2)) {
      try {
        await apiCall(`/api/rooms/${state.roomId}/media/release`, {
          method: 'POST',
          body: envelope({ sessionId }),
        });
        state.retiredSessions.delete(sessionId);
      } catch (error) {
        if (error.status !== 409)
          log('Could not release retired media session: ' + error.message, 'debug');
      }
    }
  } finally {
    flushSessionsRunning = false;
  }
}
function releasePublisher() {
  const engine = state.publisher;
  engine.tracksSessionSub?.unsubscribe();
  engine.pcStateSub?.unsubscribe();
  engine.pcSub?.unsubscribe();
  engine.tracksSessionSub = engine.pcStateSub = engine.pcSub = null;
  engine.tracks = engine.mediaPc = null;
  engine.sessionId = '';
  engine.mediaWaitSince = 0;
}
function releaseIdleEngine() {
  if (!outgoing().length) releasePublisher();
  if (P2P.active || state.watching.size || state.subs.size || !state.tracks) return;
  state.tracksSessionSub?.unsubscribe();
  state.pcStateSub?.unsubscribe();
  state.pcSub?.unsubscribe();
  state.tracksSessionSub = null;
  state.pcStateSub = null;
  state.pcSub = null;
  state.tracks = null;
  state.sessionId = '';
  state.mediaPc = null;
  state.mediaWaitSince = 0;
}
function initTracks(role = 'receive') {
  const engine = role === 'publish' ? state.publisher : state;
  if (engine.tracks) return engine.tracks;
  engine.tracks = new PartyTracks({
    prefix: `${state.apiBase}/partytracks`,
    deferSessionCreation: role === 'publish',
    onSessionAllocated: (sessionId, pc) => {
      if (engine.mediaPc === pc) {
        engine.sessionId = sessionId;
        log('publish media session allocated after ICE preparation');
      }
    },
    requestTimeout: 12000,
    onSessionClosed: (sessionId) => {
      state.retiredSessions.add(sessionId);
      flushRetiredSessions().catch(() => {});
    },
    headers: new Headers({
      'x-room': state.roomId,
      'x-participant-id': state.participantId,
      'x-participant-token': state.token,
    }),
  });
  engine.tracksSessionSub = engine.tracks.session$.subscribe({
    next: ({ sessionId }) => {
      if (engine.sessionId && sessionId && engine.sessionId !== sessionId)
        log(
          `${role} media session rebuilt (${engine.sessionId.slice(0, 8)}… -> ${sessionId.slice(0, 8)}…)`,
          'warn',
        );
      if (role === 'publish' && engine.sessionId !== sessionId)
        for (const share of outgoing()) {
          share.videoMeta = null;
          share.audioMeta = null;
          armPublishTimeout(share);
        }
      engine.sessionId = sessionId;
    },
    error: (err) => {
      log(`media session error: ${err?.message || err}`, 'error');
      setStatus('status.mediaUnavailable', 'bad');
      toast(err?.message || t('toast.mediaUnavailable'));
    },
  });
  try {
    engine.pcSub = engine.tracks.peerConnection$?.subscribe?.({
      next: (pc) => {
        if (!pc || pc.__ssProbed) return;
        pc.__ssProbed = true;
        engine.mediaPc = pc;
        engine.mediaWaitSince = 0;
        pc.addEventListener('ss-session-error', (event) =>
          log(role + ' media negotiation failed: ' + event.detail, 'error'),
        );
        const servers = (pc.getConfiguration?.() || {}).iceServers || [];
        if (!servers.length) {
          log(
            'ICE SERVERS: none configured — /partytracks/generate-ice-servers returned nothing usable',
            'error',
          );
        } else {
          const urls = servers.flatMap((x) => [].concat(x.urls || []));
          log(
            `ICE servers: ${urls.length} (${urls.filter((u) => String(u).startsWith('turn')).length} turn, ${urls.filter((u) => String(u).startsWith('stun')).length} stun)`,
          );
          log(`ICE server list: ${urls.slice(0, 4).join(', ')}`, 'debug');
        }

        const seen = new Set();
        pc.addEventListener('icecandidate', (e) => {
          if (e.candidate) {
            seen.add(e.candidate.type || '?');
            return;
          }
          log(`ICE gathering complete: ${[...seen].join(', ') || 'NO CANDIDATES AT ALL'}`);
          if (!seen.has('srflx') && !seen.has('relay')) {
            log(
              'only host candidates — relay discovery failed; connectivity may be limited on strict networks',
              'error',
            );
          }
        });
        pc.addEventListener('icecandidateerror', (e) => {
          log(`ICE error ${e.errorCode} from ${e.url || 'unknown'}: ${e.errorText || ''}`, 'warn');
        });
        pc.addEventListener('iceconnectionstatechange', () => {
          log(`ICE: ${pc.iceConnectionState}`, 'debug');
          if (pc.iceConnectionState === 'checking') setTimeout(() => reportIceOutcome(pc), 10000);
        });
        pc.addEventListener('icegatheringstatechange', () =>
          log(`ICE gathering: ${pc.iceGatheringState}`, 'debug'),
        );
      },
      error: (err) => log('Media diagnostics unavailable: ' + err.message, 'debug'),
    });
  } catch (err) {
    log(`could not attach media diagnostics: ${err.message}`, 'debug');
  }

  engine.pcStateSub = engine.tracks.peerConnectionState$.subscribe({
    next: (s) => {
      log(`${role} media connection: ${s}`, s === 'failed' ? 'error' : 'info');
      if (s === 'connected') {
        state.pcFailures = 0;
        engine.mediaWaitSince = 0;
        setStatus(sharingStatus(), 'ok');
      } else if (s === 'failed' || s === 'disconnected' || s === 'closed') {
        // PartyTracks owns transport recovery; keep its active push/pull subscriptions.
        setStatus('status.reconnectingMedia', 'warn');
      }
    },
    error: (err) => log('Media state unavailable: ' + err.message, 'debug'),
  });
  log(`${role} media engine ready`);
  return engine.tracks;
}
async function resetTracks({ silent = false } = {}) {
  if (P2P.active) return;
  if (state.leaving || state.resettingTracks) return;
  state.resettingTracks = true;
  sfxQuiet(2500);
  try {
    if (!silent) log('rebuilding media engine', 'warn');
    const watched = [...state.watching];
    for (const id of [...state.subs.keys()]) await teardownSubscription(id, { keepTile: true });
    const shares = outgoing();
    for (const share of shares) {
      for (const sub of share.subs) {
        try {
          sub.unsubscribe();
        } catch {}
      }
      share.subs = [];
      share.videoMeta = null;
      share.audioMeta = null;
      try {
        share.encodings$?.complete();
      } catch {}
      share.encodings$ = null;
    }
    try {
      state.tracksSessionSub?.unsubscribe();
    } catch {}
    try {
      state.pcStateSub?.unsubscribe();
    } catch {}
    try {
      state.pcSub?.unsubscribe();
    } catch {}
    state.pcSub = null;
    state.tracksSessionSub = null;
    state.pcStateSub = null;
    state.tracks = null;
    state.sessionId = '';
    releasePublisher();
    if (!shares.length && !watched.length) return;
    if (watched.length) initTracks();
    for (const share of shares) if (isCurrent(share)) await publishShare(share);
    for (const id of watched) {
      const ann = state.streams.get(id);
      if (ann)
        await addStream(ann).catch((err) => log(`resubscribe failed: ${err.message}`, 'warn'));
    }
  } finally {
    state.resettingTracks = false;
  }
}

async function captureShare() {
  if (state.share || state.budgetBlocked || state.leaving) return;
  const qualityId = $('quality').value;
  const q = QUALITY[qualityId] || QUALITY['720p60'];
  const wantAudio = $('withAudio').checked;
  let media;
  try {
    log(`requesting screen at ${q.label}${wantAudio ? ' with audio' : ''}`);
    media = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: wantAudio
        ? {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          }
        : false,
      systemAudio: 'exclude',
      windowAudio: wantAudio ? 'window' : 'exclude',
      surfaceSwitching: 'include',
      selfBrowserSurface: 'exclude',
    });
  } catch (err) {
    if (err?.name === 'NotAllowedError') log('screen picker cancelled');
    else {
      log(`screen capture failed: ${err.message}`, 'error');
      // WebKitGTK reports a missing PipeWire/portal capture device this way.
      if (err?.name === 'OverconstrainedError' || /invalid constraint/i.test(err?.message || ''))
        log(
          `capture source unavailable (${err.name}${err.constraint ? ', ' + err.constraint : ''}): ` +
            'the system screen-capture portal or PipeWire could not be reached',
          'error',
        );
      toast(t('toast.captureFailed'));
    }
    return;
  }
  if (state.leaving || state.budgetBlocked) {
    media.getTracks().forEach((track) => track.stop());
    return;
  }
  const videoTrack = media.getVideoTracks()[0];
  let audioTrack = media.getAudioTracks()[0] || null;
  if (!videoTrack) {
    media.getTracks().forEach((track) => track.stop());
    toast(t('toast.noVideo'));
    return;
  }
  try {
    await videoTrack.applyConstraints({
      width: { ideal: q.width },
      height: { ideal: q.height },
      frameRate: { ideal: q.fps },
    });
  } catch {
    log('The browser chose its own capture quality.', 'warn');
  }
  const settings = videoTrack.getSettings();
  const surface = settings.displaySurface || 'unknown';
  const scopedDesktopAudio =
    typeof window.__simpleShareCapture?.audioScope === 'function' &&
    window.__simpleShareCapture.audioScope(media) === 'application';
  if (surface === 'monitor' && audioTrack && !scopedDesktopAudio) {
    try {
      media.removeTrack(audioTrack);
      audioTrack.stop();
    } catch {}
    audioTrack = null;
    toast(t('toast.systemAudioBlocked'));
    log('blocked monitor/system audio track to prevent audio bleed', 'warn');
  }
  if (wantAudio && !audioTrack)
    toast(surface === 'monitor' ? t('toast.audioPickWindow') : t('toast.audioUnavailable'));
  try {
    videoTrack.contentHint = $('contentHint').value;
  } catch {}
  if (audioTrack) {
    try {
      audioTrack.contentHint = 'music';
    } catch {}
    log(`captured localized audio (${audioTrack.label || `${surface} audio`})`);
  }
  log(
    `captured ${settings.width || '?'}x${settings.height || '?'} @ ${Math.round(settings.frameRate || 0)}fps · ${surface}`,
  );
  videoTrack.addEventListener(
    'ended',
    () => {
      if (state.share?.media !== media) return;
      log(
        'The selected screen capture ended; the game may have replaced its fullscreen window.',
        'warn',
      );
      toast(t('toast.captureEnded'));
      stopShare().catch(() => {});
    },
    { once: true },
  );
  if (state.leaving || state.budgetBlocked) {
    media.getTracks().forEach((track) => track.stop());
    return;
  }
  let audioMixer = null;
  if (wantAudio) {
    try {
      audioMixer = createShareAudioMixer(audioTrack, {
        onExtraEnded: () => {
          updateShareAudioUi();
          toast(t('toast.extraAudioEnded'));
        },
      });
      if (audioTrack) media.removeTrack(audioTrack);
      audioTrack = audioMixer.track;
      media.addTrack(audioTrack);
      audioMixer.resume().catch((error) => log(`Audio mixer: ${error.message}`, 'warn'));
    } catch (error) {
      log(`Additional audio unavailable: ${error.message}`, 'warn');
    }
  }
  const streamId = `${state.participantId}-share`;
  const share = {
    kind: 'screen',
    streamId,
    media,
    subs: [],
    videoMeta: null,
    audioMeta: null,
    profile: qualityId,
    audioMixer,
    encodings$: null,
    publishAttempts: 0,
  };
  state.share = share;
  setSharingUi(true);
  updateShareAudioLevels();
  setStatus('status.publishing', 'warn');
  restoreLocalTile(share);
  await startPublishing(share);
}
// Publication is shared by screen and camera: each has its own stream, but both use one
// publisher media session.
async function startPublishing(share) {
  if (state.demo) {
    setStatus('status.localPreview', 'ok');
    return;
  }
  if (P2P.active) {
    await p2pAnnounceShare(share);
    return;
  }
  await publishShare(share);
}
const cameraAvailable = () =>
  window.isSecureContext && typeof navigator.mediaDevices?.getUserMedia === 'function';
function cameraUsable() {
  return cameraAvailable() && (state.demo || P2P.active || state.cameraSupported);
}
function cameraConstraints(deviceId) {
  return {
    audio: false,
    video: {
      ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
      width: { ideal: CAMERA.width },
      height: { ideal: CAMERA.height },
      frameRate: { ideal: CAMERA.fps, max: CAMERA.fps },
    },
  };
}
async function captureCamera() {
  if (state.camera || state.budgetBlocked || state.leaving) return;
  const deviceId = $('cameraSource').value;
  let media;
  try {
    log('requesting camera');
    try {
      media = await navigator.mediaDevices.getUserMedia(cameraConstraints(deviceId));
    } catch (error) {
      // A remembered camera can be unplugged; fall back to the default device once.
      if (!deviceId || !['OverconstrainedError', 'NotFoundError'].includes(error?.name))
        throw error;
      log('saved camera is unavailable — using the default camera', 'warn');
      media = await navigator.mediaDevices.getUserMedia(cameraConstraints(''));
    }
  } catch (err) {
    if (err?.name === 'NotAllowedError' || err?.name === 'SecurityError') {
      log('camera permission was not granted');
      toast(t('toast.cameraDenied'));
    } else if (err?.name === 'NotFoundError' || err?.name === 'OverconstrainedError') {
      toast(t('toast.cameraMissing'));
    } else if (err?.name === 'NotReadableError' || err?.name === 'AbortError') {
      toast(t('toast.cameraBusy'));
    } else {
      log(`camera failed: ${err?.message || err}`, 'error');
      toast(t('toast.cameraFailed'));
    }
    return;
  }
  // Cameras never carry a microphone in SimpleShare.
  for (const track of media.getAudioTracks()) {
    media.removeTrack(track);
    track.stop();
  }
  const videoTrack = media.getVideoTracks()[0];
  if (!videoTrack || state.leaving || state.budgetBlocked || state.camera) {
    media.getTracks().forEach((track) => track.stop());
    return;
  }
  try {
    videoTrack.contentHint = 'motion';
  } catch {}
  const settings = videoTrack.getSettings();
  log(
    `camera ${settings.width || '?'}x${settings.height || '?'} @ ${Math.round(settings.frameRate || 0)}fps`,
  );
  refreshCameraList().catch(() => {});
  const camera = {
    kind: 'camera',
    streamId: `${state.participantId}-camera`,
    media,
    subs: [],
    videoMeta: null,
    audioMeta: null,
    profile: CAMERA.profile,
    audioMixer: null,
    encodings$: null,
    publishAttempts: 0,
  };
  videoTrack.addEventListener(
    'ended',
    () => {
      if (state.camera !== camera) return;
      log('the camera stopped delivering video', 'warn');
      toast(t('toast.cameraEnded'));
      stopCamera().catch(() => {});
    },
    { once: true },
  );
  state.camera = camera;
  setCameraUi(true);
  setStatus('status.publishing', 'warn');
  restoreLocalTile(camera);
  await startPublishing(camera);
}
let cameraPending = false;
async function toggleCamera() {
  if (cameraPending) return;
  if (state.camera) {
    await stopCamera();
    return;
  }
  if ($('cameraBtn').disabled) return;
  cameraPending = true;
  updateCaptureAvailability();
  try {
    await captureCamera();
    renderPeople();
  } catch (error) {
    log(error.message, 'error');
    toast(t('toast.cameraFailed'));
    await stopCamera();
  } finally {
    cameraPending = false;
    updateCaptureAvailability();
  }
}
function setCameraUi(on) {
  const button = $('cameraBtn');
  button.setAttribute('aria-pressed', String(on));
  button.classList.toggle('on', on);
  button.innerHTML =
    `<i class="ph ph-${on ? 'video-camera-slash' : 'video-camera'}" aria-hidden="true"></i>` +
    '<span class="dock-toggle-label"></span>';
  button.querySelector('.dock-toggle-label').textContent = t(on ? 'dock.cameraOn' : 'dock.camera');
  button.title = t(on ? 'dock.cameraStop' : 'dock.cameraStart');
  button.setAttribute('aria-label', button.title);
  $('connMode').disabled = Boolean(outgoing().length) || state.demo;
  renderSelfStatus();
}
async function refreshCameraList() {
  const select = $('cameraSource');
  if (!navigator.mediaDevices?.enumerateDevices) return;
  const devices = (await navigator.mediaDevices.enumerateDevices()).filter(
    (device) => device.kind === 'videoinput' && device.deviceId,
  );
  const saved = storage.get('simpleshare-camera') || '';
  const current = select.value || saved;
  const options = [new Option(t('settings.cameraDefault'), '')];
  devices.forEach((device, index) =>
    options.push(
      new Option(
        String(device.label || t('settings.cameraNumber', { n: index + 1 })).slice(0, 80),
        device.deviceId,
      ),
    ),
  );
  select.replaceChildren(...options);
  select.value = devices.some((device) => device.deviceId === current) ? current : '';
}
let extraAudioPending = false;
function updateShareAudioUi() {
  const supported =
    window.isSecureContext &&
    (typeof window.__simpleShareCapture?.getExtraAudio === 'function' ||
      typeof navigator.mediaDevices?.getDisplayMedia === 'function');
  const mixer = state.share?.audioMixer;
  $('addExtraAudioBtn').disabled = !supported || !mixer || extraAudioPending || state.leaving;
  $('addExtraAudioBtn').textContent = extraAudioPending
    ? t('audio.choosing')
    : mixer?.extraTrack
      ? t('audio.change')
      : t('audio.add');
  $('removeExtraAudioBtn').hidden = !mixer?.extraTrack;
  $('removeExtraAudioBtn').disabled = extraAudioPending;
  $('shareAudioLevels').hidden = !mixer;
  $('extraAudioStatus').textContent = !supported
    ? t('audio.listenOnly')
    : mixer?.extraTrack
      ? t('audio.added', {
          label: /MediaStreamAudioDestination|WebAudio/i.test(mixer.extraTrack.label || '')
            ? t('audio.tabOrApp')
            : mixer.extraTrack.label || t('audio.tabOrApp'),
        })
      : mixer
        ? t('audio.chooseAnother')
        : t('audio.startFirst');
  updateShareAudioToggle();
}
// The source checkbox inside the Audio panel is a saved capture preference before sharing
// and a live mute while sharing. The dock button only opens the panel.
// Kept in memory as well so the switch works when browser storage is unavailable.
let shareAudioPreference = storage.get('simpleshare-share-audio') !== 'off';
function updateShareAudioToggle() {
  const input = $('withAudio');
  const toggle = $('shareAudioToggle');
  const share = state.share;
  const mixer = share?.audioMixer;
  if (share) {
    input.checked = Boolean(mixer) && !mixer.muted;
    input.disabled = !mixer;
  } else {
    input.checked = shareAudioPreference;
    input.disabled = false;
  }
  const title = !share
    ? t(input.checked ? 'dock.audioIncluded' : 'dock.audioExcluded')
    : !mixer
      ? t('dock.audioUnavailable')
      : t(input.checked ? 'dock.audioLive' : 'dock.audioMuted');
  $('sourceAudioHint').textContent = title;
  input.setAttribute('aria-label', t('audio.includeSource'));
  toggle.title = t('settings.audioSources');
  toggle.setAttribute('aria-label', t('settings.audioSources'));
  toggle.classList.toggle('on', Boolean(mixer?.extraTrack));
}
function changeShareAudio() {
  const input = $('withAudio');
  const mixer = state.share?.audioMixer;
  if (state.share) {
    if (!mixer) return updateShareAudioToggle();
    mixer.setMuted(!input.checked);
    log(input.checked ? 'shared screen audio unmuted' : 'shared screen audio muted');
    toast(t(input.checked ? 'toast.shareAudioOn' : 'toast.shareAudioOff'));
  } else {
    shareAudioPreference = input.checked;
    storage.set('simpleshare-share-audio', input.checked ? 'on' : 'off');
  }
  updateShareAudioToggle();
}
function updateShareAudioLevels() {
  const primary = Number($('primaryMixSlider').value);
  const extra = Number($('extraMixSlider').value);
  $('primaryMixValue').textContent = `${primary}%`;
  $('extraMixValue').textContent = `${extra}%`;
  state.share?.audioMixer?.setLevels(primary / 100, extra / 100);
}
async function addExtraAudio() {
  const share = state.share;
  if (!share?.audioMixer || extraAudioPending || state.leaving) return;
  extraAudioPending = true;
  updateShareAudioUi();
  let capture;
  try {
    share.audioMixer.resume().catch(() => {});
    capture = await (window.__simpleShareCapture?.getExtraAudio?.() ||
      navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 360 },
          frameRate: { ideal: 5, max: 10 },
        },
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
        systemAudio: 'exclude',
        windowAudio: 'window',
        selfBrowserSurface: 'exclude',
        surfaceSwitching: 'exclude',
      }));
    if (state.share !== share || state.leaving) {
      capture.getTracks().forEach((track) => track.stop());
      return;
    }
    if (capture.getVideoTracks()[0]?.getSettings().displaySurface === 'monitor')
      throw Object.assign(new Error(t('audio.noWholeScreen')), {
        localized: true,
      });
    share.audioMixer.setExtra(capture);
    updateShareAudioLevels();
    log('Additional tab/app audio mixed into the existing shared audio track');
  } catch (error) {
    capture?.getTracks().forEach((track) => track.stop());
    if (error.name === 'NotAllowedError' || error.name === 'AbortError')
      log('additional audio picker cancelled; sharing continues');
    else {
      log(`Additional audio: ${error.message}`, 'warn');
      toast(error.localized ? error.message : t('audio.noLiveAudio'));
    }
  } finally {
    extraAudioPending = false;
    updateShareAudioUi();
  }
}
function scheduleAnnounce(share, delay = 150) {
  clearTimeout(share.announceTimer);
  share.announceTimer = setTimeout(async () => {
    try {
      await announceShare(share);
      share.announceFailures = 0;
    } catch (error) {
      if (!isCurrent(share) || state.leaving) return;
      share.announceFailures = (share.announceFailures || 0) + 1;
      log('Room announcement failed; retrying: ' + error.message, 'warn');
      scheduleAnnounce(share, Math.min(500 * 2 ** Math.min(share.announceFailures - 1, 4), 8000));
    }
  }, delay);
}
function announceShare(share) {
  share.announceQueue ||= serialUpdates();
  return share.announceQueue(() => sendShareAnnouncement(share));
}
async function sendShareAnnouncement(share) {
  if (!isCurrent(share) || !share.videoMeta?.trackName || !share.videoMeta?.sessionId) return;
  const currentAudio =
    share.audioMeta?.sessionId === share.videoMeta.sessionId ? share.audioMeta : null;
  const stream = {
    // Never announce under a capture-time identity; derive from the current
    // participant id so a swept-and-rejoined share heals instead of looping
    // on "Invalid stream." forever.
    id: syncShareStreamId(share),
    kind: share.kind === 'camera' ? 'camera' : 'screen',
    sessionId: share.videoMeta.sessionId,
    videoTrackName: share.videoMeta.trackName,
    audioTrackName: currentAudio?.trackName || null,
    profile: share.profile,
    audio: Boolean(currentAudio),
  };
  await apiCall(`/api/rooms/${state.roomId}/stream/upsert`, {
    method: 'POST',
    body: envelope({ stream }),
  });
  share.announcedSessionId = stream.sessionId;
  if (!isCurrent(share) || state.leaving) return;
  flushRetiredSessions().catch(() => {});
  log(
    `announced ${stream.kind} to room (session ${stream.sessionId.slice(0, 8)}…)${stream.audio ? ' + audio' : ''}`,
  );
  setStatus('status.sharing', 'ok');
}
function armPublishTimeout(share) {
  clearTimeout(share.publishTimer);
  share.publishStartedAt ||= Date.now();
  const remaining = Math.max(1, 60000 - (Date.now() - share.publishStartedAt));
  share.publishTimer = setTimeout(() => {
    if (!isCurrent(share) || share.videoMeta) return;
    log(
      `${share.kind === 'camera' ? 'Camera' : 'Screen'} publication did not recover within 60s; stopping capture without resetting watched streams`,
      'error',
    );
    toast(t(share.kind === 'camera' ? 'toast.cameraTimeout' : 'toast.publishTimeout'));
    stopOutgoing(share).catch((error) => log(error.message, 'warn'));
  }, remaining);
}
function encodingFor(share) {
  if (share.kind === 'camera') return CAMERA;
  return QUALITY[share.profile] || QUALITY['720p60'];
}
async function publishShare(share) {
  const tracks = initTracks('publish');
  const q = encodingFor(share);
  const videoTrack = share.media.getVideoTracks()[0];
  const audioTrack = share.media.getAudioTracks()[0] || null;
  if (!videoTrack || videoTrack.readyState === 'ended') {
    log(
      `cannot publish: the ${share.kind === 'camera' ? 'camera' : 'screen capture'} has ended`,
      'error',
    );
    await stopOutgoing(share);
    return;
  }
  clearTimeout(share.publishTimer);
  share.publishAttempts = (share.publishAttempts || 0) + 1;
  const attempt = share.publishAttempts;
  const encodings$ = new BehaviorSubject([{ maxBitrate: q.bitrate, maxFramerate: q.fps }]);
  share.encodings$ = encodings$;
  const videoSource$ = new ReplaySubject(1);
  log(
    `publishing ${share.kind === 'camera' ? 'camera' : 'video'} at up to ${(q.bitrate / 1e6).toFixed(1)} Mbps`,
  );
  share.subs.push(
    tracks.push(videoSource$, { sendEncodings$: encodings$ }).subscribe({
      next: (meta) => {
        if (
          !isCurrent(share) ||
          share.publishAttempts !== attempt ||
          meta.sessionId !== state.publisher.sessionId
        )
          return;
        share.videoMeta = meta;
        share.publishStartedAt = 0;
        clearTimeout(share.publishTimer);
        log(`video published (${meta.trackName})`);
        scheduleAnnounce(share);
      },
      error: (err) => {
        if (!isCurrent(share)) return;
        stopOutgoing(share).catch(() => {});
        log(`video publish failed: ${err?.message || err}`, 'error');
        toast(
          t('toast.publishFailed', {
            reason: String(err?.message || err).slice(0, 160),
          }),
        );
      },
    }),
  );
  if (audioTrack && audioTrack.readyState !== 'ended') {
    const audioSource$ = new ReplaySubject(1);
    share.subs.push(
      tracks.push(audioSource$).subscribe({
        next: (meta) => {
          if (
            !isCurrent(share) ||
            share.publishAttempts !== attempt ||
            meta.sessionId !== state.publisher.sessionId
          )
            return;
          share.audioMeta = meta;
          log(`audio published (${meta.trackName})`);
          scheduleAnnounce(share);
        },
        error: (err) => {
          log(`audio publish failed: ${err?.message || err}`, 'warn');
          toast(t('toast.audioPublishFailed'));
        },
      }),
    );
    audioSource$.next(audioTrack);
  }
  videoSource$.next(videoTrack);
  armPublishTimeout(share);
}

function renderSelfStatus() {
  const key =
    state.share && state.camera
      ? 'self.sharingBoth'
      : state.share
        ? 'self.sharing'
        : state.camera
          ? 'self.camera'
          : 'self.inRoom';
  $('selfStatus').textContent = t(key);
}
function setSharingUi(sharing) {
  renderSelfStatus();
  $('sharingHelp').textContent = t(sharing ? 'settings.helpSharing' : 'settings.helpIdle');
  $('connMode').disabled = Boolean(outgoing().length) || state.demo;
  $('shareBtn').classList.toggle('hidden', sharing);
  $('stopBtn').classList.toggle('hidden', !sharing);
  $('quality').disabled = sharing;
  $('contentHint').disabled = sharing;
  updateShareAudioUi();
}
function stopShare() {
  return stopOutgoing(state.share);
}
function stopCamera() {
  return stopOutgoing(state.camera);
}
function stopAllOutgoing() {
  return Promise.all([stopShare(), stopCamera()]);
}
async function stopOutgoing(share) {
  if (!share || !isCurrent(share)) return;
  const camera = share.kind === 'camera';
  state[slotOf(share)] = null;
  share.audioMixer?.dispose();
  clearTimeout(share.announceTimer);
  share.announceTimer = null;
  clearTimeout(share.publishTimer);
  for (const sub of share.subs) {
    try {
      sub.unsubscribe();
    } catch {}
  }
  try {
    share.encodings$?.complete();
  } catch {}
  share.media.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {}
  });
  removeTile(share.streamId);
  if (camera) setCameraUi(false);
  else setSharingUi(false);
  if (!state.leaving) setStatus(sharingStatus(), 'ok');
  if (P2P.active) {
    p2pCloseAllOutbound(share.kind === 'camera' ? 'camera' : 'screen');
    await p2pHello().catch(() => {});
    p2pRebuild();
  } else if (!state.demo && !state.leaving)
    try {
      await apiCall(`/api/rooms/${state.roomId}/stream/remove`, {
        method: 'POST',
        body: envelope({ streamId: share.streamId }),
      });
    } catch (err) {
      log(`stop announce failed: ${err.message}`, 'warn');
    }
  flushRetiredSessions().catch(() => {});
  releaseIdleEngine();
  updateCaptureAvailability();
  renderPeople();
  log(camera ? 'camera stopped' : 'stopped sharing');
}

const sameTarget = (a, b) =>
  a &&
  b &&
  a.sessionId === b.sessionId &&
  a.videoTrackName === b.videoTrackName &&
  a.audioTrackName === b.audioTrackName;
async function addStream(ann) {
  state.streamUpdates.set(ann.id, ann);
  if (state.joining.has(ann.id)) return;
  state.joining.add(ann.id);
  try {
    while (state.streamUpdates.has(ann.id)) {
      const latest = state.streamUpdates.get(ann.id);
      state.streamUpdates.delete(ann.id);
      await addStreamInner(latest);
    }
  } finally {
    state.joining.delete(ann.id);
  }
}
async function addStreamInner(ann) {
  const isNewStream = !state.streams.has(ann.id);
  state.streams.set(ann.id, ann);
  if (isNewStream && ann.ownerId !== state.participantId) sfxPlay('stream-start');
  if (ann.ownerId === state.participantId || isOwnStreamId(ann.id)) {
    const own = outgoing().find((share) => share.streamId === ann.id);
    if (own && !state.tiles.has(ann.id)) restoreLocalTile(own);
    renderPeople();
    return;
  }
  const ready = ann.p2p ? true : Boolean(ann.sessionId && ann.videoTrackName);
  // If this announcement is the same person/kind as a stream we were
  // watching that vanished through a reconnect, resume watching it
  // automatically instead of popping a fresh idle tile that needs a click.
  let resumeFocus = false;
  if (!state.watching.has(ann.id)) {
    const key = `${streamKind(ann)}:${ann.ownerName || ''}`;
    const pending = state.pendingRewatch.get(key);
    if (pending && pending.previousId !== ann.id && pending.expiresAt > Date.now()) {
      state.pendingRewatch.delete(key);
      resumeFocus = pending.wasFocused;
      state.watching.add(ann.id);
      reportWatching();
      log(`resuming ${ann.ownerName}'s ${streamKind(ann)} after their reconnect`, 'warn');
    } else if (pending) state.pendingRewatch.delete(key);
  }
  const existing = state.subs.get(ann.id);
  if (!state.watching.has(ann.id)) {
    if (existing) await teardownSubscription(ann.id, { keepTile: true });
    showIdleTile(ann, ready);
    renderPeople();
    return;
  }
  if (existing) {
    if (sameTarget(existing.target, ann)) {
      renderPeople();
      return;
    }
    if (
      !ann.p2p &&
      !P2P.active &&
      existing.target?.sessionId === ann.sessionId &&
      existing.target?.videoTrackName === ann.videoTrackName
    ) {
      updateSubscriptionAudio(ann, existing, state.tiles.get(ann.id));
      renderPeople();
      return;
    }
    if (!ann.p2p && !P2P.active && ready) {
      log(
        ann.ownerName + ' media changed — preparing replacement while keeping the current picture',
        'warn',
      );
      await replaceSubscription(ann);
      renderPeople();
      return;
    }
    await teardownSubscription(ann.id, { keepTile: true });
  }
  if (!ready) {
    showIdleTile(ann, false);
    if (resumeFocus) setFocus(ann.id);
    renderPeople();
    return;
  }
  await subscribe(ann);
  if (resumeFocus) setFocus(ann.id);
  renderPeople();
}
function disposeSubscription(entry) {
  if (!entry || entry.disposed) return;
  entry.disposed = true;
  clearTimeout(entry.stall);
  entry.cancelPrepare?.();
  try {
    entry.audioSub?.unsubscribe();
  } catch {}
  for (const sub of entry.subs || []) {
    try {
      sub.unsubscribe();
    } catch {}
  }
  disposeSubscription(entry.previous);
  entry.previous = null;
}
async function replaceSubscription(ann) {
  if (ann.p2p || P2P.active) {
    await teardownSubscription(ann.id, { keepTile: true });
    await subscribe(ann);
    return;
  }
  const current = state.subs.get(ann.id);
  const previous = current?.previous || current;
  if (current?.previous) {
    current.previous = null;
    disposeSubscription(current);
  }
  await subscribe(ann, { previous });
}
function updateSubscriptionAudio(ann, entry, tile) {
  if (!tile || entry.disposed) return;
  entry.target.audioTrackName = ann.audioTrackName;
  const epoch = (entry.audioEpoch = (entry.audioEpoch || 0) + 1);
  entry.audioSub?.unsubscribe();
  entry.audioSub = null;
  if (!ann.audioTrackName) {
    entry.audioMedia = null;
    if (entry.committed) {
      tile.audio.srcObject = null;
      tile.audioBtn.classList.add('hidden');
    }
    return;
  }
  const tracks = initTracks();
  entry.audioSub = tracks
    .pull(
      of({
        trackName: ann.audioTrackName,
        sessionId: ann.sessionId,
        location: 'remote',
      }),
    )
    .subscribe({
      next: (track) => {
        if (entry.disposed || entry.audioEpoch !== epoch) return;
        if (entry.audioMedia?.getAudioTracks()[0] === track) return;
        entry.audioMedia = new MediaStream([track]);
        if (entry.committed) receiveSharedAudio(tile, entry.audioMedia);
        log('receiving shared audio from ' + streamName(ann));
      },
      error: (err) => {
        if (entry.disposed || entry.audioEpoch !== epoch) return;
        log('audio pull failed for ' + streamName(ann) + ': ' + (err?.message || err), 'warn');
        if (entry.committed) {
          tile.audioBtn.classList.remove('hidden');
          tile.audioBtn.innerHTML = icon('warning-circle');
        }
      },
    });
}
function armReceiveTimeout(ann, entry, tile) {
  clearTimeout(entry.stall);
  entry.stall = setTimeout(() => {
    if (entry.disposed || (entry.committed && entry.videoMedia.getVideoTracks().length)) return;
    entry.needsRetry = true;
    log('no decoded video from ' + ann.ownerName + ' after 15s', 'error');
    tile.note.textContent = t('tile.noVideoYet');
    tile.note.classList.remove('hidden');
  }, 15000);
}
// A track can be attached before any media flows. When the picture is still
// empty, report which stage stopped: transport, packets, decoding or display.
function probeIncomingVideo(ann, tile, entry) {
  clearTimeout(entry.videoProbe);
  entry.videoProbe = setTimeout(async () => {
    if (entry.disposed || state.subs.get(ann.id) !== entry) return;
    if (tile.video.videoWidth > 0 && tile.video.readyState >= 2) return;
    const pc = state.mediaPc;
    if (!pc) return;
    let inbound = null,
      codec = '';
    try {
      const stats = await pc.getStats();
      const codecs = new Map();
      stats.forEach((r) => {
        if (r.type === 'codec') codecs.set(r.id, r.mimeType);
        if (r.type === 'inbound-rtp' && r.kind === 'video') {
          if (!inbound || (r.bytesReceived || 0) > (inbound.bytesReceived || 0)) inbound = r;
        }
      });
      codec = inbound?.mimeType || codecs.get(inbound?.codecId) || '';
    } catch (err) {
      log(`video probe: could not read stats: ${err.message}`, 'debug');
    }
    const received = inbound?.framesReceived ?? inbound?.packetsReceived ?? 0;
    const decoded = inbound?.framesDecoded ?? 0;
    log(
      `video probe for ${ann.ownerName}: connection=${pc.connectionState}/${pc.iceConnectionState}, ` +
        `codec=${codec || '?'}, received=${received}, decoded=${decoded}, ` +
        `bytes=${inbound?.bytesReceived ?? 0}, element=${tile.video.videoWidth}x${tile.video.videoHeight} ` +
        `ready=${tile.video.readyState}`,
      'warn',
    );
    let verdict;
    if (pc.connectionState !== 'connected')
      verdict = 'the media connection never finished connecting (ICE/DTLS); no video can arrive';
    else if (!received) verdict = 'connected, but no video packets are arriving';
    else if (!decoded) verdict = `video packets arrive but this device is not decoding ${codec || 'them'}`;
    else verdict = 'video is decoded but the page shows no picture (display/renderer issue)';
    log(`video probe verdict: ${verdict}`, 'error');
    const linux = describeLinuxRtc(pc);
    if (linux) log(linux, 'warn');
    if (pc.connectionState !== 'connected') reportIceOutcome(pc);
  }, 10000);
}
async function subscribe(ann, { previous = null } = {}) {
  if (ann.p2p || P2P.active) return subscribeP2P(ann);
  log(`watching ${ann.ownerName}`);
  const tracks = initTracks();
  const videoMedia = new MediaStream();
  const prior = state.subAttempts.get(ann.id) || 0;
  const entry = {
    videoMedia,
    previous,
    committed: !previous,
    disposed: false,
    audioMedia: null,
    subs: [],
    stall: null,
    target: {
      sessionId: ann.sessionId,
      videoTrackName: ann.videoTrackName,
      audioTrackName: ann.audioTrackName,
    },
    strikes: 0,
    subscribedAt: Date.now(),
    attempt: prior + 1,
  };
  state.subs.set(ann.id, entry);
  state.subAttempts.set(ann.id, entry.attempt);
  const tile = previous ? state.tiles.get(ann.id) : showLiveTile(ann, videoMedia);
  tile.note.textContent = t(previous ? 'tile.reconnecting' : 'tile.connecting');
  tile.note.classList.remove('hidden');
  armReceiveTimeout(ann, entry, tile);
  entry.subs.push(
    tracks
      .pull(
        of({
          trackName: ann.videoTrackName,
          sessionId: ann.sessionId,
          location: 'remote',
        }),
      )
      .subscribe({
        next: (track) => {
          if (entry.disposed) return;
          if (
            entry.videoMedia.getVideoTracks()[0] === track &&
            (entry.committed || entry.cancelPrepare)
          )
            return;
          const incoming = new MediaStream([track]);
          entry.videoMedia = incoming;
          entry.committed = false;
          entry.preparingAt = Date.now();
          armReceiveTimeout(ann, entry, tile);
          const commit = () => {
            if (entry.disposed || entry.videoMedia !== incoming || state.subs.get(ann.id) !== entry)
              return;
            clearTimeout(entry.stall);
            entry.cancelPrepare?.();
            entry.cancelPrepare = null;
            entry.committed = true;
            entry.preparingAt = 0;
            entry.needsRetry = false;
            tile.video.srcObject = incoming;
            tile.video.play().catch(() => {});
            clearInterval(tile.statsTimer);
            startTileStats(tile, ann);
            if (entry.audioMedia) receiveSharedAudio(tile, entry.audioMedia);
            else if (entry.previous) tile.audio.srcObject = null;
            tile.note.classList.add('hidden');
            tile.lastFrameAt = Date.now();
            state.subAttempts.delete(ann.id);
            disposeSubscription(entry.previous);
            entry.previous = null;
            log('receiving video from ' + ann.ownerName);
            probeIncomingVideo(ann, tile, entry);
          };
          if (entry.previous || (tile.video.srcObject && tile.video.readyState >= 2)) {
            entry.cancelPrepare?.();
            const probe = document.createElement('video');
            probe.muted = true;
            probe.playsInline = true;
            probe.addEventListener('loadeddata', commit, { once: true });
            probe.srcObject = incoming;
            entry.cancelPrepare = () => {
              probe.removeEventListener('loadeddata', commit);
              probe.pause();
              probe.srcObject = null;
            };
            probe.play().catch(() => {});
          } else commit();
        },
        error: (err) => {
          if (entry.disposed) return;
          entry.needsRetry = true;
          clearTimeout(entry.stall);
          log(`video pull failed for ${ann.ownerName}: ${err?.message || err}`, 'error');
          tile.note.textContent = t('tile.videoFailed');
          tile.note.classList.remove('hidden');
        },
      }),
  );
  updateSubscriptionAudio(ann, entry, tile);
}
async function watchStream(streamId) {
  const ann = state.streams.get(streamId);
  if (!ann || state.watching.has(streamId) || state.budgetBlocked) return;
  const kind = streamKind(ann);
  const watchingKind = [...state.watching].filter(
    (id) => streamKind(state.streams.get(id)) === kind,
  ).length;
  if (watchingKind >= MAX_WATCHED[kind]) {
    toast(t(kind === 'camera' ? 'toast.watchLimitCamera' : 'toast.watchLimit'));
    return;
  }
  state.watching.add(streamId);
  reportWatching();
  try {
    await addStream(ann);
  } catch (error) {
    state.watching.delete(streamId);
    reportWatching();
    showIdleTile(ann, true);
    throw error;
  }
}
async function unwatchStream(streamId) {
  if (!state.watching.has(streamId)) return;
  const ann = state.streams.get(streamId);
  state.watching.delete(streamId);
  state.subAttempts.delete(streamId);
  reportWatching();
  await teardownSubscription(streamId, { keepTile: true });
  if (ann) showIdleTile(ann, Boolean(ann.sessionId && ann.videoTrackName));
  log(`stopped watching ${ann?.ownerName || streamId}`);
}
async function teardownSubscription(streamId, { keepTile = false } = {}) {
  const entry = state.subs.get(streamId);
  if (entry) {
    disposeSubscription(entry);
    state.subs.delete(streamId);
  }
  const tile = state.tiles.get(streamId);
  if (tile) {
    try {
      tile.video.srcObject = null;
      tile.audio.srcObject = null;
    } catch {}
    if (!keepTile) removeTile(streamId);
  }
  releaseIdleEngine();
}
async function dropStream(streamId, { silent = false, viaOwnerLeaving = false } = {}) {
  const ann = state.streams.get(streamId);
  const own = outgoing().find((share) => share.streamId === streamId);
  if (own) {
    state.streams.delete(streamId);
    if (!state.tiles.has(streamId)) restoreLocalTile(own);
    if (!P2P.active && !state.leaving)
      announceShare(own).catch((error) => log(error.message, 'warn'));
    return;
  }
  const wasWatching = state.watching.has(streamId);
  const wasFocused = state.focusedId === streamId;
  state.streams.delete(streamId);
  state.streamUpdates.delete(streamId);
  state.subAttempts.delete(streamId);
  if (ann && !viaOwnerLeaving && ann.ownerId !== state.participantId) sfxPlay('stream-stop');
  if (state.watching.delete(streamId)) reportWatching();
  await teardownSubscription(streamId);
  removeTile(streamId);
  if (!silent && ann && ann.ownerId !== state.participantId)
    log(`${ann.ownerName} stopped ${streamKind(ann) === 'camera' ? 'their camera' : 'sharing'}`);
  renderPeople();
  // A stream lost because its owner was swept/left (or vanished from a
  // snapshot) is usually the same share about to re-announce under a new
  // identity. Remember the watch intent briefly so the replacement resumes
  // on its own. An explicit stop (stream-remove) does not set this, so a
  // deliberate restart still waits for a Watch click.
  if (ann && wasWatching && (viaOwnerLeaving || silent) && ann.ownerId !== state.participantId) {
    state.pendingRewatch.set(`${streamKind(ann)}:${ann.ownerName || ''}`, {
      previousId: streamId,
      wasFocused,
      expiresAt: Date.now() + 180000,
    });
    const replacement = [...state.streams.values()].find(
      (s) =>
        s.id !== streamId &&
        streamKind(s) === streamKind(ann) &&
        s.ownerName === ann.ownerName &&
        s.ownerId !== state.participantId,
    );
    if (replacement)
      addStream(replacement).catch((err) => log(`auto-resume failed: ${err.message}`, 'warn'));
  }
}

function restoreLocalTile(share = state.share) {
  if (!share) return;
  showLocalTile(
    {
      id: share.streamId,
      kind: share.kind === 'camera' ? 'camera' : 'screen',
      ownerId: state.participantId,
      ownerName: tileLabel({
        id: share.streamId,
        kind: share.kind,
        ownerId: state.participantId,
      }),
      profile: share.profile,
      audio: share.media.getAudioTracks().length > 0,
    },
    share.media,
  );
}
function closeTileVolume(entry) {
  entry.volumeWrap.classList.add('hidden');
  entry.audioBtn.setAttribute('aria-expanded', 'false');
}
function revealTileControls(entry) {
  clearTimeout(entry.controlsTimer);
  entry.card.classList.add('controls-visible');
  entry.controlsTimer = setTimeout(() => {
    if (
      !entry.card.querySelector(':focus-visible') &&
      entry.volumeWrap.classList.contains('hidden')
    )
      entry.card.classList.remove('controls-visible');
  }, 2200);
}
// Tile chrome is built from DOM nodes; translated labels are applied by relabelTile so a
// language change can update existing tiles without recreating their media elements.
function ensureTile(ann, isLocal = false) {
  let entry = state.tiles.get(ann.id);
  if (entry) {
    entry.kind = streamKind(ann);
    entry.card.classList.toggle('camera', entry.kind === 'camera');
    return entry;
  }
  const card = document.createElement('div');
  card.tabIndex = 0;
  card.className = `tile${isLocal ? ' local' : ''}${streamKind(ann) === 'camera' ? ' camera' : ''}`;
  const volumeId = 'volume-' + randomId(6);
  card.innerHTML = `<video autoplay playsinline muted></video><audio autoplay></audio><div class="tile-idle hidden"><div class="idle-avatar"></div><div class="idle-name"></div><div class="idle-sub"></div><button class="primary idle-watch"></button></div><div class="tile-note hidden"></div><div class="tile-bar"><span class="tile-name"></span><span class="tile-actions"><span class="tile-meta"></span><div id="${volumeId}" class="tile-volume hidden" role="group"><label><span class="tile-volume-label"></span> <output class="tile-volume-value">80%</output><input class="tile-volume-range" type="range" min="0" max="100" value="80"></label><button class="tile-action-btn tile-mute">${icon('speaker-high')}</button></div><button class="tile-action-btn tile-audio hidden" aria-expanded="false" aria-controls="${volumeId}">${icon('speaker-high')}</button><button class="tile-action-btn tile-focus" aria-pressed="false">${icon('arrows-out-simple')}</button><button class="tile-action-btn tile-fullscreen">${icon('corners-out')}</button><button class="tile-action-btn tile-stop hidden"></button></span></div>`;
  entry = {
    card,
    video: card.querySelector('video'),
    audio: card.querySelector('audio'),
    audioBtn: card.querySelector('.tile-audio'),
    volumeWrap: card.querySelector('.tile-volume'),
    volumeRange: card.querySelector('.tile-volume-range'),
    muteBtn: card.querySelector('.tile-mute'),
    volumeValue: card.querySelector('.tile-volume-value'),
    note: card.querySelector('.tile-note'),
    idle: card.querySelector('.tile-idle'),
    audioPreferenceKey: state.roomId + ':' + (ann.ownerId || ann.id),
    audioEpoch: 0,
    audioBlocked: false,
    statsTimer: null,
    lastFrameAt: 0,
    lastMediaTime: -1,
    streamId: ann.id,
    kind: streamKind(ann),
  };
  relabelTile(entry);
  card.querySelector('.tile-fullscreen').addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (card.requestFullscreen) await card.requestFullscreen({ navigationUI: 'hide' });
      else if (entry.video.webkitEnterFullscreen) entry.video.webkitEnterFullscreen();
      else toast(t('toast.noFullscreen'));
    } catch {
      toast(t('toast.fullscreenFailed'));
    }
  });
  entry.video.addEventListener('loadedmetadata', () => syncFocusRatio(entry));
  entry.video.addEventListener('resize', () => syncFocusRatio(entry));
  renderTileAudio(entry);
  card.querySelector('.idle-watch').addEventListener('click', (e) => {
    e.stopPropagation();
    watchStream(ann.id).catch((err) => log(err.message, 'error'));
  });
  card.querySelector('.tile-stop').addEventListener('click', (e) => {
    e.stopPropagation();
    unwatchStream(ann.id).catch((err) => log(err.message, 'error'));
  });
  entry.audioBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const opening = entry.volumeWrap.classList.contains('hidden');
    for (const other of state.tiles.values()) closeTileVolume(other);
    if (opening) {
      revealTileControls(entry);
      entry.volumeWrap.classList.remove('hidden');
      entry.audioBtn.setAttribute('aria-expanded', 'true');
      resumePlayback();
      entry.volumeRange.focus({ preventScroll: true });
    }
  });
  entry.muteBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    toggleTileAudio(ann.id);
  });
  entry.volumeWrap.addEventListener('pointerdown', (event) => event.stopPropagation());
  card.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') revealTileControls(entry);
  });
  card.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'mouse' && entry.volumeWrap.classList.contains('hidden'))
      card.classList.remove('controls-visible');
  });
  card.addEventListener('click', (event) => {
    if (event.target.closest('button,input,.tile-volume')) return;
    if (card.classList.contains('thumbnail')) {
      setFocus(ann.id);
      return;
    }
    revealTileControls(entry);
  });
  card.addEventListener('keydown', (event) => {
    if (event.target !== card) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (card.classList.contains('thumbnail')) setFocus(ann.id);
      else revealTileControls(entry);
    }
  });
  entry.volumeRange?.addEventListener('click', (e) => e.stopPropagation());
  entry.volumeRange?.addEventListener('input', (e) => {
    e.stopPropagation();
    const v = Math.max(0, Math.min(100, Number(e.target.value) || 0)) / 100;
    streamAudioPreferences.set(entry.audioPreferenceKey, {
      volume: v,
      ...(v > 0 ? { muted: false } : {}),
    });
    entry.audioBlocked = false;
    renderTileAudio(entry);
    playTileAudio(entry);
    refreshGlobalAudioButton();
  });

  card.querySelector('.tile-focus').addEventListener('click', (e) => {
    e.stopPropagation();
    toggleFocus(ann.id);
  });
  $('gridMain').appendChild(card);
  state.tiles.set(ann.id, entry);
  renderGrid();
  return entry;
}
function relabelTile(entry, ann = state.streams.get(entry.streamId)) {
  const isLocal = entry.card.classList.contains('local');
  const target = ann || { id: entry.streamId, kind: entry.kind, ownerId: '' };
  const label = isLocal
    ? tileLabel({ ...target, ownerId: state.participantId })
    : tileLabel(target);
  const camera = streamKind(target) === 'camera';
  entry.card.setAttribute(
    'aria-label',
    t(camera ? 'tile.ariaCamera' : 'tile.ariaScreen', { name: label }),
  );
  entry.video.setAttribute('aria-label', t(camera ? 'tile.videoCamera' : 'tile.videoScreen'));
  const idle = entry.card.classList.contains('idle');
  if (entry.fixedLabel) {
    entry.card.querySelector('.tile-name').textContent = t(entry.fixedLabel);
    entry.card.setAttribute('aria-label', t('tile.ariaScreen', { name: t(entry.fixedLabel) }));
  } else
    entry.card.querySelector('.tile-name').textContent = idle
      ? t(camera ? 'tile.cameraLive' : 'tile.isLive', {
          name: streamName(target),
        })
      : label;
  if (idle) {
    const name = streamName(target);
    entry.idle.querySelector('.idle-avatar').textContent = name.slice(0, 1).toUpperCase();
    entry.idle.querySelector('.idle-name').textContent = camera ? t('tile.camera', { name }) : name;
    entry.idle.querySelector('.idle-sub').textContent = !entry.ready
      ? t('tile.starting')
      : camera
        ? t('tile.cameraMeta')
        : `${(QUALITY[target.profile] || QUALITY['720p60']).label}${target.audio ? ' · ' + t('tile.audio') : ''}`;
    entry.idle.querySelector('.idle-watch').textContent = !entry.ready
      ? t('tile.starting')
      : t(camera ? 'tile.watchCamera' : 'tile.watch');
  }
  entry.volumeWrap.setAttribute('aria-label', t('tile.volumeGroup'));
  entry.card.querySelector('.tile-volume-label').textContent = t('tile.volume');
  entry.volumeRange.setAttribute('aria-label', t('tile.streamVolume'));
  entry.audioBtn.setAttribute('aria-label', t('tile.audioVolume'));
  entry.audioBtn.title = t('tile.audioVolume');
  const fullscreen = entry.card.querySelector('.tile-fullscreen');
  fullscreen.setAttribute('aria-label', t('tile.fullscreen'));
  fullscreen.title = t('tile.fullscreen');
  entry.card.querySelector('.tile-stop').textContent = t('tile.close');
  const focus = entry.card.querySelector('.tile-focus');
  const main = focus.getAttribute('aria-pressed') === 'true';
  focus.setAttribute('aria-label', t(main ? 'tile.returnToGrid' : 'tile.focus'));
  focus.title = t(main ? 'tile.returnToGrid' : 'tile.focus');
  renderTileAudio(entry);
}
function showIdleTile(ann, ready) {
  const e = ensureTile(ann, false);
  clearInterval(e.statsTimer);
  e.statsTimer = null;
  e.video.srcObject = null;
  e.audio.srcObject = null;
  e.card.classList.add('idle');
  closeTileVolume(e);
  e.note.classList.add('hidden');
  e.idle.classList.remove('hidden');
  e.card.querySelector('.tile-stop').classList.add('hidden');
  e.audioBtn.classList.add('hidden');
  e.volumeWrap.classList.add('hidden');
  e.ready = ready;
  const b = e.idle.querySelector('.idle-watch');
  b.disabled = !ready || state.budgetBlocked;
  e.card.querySelector('.tile-meta').textContent = '';
  relabelTile(e, ann);
  return e;
}
function showLiveTile(ann, media) {
  const e = ensureTile(ann, false);
  e.card.classList.remove('idle');
  e.idle.classList.add('hidden');
  e.card.querySelector('.tile-stop').classList.remove('hidden');
  e.video.srcObject = media;
  e.video.muted = true;
  e.video.play().catch(() => {});
  relabelTile(e, ann);
  e.lastFrameAt = 0;
  clearInterval(e.statsTimer);
  startTileStats(e, ann);
  return e;
}
function showLocalTile(ann, media) {
  const e = ensureTile(ann, true);
  e.card.classList.remove('idle');
  e.idle.classList.add('hidden');
  e.card.querySelector('.tile-stop').classList.add('hidden');
  e.audioBtn.classList.add('hidden');
  e.volumeWrap.classList.add('hidden');
  e.video.srcObject = media;
  e.video.muted = true;
  e.video.play().catch(() => {});
  relabelTile(e, ann);
  e.lastFrameAt = Date.now();
  clearInterval(e.statsTimer);
  startTileStats(e, ann);
  return e;
}
function startTileStats(e, ann) {
  const generation = (e.statsGeneration || 0) + 1;
  e.statsGeneration = generation;
  if (e.frameCallbackId != null) e.video.cancelVideoFrameCallback?.(e.frameCallbackId);
  const meta = e.card.querySelector('.tile-meta');
  const fallback = (QUALITY[ann.profile] || QUALITY['720p60']).label;
  const hasRVFC = typeof e.video.requestVideoFrameCallback === 'function';
  let frames = 0,
    last = performance.now();
  e.lastMediaTime = -1;
  const onFrame = () => {
    if (!state.tiles.has(ann.id) || e.statsGeneration !== generation) return;
    frames++;
    e.lastFrameAt = Date.now();
    e.frameCallbackId = e.video.requestVideoFrameCallback(onFrame);
  };
  if (hasRVFC) e.frameCallbackId = e.video.requestVideoFrameCallback(onFrame);
  e.statsTimer = setInterval(() => {
    if (!state.tiles.has(ann.id)) {
      clearInterval(e.statsTimer);
      return;
    }
    const now = performance.now(),
      fps = Math.round((frames * 1000) / Math.max(1, now - last));
    frames = 0;
    last = now;
    const w = e.video.videoWidth,
      h = e.video.videoHeight;
    meta.textContent = w
      ? `${w}x${h} · ${fps} FPS${ann.audio ? ' · ' + t('tile.audio') : ''}`
      : streamKind(ann) === 'camera'
        ? t('tile.cameraMeta')
        : fallback;
    if (fps > 0) e.lastFrameAt = Date.now();
    const t = e.video.currentTime;
    if (t !== e.lastMediaTime) {
      e.lastMediaTime = t;
      e.lastFrameAt = Date.now();
    }
  }, 2000);
}
function removeTile(id) {
  const e = state.tiles.get(id);
  if (!e) return;
  if (state.focusedId === id) state.focusedId = null;
  clearTimeout(e.controlsTimer);
  clearInterval(e.statsTimer);
  e.statsGeneration++;
  if (e.frameCallbackId != null) e.video.cancelVideoFrameCallback?.(e.frameCallbackId);
  try {
    e.video.srcObject = null;
    e.audio.srcObject = null;
  } catch {}
  e.audioDisposed = true;
  e.audioEpoch++;
  releasePlayback(e);
  e.card.remove();
  state.tiles.delete(id);
  renderGrid();
}
function setFocus(streamId) {
  const next = streamId && state.tiles.has(streamId) ? streamId : null;
  if (state.focusedId === next) return;
  state.focusedId = next;
  state.tilePage = 0;
  renderGrid();
}
function toggleFocus(streamId) {
  setFocus(state.focusedId === streamId ? null : streamId);
}
function syncFocusRatio(entry) {
  if (!entry?.video) return;
  const w = entry.video.videoWidth,
    h = entry.video.videoHeight;
  if (w > 0 && h > 0) entry.card.style.setProperty('--ar', `${w} / ${h}`);
}

function renderGrid() {
  const grid = $('grid'),
    main = $('gridMain'),
    rail = $('gridRail');
  const entries = [...state.tiles],
    count = entries.length;
  $('streamCount').textContent = String(count);
  $('stageHint').textContent = t(count ? 'room.hintScreens' : 'room.hintEmpty');
  $('empty').classList.toggle('hidden', count > 0);
  grid.classList.toggle('hidden', count === 0);
  if (state.focusedId && !state.tiles.has(state.focusedId)) state.focusedId = null;
  const focused = Boolean(state.focusedId),
    others = entries.filter(([id]) => id !== state.focusedId);
  const width = grid.clientWidth || innerWidth;
  const portraitDesktop = matchMedia(
    '(min-width: 800px) and (orientation: portrait) and (hover: hover) and (pointer: fine)',
  ).matches;
  grid.classList.toggle('portrait-desktop', portraitDesktop);
  const portraitHeight = Math.max(170, (width * 9) / 16);
  const baseColumns = portraitDesktop ? 1 : width >= 900 ? 3 : 2;
  const availableRows = portraitDesktop
    ? Math.max(1, Math.min(4, Math.floor((grid.clientHeight - 30) / (portraitHeight + 10))))
    : Math.max(1, Math.min(2, Math.floor((grid.clientHeight - 30) / 170)));
  const capacity = focused
    ? Math.max(1, Math.min(6, Math.floor((width - 30) / (width < 600 ? 130 : 150))))
    : baseColumns * availableRows;
  const paged = focused ? others : entries;
  const pages = Math.max(1, Math.ceil(paged.length / capacity));
  state.tilePage = Math.max(0, Math.min(state.tilePage, pages - 1));
  const visible = new Set(
    paged.slice(state.tilePage * capacity, (state.tilePage + 1) * capacity).map(([id]) => id),
  );
  grid.classList.toggle('focus-mode', focused);
  grid.classList.toggle('has-rail', focused && others.length > 0);
  document.body.classList.toggle('is-focused', focused);
  for (const [id, tile] of entries) {
    const isMain = focused && id === state.focusedId;
    const parent = focused && !isMain ? rail : main;
    if (tile.card.parentElement !== parent) {
      parent.appendChild(tile.card);
      if (tile.video.srcObject) tile.video.play().catch(() => {});
    }
    tile.card.hidden = !isMain && !visible.has(id);
    tile.card.classList.toggle('big', isMain);
    tile.card.classList.toggle('thumbnail', focused && !isMain);
    const button = tile.card.querySelector('.tile-focus');
    button.setAttribute('aria-pressed', String(isMain));
    button.setAttribute('aria-label', t(isMain ? 'tile.returnToGrid' : 'tile.focus'));
    button.title = t(isMain ? 'tile.returnToGrid' : 'tile.focus');
  }
  const shown = focused ? 1 : visible.size;
  const columns =
    portraitDesktop || focused || shown <= 1
      ? 1
      : availableRows === 1
        ? Math.min(baseColumns, shown)
        : shown <= 4
          ? 2
          : 3;
  main.style.setProperty('--columns', columns);
  const rows = focused ? 1 : Math.max(1, Math.ceil(shown / columns));
  main.style.setProperty('--rows', rows);
  const reserved = (focused && others.length ? 122 : 0) + (pages > 1 ? 40 : 0);
  main.style.setProperty(
    '--portrait-row-height',
    Math.max(0, Math.min(portraitHeight, (grid.clientHeight - reserved - (rows - 1) * 10) / rows)) +
      'px',
  );
  rail.style.setProperty(
    '--thumbnails',
    Math.max(1, Math.min(capacity, others.length - state.tilePage * capacity)),
  );
  rail.classList.toggle('hidden', !focused || !others.length);
  $('gridPages').classList.toggle('hidden', pages === 1);
  $('screenPage').textContent = state.tilePage + 1 + ' / ' + pages;
  $('prevScreensBtn').disabled = state.tilePage === 0;
  $('nextScreensBtn').disabled = state.tilePage === pages - 1;
}
new ResizeObserver(() => renderGrid()).observe($('grid'));
$('prevScreensBtn').addEventListener('click', () => {
  state.tilePage--;
  renderGrid();
});
$('nextScreensBtn').addEventListener('click', () => {
  state.tilePage++;
  renderGrid();
});
document.addEventListener('pointerdown', (event) => {
  for (const tile of state.tiles.values())
    if (!tile.volumeWrap.contains(event.target) && !tile.audioBtn.contains(event.target))
      closeTileVolume(tile);
});
document.addEventListener(
  'keydown',
  (event) => {
    if (event.key !== 'Escape') return;
    const open = [...state.tiles.values()].find(
      (tile) => !tile.volumeWrap.classList.contains('hidden'),
    );
    if (open) {
      event.stopImmediatePropagation();
      closeTileVolume(open);
      open.audioBtn.focus({ preventScroll: true });
    }
  },
  true,
);
function refreshVisibleNames() {
  for (const tile of state.tiles.values()) relabelTile(tile);
}
function renderPeople() {
  const people = activePeople();
  const kinds = new Map();
  const mark = (id, kind) => kinds.set(id, new Set([...(kinds.get(id) || []), kind]));
  for (const stream of state.streams.values()) mark(stream.ownerId, streamKind(stream));
  for (const share of outgoing()) mark(state.participantId, share.kind);
  const describe = (id) => {
    const set = kinds.get(id);
    if (!set?.size) return t('people.watching');
    if (set.has('screen') && set.has('camera')) return t('people.both');
    return t(set.has('camera') ? 'people.camera' : 'people.sharing');
  };
  const key =
    currentLanguage() +
    '|' +
    people.map((p) => p.id + ':' + p.name + ':' + [...(kinds.get(p.id) || [])].join(',')).join('|');
  $('peopleCount').textContent = String(people.length);
  if (key !== state.peopleRenderKey) {
    state.peopleRenderKey = key;
    const rows = people.map((person) => {
      const row = document.createElement('div');
      row.className = 'person';
      const you = person.id === state.participantId;
      if (you) row.dataset.self = 'true';
      const avatar = document.createElement('span');
      avatar.className = 'avatar';
      avatar.textContent = (person.name || '?').slice(0, 1).toUpperCase();
      const info = document.createElement('span');
      info.className = 'person-info';
      const name = document.createElement('span');
      name.className = 'person-name';
      name.textContent = you ? t('people.you', { name: person.name }) : person.name;
      const meta = document.createElement('span');
      meta.className = 'person-meta';
      meta.textContent = describe(person.id);
      info.append(name, meta);
      row.append(avatar, info);
      if (kinds.get(person.id)?.size) {
        const badge = document.createElement('span');
        badge.className = 'badge';
        badge.textContent = t('people.live');
        row.append(badge);
      }
      return row;
    });
    $('people').replaceChildren(...rows);
  }
  $('selfAvatar').textContent = (state.name || 'Y').slice(0, 1).toUpperCase();
}
function renderTileAudio(tile) {
  const preference = streamAudioPreferences.get(tile.audioPreferenceKey);
  const audio = effectiveStreamAudio(
    preference,
    { volume: state.volume, muted: state.audioMuted },
    tile.audioBlocked,
  );
  tile.audio.muted = Boolean(audio.muted);
  setPlaybackVolume(tile, audio.volume);
  tile.audioBtn.innerHTML = icon(audio.muted ? 'speaker-slash' : 'speaker-high');
  tile.audioBtn.classList.toggle('on', !audio.muted);
  tile.muteBtn.innerHTML = icon(
    preference.muted || tile.audioBlocked ? 'speaker-slash' : 'speaker-high',
  );
  tile.muteBtn.setAttribute(
    'aria-label',
    t(
      tile.audioBlocked
        ? 'tile.enableAudio'
        : preference.muted
          ? 'tile.unmuteAudio'
          : 'tile.muteAudio',
    ),
  );
  tile.volumeRange.value = String(Math.round(preference.volume * 100));
  tile.volumeValue.textContent = Math.round(preference.volume * 100) + '%';
}
function playTileAudio(tile) {
  if (!tile.audio.srcObject || tile.audioDisposed) return;
  const epoch = ++tile.audioEpoch;
  resumePlayback();
  Promise.resolve(tile.audio.play())
    .then(() => {
      if (tile.audioEpoch !== epoch || tile.audioDisposed) return;
      state.audioUnlocked = true;
      refreshGlobalAudioButton();
    })
    .catch(() => {
      if (tile.audioEpoch !== epoch || tile.audioDisposed || tile.audio.muted) return;
      tile.audioBlocked = true;
      renderTileAudio(tile);
      refreshGlobalAudioButton();
    });
}
function receiveSharedAudio(tile, media) {
  if (tile.audioDisposed) return;
  // Apply listening choices before connecting an autoplaying replacement source.
  renderTileAudio(tile);
  tile.audio.srcObject = media;
  tile.audioBtn.classList.remove('hidden');
  closeTileVolume(tile);
  playTileAudio(tile);
  refreshGlobalAudioButton();
}
function setTileAudioState(tile, muted) {
  if (!tile) return;
  streamAudioPreferences.set(tile.audioPreferenceKey, { muted });
  tile.audioBlocked = false;
  renderTileAudio(tile);
  playTileAudio(tile);
}
function toggleTileAudio(id) {
  const tile = state.tiles.get(id);
  if (!tile || !tile.audio.srcObject) return;
  setTileAudioState(
    tile,
    tile.audioBlocked ? false : !streamAudioPreferences.get(tile.audioPreferenceKey).muted,
  );
  refreshGlobalAudioButton();
}
function toggleAllAudio() {
  const tiles = [...state.tiles.values()].filter((tile) => tile.audio.srcObject);
  if (!tiles.length) {
    toast(t('toast.noAudioStreams'));
    return;
  }
  state.audioMuted = !state.audioMuted;
  storage.set('simpleshare-muted', String(state.audioMuted));
  for (const tile of tiles) {
    if (!state.audioMuted) tile.audioBlocked = false;
    renderTileAudio(tile);
    playTileAudio(tile);
  }
  refreshGlobalAudioButton();
}
function applyGlobalVolume(value) {
  state.volume = Math.max(0, Math.min(1, value));
  storage.set('simpleshare-volume', String(state.volume));
  for (const tile of state.tiles.values()) renderTileAudio(tile);
  if ($('volumeValue')) $('volumeValue').textContent = Math.round(state.volume * 100) + '%';
  refreshGlobalAudioButton();
}
function refreshGlobalAudioButton() {
  $('audioBtn').innerHTML = icon(
    state.audioMuted || state.volume === 0 ? 'speaker-slash' : 'speaker-high',
  );
  $('audioBtn').title = t(state.audioMuted ? 'dock.unmuteAll' : 'dock.muteAll');
  $('audioBtn').setAttribute('aria-label', $('audioBtn').title);
}
let watchdogRunning = false;
async function watchdog() {
  if (watchdogRunning) return;
  watchdogRunning = true;
  try {
    await checkMediaHealth();
  } finally {
    watchdogRunning = false;
  }
}
async function checkMediaHealth() {
  if (state.leaving || state.budgetBlocked || state.resettingTracks) return;
  if (document.hidden) return;
  const now = Date.now();
  if (!P2P.active)
    for (const [role, engine, active] of [
      ['receive', state, state.watching.size > 0],
      ['publish', state.publisher, Boolean(state.share)],
    ]) {
      const pc = engine.mediaPc;
      if (active && pc && pc.connectionState !== 'connected') {
        engine.mediaWaitSince ||= now;
        if (pc.connectionState !== 'closed' && now - engine.mediaWaitSince > 45000) {
          log(role + ' connection made no progress for 45s — replacing only its session', 'warn');
          engine.mediaWaitSince = 0;
          retireSession(pc);
        }
      } else engine.mediaWaitSince = 0;
    }
  for (const [streamId, entry] of [...state.subs]) {
    if (!state.watching.has(streamId)) continue;
    const ann = state.streams.get(streamId),
      tile = state.tiles.get(streamId);
    if (!ann || !tile || !entry.target?.sessionId) continue;
    if (
      !entry.needsRetry &&
      !entry.preparingAt &&
      !entry.previous &&
      ((tile.lastFrameAt && now - tile.lastFrameAt < 12000) ||
        (entry.videoMedia
          ?.getVideoTracks()
          .some((track) => track.readyState === 'live' && !track.muted) &&
          tile.video.readyState >= 2))
    ) {
      entry.strikes = 0;
      continue;
    }
    const reference =
      entry.preparingAt ||
      (entry.previous ? entry.subscribedAt : tile.lastFrameAt || entry.subscribedAt || 0);
    if (!reference || now - reference < 12000) continue;
    entry.strikes = (entry.strikes || 0) + 1;
    if (entry.strikes < 2) continue;
    entry.strikes = 0;
    if (entry.attempt >= 3) {
      log(
        `${streamName(ann)} failed ${entry.attempt} subscribe attempts — pausing this subscription`,
        'warn',
      );
      await teardownSubscription(streamId, { keepTile: true });
      state.watching.delete(streamId);
      releaseIdleEngine();
      state.subAttempts.delete(streamId);
      reportWatching();
      showIdleTile(ann, true);
      renderGrid();
      toast(t('toast.streamFailed', { name: streamName(ann) }));
      continue;
    }
    log(
      `no frames from ${streamName(ann)} — rebuilding subscription (attempt ${entry.attempt + 1})`,
      'warn',
    );
    if (state.watching.has(streamId) && state.streams.has(streamId))
      await replaceSubscription(state.streams.get(streamId));
  }
}
function applyBudget(budget) {
  if (budget) {
    state.budget = budget;
    if (Object.hasOwn(budget, 'announcement')) announcements.updateState(budget);
  }
  const b = state.budget;
  const el = $('budget');
  if (!b) {
    el.textContent = t('budget.idle');
    return;
  }
  const pct = b.percent ?? 0;
  el.textContent = `${b.usedGb.toFixed(1)} / ${b.capGb} GB`;
  el.className = `budget ${b.blocked || pct >= 95 ? 'bad' : pct >= 75 ? 'warn' : ''}`;
  applyBudgetBlock(Boolean(b.blocked), b);
}
async function tickBudget() {
  await flushRetiredSessions();
  if (!(state.ws && state.ws.readyState === WebSocket.OPEN)) {
    try {
      applyBudget(await apiCall('/api/budget'));
      return;
    } catch {}
  }
  applyBudget(null);
}
function applyBudgetBlock(blocked, budget) {
  if (blocked === state.budgetBlocked) return;
  state.budgetBlocked = blocked;
  updateCaptureAvailability();
  $('budgetBanner').classList.toggle('hidden', !blocked);
  if (blocked) {
    $('budgetBanner').textContent = budget.unavailable
      ? t('budget.unavailable')
      : t('budget.capped', {
          used: Number(budget.usedGb || 0).toFixed(1),
          cap: budget.capGb,
          reset: budget.nextResetAt
            ? new Date(budget.nextResetAt).toLocaleString(currentLanguage())
            : t('budget.askOwner'),
        });
    stopAllOutgoing().catch(() => {});
  }
  for (const [id, t] of state.tiles) {
    if (!t.card.classList.contains('idle')) continue;
    const a = state.streams.get(id),
      b = t.idle.querySelector('.idle-watch');
    b.disabled = blocked || !(a?.sessionId && a?.videoTrackName);
  }
}
async function syncSnapshot(reason = 'poll') {
  if (P2P.active) {
    p2pHello().catch(() => {});
    p2pRebuild();
    return;
  }
  if (state.demo || state.leaving || !state.participantId || state.pollInFlight) return;
  state.pollInFlight = true;
  try {
    const snap = await apiCall(`/api/rooms/${state.roomId}/snapshot`);
    await reconcileSnapshot(snap, reason);
  } finally {
    state.pollInFlight = false;
  }
}
async function poll() {
  if (state.leaving || !state.participantId) return;
  if (state.ws && state.ws.readyState === WebSocket.OPEN) return;
  if (document.hidden) {
    state.hiddenTicks = (state.hiddenTicks || 0) + 1;
    if (state.hiddenTicks % 4) return;
  } else state.hiddenTicks = 0;
  try {
    await syncSnapshot('poll');
  } catch (err) {
    log(`fallback sync failed: ${err.message}`, 'warn');
  }
}

function updateCaptureAvailability() {
  const supported =
    window.isSecureContext && typeof navigator.mediaDevices?.getDisplayMedia === 'function';
  const ready =
    state.demo || (P2P.active && Boolean(P2P.mq)) || state.ws?.readyState === WebSocket.OPEN;
  $('shareBtn').disabled =
    !supported || !ready || state.budgetBlocked || capturePending || state.leaving;
  $('shareBtn').title = t(supported ? 'dock.shareTitle' : 'dock.shareUnsupported');
  document.documentElement.classList.toggle('no-display-capture', !supported);
  $('captureHint').textContent = t(supported ? 'dock.hint' : 'dock.hintWatchOnly');
  $('sharingHelp').textContent = !supported
    ? t('settings.helpUnsupported')
    : t(state.share ? 'settings.helpSharing' : 'settings.helpIdle');
  if (!supported) {
    $('emptyTitle').textContent = t('room.emptyTitleWatch');
    $('emptyText').textContent = t('room.emptyTextWatch');
  }
  const camera = $('cameraBtn');
  const usable = cameraUsable();
  camera.disabled = state.camera
    ? cameraPending
    : !usable || !ready || state.budgetBlocked || cameraPending || state.leaving;
  if (!state.camera) {
    camera.title = !cameraAvailable()
      ? t('dock.cameraUnsupported')
      : !usable
        ? t('dock.cameraServiceOld')
        : t('dock.cameraStart');
    camera.setAttribute('aria-label', camera.title);
  }
  $('cameraHelp').textContent = !cameraAvailable()
    ? t('dock.cameraUnsupported')
    : !usable && !state.demo && state.apiBase
      ? t('dock.cameraServiceOld')
      : t('settings.cameraHelp');
  updateShareAudioToggle();
}
async function startShare() {
  if (capturePending || state.share || $('shareBtn').disabled) return;
  capturePending = true;
  updateCaptureAvailability();
  try {
    await captureShare();
    renderPeople();
  } catch (error) {
    log(error.message, 'error');
    toast(t('toast.shareFailed'));
    await stopShare();
  } finally {
    capturePending = false;
    updateCaptureAvailability();
  }
}
function applySidebar(hidden) {
  $('room').classList.toggle('no-members', hidden);
  $('membersBtn').setAttribute('aria-expanded', String(!hidden));
  $('membersBtn').setAttribute('aria-label', t(hidden ? 'people.show' : 'people.hide'));
}
function showRoomError(message) {
  $('roomError').classList.remove('hidden');
  $('roomErrorMessage').textContent = message;
  setStatus('status.notConnected', 'bad');
  updateCaptureAvailability();
}
function setRoomVisible() {
  $('home').classList.add('hidden');
  $('room').classList.remove('hidden');
  $('myName').value = state.name;
  $('displayName').value = state.name;
  if (!state.demo) savedRooms.touch(state.roomId, connMode() === 'p2p');
  renderRoomTitle();
  $('inviteLink').value = state.demo
    ? location.origin + '/?demo=1'
    : canonicalInvite(location.href, state.roomId, connMode() === 'p2p');
  $('connMode').value = connMode();
  renderConnModeNote();
  state.audioMuted = storage.get('simpleshare-muted') === 'true';
  state.volume = Math.max(0, Math.min(1, Number(storage.get('simpleshare-volume') ?? 0.8) || 0));
  $('volumeSlider').value = String(Math.round(state.volume * 100));
  applyGlobalVolume(state.volume);
  applySidebar(innerWidth < 768);
  renderPeople();
  renderGrid();
  updateCaptureAvailability();
}
const roomCodeLabel = (id) => t('room.code', { start: id.slice(0, 4), end: id.slice(-4) });
function renderRoomTitle() {
  const direct = connMode() === 'p2p';
  const saved = state.demo ? null : savedRooms.get(state.roomId, direct);
  const code = state.demo ? t('room.previewTitle') : roomCodeLabel(state.roomId);
  $('roomCode').textContent = saved?.name || code;
  $('roomCode').title = saved ? code : '';
  $('roomLabel').textContent = t(
    state.demo
      ? 'room.sampleLabel'
      : saved
        ? direct
          ? 'room.savedDirectLabel'
          : 'room.savedLabel'
        : direct
          ? 'room.directLabel'
          : 'room.label',
  );
  document.title = state.demo
    ? t('room.previewDocTitle')
    : `${$('roomCode').textContent} · SimpleShare`;
  const button = $('saveRoomBtn');
  button.hidden = state.demo || isDesktopApp();
  button.innerHTML = `<i class="ph ph-${saved ? 'pencil-simple' : 'bookmark-simple'}" aria-hidden="true"></i>`;
  button.title = t(saved ? 'saveRoom.rename' : 'saveRoom.title');
  button.setAttribute('aria-label', button.title);
  button.classList.toggle('saved', Boolean(saved));
}
function openSaveRoomDialog() {
  if (state.demo || !state.roomId) return;
  const direct = connMode() === 'p2p';
  const saved = savedRooms.get(state.roomId, direct);
  $('saveRoomTitle').textContent = t(saved ? 'saveRoom.rename' : 'saveRoom.title');
  $('saveRoomName').value = saved?.name || '';
  $('saveRoomName').placeholder = roomCodeLabel(state.roomId);
  $('saveRoomRemove').hidden = !saved;
  $('saveRoomError').textContent = '';
  $('saveRoomDialog').showModal();
  $('saveRoomName').focus();
  $('saveRoomName').select();
}
function submitSaveRoom(event) {
  event.preventDefault();
  const name = cleanDisplayName($('saveRoomName').value, 48) || roomCodeLabel(state.roomId);
  const result = savedRooms.save({
    id: state.roomId,
    direct: connMode() === 'p2p',
    name,
  });
  if (!result) {
    $('saveRoomError').textContent = t('saveRoom.failed');
    return;
  }
  $('saveRoomDialog').close();
  renderRoomTitle();
  toast(t('saveRoom.saved', { name: result.name }));
}
function removeSavedRoom() {
  savedRooms.remove(state.roomId, connMode() === 'p2p');
  $('saveRoomDialog').close();
  renderRoomTitle();
  toast(t('saveRoom.removed'));
}
function renderSavedRooms() {
  const section = $('savedRooms');
  const list = $('savedRoomsList');
  const rooms = isDesktopApp() ? [] : savedRooms.list();
  section.hidden = rooms.length === 0;
  list.replaceChildren(
    ...rooms.map((room) => {
      const item = document.createElement('li');
      item.className = 'saved-room';
      const link = document.createElement('a');
      link.className = 'saved-room-link';
      link.href = canonicalInvite(location.href, room.id, room.direct);
      const avatar = document.createElement('span');
      avatar.className = 'avatar';
      avatar.textContent = room.name.slice(0, 1).toUpperCase();
      avatar.setAttribute('aria-hidden', 'true');
      const text = document.createElement('span');
      text.className = 'saved-room-text';
      const name = document.createElement('strong');
      name.textContent = room.name;
      const meta = document.createElement('small');
      meta.textContent = [
        room.direct ? t('saved.direct') : roomCodeLabel(room.id),
        room.lastOpenedAt ? t('saved.opened', { when: relativeTime(room.lastOpenedAt) }) : '',
      ]
        .filter(Boolean)
        .join(' · ');
      text.append(name, meta);
      link.append(avatar, text);
      const actions = document.createElement('span');
      actions.className = 'saved-room-actions';
      const rename = document.createElement('button');
      rename.type = 'button';
      rename.className = 'icon-btn';
      rename.innerHTML = '<i class="ph ph-pencil-simple" aria-hidden="true"></i>';
      rename.setAttribute('aria-label', t('saved.renameNamed', { name: room.name }));
      rename.title = t('saveRoom.rename');
      rename.addEventListener('click', () => startInlineRename(item, room));
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'icon-btn';
      remove.innerHTML = '<i class="ph ph-trash" aria-hidden="true"></i>';
      remove.setAttribute('aria-label', t('saved.removeNamed', { name: room.name }));
      remove.title = t('saved.remove');
      remove.addEventListener('click', () => {
        if (remove.dataset.confirm !== 'true') {
          remove.dataset.confirm = 'true';
          remove.classList.add('confirm');
          remove.innerHTML = '';
          remove.textContent = t('saved.confirmRemove');
          setTimeout(() => {
            if (!remove.isConnected) return;
            delete remove.dataset.confirm;
            remove.classList.remove('confirm');
            remove.innerHTML = '<i class="ph ph-trash" aria-hidden="true"></i>';
          }, 4000);
          return;
        }
        savedRooms.remove(room.id, room.direct);
        renderSavedRooms();
        toast(t('saveRoom.removed'));
      });
      actions.append(rename, remove);
      item.append(link, actions);
      return item;
    }),
  );
}
function startInlineRename(item, room) {
  const input = document.createElement('input');
  input.className = 'saved-room-input';
  input.maxLength = 48;
  input.value = room.name;
  input.setAttribute('aria-label', t('saveRoom.name'));
  item.replaceChildren(input);
  input.focus();
  input.select();
  let done = false;
  const finish = (commit) => {
    if (done) return;
    done = true;
    if (commit) {
      const name = cleanDisplayName(input.value, 48);
      if (name) savedRooms.save({ ...room, name });
    }
    renderSavedRooms();
  };
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') finish(true);
    if (event.key === 'Escape') finish(false);
  });
  input.addEventListener('blur', () => finish(true));
}
function drawPreviewArt() {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#d76b45';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.fillStyle = '#edbd78';
  ctx.beginPath();
  ctx.arc(1000, 215, 170, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f5d49877';
  for (const radius of [240, 275]) {
    ctx.beginPath();
    ctx.arc(1000, 215, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#753d30';
  ctx.beginPath();
  ctx.ellipse(470, 835, 1000, 420, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#323c2c';
  ctx.beginPath();
  ctx.ellipse(1350, 850, 800, 380, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#faf0d9';
  ctx.font = '52px Georgia';
  ctx.fillText(t('demo.art1'), 96, 322);
  ctx.font = 'italic 66px Georgia';
  ctx.fillText(t('demo.art2'), 96, 404);
  ctx.font = '16px sans-serif';
  ctx.fillText(t('demo.art3'), 96, 650);
  return canvas.toDataURL();
}
function previewRoom() {
  state.demo = true;
  state.participantId = 'preview-you';
  state.name = t('demo.you');
  state.roomId = 'preview';
  state.people = new Map(
    [
      { id: 'preview-you', name: state.name },
      { id: 'preview-alex', name: 'Alex' },
      { id: 'preview-jules', name: 'Jules' },
    ].map((person) => [person.id, person]),
  );
  setRoomVisible();
  $('previewBanner').classList.remove('hidden');
  setStatus('status.preview', 'ok');
  $('connMode').disabled = true;
  const ann = {
    id: 'preview-art',
    ownerId: 'preview-alex',
    ownerName: 'Alex',
    profile: '720p30',
    audio: false,
  };
  state.streams.set(ann.id, ann);
  const tile = ensureTile(ann);
  tile.fixedLabel = 'demo.sampleScreen';
  tile.video.poster = drawPreviewArt();
  relabelTile(tile, ann);
  tile.card.querySelector('.tile-meta').textContent = t('demo.illustration');
  tile.audioBtn.classList.add('hidden');
  tile.volumeWrap.classList.add('hidden');
  tile.card.querySelector('.tile-stop').classList.add('hidden');
  renderPeople();
  renderGrid();
  $('budget').textContent = t('budget.preview');
}
async function boot() {
  if (booting) return;
  booting = true;
  const params = new URLSearchParams(location.search);
  log('SimpleShare frontend 6.3.3 loaded');
  try {
    if (params.get('demo') === '1' && !params.has('room')) {
      previewRoom();
      return;
    }
    if (!params.has('room')) {
      fetch('/api/config', { signal: AbortSignal.timeout(8000) })
        .then((response) => response.json())
        .then((config) => {
          const base = normalizeBase(config.roomApiUrl);
          if (base) announcements.start(base);
        })
        .catch(() => {});
      return;
    }
    const room = params.get('room');
    if (!ROOM_RE.test(room || '')) {
      toast(t('toast.invalidRoom'));
      $('roomLink').focus();
      return;
    }
    state.roomId = room;
    state.name =
      cleanDisplayName(storage.get('simpleshare-name')) ||
      `${t('common.guest')} ${randomId(1).toUpperCase()}`;
    setRoomVisible();
    $('roomError').classList.add('hidden');
    setStatus('status.connecting', 'warn');
    if (params.get('debug') === '1') {
      setLogLevel('debug');
      openLog();
    }
    if (connMode() === 'p2p') {
      fetch('/api/config', { signal: AbortSignal.timeout(8000) })
        .then((response) => response.json())
        .then((config) => {
          const base = normalizeBase(config.roomApiUrl);
          if (base && !state.leaving) announcements.start(base);
        })
        .catch(() => {});
      try {
        await enterP2PMode('direct-link');
        updateCaptureAvailability();
      } catch (error) {
        p2pShutdown();
        showRoomError(t('error.direct'));
        log(error.message, 'error');
      }
      return;
    }
    let config;
    try {
      const response = await fetch('/api/config', {
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error('config');
      config = await response.json();
    } catch {
      showRoomError(t('error.config'));
      return;
    }
    state.apiBase = normalizeBase(config.roomApiUrl);
    if (!state.apiBase) {
      showRoomError(t('error.noService'));
      return;
    }
    announcements.start(state.apiBase);
    watchMediaCalls();
    try {
      const health = await apiCall('/health');
      if (!health.realtimeConfigured)
        throw Object.assign(new Error(t('error.noRealtime')), {
          localized: true,
        });
      state.cameraSupported =
        Array.isArray(health.streamKinds) && health.streamKinds.includes('camera');
      if (!state.cameraSupported)
        log('this room service predates camera streams; camera sharing is disabled', 'warn');
      updateCaptureAvailability();
      await joinRoom();
      renderPeople();
      renderGrid();
      if (!state.pollTimer) state.pollTimer = setInterval(() => poll().catch(() => {}), 2500);
      if (!state.watchdogTimer)
        state.watchdogTimer = setInterval(
          () => watchdog().catch((error) => log(error.message, 'warn')),
          8000,
        );
      if (!state.budgetTimer)
        state.budgetTimer = setInterval(() => tickBudget().catch(() => {}), 15000);
      await connectSocket();
    } catch (error) {
      log(error.message, 'error');
      showRoomError(
        error.status === 409
          ? t('error.full')
          : error.status === 429
            ? t('error.rateLimited')
            : error.localized
              ? error.message
              : error.message
                ? t('error.connectDetail', {
                    detail: String(error.message).slice(0, 160),
                  })
                : t('error.connect'),
      );
    }
  } catch (error) {
    log(error.message, 'error');
    showRoomError(t('error.interrupted'));
  } finally {
    booting = false;
    updateCaptureAvailability();
  }
}
function createRoom() {
  location.href = canonicalInvite(location.href, randomId(12));
}
async function copyInvite() {
  if (state.demo) {
    toast(t('toast.previewInvite'));
    return;
  }
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
    await navigator.clipboard.writeText($('inviteLink').value);
    toast(t('toast.inviteCopied'));
  } catch {
    const panel = $('settingsPanel');
    if (!panel.open) panel.showModal();
    const details = panel.querySelector('details');
    details.open = true;
    $('inviteLink').focus();
    $('inviteLink').select();
    toast(t('toast.copyFallback'));
  }
}
function commitName(raw) {
  const name = cleanDisplayName(raw);
  if (!name) {
    $('myName').value = state.name;
    $('displayName').value = state.name;
    return;
  }
  state.name = name;
  storage.set('simpleshare-name', name);
  $('myName').value = name;
  $('displayName').value = name;
  const self = state.people.get(state.participantId);
  if (self) self.name = name;
  if (state.ws?.readyState === WebSocket.OPEN)
    state.ws.send(JSON.stringify({ type: 'rename', name }));
  if (P2P.active) p2pHello().catch(() => {});
  if (!state.demo && !P2P.active) reannounceAll();
  renderPeople();
  refreshVisibleNames();
}
function clearRoomTimers() {
  clearSocketTimers();
  announcements.stop();
  clearTimeout(state.pcRecoverTimer);
  clearTimeout(scheduleImmediateSync._t);
  for (const share of outgoing()) clearTimeout(share.announceTimer);
  for (const timer of ['pollTimer', 'watchdogTimer', 'budgetTimer']) {
    clearInterval(state[timer]);
    state[timer] = null;
  }
}
function notifyLeave() {
  if (!state.apiBase || state.demo || P2P.active || !state.participantId) return;
  fetch(`${state.apiBase}/api/rooms/${state.roomId}/leave`, {
    method: 'POST',
    keepalive: true,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(envelope()),
  }).catch(() => {});
}
async function leaveRoom() {
  if (state.leaving) return;
  state.leaving = true;
  clearRoomTimers();
  notifyLeave();
  // Capture stops synchronously at the beginning of stopOutgoing, before any network call.
  await Promise.race([stopAllOutgoing(), new Promise((resolve) => setTimeout(resolve, 1000))]);
  if (P2P.active) p2pShutdown();
  for (const id of [...state.subs.keys()]) await teardownSubscription(id);
  try {
    state.ws?.close();
  } catch {}
  location.href = '/';
}
setupAppearance();
$('createBtn').addEventListener('click', createRoom);
$('demoCreateBtn').addEventListener('click', createRoom);
$('joinForm').addEventListener('submit', (event) => {
  event.preventDefault();
  try {
    const invite = parseRoomInvite($('roomLink').value, location.href);
    $('joinError').textContent = '';
    $('roomLink').removeAttribute('aria-invalid');
    location.href = canonicalInvite(location.href, invite.room, invite.direct);
  } catch (error) {
    $('joinError').textContent = t(`join.${error.code || 'format'}`);
    $('roomLink').setAttribute('aria-invalid', 'true');
    $('roomLink').focus();
  }
});
$('shareBtn').addEventListener('click', () => startShare());
$('stopBtn').addEventListener('click', () =>
  stopShare()
    .then(() => {
      renderPeople();
      updateCaptureAvailability();
    })
    .catch((error) => log(error.message, 'warn')),
);
const audioSources = $('audioSourcesPanel');
$('shareAudioToggle').addEventListener('click', () => {
  updateShareAudioUi();
  audioSources.showModal();
  $('shareAudioToggle').setAttribute('aria-expanded', 'true');
});
$('audioSourcesClose').addEventListener('click', () => audioSources.close());
audioSources.addEventListener('close', () => {
  $('shareAudioToggle').setAttribute('aria-expanded', 'false');
  $('shareAudioToggle').focus({ preventScroll: true });
});
const settings = $('settingsPanel');
$('settingsBtn').addEventListener('click', () => settings.showModal());
$('settingsCloseBtn').addEventListener('click', () => settings.close());
$('addExtraAudioBtn').addEventListener('click', addExtraAudio);
$('removeExtraAudioBtn').addEventListener('click', () => {
  state.share?.audioMixer?.removeExtra();
  updateShareAudioUi();
});
for (const [id, key] of [
  ['primaryMixSlider', 'simpleshare-primary-mix'],
  ['extraMixSlider', 'simpleshare-extra-mix'],
]) {
  const saved = storage.get(key);
  if (saved !== null && Number.isFinite(Number(saved)))
    $(id).value = Math.max(0, Math.min(100, Number(saved)));
  $(id).addEventListener('input', () => {
    storage.set(key, $(id).value);
    updateShareAudioLevels();
  });
}
updateShareAudioLevels();
updateShareAudioUi();

settings.addEventListener('click', (event) => {
  if (event.target !== settings) return;
  const bounds = settings.getBoundingClientRect();
  if (
    event.clientX < bounds.left ||
    event.clientX > bounds.right ||
    event.clientY < bounds.top ||
    event.clientY > bounds.bottom
  )
    settings.close();
});
$('membersBtn').addEventListener('click', () =>
  applySidebar(!$('room').classList.contains('no-members')),
);
$('membersCloseBtn').addEventListener('click', () => {
  applySidebar(true);
  $('membersBtn').focus();
});
$('audioBtn').addEventListener('click', toggleAllAudio);
$('cameraBtn').addEventListener('click', () =>
  toggleCamera().catch((error) => log(error.message, 'warn')),
);
$('withAudio').addEventListener('change', changeShareAudio);
$('cameraSource').addEventListener('change', async (event) => {
  storage.set('simpleshare-camera', event.target.value);
  if (!state.camera) return;
  // Switching device restarts only the camera stream; the screen share is unaffected.
  await stopCamera();
  await toggleCamera();
});
$('saveRoomBtn').addEventListener('click', openSaveRoomDialog);
$('saveRoomForm').addEventListener('submit', submitSaveRoom);
$('saveRoomRemove').addEventListener('click', removeSavedRoom);
for (const id of ['saveRoomCancel', 'saveRoomCloseBtn'])
  $(id).addEventListener('click', () => $('saveRoomDialog').close());
$('saveRoomDialog').addEventListener('close', () => {
  if (!$('room').classList.contains('hidden')) $('saveRoomBtn').focus({ preventScroll: true });
});
$('leaveDockBtn').addEventListener('click', () => leaveRoom());
for (const id of ['copyBtn', 'copyBtnSettings', 'emptyInviteBtn', 'sidebarInviteBtn'])
  $(id).addEventListener('click', copyInvite);
for (const id of ['myName', 'displayName']) {
  $(id).addEventListener('change', (event) => commitName(event.target.value));
  $(id).addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commitName(event.target.value);
      event.target.blur();
    }
  });
}
$('volumeSlider').addEventListener('input', (event) =>
  applyGlobalVolume(Number(event.target.value) / 100),
);
$('sfxToggle').checked = soundsEnabled();
$('sfxToggle').addEventListener('change', (event) => {
  setSoundsEnabled(event.target.checked);
  unlockSounds();
  playSound('room-join');
});
$('connMode').addEventListener('change', (event) => {
  if (state.demo) return;
  if (outgoing().length) {
    event.target.value = connMode();
    toast(t('toast.stopBeforeMode'));
    return;
  }
  location.href = canonicalInvite(location.href, state.roomId, event.target.value === 'p2p');
});
$('retryBtn').addEventListener('click', () => {
  if (state.participantId && !P2P.active) {
    $('roomError').classList.add('hidden');
    recoverConnection().catch((error) => showRoomError(error.message));
  } else boot();
});
$('directBtn').addEventListener('click', () => {
  location.href = canonicalInvite(location.href, state.roomId, true);
});
$('logBtn').addEventListener('click', () => setLogVisible($('logPanel').hidden));
$('logClose').addEventListener('click', () => {
  setLogVisible(false);
  $('logBtn').focus();
});
$('settingsLogBtn').addEventListener('click', () => {
  settings.close();
  openLog();
});
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (!$('logPanel').hidden) {
      setLogVisible(false);
      $('logBtn').focus();
    } else if (state.focusedId) setFocus(null);
  }
});
window.addEventListener('offline', () => {
  if (state.demo) return;
  setStatus('status.offline', 'bad');
  updateCaptureAvailability();
});
function wakeRoom(reason) {
  if (state.demo || !state.roomId || !state.participantId || state.leaving) return;
  grantWatchdogGrace();
  probeSocket(reason);
  scheduleImmediateSync(reason);
}
window.addEventListener('online', () => {
  state.reconnectAttempts = 0;
  wakeRoom('online');
});
window.addEventListener('focus', () => wakeRoom('focus'));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    state.hiddenAt = Date.now();
    return;
  }
  state.hiddenTicks = 0;
  wakeRoom('visible');
});
document.addEventListener('resume', () => wakeRoom('resume'));
document.addEventListener(
  'pointerdown',
  () => {
    state.audioUnlocked = true;
    unlockSounds();
  },
  { once: true, capture: true },
);
window.addEventListener('pagehide', (event) => {
  if (event.persisted) {
    clearSocketTimers();
    try {
      state.ws?.close();
    } catch {}
    return;
  }
  state.leaving = true;
  clearRoomTimers();
  notifyLeave();
  if (P2P.active) p2pShutdown();
  for (const share of outgoing()) share.media.getTracks().forEach((track) => track.stop());
  try {
    state.ws?.close();
  } catch {}
});
window.addEventListener('pageshow', (event) => {
  if (!event.persisted || state.demo || !state.participantId) return;
  state.leaving = false;
  state.reconnectAttempts = 0;
  wakeRoom('restored');
});
// Re-render everything that was produced from translated strings.
function relocalize() {
  applyTranslations(document);
  setStatus(state.statusKey, state.statusTone);
  renderConnModeNote();
  renderSelfStatus();
  if (state.share) setSharingUi(true);
  else setSharingUi(false);
  setCameraUi(Boolean(state.camera));
  updateCaptureAvailability();
  refreshGlobalAudioButton();
  applySidebar($('room').classList.contains('no-members'));
  state.peopleRenderKey = '';
  renderPeople();
  refreshVisibleNames();
  renderGrid();
  if (!$('room').classList.contains('hidden')) renderRoomTitle();
  if (state.demo) {
    const tile = state.tiles.get('preview-art');
    if (tile) {
      tile.video.poster = drawPreviewArt();
      tile.card.querySelector('.tile-meta').textContent = t('demo.illustration');
    }
    $('budget').textContent = t('budget.preview');
  } else if (P2P.active) $('budget').textContent = t('budget.direct');
  else applyBudget(null);
  renderSavedRooms();
  refreshCameraList().catch(() => {});
}
onLanguageChange(relocalize);
applyTranslations(document);
renderSavedRooms();
setCameraUi(false);
updateShareAudioToggle();
refreshCameraList().catch(() => {});
// The Windows app suggestion appears on the landing page only, never over room controls.
{
  const params = new URLSearchParams(location.search);
  if (!params.has('room') && params.get('demo') !== '1') setupDesktopAppCard(storage);
}
boot();
