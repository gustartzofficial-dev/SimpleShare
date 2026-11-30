// The SFU exchange is non-trickle: late STUN/TURN candidates must travel in SDP.
export function includeIceCandidates(description, candidates, complete = false) {
  const sections = description.sdp.trim().split(/\r?\n(?=m=)/);
  const media = sections.slice(1).map((section) => section.split(/\r?\n/));
  for (const candidate of candidates) {
    if (!candidate?.candidate) continue;
    const mid = candidate.sdpMid;
    const index = mid != null
      ? media.findIndex((lines) => lines.includes(`a=mid:${mid}`))
      : candidate.sdpMLineIndex;
    if (!Number.isInteger(index) || !media[index]) continue;
    const line = `a=${candidate.candidate.replace(/^a=/, '')}`;
    if (!media[index].includes(line)) media[index].push(line);
  }
  return {
    type: description.type,
    sdp: [sections[0], ...media.map((lines) => {
      const end = complete || lines.includes('a=end-of-candidates');
      const cleaned = lines.filter((line) => line && line !== 'a=end-of-candidates');
      if (end && cleaned.some((line) => line.startsWith('a=candidate:')))
        cleaned.push('a=end-of-candidates');
      return cleaned.join('\r\n');
    })].join('\r\n') + '\r\n',
  };
}

// Multi-homed hosts (several adapters/IPv6 addresses) can keep gathering open for
// tens of seconds while dead paths time out; the SFU answer must not wait for them.
const ROUTABLE = /\btyp (?:srflx|relay)\b/;
export async function completeLocalDescription(pc, description, timeout = 5000, settle = 1500) {
  const candidates = [];
  let timer;
  let settleTimer;
  let finish;
  const ready = new Promise((resolve) => { finish = resolve; });
  const candidate = (event) => {
    if (!event.candidate) return finish();
    candidates.push(event.candidate);
    // A routable candidate proves the path; give siblings a short window, then send.
    if (!settleTimer && ROUTABLE.test(event.candidate.candidate || ''))
      settleTimer = setTimeout(finish, settle);
  };
  const changed = () => {
    if (pc.iceGatheringState === 'complete' || pc.connectionState === 'closed') finish();
  };
  pc.addEventListener('icecandidate', candidate);
  pc.addEventListener('icegatheringstatechange', changed);
  pc.addEventListener('connectionstatechange', changed);
  try {
    await pc.setLocalDescription(description);
    if (pc.iceGatheringState !== 'complete' && pc.connectionState !== 'closed') {
      timer = setTimeout(finish, timeout);
      await ready;
    }
    if (pc.connectionState === 'closed') throw new Error('Media connection closed during ICE gathering');
    // Some native adapters emit candidates without updating localDescription.
    const local = pc.localDescription || pc.currentLocalDescription || description;
    const result = includeIceCandidates(local, candidates, pc.iceGatheringState === 'complete');
    if (!/^a=candidate:/m.test(result.sdp))
      throw new Error('ICE gathering produced no network candidates; check STUN/TURN connectivity');
    return result;
  } finally {
    clearTimeout(timer);
    clearTimeout(settleTimer);
    pc.removeEventListener('icecandidate', candidate);
    pc.removeEventListener('icegatheringstatechange', changed);
    pc.removeEventListener('connectionstatechange', changed);
  }
}
