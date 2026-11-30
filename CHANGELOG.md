## 6.3.3 — 2026-11-30

- Allocate publisher SFU sessions after ICE/SDP preparation, then submit the first publication promptly.
- Reuse one allocation across simultaneous screen-video and shared-audio pushes.
- Release a session if publishing is cancelled while its allocation request is still in flight.
- Keep receiving-session behavior and the candidate hydration from 6.3.2.

## 6.3.2 — 2026-11-28

- Wait for bounded ICE gathering before sending publisher offers and subscriber answers to the SFU.
- Include late host, server-reflexive and relay candidates emitted by native adapters whose SDP snapshot does not refresh.
- Preserve candidate MID placement, avoid duplicate candidates, abort closed connections and report empty gathering explicitly.
- Fix deployed through the website; Desktop 0.4.0 and existing Worker/TURN settings remain compatible.

## 6.3.1 — 2026-11-27

- Audio beside Share screen now opens extra audio sources and mixing controls instead of immediately muting the outgoing audio.
- Moved add/change/remove source and mix sliders out of Settings. Kept the source-audio preference inside the Audio panel.
- Added the desktop audio-only picker integration, avoiding a second video capture for extra audio.
- Fixed automatic-language fallback when a supplied browser language list has no supported language.
- Checked keyboard dismissal, focus return and phone-sized layout.

# Release notes

## 6.3.0 / Desktop 0.3.0 — 2026-11-23

- **Camera sharing.** A Camera button in the room shares your webcam as its own picture, next to (or instead of) your screen. Each person can publish one screen and one camera. Cameras never carry a microphone, the self-view is mirrored, and viewers choose to watch a camera like any screen (up to 3 screens and 4 cameras at once). A camera source can be chosen in Settings. Works in Cloudflare rooms and direct rooms.
- **Audio switch in the room bar.** “Include source audio” moved from Settings to an **Audio** switch beside **Share screen**. Before sharing it chooses whether audio is captured; while sharing it mutes or unmutes your outgoing audio live without interrupting the picture.
- **Saved rooms (this device only).** Save and name the current room from the bookmark beside its title. Saved rooms appear under **Your rooms** on the home page, where they can be opened, renamed or removed. Names are stored in the browser and never sent to the room.
- **Languages.** English, Português (Brasil) and Español, chosen automatically from the browser language. A language picker sits in the home page footer and in Settings → Appearance; the choice is remembered.
- **Windows app card.** On Windows browsers, the home page shows a one-time card linking to the latest SimpleShare Desktop release. It never appears inside rooms, on other systems, or inside the desktop app.
- **Security hardening.** Stream ids are now derived from their owner, so a participant can no longer pre-claim another person’s stream id and block them from sharing. Stream, session and track identifiers are validated before they are stored. Participant tokens use constant-time comparison. Names lose control, zero-width and bidirectional-override characters (server and client). WebSocket messages and joins are rate-limited per room, signalling payloads are bounded, and Watch lists only accept streams that exist. Direct-room peers’ announcements are validated and their stream ids derived locally. The website now sends a Content-Security-Policy, frame-ancestors/X-Frame-Options anti-framing (protects screen capture from clickjacking), COOP, HSTS and a tighter Permissions-Policy. People lists are built without HTML strings. `ALLOWED_ORIGINS` is now set in `wrangler.toml`.
- Deploy the **Worker first**, then the frontend. A frontend talking to an older Worker keeps working but disables the Camera button with an explanation.

## 6.2.2 — 2026-11-03

- Keep the same playing video subscription when desktop audio metadata appears, changes or is removed. Preserve listening preferences.
- Prepare replacement video until its first decoded frame while retaining the previous picture. Cancel obsolete preparations and late callbacks when closing a stream; keep retry/resource limits.
- Coalesce rapid stream announcements to their latest state and ignore duplicate received-track notifications.
- Announce publisher audio only when it belongs to the current video session.
- Allow 15 seconds for transient ICE disconnections to recover; failed/closed connections still recover immediately. Completed ICE recovery cancels the retry timer.
- Record negotiation failure reasons before retiring a session. Ignore closed-session ICE probes and identify frontend 6.2.2 in the room log.
- Add real Electron native capture/application audio to a separate browser over local WebRTC, alongside browser playback/handoff regressions.
- Frontend-only runtime update, compatible with desktop 0.1.1. No Worker or secret changes. Desktop source changes are test tooling only.

## 6.2.1 / Desktop 0.1.1 — 2026-11-03

- Isolate SFU publishing and receiving sessions, including lifecycle cleanup and watchdog recovery. Stopping or recovering local capture preserves the receiving connection.
- Replace the desktop room-sized picker with a smaller parented window; guard cancelled and concurrent source selection.
- Support display video plus explicitly selected application-process audio for exclusive-fullscreen games. Preserve the monitor audio privacy guard for ordinary browser capture.
- Keep capture pause/resume, source termination and media/ICE diagnostics locally. Persist important warnings; do not label every publish timeout as a TURN configuration failure.
- Continue video with a warning if native audio initialization fails. No microphone/system-audio fallback.
- Supply a Windows portable preview and changed-source-only upload. Redeploy frontend 6.2.1; no Worker or secret changes. Zenless itself has not been validated locally.

## 6.2.0 — 2026-11-01

