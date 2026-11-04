# SimpleShare 6.2.2 — Desktop/browser playback continuity

Commit: fix: preserve playback across desktop stream updates

Upload only the contents of release/SimpleShare-v6.2.2-changed-only to the repository root, preserving paths. No deletions are required. The full clean source copy is release/SimpleShare-v6.2.2.

Deploy the frontend to the Vercel project serving https://simple-share-hazel.vercel.app. This update changes the shared website code used by browser and desktop clients. No new desktop executable, Worker deployment, migration, or TURN/admin secret changes are required. The desktop/ changes in this upload add test tooling/documentation only.

After deployment, have browser viewers refresh and desktop 0.1.1 users restart the app or re-enter the room. The room log must say “SimpleShare frontend 6.2.2 loaded”. A GitHub Release attachment alone does not update the live frontend.

The patch keeps video alive through audio-only updates, prepares replacement video before switching, ignores duplicate/stale events, and gives brief ICE disconnects a recovery window. Actual network loss may still require reconnection; these changes do not conceal a dead stream.

Suggested GitHub tag: v6.2.2
Release title: SimpleShare v6.2.2 — Smoother desktop-to-browser streaming
Release notes: CHANGELOG.md, entry 6.2.2.

Never upload node_modules, .local, desktop/release, user-data, .dev.vars, personal .env files or credentials. Both supplied source folders exclude them.
