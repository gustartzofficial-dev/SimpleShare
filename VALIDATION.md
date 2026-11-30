# Website 6.3.3 validation — 2026-11-30

- ESLint, all 109 unit tests and the production build passed.
- New allocation tests cover delayed creation, concurrent video/audio allocation reuse, cancelled pending allocation cleanup and receiving-session reuse.
- Live Cloudflare test passed using the actual PartyTracks publishing implementation, synthetic video/audio and an isolated room. An intentional 22-second preparation delay finished before the SFU session was allocated. Both tracks published on one connected session; allocation followed preparation by 545ms and the publish request followed allocation by 1054ms. See LIVE_PUBLISH_RESULT.json.
- This patch addresses the cross-client publishing regression. Linux-specific live receive-only playback remains a separate unresolved investigation; this hotfix does not claim to resolve that issue.
