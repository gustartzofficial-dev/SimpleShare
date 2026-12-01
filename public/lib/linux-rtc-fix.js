// SimpleShare Desktop for Linux runs WebRTC through a Rust engine (str0m) behind
// tauri-plugin-webrtc. str0m only parses a=candidate extensions in the order
// generation, network-id, ufrag, network-cost and silently drops any other order.
// Cloudflare's SFU can send `ufrag` before `generation`, which leaves the engine with
// no SFU candidate: ICE stays at "checking" and no video ever arrives.
// Desktop builds with the same fix mark the prototype with __ssCandidateOrder.
const ORDER = ['generation', 'network-id', 'ufrag', 'network-cost'];

export function fixCandidate(line) {
  const m = /^(a=)?(candidate:.*?)\s*$/.exec(line);
  if (!m) return line;
  const t = m[2].split(/\s+/);
  if (t.length < 8 || t[6] !== 'typ') return line;
  const ext = new Map();
  for (let i = 8; i + 1 < t.length; i += 2) ext.set(t[i], t[i + 1]);
  let out = t.slice(0, 8).join(' ');
  if (ext.has('raddr') && ext.has('rport'))
    out += ` raddr ${ext.get('raddr')} rport ${ext.get('rport')}`;
  if (ext.has('tcptype')) out += ` tcptype ${ext.get('tcptype')}`;
  for (const k of ORDER) if (ext.has(k)) out += ` ${k} ${ext.get(k)}`;
  return (m[1] || '') + out;
}

export function fixSdp(sdp) {
  return sdp
    .split(/(\r?\n)/)
    .map((part) => (part.startsWith('a=candidate:') ? fixCandidate(part) : part))
    .join('');
}

export const linuxRtc = { engine: false, desktopFix: false, siteFix: false };

const proto = globalThis.RTCPeerConnection?.prototype;
if (proto?.__tauriShim) {
  linuxRtc.engine = true;
  linuxRtc.desktopFix = Boolean(proto.__ssCandidateOrder);
  if (!linuxRtc.desktopFix) {
    const setRemote = proto.setRemoteDescription;
    proto.setRemoteDescription = function (desc, ...rest) {
      if (desc && typeof desc.sdp === 'string') {
        this.__ssRawRemoteSdp = desc.sdp;
        const sdp = fixSdp(desc.sdp);
        if (sdp !== desc.sdp) desc = { type: desc.type, sdp };
      }
      return setRemote.call(this, desc, ...rest);
    };
    const addCandidate = proto.addIceCandidate;
    proto.addIceCandidate = function (c, ...rest) {
      if (c && typeof c.candidate === 'string' && c.candidate) {
        const fixed = fixCandidate(c.candidate);
        if (fixed !== c.candidate)
          c = {
            candidate: fixed,
            sdpMid: c.sdpMid,
            sdpMLineIndex: c.sdpMLineIndex,
            usernameFragment: c.usernameFragment,
          };
      }
      return addCandidate.call(this, c, ...rest);
    };
    Object.defineProperty(proto, '__ssCandidateOrder', { value: true });
    linuxRtc.siteFix = true;
  }
}

// One diagnostic line: which fix is active and what the SFU's candidates look like.
export function describeLinuxRtc(pc) {
  if (!linuxRtc.engine) return '';
  const sdp =
    pc?.__ssRawRemoteSdp || pc?.remoteDescription?.sdp || pc?.currentRemoteDescription?.sdp || '';
  const cands = sdp.split(/\r?\n/).filter((l) => l.startsWith('a=candidate:'));
  return (
    `Linux engine: desktop fix=${linuxRtc.desktopFix ? 'yes' : 'no'}, website fix=${linuxRtc.siteFix ? 'yes' : 'no'}, ` +
    `SFU ice-lite=${/^a=ice-lite/m.test(sdp) ? 'yes' : 'no'}, SFU candidates=${cands.length}` +
    (cands.length ? ': ' + cands.slice(0, 3).join(' | ') : '')
  );
}
