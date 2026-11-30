# SimpleShare

Version 6.3.3 corrects the publishing order: the publisher prepares its offer and gathers candidates before allocating the Cloudflare SFU session. This avoids leaving a newly allocated session idle during slow ICE setup, then receiving HTTP 410 when publishing begins. Video and audio share one allocation; receiving sessions keep their existing setup flow. This is a frontend-only hotfix. Desktop users reload the live website through the existing app; no installer, Worker deployment or TURN-key change is required. See UPLOAD.md and VALIDATION.md.

Version 6.3.1 puts extra audio where it belongs: open **Audio** beside Share screen to add, replace or remove another app/tab and adjust the mix. The room also supports camera sharing, saved rooms and English / Português (Brasil) / Español. This update needs a frontend deployment only; the 6.3.0 Worker remains compatible. See UPLOAD.md and VALIDATION.md.

A screen, a link, and your people. SimpleShare is a browser room for showing a game, an idea, or whatever is on your screen. Create a room, send the invite, and share. No account, install, chat, or voice call.

Version 6 rebuilds the interface around that original idea: a warm, distinctive landing page, a focused viewing room, and a phone-friendly experience. The frontend and Worker must be updated together.

## Use a room

1. Choose **Create a room** and copy its invite.
2. Send the link to your people. Anyone with the link can join.
3. On a supported desktop browser, choose **Share screen** and select a tab, window, or display. Open **Audio** beside it for additional audio sources, separate mix levels, and the source-audio preference.
4. Choose **Camera** to share your webcam as its own picture, with or without a screen. No microphone is used.
5. Viewers choose **Watch** on a shared screen or camera. Up to three remote screens and four cameras can be watched at once.
6. Use **Stop sharing** to release capture immediately. **Leave room** removes your membership.
7. Select the bookmark beside the room title to save and name the room. Saved rooms are listed under **Your rooms** on the home page of the same browser.

The room creator has the same permissions as everyone else. Cloudflare rooms allow up to 10 participants, including temporarily reserved reconnecting members. Each participant can share one screen and one camera. There are no accounts, moderation controls, recording, or microphone calls.

The interface is available in English, Português (Brasil) and Español. It follows the browser language automatically; the footer of the home page and Settings → Appearance can override it, and the choice is remembered on that device.

**Explore the room** opens a clearly marked sample at `/?demo=1`. It does not join a service, send media, or show fabricated network statistics.

## What's included

- A responsive layout, touch-sized controls, safe-area spacing, collapsible phone member list, and a focused screen stage.
- Local light and dark appearances, reduced-motion support, keyboard navigation, labelled controls, and a native settings dialog.
- Validated invite links, honest clipboard fallback, useful connection errors, and explicit reconnect behavior.
- Display names, opt-in presence sounds, playback volume, click/tap-open per-screen audio sliders, focus/fullscreen, and decoded video statistics.
- Stream mute and volume choices survive track replacements, reconnects, tile recreation, and page refresh for the same room/publisher identity. The settings slider is the master volume; each stream's slider scales it. Master unmute keeps individually muted streams silent, and a stream set to zero stays silent when master volume changes. Listening preferences are kept locally, bounded to the most recent 64 room/publisher pairs; unavailable browser storage still permits in-memory controls.
- Screen controls fade away while viewing and return on hover, tap, or keyboard focus. Focus mode keeps one large screen above compact thumbnails; page buttons handle larger rooms without scrolling the viewing stage.
- Active local capture remains visible when room snapshots temporarily omit its announcement.
- 720p / 30 fps, 720p / 60 fps, and 1080p / 60 fps preferences, plus motion or detail optimization. Actual capture and playback depend on the browser, source, device, and connection.
- Optional captured source audio. Whole-display system audio is excluded, including when a browser returns it despite the capture hint. The desktop adapter may supply separately selected application-scoped audio for a display; its exact stream is verified through the native adapter. No microphone is requested.
- A second tab/app audio source with independent source levels, mixed locally into one outgoing audio track without changing the shared picture.
- Individual SFU track closure without renegotiating surviving streams, including ordered partial-close retries.
- Authenticated room snapshots and media/ICE routes, session ownership checks, bounded payloads and diagnostics, reconnect reservations, and a monthly estimated usage guard.
- Owner-derived stream ids (one screen and one camera per person), validated session/track identifiers, constant-time token checks, name sanitizing, per-room join and WebSocket rate limits, and a Content-Security-Policy with anti-framing headers on the website.
- Camera sharing as a separate picture, an Audio sources button beside Share screen, saved and named rooms stored on the device, and English / Português (Brasil) / Español.
- A password-protected owner console with a configurable billing day, manual counter reset, expiring top-right announcement popups, and a maintenance-warning toggle with editable text.

