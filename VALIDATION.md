# Validation — SimpleShare 6.3.0

Linux container, 2026-11-23, Node.js 22. ESLint, the reference checker, 102 Node regressions (Worker, media, audio, i18n, saved rooms, name hygiene) and the production build passed.

Browser checks ran in Chrome (system Chrome through Playwright) for the desktop project and Chrome mobile emulation for the phone project: 77 of 80 passed. The same 3 cases fail identically on the unmodified 6.2.2 source in this environment (two WebKit-only phone expectations run here under Chrome emulation, and one multi-session SFU media fixture), so they are environmental, not regressions. Firefox and WebKit were not available here.

New browser coverage: a direct room carrying one person’s screen and camera to another browser at the same time, decoding both pictures (640×360 screen, 320×240 camera), then stopping only the camera while the screen keeps playing; camera announcements use the owner-derived camera id; the Audio switch as preference and as live mute; automatic language from the browser, manual switching and persistence; saving, listing, renaming and removing rooms (with HTML-like names rendered as text); the Windows card only on the Windows landing page and never in rooms or the desktop app; and no Content-Security-Policy violations on the home page or the room preview.

Not verified here: a deployed Cloudflare SFU (no credentials in this environment), real cameras, Firefox/Safari, or physical phones. Deploy the Worker before the frontend.

## Previous release validation

# Validation — SimpleShare 6.2.2

Windows, 2026-11-03. ESLint, 86 Node regressions and production build passed. Browser checks cover late/changing audio without video reload, first-decoded-frame replacement, latest-announcement coalescing, cancellation, stale publisher audio, transient/completed ICE recovery, and suppression of closed-session probes. Existing media/audio/control regressions also ran in Chromium and Firefox. One Firefox fixture teardown hit a browser protocol error during a concurrent native run; its assertions passed, and the final serial interoperability/direct-mode run passed in both browsers.

Real native-to-browser check: Electron Windows capture plus selected-process application audio was sent over local WebRTC to a separate headless Chromium browser. It decoded 77 video frames during a three-second measurement, audio RMS 0.01065, connection remained connected. A separate unselected audio process measured zero. This is a local fixture check, not a prolonged real-world Cloudflare/NAT/game soak test.

The media-specific native run omits Windows pin-state verification. The independent regular native suite's always-on-top assertion did not pass in this environment and remains in that suite; no desktop runtime or portable executable was changed by 6.2.2.

The live production frontend was verified as 6.2.1 before this change. No production room was joined and no deployment was performed. Redeploy the frontend to activate this update.

## Previous release validation

# Validation — SimpleShare 6.2.1 / Desktop 0.1.1

Checked on Windows, 2026-11-03. ESLint, 85 Node regressions and production build passed. The selected Chromium/Firefox cases cover media continuity, publisher/receiver isolation, capture replacement, scoped display audio, listening settings and secondary audio. The Firefox loopback media fixture initially failed to establish ICE, then passed in an isolated run. Desktop source and packaged executable passed actual Windows video capture, selected-process sound and unrelated-process exclusion, smaller picker visibility/cancel/reopen, display video with selected-app audio, compact controls and teardown. Packaged 0.1.1 also opened the production homepage with the native adapter. No production room was joined. Zenless has not been tested locally. See desktop/VALIDATION.md.

## Previous release validation

# Validation — SimpleShare 6.2.0

Checked locally on Windows on 2026-11-01 with Node.js 24.19.0.

| Check                                | Result                                                                                                                                                                                      |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ESLint and production frontend build | Passed                                                                                                                                                                                      |
| Node regressions                     | 85 passed                                                                                                                                                                                   |
| Worker bundle dry run                | Passed; no deployment                                                                                                                                                                       |
| Browser checks                       | 52 distinct selected cases passed across final targeted runs in Chromium, Firefox and WebKit phone                                                                                          |
| Audio recovery                       | Both desktop engines verify mute and zero across repeated source replacement, tile recreation, and reload; master controls preserve individual silence; stale playback failures are ignored |
| Actual local WebRTC                  | Both desktop engines exchange video/audio in both directions; a watched stream remains muted at zero while the second stream starts and stops                                               |
| Phone audio controls                 | WebKit native muted state remains true at zero after source replacement and master changes                                                                                                  |
| Owner console                        | Sign-in/reset/schedule/message workflow plus maintenance enable, persisted text, reload and disable; accessibility and narrow layout checks passed                                          |
| Notifications                        | Fixed top-right placement leaves stage geometry unchanged; stale revisions cannot restore cleared notices; homepage maintenance, dismissal, expiry and text safety passed                   |
| Existing behavior                    | Selected stream continuity, focus/controls, waiting tiles, phone layout/settings and accessibility checks passed                                                                            |

