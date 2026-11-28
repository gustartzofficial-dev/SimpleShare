# Website 6.3.2 validation

- ESLint, all 106 unit tests and the production build passed.
- Regression tests cover late relay candidates with stale native SDP, MID placement, deduplication, bounded empty gathering and connection closure.
- The reported Arch/AppImage log shows accepted TURN/session/track requests, gathering finishing about 15 seconds after answer submission, no ICE connection and repeated 45-second session replacement.
- Source review found that PartyTracks sent the original offer/current answer without gathering; the native adapter emits late candidates without refreshing its local-description snapshot.
- Live SFU verification has not passed; it must not be represented as confirmed playback on Arch. The added integration test and its failures are recorded at https://github.com/gustartzofficial-dev/SimpleShare-Desktop/actions/runs/46105382187. The candidate-loss regression is reproduced and fixed by the unit tests, but the affected Arch machine must retest the deployed frontend.
- Physical Arch/Wayland testing remains outside this Windows host; the affected tester should verify the deployed frontend on their machine.

Final live-SFU result: the synthetic browser publisher connected, but the Linux receiver remained in connectionState connecting / iceConnectionState checking, with zero decoded frames and no visible video. Candidate hydration alone is insufficient. Further investigation of the native ICE transport is required. No production deployment or new desktop release was made.
