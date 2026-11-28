import test from 'node:test';
import assert from 'node:assert/strict';
import { completeLocalDescription, includeIceCandidates } from '../public/lib/ice-gather.js';
const sdp = 'v=0\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\na=mid:video\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=mid:audio\r\n';
const relay = { candidate: 'candidate:relay 1 udp 10 203.0.113.8 4000 typ relay', sdpMid: 'video', sdpMLineIndex: 0 };
function peer() {
  const pc = new EventTarget();
  Object.assign(pc, { connectionState: 'new', iceGatheringState: 'new',
    async setLocalDescription(description) { this.localDescription = description; this.iceGatheringState = 'gathering'; },
    emitCandidate(value) { const event = new Event('icecandidate'); event.candidate = value; this.dispatchEvent(event); },
  });
  return pc;
}
test('non-trickle SDP waits for late relay candidates even when adapter SDP stays stale', async () => {
  const pc = peer();
  let returned = false;
  const waiting = completeLocalDescription(pc, { type: 'answer', sdp }).then((value) => { returned = true; return value; });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(returned, false);
  pc.emitCandidate(relay);
  pc.iceGatheringState = 'complete';
  pc.dispatchEvent(new Event('icegatheringstatechange'));
  const answer = await waiting;
  assert.match(answer.sdp, /typ relay\r\na=end-of-candidates\r\nm=audio/);
  assert.equal(pc.localDescription.sdp, sdp);
});
test('candidate hydration preserves MID placement, deduplicates and keeps end marker last', () => {
  const first = includeIceCandidates({ type: 'offer', sdp }, [relay, { ...relay, sdpMid: 'audio' }], true);
  const second = includeIceCandidates(first, [relay], true);
  assert.equal(first.sdp, second.sdp);
  assert.equal((second.sdp.match(/typ relay/g) || []).length, 2);
  assert.match(second.sdp, /a=mid:audio\r\na=candidate:relay/);
});
test('gathering has a bounded timeout and rejects an empty candidate answer', async () => {
  await assert.rejects(completeLocalDescription(peer(), { type: 'answer', sdp }, 10), /no network candidates/);
});
test('an early close aborts ICE preparation rather than sending an empty answer', async () => {
  const pc = peer();
  const waiting = completeLocalDescription(pc, { type: 'answer', sdp });
  pc.connectionState = 'closed';
  pc.dispatchEvent(new Event('connectionstatechange'));
  await assert.rejects(waiting, /closed during ICE/);
});
