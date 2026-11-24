export function createDirectTransport({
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
  t = (key) => key,
  cleanName = (value) =>
    String(value || '')
      .trim()
      .slice(0, 28),
  PEER_ID_RE = /^[A-Za-z0-9-]{8,80}$/,
}) {
  const P2P_ICE = [
    { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] },
    {
      urls: [
        'turn:openrelay.metered.ca:443',
        'turn:openrelay.metered.ca:443?transport=tcp',
        'turns:openrelay.metered.ca:443?transport=tcp',
      ],
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
  ];
  const P2P_BROKERS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://test.mosquitto.org:8081/',
  ];
  const P2P_HELLO_MS = 3000; // presence announce interval
  const P2P_GONE_MS = 20000; // silence after which a peer is considered gone
  const P2P_ICE_FLUSH_MS = 220;

  const P2P = {
    active: false,
    rev: 0,
    mq: null,
    key: null,
    topic: '',
    brokerIndex: 0,
    peers: new Map(), // participantId -> { id, name, stream, camera, firstSeen, at }
    joinedAt: 0,
    signature: '',
    out: new Map(), // `${peerId}|${kind}` -> outbound connection for one of our streams
    in: new Map(), // `${ownerId}|${kind}` -> inbound connection for one watched stream
    helloTimer: null,
    reapTimer: null,
    iceOut: new Map(),
    earlyIce: new Map(),
    resumedAt: 0,
    wireTimer: null,
  };

  function p2pWireChannel(peerId, channel) {
    channel.onopen = () => {
      p2pTouch(peerId);
      log(`link to ${p2pPeerName(peerId)} established`, 'debug');
    };
    channel.onmessage = () => p2pTouch(peerId);
    channel.onclose = () => log(`link to ${p2pPeerName(peerId)} closed`, 'debug');
    return channel;
  }
  const KINDS = ['screen', 'camera'];
  const kindOf = (value) => (value === 'camera' ? 'camera' : 'screen');
  const linkKey = (peerId, kind) => peerId + '|' + kindOf(kind);
  const entriesFor = (peerId) =>
    KINDS.flatMap((kind) =>
      [P2P.out.get(linkKey(peerId, kind)), P2P.in.get(linkKey(peerId, kind))].filter(Boolean),
    );
  const localShare = (kind) => (kindOf(kind) === 'camera' ? state.camera : state.share);
  function p2pChannel(peerId) {
    for (const entry of entriesFor(peerId)) if (entry.dc?.readyState === 'open') return entry.dc;
    return null;
  }
  const p2pLinked = (peerId) => Boolean(p2pChannel(peerId));
  function p2pTouch(peerId) {
    const known = P2P.peers.get(peerId);
    if (known) {
      known.at = Date.now();
      return;
    }
    P2P.peers.set(peerId, {
      id: peerId,
      name: 'peer',
      stream: null,
      firstSeen: Date.now(),
      at: Date.now(),
    });
    p2pRebuild();
  }

  function p2pKeepalive() {
    const peers = new Set([...P2P.out.values(), ...P2P.in.values()].map((entry) => entry.peer));
    for (const peerId of peers) {
      const channel = p2pChannel(peerId);
      if (!channel) continue;
      try {
        channel.send('.');
      } catch {}
    }
  }
  function p2pQueueCandidate(target, cand, connectionId) {
    const key = target + ':' + connectionId;
    let q = P2P.iceOut.get(key);
    if (!q) {
      q = { cands: [], timer: null };
      P2P.iceOut.set(key, q);
    }
    q.cands.push(cand);
    if (q.timer) return;
    q.timer = setTimeout(() => {
      q.timer = null;
      const batch = q.cands.splice(0);
      if (batch.length) p2pSend(target, { k: 'ice', connectionId, cands: batch });
    }, P2P_ICE_FLUSH_MS);
  }
  function p2pCloseOut(peerId, kind = 'screen') {
    const key = linkKey(peerId, kind);
    const entry = P2P.out.get(key);
    if (!entry) return;
    try {
      entry.pc.close();
    } catch {}
    P2P.out.delete(key);
  }
  function p2pCloseIn(ownerId, kind = 'screen') {
    const key = linkKey(ownerId, kind);
    const entry = P2P.in.get(key);
    if (!entry) return;
    try {
      entry.pc.close();
    } catch {}
    P2P.in.delete(key);
  }
  function p2pClosePeer(peerId) {
    for (const kind of KINDS) {
      p2pCloseOut(peerId, kind);
      p2pCloseIn(peerId, kind);
    }
  }
  function p2pCloseAllOutbound(kind = null) {
    for (const entry of [...P2P.out.values()])
      if (!kind || entry.kind === kindOf(kind)) p2pCloseOut(entry.peer, entry.kind);
  }

  const mqLen = (n) => {
    const o = [];
    do {
      let b = n % 128;
      n = Math.floor(n / 128);
      if (n > 0) b |= 128;
      o.push(b);
    } while (n > 0);
    return o;
  };
  const mqStr = (v) => {
    const b = new TextEncoder().encode(v);
    return [b.length >> 8, b.length & 255, ...b];
  };
  const mqPacket = (type, flags, body) =>
    new Uint8Array([(type << 4) | flags, ...mqLen(body.length), ...body]);

  function mqParse(buf) {
    const packets = [];
    let i = 0;
    while (i < buf.length) {
      if (buf.length - i < 2) break;
      const type = buf[i] >> 4;
      let mult = 1,
        len = 0,
        j = i + 1,
        b;
      do {
        if (j >= buf.length) return [packets, buf.slice(i)];
        b = buf[j++];
        len += (b & 127) * mult;
        mult *= 128;
        if (mult > 268435456) throw new Error('Invalid MQTT packet length.');
      } while (b & 128);
      if (buf.length < j + len) return [packets, buf.slice(i)];
      packets.push({ type, body: buf.slice(j, j + len) });
      i = j + len;
    }
    return [packets, buf.slice(i)];
  }

  function mqttConnect(url, onMessage) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url, ['mqtt']);
      ws.binaryType = 'arraybuffer';
      let rest = new Uint8Array(0),
        settled = false,
        pingTimer = null,
        packetId = 1;
      const fail = (why) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        clearInterval(pingTimer);
        try {
          ws.close();
        } catch {}
        reject(new Error(why));
      };
      const timer = setTimeout(() => fail('broker timed out'), 7000);

      const client = {
        ws,
        publish(topic, bytes) {
          if (ws.readyState !== WebSocket.OPEN) return;
          ws.send(mqPacket(3, 0, [...mqStr(topic), ...bytes]));
        },
        subscribe(topic) {
          if (ws.readyState !== WebSocket.OPEN) return;
          const id = packetId++ & 0xffff;
          ws.send(mqPacket(8, 2, [id >> 8, id & 255, ...mqStr(topic), 0]));
        },
        close() {
          clearInterval(pingTimer);
          try {
            ws.close();
          } catch {}
        },
      };

      ws.onopen = () => {
        const clientId = `ss${randomId(10)}`; // 22 chars, within spec
        ws.send(mqPacket(1, 0, [...mqStr('MQTT'), 4, 0x02, 0, 60, ...mqStr(clientId)]));
      };
      ws.onerror = () => fail('broker connection failed');
      ws.onclose = () => {
        clearInterval(pingTimer);
        if (!settled) fail('broker closed the connection');
        else onMessage(null, null);
      };
      ws.onmessage = (e) => {
        const chunk = new Uint8Array(e.data);
        if (chunk.length + rest.length > 262144) {
          try {
            ws.close(1009, 'message too large');
          } catch {}
          return;
        }
        const joined = new Uint8Array(rest.length + chunk.length);
        joined.set(rest);
        joined.set(chunk, rest.length);
        const [packets, remainder] = mqParse(joined);
        rest = remainder;
        for (const pkt of packets) {
          if (pkt.type === 2) {
            // CONNACK
            if (pkt.body[1] !== 0)
              return fail(`broker refused the connection (code ${pkt.body[1]})`);
            clearTimeout(timer);
            settled = true;
            pingTimer = setInterval(() => {
              if (ws.readyState === WebSocket.OPEN) ws.send(mqPacket(12, 0, []));
            }, 30000);
            resolve(client);
          } else if (pkt.type === 3) {
            // PUBLISH (QoS 0)
            const tLen = (pkt.body[0] << 8) | pkt.body[1];
            const topic = new TextDecoder().decode(pkt.body.slice(2, 2 + tLen));
            onMessage(topic, pkt.body.slice(2 + tLen));
          }
        }
      };
    });
  }

  const sha256 = async (text) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  const toHex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

  async function p2pDeriveRoom(roomId) {
    P2P.key = await crypto.subtle.importKey(
      'raw',
      await sha256(`simpleshare-key/${roomId}`),
      { name: 'AES-GCM' },
      false,
      ['encrypt', 'decrypt'],
    );
    P2P.topic = toHex(await sha256(`simpleshare-topic/${roomId}`)).slice(0, 24);
  }
  async function p2pSeal(obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(
      await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        P2P.key,
        new TextEncoder().encode(JSON.stringify(obj)),
      ),
    );
    const out = new Uint8Array(12 + ct.length);
    out.set(iv);
    out.set(ct, 12);
    return out;
  }
  async function p2pOpen(bytes) {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes.slice(0, 12) },
      P2P.key,
      bytes.slice(12),
    );
    return JSON.parse(new TextDecoder().decode(plain));
  }

  const p2pRoomTopic = () => `ss/${P2P.topic}/room`;
  const p2pPeerTopic = (id) => `ss/${P2P.topic}/p/${id}`;

  async function p2pPublish(topic, obj) {
    if (!P2P.mq) {
      log(`cannot publish ${obj.k || '?'} — no broker connection`, 'error');
      return;
    }
    try {
      P2P.mq.publish(topic, await p2pSeal(obj));
      if (obj.k && obj.k !== 'hello') log(`-> sent ${obj.k}`, 'debug');
    } catch (err) {
      log(`publish ${obj.k || '?'} failed: ${err.message}`, 'error');
    }
  }
  const p2pSend = (target, signal) =>
    p2pPublish(p2pPeerTopic(target), { from: state.participantId, ...signal });
  const p2pPeerName = (id) => state.people.get(id)?.name || P2P.peers.get(id)?.name || 'peer';
  function p2pHello() {
    return p2pPublish(p2pRoomTopic(), {
      k: 'hello',
      id: state.participantId,
      name: state.name,
      stream: state.share
        ? {
            id: state.share.streamId,
            profile: state.share.profile,
            audio: state.share.media.getAudioTracks().length > 0,
          }
        : null,
      camera: state.camera ? { id: state.camera.streamId, profile: state.camera.profile } : null,
    });
  }
  // Peer announcements are untrusted: derive identifiers locally and keep only known values.
  function safeStream(value, kind) {
    if (!value || typeof value !== 'object') return null;
    return {
      profile: Object.hasOwn(QUALITY, value.profile) ? value.profile : '720p30',
      audio: kind === 'screen' && value.audio === true,
    };
  }

  async function p2pOnRoomMessage(msg) {
    if (typeof msg.id !== 'string' || !PEER_ID_RE.test(msg.id)) return;
    if (msg.k === 'hello') {
      if (msg.id === state.participantId) return;
      const known = P2P.peers.get(msg.id);
      const stream = safeStream(msg.stream, 'screen');
      const camera = safeStream(msg.camera, 'camera');
      if (known?.stream && !stream) p2pCloseIn(msg.id, 'screen');
      if (known?.camera && !camera) p2pCloseIn(msg.id, 'camera');
      P2P.peers.set(msg.id, {
        id: msg.id,
        name: safeP2PName(msg.name),
        stream,
        camera,
        firstSeen: known?.firstSeen || Date.now(),
        at: Date.now(),
      });
      p2pRebuild();
      if (!known)
        await p2pHello().catch((error) =>
          log('Could not reply to room greeting: ' + error.message, 'debug'),
        );
    } else if (msg.k === 'gone') {
      P2P.peers.delete(msg.id);
      p2pClosePeer(msg.id);
      p2pRebuild();
    }
  }
  const safeP2PName = (v) => cleanName(v) || t('common.guest');

  function p2pReap() {
    if (!P2P.mq) return;
    if (Date.now() - P2P.resumedAt < P2P_GONE_MS) return;
    const cutoff = Date.now() - P2P_GONE_MS;
    let changed = false;
    for (const [id, peer] of P2P.peers) {
      if (peer.at >= cutoff) continue;
      if (p2pLinked(id)) {
        peer.at = Date.now();
        continue;
      }
      P2P.peers.delete(id);
      p2pClosePeer(id);
      changed = true;
    }
    if (changed) p2pRebuild();
  }
  function p2pStreamAnnouncement(ownerId, ownerName, stream, kind = 'screen') {
    const camera = kindOf(kind) === 'camera';
    return {
      id: `${ownerId}-${camera ? 'camera' : 'share'}`,
      kind: camera ? 'camera' : 'screen',
      ownerId,
      ownerName,
      profile: stream.profile,
      audio: !camera && Boolean(stream.audio),
      sessionId: camera ? `p2p:${ownerId}:camera` : `p2p:${ownerId}`,
      videoTrackName: 'p2p-video',
      audioTrackName: !camera && stream.audio ? 'p2p-audio' : null,
      mode: 'p2p',
      p2p: true,
    };
  }

  function p2pRebuild() {
    const participants = [
      { id: state.participantId, name: state.name, joinedAt: P2P.joinedAt, mode: 'p2p' },
      ...[...P2P.peers.values()].map((p) => ({
        id: p.id,
        name: p.name,
        joinedAt: p.firstSeen,
        mode: 'p2p',
      })),
    ];
    const streams = [];
    for (const peer of P2P.peers.values()) {
      if (peer.stream) streams.push(p2pStreamAnnouncement(peer.id, peer.name, peer.stream));
      if (peer.camera)
        streams.push(p2pStreamAnnouncement(peer.id, peer.name, peer.camera, 'camera'));
    }
    for (const conn of P2P.in.values()) {
      if (streams.some((st) => st.ownerId === conn.peer && st.kind === conn.kind)) continue;
      if (!conn.pc || conn.pc.connectionState === 'closed' || conn.pc.connectionState === 'failed')
        continue;
      const peer = P2P.peers.get(conn.peer);
      streams.push(
        p2pStreamAnnouncement(
          conn.peer,
          peer?.name || 'peer',
          (conn.kind === 'camera' ? peer?.camera : peer?.stream) || {
            profile: conn.kind === 'camera' ? '720p30' : '720p60',
            audio: false,
          },
          conn.kind,
        ),
      );
    }
    if (state.share) {
      streams.push(
        p2pStreamAnnouncement(state.participantId, state.name, {
          profile: state.share.profile,
          audio: state.share.media.getAudioTracks().length > 0,
        }),
      );
    }
    if (state.camera)
      streams.push(
        p2pStreamAnnouncement(
          state.participantId,
          state.name,
          { profile: state.camera.profile, audio: false },
          'camera',
        ),
      );
    const signature = JSON.stringify([participants.map((p) => [p.id, p.name]), streams]);
    if (signature === P2P.signature) return;
    P2P.signature = signature;
    reconcileSnapshot({ rev: ++P2P.rev, participants, streams }, 'p2p').catch((err) =>
      log(`p2p reconcile: ${err.message}`, 'warn'),
    );
  }
  async function p2pOfferTo(peerId, kind = 'screen') {
    kind = kindOf(kind);
    const share = localShare(kind);
    if (!share || peerId === state.participantId) return;
    p2pCloseOut(peerId, kind);
    const pc = new RTCPeerConnection({ iceServers: P2P_ICE });
    const entry = { pc, queue: [], connectionId: randomId(12), peer: peerId, kind };
    P2P.out.set(linkKey(peerId, kind), entry);
    entry.dc = p2pWireChannel(peerId, pc.createDataChannel('ss-presence', { ordered: true }));
    for (const track of share.media.getTracks()) pc.addTrack(track, share.media);
    const q =
      kind === 'camera'
        ? { bitrate: 1_500_000, fps: 30 }
        : QUALITY[share.profile] || QUALITY['720p60'];
    for (const sender of pc.getSenders()) {
      if (sender.track?.kind !== 'video') continue;
      try {
        const params = sender.getParameters();
        params.encodings = [{ maxBitrate: q.bitrate, maxFramerate: q.fps }];
        await sender.setParameters(params);
      } catch {}
    }
    entry.seen = new Set();
    pc.onicecandidate = (e) => {
      if (!e.candidate) {
        log(
          `ICE gathering done for ${p2pPeerName(peerId)}: ${[...entry.seen].join(', ') || 'NO CANDIDATES'}`,
        );
        return;
      }
      entry.seen.add(e.candidate.type || '?');
      p2pQueueCandidate(peerId, e.candidate.toJSON(), entry.connectionId);
    };
    pc.oniceconnectionstatechange = () =>
      log(`ICE -> ${pc.iceConnectionState} (to ${p2pPeerName(peerId)})`, 'debug');
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        log(`connected to ${p2pPeerName(peerId)}`);
        pc.getStats()
          .then((st) =>
            st.forEach((r) => {
              if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') {
                st.forEach((c) => {
                  if (c.id === r.localCandidateId && c.candidateType === 'relay')
                    log(
                      `routed through a TURN relay (${c.protocol || '?'}) — direct path unavailable`,
                      'warn',
                    );
                });
              }
            }),
          )
          .catch(() => {});
      }
      if (pc.connectionState === 'failed') {
        log(`direct route to ${p2pPeerName(peerId)} failed — no usable ICE path`, 'error');
        p2pCloseOut(peerId, kind);
      }
    };
    log(`building ${kind} offer for ${p2pPeerName(peerId)} (${pc.getSenders().length} tracks)`);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await p2pSend(peerId, {
      k: 'offer',
      s: kind,
      connectionId: entry.connectionId,
      sdp: offer.sdp,
    });
    log(`offer sent to ${p2pPeerName(peerId)}`);
  }

  async function p2pAcceptOffer(ownerId, sdp, connectionId, kind = 'screen') {
    kind = kindOf(kind);
    if (typeof sdp !== 'string' || typeof connectionId !== 'string' || sdp.length > 200_000) return;
    const ann = [...state.streams.values()].find(
      (a) => a.ownerId === ownerId && kindOf(a.kind) === kind,
    );
    const entry = ann ? state.subs.get(ann.id) : null;
    if (!ann) {
      log(`offer from ${p2pPeerName(ownerId)} but no ${kind} announced by them`, 'warn');
      return;
    }
    if (!entry) {
      log(`offer from ${ann.ownerName} but we are not watching that stream`, 'warn');
      return;
    }
    p2pCloseIn(ownerId, kind);
    const pc = new RTCPeerConnection({ iceServers: P2P_ICE });
    const key = ownerId + ':' + connectionId;
    const early = P2P.earlyIce.get(key);
    P2P.earlyIce.delete(key);
    const conn = { pc, connectionId, queue: early?.candidates || [], peer: ownerId, kind };
    P2P.in.set(linkKey(ownerId, kind), conn);
    const tile = state.tiles.get(ann.id);
    pc.ondatachannel = (e) => {
      conn.dc = p2pWireChannel(ownerId, e.channel);
    };
    pc.ontrack = (e) => {
      if (!tile) return;
      clearTimeout(entry.stall);
      if (e.track.kind === 'video') {
        for (const old of entry.videoMedia.getVideoTracks()) entry.videoMedia.removeTrack(old);
        entry.videoMedia.addTrack(e.track);
        tile.video.srcObject = entry.videoMedia;
        tile.video.play().catch(() => {});
        tile.note.classList.add('hidden');
        tile.lastFrameAt = Date.now();
        log(`receiving video from ${ann.ownerName} (direct)`);
      } else {
        entry.audioMedia = new MediaStream([e.track]);
        receiveSharedAudio(tile, entry.audioMedia);
      }
    };
    conn.seen = new Set();
    pc.onicecandidate = (e) => {
      if (!e.candidate) {
        log(
          `ICE gathering done for ${ann.ownerName}: ${[...conn.seen].join(', ') || 'NO CANDIDATES'}`,
        );
        return;
      }
      conn.seen.add(e.candidate.type || '?');
      p2pQueueCandidate(ownerId, e.candidate.toJSON(), conn.connectionId);
    };
    pc.oniceconnectionstatechange = () =>
      log(`ICE -> ${pc.iceConnectionState} (from ${ann.ownerName})`, 'debug');
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected')
        log(`direct connection to ${ann.ownerName} established`);
      if (pc.connectionState !== 'failed' || !tile) return;
      log(`direct route from ${ann.ownerName} failed`, 'error');
      tile.note.textContent = t('tile.noDirectRoute');
      tile.note.classList.remove('hidden');
    };
    await pc.setRemoteDescription({ type: 'offer', sdp });
    log(`accepted offer from ${ann.ownerName}, ${conn.queue.length} queued candidates`);
    for (const cand of conn.queue.splice(0)) {
      try {
        await pc.addIceCandidate(cand);
      } catch {}
    }
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await p2pSend(ownerId, {
      k: 'answer',
      s: kind,
      connectionId: conn.connectionId,
      sdp: answer.sdp,
    });
    log(`answer sent to ${ann.ownerName}`);
  }

  async function p2pOnSignal(from, raw) {
    let sig;
    try {
      sig = typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch {
      return;
    }
    if (!sig || typeof sig !== 'object' || !PEER_ID_RE.test(String(from))) return;
    const kind = kindOf(sig.s);
    if (sig.k !== 'ice') log(`<- got ${sig.k} (${kind}) from ${p2pPeerName(from)}`, 'debug');
    if (sig.k === 'want') {
      if (!localShare(kind)) {
        log(`${p2pPeerName(from)} asked to watch, but our ${kind} is not shared`, 'warn');
        return;
      }
      try {
        await p2pOfferTo(from, kind);
      } catch (err) {
        log(`could not offer to ${p2pPeerName(from)}: ${err.message}`, 'error');
      }
      return;
    }
    if (sig.k === 'bye') {
      p2pCloseOut(from, kind);
      return;
    }
    if (sig.k === 'offer') {
      await p2pAcceptOffer(from, sig.sdp, sig.connectionId, kind);
      return;
    }
    if (sig.k === 'answer') {
      const out = P2P.out.get(linkKey(from, kind));
      if (!out) {
        log(`answer from ${p2pPeerName(from)} with no matching connection`, 'warn');
        return;
      }
      if (sig.connectionId && sig.connectionId !== out.connectionId) return;
      if (out.pc.signalingState === 'stable') {
        log(`answer from ${p2pPeerName(from)} ignored (already stable)`, 'warn');
        return;
      }
      await out.pc.setRemoteDescription({ type: 'answer', sdp: sig.sdp });
      for (const cand of out.queue.splice(0)) {
        try {
          await out.pc.addIceCandidate(cand);
        } catch {}
      }
      return;
    }
    if (sig.k === 'ice') {
      const candidates = entriesFor(from);
      const conn = sig.connectionId
        ? candidates.find((c) => c.connectionId === sig.connectionId)
        : candidates.length === 1
          ? candidates[0]
          : null;
      const cands = (Array.isArray(sig.cands) ? sig.cands : sig.cand ? [sig.cand] : []).slice(
        0,
        64,
      );
      if (!conn) {
        if (!sig.connectionId) return;
        const now = Date.now();
        for (const [key, value] of P2P.earlyIce)
          if (now - value.at > 10000) P2P.earlyIce.delete(key);
        if (P2P.earlyIce.size >= 32) return;
        const key = from + ':' + sig.connectionId;
        const pending = P2P.earlyIce.get(key) || { at: now, candidates: [] };
        pending.candidates.push(...cands.slice(0, 64 - pending.candidates.length));
        P2P.earlyIce.set(key, pending);
        return;
      }
      for (const cand of cands) {
        if (!conn.pc.remoteDescription) {
          conn.queue.push(cand);
          continue;
        }
        try {
          await conn.pc.addIceCandidate(cand);
        } catch {}
      }
    }
  }
  async function subscribeP2P(ann) {
    const kind = kindOf(ann.kind);
    log(`watching ${ann.ownerName} ${kind} (direct)`);
    const videoMedia = new MediaStream();
    const entry = {
      videoMedia,
      audioMedia: null,
      stall: null,
      strikes: 0,
      subscribedAt: Date.now(),
      attempt: (state.subAttempts.get(ann.id) || 0) + 1,
      target: {
        sessionId: ann.sessionId || `p2p:${ann.ownerId}`,
        videoTrackName: 'p2p-video',
        audioTrackName: ann.audio ? 'p2p-audio' : null,
      },
      subs: [
        {
          unsubscribe: () => {
            p2pSend(ann.ownerId, { k: 'bye', s: kind });
            p2pCloseIn(ann.ownerId, kind);
          },
        },
      ],
    };
    state.subs.set(ann.id, entry);
    state.subAttempts.set(ann.id, entry.attempt);
    const tile = showLiveTile(ann, videoMedia);
    tile.note.textContent = t('tile.connectingDirect');
    tile.note.classList.remove('hidden');
    entry.stall = setTimeout(() => {
      if (entry.videoMedia.getVideoTracks().length) return;
      log(`no direct route to ${ann.ownerName} after 20s`, 'error');
      tile.note.textContent = t('tile.needsRelay');
    }, 20000);
    await p2pSend(ann.ownerId, { k: 'want', s: kind });
  }

  async function p2pAnnounceShare(share) {
    const kind = kindOf(share?.kind);
    await p2pHello();
    p2pRebuild();
    log(`announced ${kind} to room (peer-to-peer)`);
    setStatus('status.sharingP2P', 'ok');
    for (const entry of [...P2P.out.values()])
      if (entry.kind === kind) await p2pOfferTo(entry.peer, kind);
  }

  async function p2pConnectBroker() {
    let lastError = null;
    for (let attempt = 0; attempt < P2P_BROKERS.length; attempt++) {
      const url = P2P_BROKERS[(P2P.brokerIndex + attempt) % P2P_BROKERS.length];
      const host = new URL(url).host;
      try {
        log(`connecting to rendezvous ${host}`);
        const client = await mqttConnect(url, (topic, bytes) => {
          if (topic === null) {
            if (P2P.active) p2pBrokerLost();
            return;
          }
          p2pOpen(bytes)
            .then((msg) => {
              if (topic === p2pRoomTopic()) return p2pOnRoomMessage(msg);
              if (msg.from && msg.from !== state.participantId) return p2pOnSignal(msg.from, msg);
            })
            .catch((err) => {
              if (err?.name === 'OperationError') return;
              log(`signal handler: ${err.message}`, 'error');
            });
        });
        P2P.brokerIndex = (P2P.brokerIndex + attempt) % P2P_BROKERS.length;
        P2P.mq = client;
        P2P.resumedAt = Date.now();
        client.subscribe(p2pRoomTopic());
        client.subscribe(p2pPeerTopic(state.participantId));
        log(`rendezvous ready (${host})`);
        const now = Date.now();
        for (const peer of P2P.peers.values()) peer.at = now;
        p2pHello().catch(() => {});
        return;
      } catch (err) {
        lastError = err;
        log(`${host} unavailable: ${err.message}`, 'warn');
      }
    }
    throw lastError || new Error('no rendezvous broker reachable');
  }

  function p2pBrokerLost() {
    if (!P2P.active || state.leaving) return;
    log('rendezvous connection dropped — trying the next broker', 'warn');
    for (const q of P2P.iceOut.values()) {
      clearTimeout(q.timer);
      q.timer = null;
      q.cands.length = 0;
    }
    setStatus('status.reconnectingP2P', 'warn');
    P2P.mq = null;
    P2P.brokerIndex += 1;
    setTimeout(
      () => {
        if (!P2P.active || state.leaving) return;
        p2pConnectBroker()
          .then(() => {
            setStatus(
              state.share || state.camera ? 'status.sharingP2P' : 'status.connectedP2P',
              'ok',
            );
            return p2pHello();
          })
          .catch((err) => {
            log(`rendezvous unreachable: ${err.message}`, 'error');
            setStatus('status.p2pOffline', 'bad');
            p2pBrokerLost();
          });
      },
      2000 + Math.floor(Math.random() * 2000),
    );
  }

  async function enterP2PMode(reason) {
    if (P2P.active) return;
    P2P.active = true;
    log(`switching to peer-to-peer (${reason})`, 'warn');
    clearInterval(state.pollTimer);
    state.pollTimer = null;
    clearInterval(state.budgetTimer);
    state.budgetTimer = null;
    clearInterval(state.heartbeat);
    state.heartbeat = null;
    clearInterval(state.livenessTimer);
    state.livenessTimer = null;
    clearTimeout(state.reconnectTimer);
    state.reconnectTimer = null;
    state.socketSeq++;
    try {
      state.ws?.close(4002, 'p2p-fallback');
    } catch {}
    state.ws = null;
    state.appliedRev = 0;
    state.budgetBlocked = false;
    $('budgetBanner').classList.add('hidden');
    updateCaptureAvailability();
    $('budget').textContent = t('budget.direct');
    $('budget').className = 'budget';
    state.participantId = state.participantId || crypto.randomUUID();
    state.token = 'p2p';
    P2P.joinedAt = Date.now();
    P2P.signature = '';
    await p2pDeriveRoom(state.roomId);
    await p2pConnectBroker();

    updateCaptureAvailability();
    setStatus('status.connectedP2P', 'ok');
    log(`joined over peer-to-peer as ${state.name}`);
    toast(t('toast.directConnected'));

    await p2pHello();
    p2pRebuild();
    P2P.helloTimer = setInterval(() => p2pHello().catch(() => {}), P2P_HELLO_MS);
    P2P.reapTimer = setInterval(p2pReap, 4000);
    P2P.wireTimer = setInterval(p2pKeepalive, 4000);
  }

  function p2pShutdown() {
    const client = P2P.mq;
    P2P.active = false;
    clearInterval(P2P.helloTimer);
    clearInterval(P2P.reapTimer);
    clearInterval(P2P.wireTimer);
    for (const q of P2P.iceOut.values()) clearTimeout(q.timer);
    P2P.iceOut.clear();
    P2P.earlyIce.clear();
    p2pCloseAllOutbound();
    for (const entry of [...P2P.in.values()]) p2pCloseIn(entry.peer, entry.kind);
    try {
      p2pPublish(p2pRoomTopic(), { k: 'gone', id: state.participantId });
    } catch {}
    setTimeout(() => {
      try {
        client?.close();
      } catch {}
    }, 150);
    P2P.mq = null;
  }

  return {
    P2P,
    p2pShutdown,
    p2pHello,
    p2pRebuild,
    p2pBrokerLost,
    p2pAnnounceShare,
    subscribeP2P,
    p2pCloseAllOutbound,
    enterP2PMode,
  };
}