The selected browser cases comprise 8 desktop listening/notice tests, 6 desktop admin tests, 6 desktop media-session tests, 23 refinement cases across desktop/phone, 7 WebKit phone cases and 2 real local direct-media cases. The initial two listening tests tried to click controls while they were faded out; explicit tile focus fixed the test setup, and both cases passed on rerun. The Windows WebKit build exposes neither AudioContext nor webkitAudioContext: the phone zero-volume regression therefore verifies native mute safety using the existing viewer fixture, while Node regressions cover the iOS gain path. These checks do not claim physical iPhone audio capture or speaker-output measurement.

Visual inspection includes the narrow owner console and the new top-right phone popup. Source inspection confirms Cloudflare and direct receive paths both call the shared attachment function and apply preferences before assigning an autoplaying source. Per-stream intent is separate from the effective media-element state and browser autoplay failure. Master level changes use the same gain path as per-stream changes.

Maintenance is a warning mode, not a service shutdown: joining, sharing, quota handling and existing media remain available. It is owner-authenticated, persisted and audited. Announcements/maintenance normally propagate within 60 seconds; network loss or browser background throttling can delay delivery.

The changed-files-only release is computed against the saved 6.1.0 manifest, not the old Git baseline. The full and incremental copies and ZIP entries are hash-checked against the final working files. No credentials, local browser state, caches, dependencies or test artifacts are included. No production deployment, maintenance change, message publication or counter reset was performed.

---

## Earlier validation — SimpleShare 6.1.0

Checked locally on Windows on 2026-10-29 with Node.js 24.19.0.

| Check                          | Result                                                                                                                                                                         |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ESLint                         | Passed, no reported errors or warnings                                                                                                                                         |
| Node regression tests          | 81 passed, including 19 new billing/admin regressions                                                                                                                          |
| Production frontend build      | Passed                                                                                                                                                                         |
| Prettier source formatting     | Passed                                                                                                                                                                         |
| Worker source syntax checks    | Passed                                                                                                                                                                         |
| Wrangler deploy dry run        | Passed; no publish performed                                                                                                                                                   |
| Owner console browser checks   | 6 passed across Chromium and Firefox: complete sign-in/settings/reset/message/removal/logout workflow, narrow layout, accessibility, announcement text safety/dismissal/expiry |
| WebKit phone checks            | 6 passed: long owner announcement, landing portrait/landscape, room controls, accessibility and audio-source settings                                                          |
| Real local direct media checks | 2 passed across Chromium and Firefox: bidirectional video, both room members receiving an owner message, clean stop and leave                                                  |
| Local Workers runtime          | Login, authenticated status, billing day change, atomic reset, announcement publish/remove and revoked logout verified through Wrangler local HTTP endpoints                   |
| Visual inspection              | Desktop owner console, narrow owner console and phone announcement screenshots inspected                                                                                       |
| Production observation         | Read-only /api/budget returned 900.097 / 900 GB, blocked true, basis rolling, windowStart 2026-09-28, today 2026-10-29                                                         |

Monthly tests cover automatic reopening at the exact cycle boundary, custom billing-day migration of existing buckets, leap years/month ends/year rollover, delayed traffic across resets, concurrent meter updates, blocked room/Worker cache refresh, and enforcement on both legacy and current media endpoints. Admin tests cover missing/weak secret, password failure/rate limit persistence, secure cookie attributes, authorization on every action, session expiry/logout/password rotation, same-origin checks, request validation and announcement propagation to separate room objects.

The 14 browser checks above are the selected suite for this update; the historical full-suite results below refer to earlier revisions. Initial Windows sandbox browser startup failures were resolved by running the authorized local browsers with the required process permissions. A sign-in startup race found during browser checks was fixed before the final passing run.