## Browser and phone support

Current desktop Chromium, Firefox, and Safari are the intended browsers. Screen capture needs a secure context: HTTPS in production, or localhost for development. Capture source choices and source audio vary between browsers and operating systems; the app does not promise universal tab or application audio.

Phones and tablets are primarily viewers. If `getDisplayMedia` is unavailable, sharing is disabled with an explanation while watching and room controls remain available. An explicit audio action may be required by autoplay policies. On iPhone/iPad, playback attenuation uses a Web Audio gain node rather than relying solely on the restricted media-element volume property; see [Apple’s media guidance](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/Using_HTML5_Audio_Video/Device-SpecificConsiderations/Device-SpecificConsiderations.html). Native fullscreen is used where supported, with an in-room focus fallback.

The automated suite covers Chromium, Firefox, and WebKit layouts and browser behavior. Browser emulation does not replace testing on physical iOS and Android devices.

## Architecture

The default media path is Cloudflare Realtime SFU through PartyTracks. A publisher uploads once to the SFU, which forwards media to viewers.

```text
Browser
  ├─ /api/config → Vercel function → public Worker URL
  ├─ room API / WebSocket → Cloudflare Worker → RoomHub Durable Object
  └─ PartyTracks media API → authenticated Worker proxy → Realtime SFU
                                                └─ authenticated ICE / TURN
RoomHub → global BudgetTracker Durable Object → conservative usage estimate
```

`cloudflare-worker/src/profile-worker.js` is the deployed entry and re-exports the single implementation in `src/index.js`. RoomHub holds membership, announcements, session permissions, reconnect state, and WebSocket fan-out. It does not store recordings. BudgetTracker keeps daily usage buckets.

Room membership issues a private participant token. Protected calls require that token, and a media session must belong to the caller. Remote subscriptions are limited to sessions announced in the same room. These checks establish room boundaries; they do not create an account system or host moderation.

### Explicit direct mode

Connection settings or the connection error screen can create a **direct** invite containing `?room=…&p2p=1`. Everyone must use that same invite. The app never silently switches a Cloudflare room to direct mode.

Direct mode uses encrypted signaling messages through public EMQX/HiveMQ/Mosquitto MQTT brokers, WebRTC peer connections, public STUN, and a public OpenRelay TURN service when needed. Broker operators can observe connection/topic metadata. Anyone with the room invite can participate. Availability and confidentiality of the invite depend on the services and how you share it.

Publishers upload separately to every watching peer. The Worker membership cap and usage estimate do not apply to direct rooms. Direct mode is a convenience fallback, not an equivalent managed service or a way to guarantee connectivity.

## Run locally

Use Node.js 22 or newer and npm.

```sh
npm ci
npm run build
npm run dev
```

