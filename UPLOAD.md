**UNVERIFIED LINUX FIX:** Live SFU testing still remains in connecting/checking with zero decoded frames. This fixes candidate loss but does not yet resolve the complete Linux connection failure. Keep this patch for review/testing; do not present it as a verified Linux hotfix.

# SimpleShare 6.3.2 — Linux connection hotfix

Upload the contents of changed-files-upload to the SimpleShare website repository root, preserving paths. Commit: Fix Linux SFU connections by including gathered ICE candidates.

Let Vercel deploy the frontend. Do not upload these files to the desktop repository or Cloudflare Worker. No new installer, TURN key or token is needed.

After deployment, close and reopen the desktop app on Linux. Open diagnostics and confirm SimpleShare frontend 6.3.2 loaded. ICE gathering should finish before the renegotiation request is submitted, with relay candidates included in the answer.

source-upload is the complete website source alternative. Keep .local, node_modules, caches, test profiles and signing keys out of the repository.