This is an application estimate with a configurable billing day, not a provider billing integration. The actual Cloudflare billing-period start still needs to be selected by the owner; a due date is not enough to identify it. No production credentials, private invoice data, deployment, live counter reset or production global message was used. Updated room clients must refresh after deployment. Normal announcement and unblock propagation is within 60 seconds; offline/throttled browser tabs may take longer.

Release files are copied from the checked working project into release/SimpleShare-v6.1.0, excluding dependencies, caches, credentials and test artifacts. The sibling ZIP is checked entry by entry against the source copy.

---

# Earlier validation — SimpleShare 6.0.0

Checked locally on Windows on 2026-10-05, with audio/continuity follow-up on 2026-10-06 with Node.js 24.19.0.

| Check                            | Result                                                                                                                                |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| ESLint                           | Passed, no reported errors or warnings                                                                                                |
| Node regression tests            | 62 passed                                                                                                                             |
| Production frontend build        | Passed                                                                                                                                |
| Prettier source formatting       | Passed                                                                                                                                |
| Browser checks                   | Latest follow-up: 27 passed (11 Chromium, 11 Firefox, 5 WebKit phone); direct sharing also passed in both desktop browsers            |
| Automated accessibility          | No axe violations for the tested WCAG A/AA rules on home, sample room, and desktop settings in the tested appearances                 |
| Worker syntax checks             | Passed for core and deployed entry                                                                                                    |
| Wrangler deployment dry run      | Passed; no deployment performed                                                                                                       |
| Local workerd runtime smoke      | Passed: Durable Object membership/persistence, 10-person cap, authenticated snapshot, native WebSocket, immediate leave, clean rejoin |
| Dependency audit at installation | npm reported zero known vulnerabilities in root and Worker dependency trees                                                           |

The room refinement follow-up adds overlay visibility, volume popover, iOS gain-path unit coverage, focused thumbnail paging, landscape idle tiles, icon-only branding, and local-preview preservation regressions. The final targeted browser run contains 35 cases. A Firefox screenshot exceeded the earlier 30-second timeout; the affected case was rerun serially with the 60-second test allowance.

## Browser coverage

- Home layout at 320, 390, 768, and 1440 pixels.
- Validated invite navigation, room creation, and missing-configuration errors.
- Network-free labelled sample, settings focus/Escape, appearance persistence, blocked storage, clipboard rejection, and mobile member controls.
- Unsupported mobile capture, double capture requests, track cleanup, picker cancellation, and whole-monitor audio exclusion.
- Actual video exchanged between two local direct-mode browser sessions in Chromium and Firefox, using canvas capture, a simulated MQTT signaling broker, and local WebRTC. Stopping sharing removes the remote tile; leaving updates the roster.
- WebKit phone portrait/landscape layout, viewing controls, settings, accessibility, fading touch controls, volume popover, focus thumbnails, and idle tile actions.
- Snapshot and removal events leave live local capture intact; explicit stop releases its track.
- Focus and grid paging fit the viewing stage without scrollbars, including short landscape viewports.
- Visual inspection of stable desktop/home and phone room screenshots.

## Scope still requiring deployment checks

No production Cloudflare credentials were supplied. The release was not pushed or deployed. Tests do not establish live SFU interoperability, Cloudflare TURN connectivity, public broker/relay uptime, physical phone performance, every browser audio-capture combination, or exact provider billing.

Before reopening a production deployment, update the Worker and frontend together and test on two real devices, including a phone viewer and a restrictive network. Check provider usage separately from the application's conservative estimate.

Local test outputs and screenshots are under work/qa in the working folder. They are excluded from the clean upload package. The repository includes the tests and reproducible check commands.

## Multi-screen reliability hotfix

The supplied log shows `invalid_session_description` (406) before the fourth publication, successful publication at 11:26:12, and `session_error` (410) on subsequent pulls after the shared connection lost connectivity. It also shows TURN discovery returning 404 (`cannot find specified key`). This indicates a failed negotiation/session recovery sequence, not evidence of a four-member service limit.

Code inspection found that PartyTracks 0.0.56 stopped only the first transceiver in a batched close, did not validate close failures, and failed to catch the rejected pull dispatcher promise. The patched client closes all batch members and retires uncertain sessions. One failed source no longer triggers application-wide resets; live decoded still screens are treated as healthy.