Open [localhost:4173](http://127.0.0.1:4173), or [the sample room](http://127.0.0.1:4173/?demo=1). The sample works without credentials.

For a local Cloudflare room, start the Worker in a second terminal:

```sh
cd cloudflare-worker
npm ci
# Copy .dev.vars.example to .dev.vars and supply your own credentials.
npm run dev
```

Then supply its URL to the frontend server. The local server reads the process environment; it does not automatically load `.env`.

PowerShell:

```powershell
$env:ROOM_API_URL = "http://127.0.0.1:8787"
npm run dev
```

macOS/Linux:

```sh
ROOM_API_URL=http://127.0.0.1:8787 npm run dev
```

The local server is a development preview, bound to localhost. It is not a production server. Rebuild after source changes.

## Deploy the Worker

1. Create a Cloudflare Realtime SFU application.
2. Install Worker dependencies and authenticate Wrangler.
3. Set the SFU credentials as Worker secrets:
   ```sh
   cd cloudflare-worker
   npm ci
   npx wrangler login
   npx wrangler secret put CF_REALTIME_APP_ID
   npx wrangler secret put CF_REALTIME_APP_SECRET
   ```
4. For restrictive networks, create your own Cloudflare TURN key and set:
   ```sh
   npx wrangler secret put CF_TURN_APP_ID
   npx wrangler secret put CF_TURN_APP_TOKEN
   ```
5. In `wrangler.toml`, set `ALLOWED_ORIGINS` to the exact HTTPS frontend origins, comma-separated, without paths or trailing slashes. Include only preview origins you intentionally allow.
6. Review `MONTHLY_EGRESS_CAP_GB`, then run `npm run deploy`.

`wrangler.toml` ships with `ALLOWED_ORIGINS` set to the production site and the two loopback development origins. Change it if your site uses another origin; removing it restores permissive origin behavior. CORS is browser access control, not authentication or abuse prevention: this remains a public invite-link service. Consider provider rate limits and access policies if your deployment is targeted.

`FALLBACK_TURN_DISABLED = "1"` disables the public relay fallback for Cloudflare rooms. Supply your own TURN instead. Changing it to `"0"` explicitly opts into the public fallback; direct rooms have their separate public relay configuration.

The operator diagnostic endpoint `/debug/realtime` is disabled unless you set a `DEBUG_TOKEN` secret and authenticate with `Authorization: Bearer <token>`. It can create a test SFU session. Browser activity diagnostics use `?room=…&debug=1`; they do not require or expose that operator token.

The Windows helpers under `tools/` can configure and verify TURN on your deployed Worker. The configuration helper also deploys; the verifier temporarily joins a fresh room and leaves after its authenticated ICE check.

## Deploy the frontend

The included `vercel.json` builds `dist/` and exposes `api/config.js`.

1. Import the repository into Vercel.
2. Set `ROOM_API_URL` to your deployed Worker URL.
3. Build with `npm run build`; output directory is `dist`.
4. Deploy over HTTPS and confirm its origin matches `ALLOWED_ORIGINS`.

Only the public Worker URL goes into the frontend. SFU and TURN secrets belong on the Worker.

Other hosts must serve `dist/` and implement `GET /api/config` returning `{"roomApiUrl":"https://your-worker.example"}`. Uploading the static directory alone does not provide this endpoint. Assets assume a site-root deployment.

## Usage guard and billing

The default cap is an **estimated 900 GB per monthly billing cycle**, not a billing guarantee. The previous rolling 31-day guard did not reset with Cloudflare's monthly cycle; version 6.1 replaces it with a fixed monthly period.

The default cycle starts on the 1st at 00:00 UTC. Set `BILLING_RESET_DAY` in the Worker, or change **Day of the month** in the owner console. Days 29–31 use the last day in shorter months. The console shows the current cycle and exact next reset. Use the billing-period start shown in Cloudflare usage/invoice details: an invoice's payment due date can be different. The application does not automatically discover Cloudflare's billing period.

The period is evaluated on every fresh meter read and accounting update, so rollover needs no cron job, active room, restart, or redeployment. Existing daily history is retained, but earlier cycles are excluded. Delayed estimates are clipped at cycle boundaries and manual resets; a reset does not move the monthly schedule. Manual resets clear the app estimate and lift its restriction without changing Cloudflare usage or invoices. Changing the billing day recalculates the current cycle rather than erasing it.

RoomHub estimates outbound media from configured video bitrate, an audio allowance, elapsed time, and every potential room viewer. It does not trust client Watch reports. The estimate uses decimal GB. When it reaches the cap, all current and legacy media entry points reject new media and clients stop sharing. If the meter is unavailable, new media fails closed and pending estimates remain for retry. Resetting the app counter refreshes blocked rooms on their next server check, normally within 60 seconds; it does not automatically restart a stopped screen capture.

Actual SFU sessions, network overhead, TURN usage, malicious clients, other applications, and Workers/Durable Object costs can differ from this estimate.

Check the Cloudflare dashboard, configure account alerts, and review [current Realtime pricing](https://developers.cloudflare.com/realtime/sfu/platform/pricing/). The application cannot guarantee a zero bill.

## Private owner console

The Worker serves a separate owner page at **https://YOUR-WORKER.workers.dev/admin**. On the existing deployment, that is https://simpleshare.gustartzofficial.workers.dev/admin. It remains reachable when SimpleShare's own usage guard is blocking new streams.

1. Update/deploy the Worker code in `cloudflare-worker/`, keeping the existing Worker name, bindings and migration history. Also deploy the updated frontend so users can see announcements.
2. In Cloudflare, open **Workers & Pages → simpleshare → Settings → Variables and Secrets**. Add a **Secret** named `ADMIN_PASSWORD`, with a unique password of at least 20 characters that only you know. Save/deploy it. Do not put this value in GitHub, frontend environment variables, `wrangler.toml`, or this README. A missing or shorter secret disables admin access. Alternatively, run `npx wrangler secret put ADMIN_PASSWORD` from `cloudflare-worker/`.
3. Open the Worker's `/admin` page, sign in, and match the monthly reset day to Cloudflare's actual billing period.
4. To reopen the app immediately, type **RESET** and select **Reset app counter**. Rooms refresh the guard within 60 seconds; users can share again. Their stopped captures require a new Share click.
5. Use **Message every room** to publish plain text for 1–1440 minutes. It appears in a separate top-right popup on the homepage and in rooms, without resizing the viewing stage. Updated clients receive it within 60 seconds while connected and can dismiss that message. New arrivals see it until expiry. You can remove or replace it early. Refresh old clients after deploying.
6. Use **Maintenance mode** to turn an editable update warning on or off. It has its own popup and remains active until you disable it. This is a warning mode: existing rooms, joining and sharing stay available. Visitors can dismiss a particular warning; changing/saving it publishes a new warning. Maintenance controls use the same private admin authentication and are recorded in recent activity.

Cloud rooms receive messages through their existing server checks and a separate 30-second announcement poll. Direct rooms also poll the configured Worker when `/api/config` supplies one. Standalone direct deployments with no Worker configuration cannot receive owner messages. Delivery requires network access; background browser throttling can delay it. Messages belong to this deployment, not other SimpleShare installations. Announcements do not interrupt media, and expiry clears the announcement popup locally even during an outage.

The homepage also polls the configured Worker for notices. Maintenance state and announcements carry a control revision so a delayed older response cannot bring back a cleared warning or superseded message. Popups adapt to narrow screens and can be dismissed independently.

Authentication is checked by the Worker for every action. Sessions use random tokens stored as hashes server-side and HTTPS-only HttpOnly SameSite cookies; passwords/tokens never go into browser storage or URLs. Sessions expire after two hours. Sign out revokes the server session, and changing the Worker password revokes existing sessions. Login attempts are rate limited. Admin mutations require same-origin JSON requests, and the console is protected against framing and cached private responses. Keep the password private; anyone possessing it has owner access. The console shows the last 20 counter, schedule, and announcement changes.

No new Durable Object binding or migration is required. Keep working Realtime/TURN secrets unchanged.

## Portrait desktop monitors

Portrait desktop monitors (at least 800 CSS pixels wide, portrait orientation, mouse/hover input) now use centered, full-width screen cards stacked vertically, with adjacent focus thumbnails. Phone and landscape desktop layouts retain their existing rules.

## Connection reliability audit

The latest audit adds bounded network deadlines, one owner for transport recovery, lazy media sessions and retired-session cleanup, ordered room updates, announcement retries, bounded transport history, and direct-mode connection IDs. Deploy both frontend and Worker. Health revision: session-lifecycle-2026-10-05.

Live diagnostics found TURN secrets present but rejected, with no relay URLs. CF_TURN_APP_ID must be a Cloudflare TURN key ID and CF_TURN_APP_TOKEN must be the API token from that same key. These are not SFU credentials or a general account API token. GitHub uploads do not configure Worker secrets. The tools verifier checks actual generated relay URLs. See RELIABILITY_AUDIT.md for findings and the unsuccessful live test on the current network.

## Multi-screen reliability update

The bundled PartyTracks 0.0.56 client is maintained in `public/vendor/partytracks.js` with ordered, forced track closure that avoids renegotiating surviving streams. Already-closed tracks are recognized, only unresolved closures are retried, and reused receiver mids remain usable. Rejected subscriptions recover independently; connections with uncertain SDP state are retired. `public/lib/media-session.js` contains the tested cleanup and retirement helpers.

A single failed source now pauses its own subscription instead of repeatedly resetting healthy receivers and the local publisher. Live decoded still screens are excluded from frame-stall recovery.

If ICE logs report `cannot find specified key`, Cloudflare rejected the configured TURN key. Update both `CF_TURN_APP_ID` and `CF_TURN_APP_TOKEN` on the Worker using a valid matching pair. The Worker returns Cloudflare STUN discovery plus a clear diagnostic when TURN rejects its credentials; strict networks still need a working relay. Deploy both frontend and Worker for this update.

## Upgrade from earlier versions

- Deploy the frontend and Worker together. Old clients may fail the new authenticated API checks; ask existing users to refresh.
- Keep the existing Worker name, `ROOMS` / `BUDGET` bindings, and migration tags when updating an existing deployment. Do not replay migrations or delete Durable Objects.
- Existing daily usage buckets are retained and summarized within the monthly cycle. Set `BILLING_RESET_DAY` or save the correct day in the owner console; obsolete billing-anchor variables are not used.
- Old profile/avatar and UI patch layers are removed. The new interface uses initial avatars, local appearance settings, and one source implementation.
- Rebuild `dist/` from the new source. Remove obsolete files listed in `UPLOAD.md`, especially if uploading through GitHub's web UI.
- Review origin restrictions, credentials, and the cost estimate before reopening production rooms.

## Development and verification

```sh
npm run check                    # lint, Node regressions, production build
npm run format:check             # source formatting
npx playwright install chromium firefox webkit
npm run test:browser             # browser, accessibility, and direct video tests
cd cloudflare-worker
npm ci
npm run build
npx wrangler deploy --dry-run    # bundle check; does not publish
```

Browser checks include narrow layouts, settings and focus, storage/clipboard failures, unsupported capture, capture cancellation and cleanup, audio privacy, automated accessibility, and real video between two local direct-mode browser sessions using a simulated signaling broker. They do not verify a deployed SFU or commercial relay.

See `VALIDATION.md` for the checks performed on this release.

## Project layout

| Path                                  | Purpose                                                           |
| ------------------------------------- | ----------------------------------------------------------------- |
| `public/`                             | Frontend source, HTML, styles, favicon                            |
| `public/lib/`                         | Invite/storage, UI, sounds, direct transport, media negotiation   |
| `dist/`                               | Committed production build, local fonts/icons and license notices |
| `api/config.js`                       | Vercel public configuration endpoint                              |
| `cloudflare-worker/`                  | Room/media API, Durable Objects, deployment config                |
| `scripts/`                            | Cross-platform build and local preview                            |
| `tests/`                              | Node regressions and Playwright browser coverage                  |
| `tools/`                              | Windows TURN configuration and verification                       |
| `DESIGN.md`                           | Interface direction and design choices                            |
| `UPLOAD.md`                           | Manual GitHub upload and suggested commit                         |
| `THIRD_PARTY_NOTICES.md`, `licenses/` | Font, icon, and vendored media client attributions                |

## License

The original project dedication remains **CC0 1.0 Universal**; see `LICENSE`. Bundled Geist font and Phosphor icon assets retain their own licenses, included in `licenses/` and `THIRD_PARTY_NOTICES.md`. Runtime dependencies retain their respective upstream licenses.

### Screen publishing hotfix

If an older client reports `Video publish failed: Expected a JSON object.`, deploy the updated Worker first, then the frontend and refresh. Session creation now accepts an empty transport body and the client sends explicit JSON. Keep working TURN credentials unchanged.

## Corrected SFU session-creation hotfix

The previous empty-body hotfix was incomplete: forwarding `{}` to Cloudflare causes `Body JSON validation error: sessionDescription`. Cloudflare requires no upstream body when creating a session without an SDP offer. The corrected Worker accepts old empty client requests and current `{}` requests, then sends no upstream body. Explicit SDP and track mutation bodies are preserved.

Deploy the updated Cloudflare Worker; uploading frontend files alone will not apply this correction. No further frontend change or TURN secret change is required for this fix. Confirm `/health` reports `reliabilityRevision: session-body-v2-2026-10-05`, then refresh and retry sharing. A successful room log must show `sessions/new` returning 200 or 201, followed by successful `tracks/new`.

## Secondary audio and stream-close continuity — 2026-10-06

Start sharing with **Include source audio** enabled. Open **Settings → Audio sources → Add audio source**, select a different tab or app, and enable its audio in the browser picker. Screen audio and extra audio have separate level sliders and are mixed into one outgoing audio track. Change or remove the extra source while sharing; cancelling the picker leaves the current share and source intact. The second capture's picture is never published. Stopping either extra capture track releases that source; stopping the main share releases both captures and the mixer.

Audio capture depends on browser/platform support. A tab with “Share tab audio” enabled is the most portable option; whole-screen system audio remains excluded. Mobile viewers can listen to the mixed audio, but source capture requires a browser that supports display capture. No microphone input is requested.

Closing an SFU stream now stops only its media flows without renegotiating the shared connection. Already-closed tracks are accepted, unresolved closures are retried in order, and stable surviving streams are preserved. This frontend update uses the existing Worker proxy. If the corrected Worker revision `session-body-v2-2026-10-05` is already deployed, no new Worker or TURN configuration change is required. Refresh all room clients after the frontend update.
