# Website 6.3.1 validation

- ESLint, all 102 unit tests and production build passed.
- Chromium and Firefox checks passed for the Audio panel on desktop and a 390px phone layout.
- Add, change, cancellation and removal preserve the outgoing audio track. Cancellation preserves the previous extra source.
- The native audio-only hook is preferred over a second screen capture.
- Opening Audio leaves the live mute unchanged. Source preference persistence, Escape and focus return passed.
- One initial Chromium navigation timed out during concurrent Rust compilation; the isolated rerun passed.
- Physical device capture and real remote-room network reliability are outside this UI update’s verification.