- Preserve per-stream mute and zero volume across replacement audio tracks, reconnects, recreated tiles and refreshes. Cloud and direct streams now use one attachment path that applies listening choices before autoplay.
- Separate per-stream levels from master playback controls, retain individual mute choices when master mute is released, and ignore stale playback failures from replaced sources. Persist bounded room/publisher listening preferences locally.
- Replace the in-stage owner banner with independent top-right notification popups that also appear on the homepage, preserve the stream layout and fit mobile screens.
- Add authenticated maintenance-warning settings to the owner console. Enable, edit or disable the warning without interrupting sharing. Reject stale notice revisions after an update or removal.
- Provide both a full release and a changed-files-only upload, compared against the 6.1.0 release manifest. Deploy both the Worker and frontend; existing admin and TURN secrets remain unchanged.

## 6.1.0 — 2026-10-29

- Replace the rolling 31-day bandwidth guard with a monthly UTC billing cycle, configurable from the owner console, with explicit cycle dates and short-month handling.
- Add a private Worker-hosted owner console at `/admin` with rate-limited password authentication, expiring server-side sessions, same-origin action checks, and a persistent change history.
- Add a confirmed manual counter reset that reopens the application, bypasses stale blocked caches, and excludes delayed pre-reset accounting. Preserve the monthly schedule.
- Add expiring plain-text owner messages for all updated rooms on the deployment, including configured direct rooms, with dismissal and early removal.
- Apply the usage guard consistently to legacy and current media APIs; serialize meter mutations and atomically save manual reset state.
- Add monthly migration/rollover, authorization, reset, cross-room announcement, browser accessibility and mobile regressions. No new bindings or migrations; deploy Worker and frontend, and configure `ADMIN_PASSWORD` as a Worker secret.

## 6.0.0 — 2026-10-06 follow-up

- Restored a second tab/app audio source with live screen/extra level controls, one stable mixed outgoing track, cancellation-safe selection and complete capture cleanup.
- Close selected SFU tracks with `force: true` and no SDP exchange so surviving streams retain their transport. Recognize already-closed results, retry unresolved mids in order, and preserve stable sessions on forced-close failures.
- Added actual-browser media continuity and audio source/lifecycle regressions.

## 6.0.0 — 2026-10-05

### Corrected SFU request body

- Omit the upstream body for session creation without an SDP offer. Sending `{}` makes Cloudflare return `decoding_error: Body JSON validation error: sessionDescription`. Corrected both proxy routes and added strict contract regressions.
- The Worker health revision is now `session-body-v2-2026-10-05`.

### Screen-publishing hotfix

- Fixed `Video publish failed: Expected a JSON object.` when an empty session-creation POST arrives as a zero-byte body stream. The frontend now sends `{}` explicitly; the Worker accepts an empty body only for session creation. Malformed JSON and empty track mutations remain rejected.
- Added Worker and Chromium/Firefox request regressions.

### Room refinements

- Made screen overlays disappear while viewing, with hover, tap, and keyboard access.
- Replaced persistent per-screen volume sliders with click/tap-open controls and added iPhone/iPad gain-based attenuation.
- Rebuilt focus around one large screen above compact thumbnails, with page controls instead of stage scrollbars.
- Fixed collapsed idle screen tiles and protected active local previews from stale room snapshots or removal events.
- Simplified the room header to the brand icon and adapted focused viewing to portrait and landscape phone layouts.

### Interface

- Rebuilt the landing page and room with a warm cream, ink, and terracotta visual direction, a custom window mark, editorial typography, and an original CSS illustration.
- Added local light/dark appearance, keyboard/focus improvements, reduced-motion support, phone safe-area spacing, a collapsible member list, and usable touch controls.
- Added an explicitly labelled, network-free sample room.
- Consolidated sharing, listening, appearance, and connection settings.

### Sharing and reliability

- Serialized screen-picker requests and stopped captured tracks immediately when sharing ends.
- Applied quality preferences after source selection for broader browser compatibility.
- Discarded whole-monitor audio even when capture hints are ignored.
- Fixed stale direct-mode tiles after remote sharing stops.
- Preserved explicit transport in invite links and removed silent backend-to-direct switching.
- Added validated invitations, selected-text clipboard fallback, actionable connection errors, bounded activity logs, and better reconnect/subscription cleanup.
- Self-hosted fonts and only the icons used by the application.

### Worker

- Required participant authentication for room snapshots and ICE/media requests.
- Enforced media session ownership, room boundaries for remote subscriptions, one screen per participant, and bounded session/payload sizes.
- Fixed prototype-key authentication, stream/session hijacking, abandoned membership, and reconnect-cap loopholes.
- Added exact configured origin restrictions and protected operator diagnostics.
- Replaced the fixed billing-period override with the conservative rolling usage estimator; retained pending accounting on failure and blocked new media when the meter is unavailable.
- Prevented usage-only ticks from unnecessarily changing room snapshot revisions.
- Consolidated the deployed entry onto the maintained RoomHub and BudgetTracker implementation.

### Maintenance

- Removed obsolete UI, audio, and emulator patch layers.
- Added cross-platform builds, lockfiles, formatting/linting, Node regressions, browser/accessibility tests, and a GitHub verification workflow.
- Rewrote README and added manual upload guidance, validation scope, and asset license notices.