The local four-screen browser regression uses the actual patched PartyTracks client and browser WebRTC with a simulated SFU HTTP endpoint backed by another RTCPeerConnection. It receives three video/audio pairs, publishes a fourth video/audio pair, closes one received pair in a batch, and checks continued video frames and live remaining tracks. This is local negotiation coverage, not a deployed Cloudflare load test.

Node regression suite: 41 passed. Lint, formatting, production build, Worker syntax, and Wrangler dry-run passed. Real deployed SFU/TURN verification still requires valid credentials and testing between devices.

The hotfix browser checks cover three received screens plus local video/audio publishing in Chromium and Firefox, batched closure without losing the remaining video, stalled-source isolation, and still-screen preservation. Test videos are visibly positioned so Firefox can render frame callbacks. Earlier fixture timing and overlapping-run server/trace conflicts were resolved by a single isolated run.

Final isolated hotfix browser run: 33 passed (11 Chromium, 11 Firefox, 11 WebKit phone).

## Portrait desktop monitor follow-up

A dedicated portrait layout applies only at widths of 800 CSS pixels or more with portrait orientation and mouse/hover input. Full-width 16:9 screen cells stack in a centered column; focus thumbnails stay adjacent. Narrow phone and landscape desktop layouts retain their existing rules. Lint, all 41 Node tests, and the production build passed. Chromium and Firefox coverage checks stacked card proportions, visible Watch controls, adjacent focus thumbnails, overflow, and resizing back to normal layouts.

## Complete reliability audit

The full local browser run passed 76 of 77 cases and exposed delayed direct-room discovery in Firefox. The immediate greeting reply fixed that issue. The final targeted transport run passed all 14 cases, including both directions of real direct video, three remote screens plus publishing, idle engine disposal, terminal authorization handling, and announcement retry. Combined with the full run, 79 distinct browser cases were verified across runs. Node regression suite: 54 cases.

Live deployed TURN diagnostic: secret bindings present, credential generation rejected, zero TURN URLs. A temporary four-participant live synthetic-video SFU attempt remained connecting with no successful publication; memberships and browsers were cleaned up. This network still needs successful live relay validation after the key/token pair is corrected. See RELIABILITY_AUDIT.md for findings and repair steps.

## Screen-publishing hotfix verification

The zero-byte POST regression failed before the fix (400 instead of 200) and passes after it. All 55 unit tests, lint, formatting, and the rebuilt production frontend pass. The regression also confirms empty track mutations and a `null` JSON session body still return 400 without being forwarded.

The hotfix browser run passed 13 of 14 cases; Firefox's four-screen case timed out during local connection setup, then passed when rerun alone (16 seconds). All four-screen and publishing-request cases are verified across these runs. The Worker deployment dry run also passed; no deployment was performed.

## Corrected upstream session contract

All 56 unit tests, lint, and frontend build pass. The corrected test failed before the fix and passes with an SFU mock that rejects `{}` exactly as the production log reports. Coverage includes no-body, zero-byte and `{}` client requests, empty upstream bodies for both session routes, preservation of SDP offers and authenticated registration, and rejection of malformed/empty mutation requests. Browser code is unchanged by this correction; the prior browser checks do not establish live SFU success. This Worker has not been deployed by the agent; verify the new health revision and actual media after deployment.

## Secondary audio and stream-close follow-up — 2026-10-06

All 62 unit tests pass, including no-SDP closure, preservation of shared transport, partial/already-closed retries, final allocation retirement, stable audio output identity, source gain changes, source-ended cleanup, invalid replacement and late capture disposal. The targeted no-renegotiation test failed before the closure fix. Lint and the production build pass. The final focused browser run passed all 27 checks: 11 Chromium, 11 Firefox, and 5 WebKit phone. An earlier follow-up run also passed both bidirectional direct-sharing checks.

Browser coverage verifies real generated audio energy from the primary and secondary inputs, silence when both gains are zero, stable output/video identity across source changes, picker cancellation, missing audio, whole-screen rejection, and late-capture cleanup. The local SFU test delays forced closure by 500 ms and confirms both surviving videos produce frames during that delay; it does not exchange SDP for closure. Reallocated MID bookkeeping is covered by a unit regression. Desktop settings and WebKit phone home/room accessibility checks report no tested axe violations. Desktop and phone settings screenshots were inspected.

No production deployment or private live-room test was performed for this follow-up. Changes are frontend-only relative to the corrected Worker revision.
