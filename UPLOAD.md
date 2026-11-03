# Desktop 0.1.1 / Web 6.2.1 update

Upload the contents of release/SimpleShare-v6.2.1-desktop-fix-changed-only to your repository root, preserving directory paths. This contains only this update's changed/new source files and generated dist/app.js. No file deletions are required. Commit: fix: isolate media recovery and improve desktop game sharing.

Redeploy the frontend from that commit. No Cloudflare Worker deployment, migration, or TURN/admin secret change is required for this patch. Both publishing/receiving isolation and native scoped display-audio recognition live in the frontend. Existing web clients should refresh; desktop clients should install the new portable ZIP and restart.

Publish desktop/release/v0.1.1/SimpleShare-Desktop-v0.1.1-Windows-x64.zip as the GitHub Release download, with SHA256SUMS.txt. Use tag desktop-v0.1.1, mark it as a pre-release, and paste desktop/RELEASE_NOTES.md as the description. Do not upload the extracted portable binaries or user-data to repository source. The portable app is unsigned.

For Zenless in exclusive fullscreen, choose Displays, the display showing the game, then Zenless under Application sound for this display. This captures the entire selected display's picture and only the selected application's process-tree audio. Zenless has not been tested locally; inspect desktop/VALIDATION.md for actual evidence.

## Previous update instructions (6.2.0)

# Manual GitHub update

Suggested commit title:

```text
fix: preserve stream audio controls and add maintenance popups
```

The updated working project is in E:\SimpleShare-Major Update.

**Already on version 6.1.0? Use release/SimpleShare-v6.2.0-changed-only instead of uploading the full project.** Merge its contents into the repository root. The sibling changed-files list records exactly what is included. No deletions are needed for this update.

A clean upload copy is in release/SimpleShare-v6.2.0, with a matching ZIP beside it. Upload the CONTENTS of that copy to the repository root. Do not upload the enclosing SimpleShare-v6.2.0 folder or the ZIP as your source tree.

The clean copy includes source, rebuilt dist assets, lockfiles, tests, documentation, deployment configuration, and license notices. It excludes Git metadata, node_modules, installed agent skills, caches, test artifacts, and local credentials.

This reliability update changes frontend transport behavior and Worker media/session handling. Deploy both; no Durable Object migration is needed. Keep currently working Realtime and TURN secrets unchanged. Add ADMIN_PASSWORD as a Worker secret for the owner console. Have all room users refresh.

## GitHub web steps

1. Open your SimpleShare repository and create a branch for the update.
2. Choose Add file → Upload files. Drag the contents of the clean release copy into the repository root. Keep the nested directories intact. Include dotfiles such as .gitignore, .github, .prettierignore, and .prettierrc.json.
3. Use the commit title above. COMMIT_MESSAGE.txt contains a suggested description.
4. Delete the obsolete files listed below through GitHub's file menus. Web uploads replace and add files, but do not remove files just because they are missing from the upload.
5. Review the changes, then merge the branch when ready.
6. Deploy the updated Worker and frontend together. GitHub uploads alone do not update the Cloudflare Worker. Confirm ROOM_API_URL, Realtime/TURN secrets, and ALLOWED_ORIGINS using README.md.
7. Ask existing room users to refresh. Test sharing and watching between two real devices after deployment.

## Files to delete from the old repository

- PATCH.diff
- scripts/check-refs.mjs
- public/compat.js
- public/gecko-audio-bridge.js
- public/secondary-audio.js
- public/ui-overhaul.js
- public/ui-overhaul-pre.js
- public/ps1-emulator.js
- public/ux-v2.js
- public/ux-v2.css
- public/layout-fix.css
- dist/ux-v2.js
- dist/ux-v2.css

These old UI, audio, and emulator layers are not used by version 6.

## Preview before uploading

From the main working folder:

```sh
npm run dev
```

Open http://127.0.0.1:4173/?demo=1 to inspect the labelled sample room, or open the homepage. The sample does not require credentials. For real rooms, follow the configuration instructions in README.md.

No changes were pushed to GitHub or deployed by this update.

## Screen-publishing hotfix

For the `Expected a JSON object` publishing regression, deploy the updated Worker first, then the frontend. The Worker fix supports older clients that still send empty session-creation POSTs. Refresh clients after frontend deployment. Leave working TURN secrets unchanged.

## Corrected SFU session-creation hotfix

The previous empty-body hotfix was incomplete: forwarding `{}` to Cloudflare causes `Body JSON validation error: sessionDescription`. Cloudflare requires no upstream body when creating a session without an SDP offer. The corrected Worker accepts old empty client requests and current `{}` requests, then sends no upstream body. Explicit SDP and track mutation bodies are preserved.

Deploy the updated Cloudflare Worker; uploading frontend files alone will not apply this correction. No further frontend change or TURN secret change is required for this fix. Confirm `/health` reports `reliabilityRevision: session-body-v2-2026-10-05`, then refresh and retry sharing. A successful room log must show `sessions/new` returning 200 or 201, followed by successful `tracks/new`.

## Previous update: secondary audio and stream closure

Upload the clean project contents and deploy the frontend. This follow-up changes frontend media code, UI, tests and documentation; it needs no Worker changes if the corrected `session-body-v2-2026-10-05` Worker is already deployed. Keep working secrets unchanged and refresh all room clients. The existing Worker corrections remain included in the package for anyone upgrading from an older revision.

## Previous update: monthly usage and private owner console

Deploy both the Worker and frontend from version 6.1.0. No migration or new binding is required. The Worker performs the counter fix; frontend-only uploads cannot fix the live meter.

In Cloudflare, open Workers & Pages → simpleshare → Settings → Variables and Secrets. Add a Secret named ADMIN_PASSWORD with a unique password of at least 20 characters, then save/deploy. Do not send this password in chat or upload it to GitHub. Keep working Realtime/TURN secrets.

Open https://simpleshare.gustartzofficial.workers.dev/admin after deployment. Sign in, choose the reset day matching the billing-period start in Cloudflare (a payment due date may differ), then type RESET and use Reset app counter to reopen the app immediately. The default day is the 1st at 00:00 UTC. The page shows the next automatic reset and lets you publish, expire, replace or remove global room messages.

Confirm /health reports administrationRevision: monthly-admin-2026-10-29 and budgetBasis: monthly-utc. Confirm /api/budget reports basis: monthly, resetDay and nextResetAt. Refresh room clients; blocked controls reopen within 60 seconds, and a new Share click restarts stopped capture. Updated clients receive owner messages within 60 seconds in normally active browsers.

The clean upload does not contain an admin password or browser sessions. No production reset or deployment was performed locally.

## Latest update: persistent audio controls and popup notices

For an installation already updated to version 6.1.0, upload only the CONTENTS of release/SimpleShare-v6.2.0-changed-only. The matching changed-only ZIP and sibling changed-files list are also provided. Its paths are relative to the repository root: merge the directories and replace matching files; do not replace whole directories or delete files absent from this incremental package. No file deletions are needed for this update.

The incremental folder is calculated against the saved 6.1.0 release manifest, not the Git status from the original repository. It contains source, rebuilt production assets, changed tests, version/lockfile updates and current documentation only. Use the full release if upgrading from an older or unknown version.

Deploy the updated Worker AND frontend. Uploading GitHub files alone does not publish the Worker. In PowerShell, use Set-Location -LiteralPath "E:\SimpleShare-Major Update\cloudflare-worker", then npm run deploy. Keep existing bindings, migrations, ADMIN_PASSWORD and working Realtime/TURN secrets. Confirm /health reports build simpleshare-6.2.0 and administrationRevision notices-audio-2026-11-01. Refresh all room clients.

The owner console at /admin now includes Maintenance mode with editable warning text. This shows a top-right popup on the homepage and in rooms while keeping joining/sharing available. The existing owner announcements also use top-right popups. Both controls propagate to active connected clients normally within 60 seconds.

Per-stream controls retain silence through track replacements and reconnects. Settings now labels its volume slider as master playback volume: individual levels multiply the master level, and master unmute does not erase individual mute choices. Zero remains silent. No microphone capture behavior changes.

No production deployment, maintenance toggle or owner message was performed while preparing this update.
