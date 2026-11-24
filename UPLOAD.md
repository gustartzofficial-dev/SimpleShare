# SimpleShare 6.3.0 — Camera, languages, saved rooms and hardening

Commit: feat: camera sharing, PT-BR/ES languages, saved rooms and security hardening

Upload the contents of `SimpleShare-website-6.3.0-changed-files.zip` to the repository root, preserving paths. Optional cleanup: `dist/ux-v2.css` and `dist/ux-v2.js` are no longer produced by the build and can be deleted from the repository.

## Deployment order (important)

1. **Worker first.** From `cloudflare-worker/`, run `npm ci` then `npx wrangler deploy`. This adds camera streams, the stream-id/identifier validation and the rate limits. `wrangler.toml` now sets `ALLOWED_ORIGINS` to `https://simple-share-hazel.vercel.app` plus the two loopback dev origins. If you serve the site from another domain (custom domain or a preview you use), add it there before deploying, comma-separated, without trailing slashes. No secrets, bindings or migrations change.
2. **Frontend second.** Push to GitHub; Vercel rebuilds `dist/`. `vercel.json` now sends a Content-Security-Policy and anti-framing headers.
3. Confirm `https://simpleshare.gustartzofficial.workers.dev/health` shows `"build": "simpleshare-6.3.0"` and `"streamKinds": ["screen","camera"]`, and the room log says “SimpleShare frontend 6.3.0 loaded”.

Compatibility: old clients still work with the new Worker (their screen ids already match the owner-derived form). A new frontend on an old Worker keeps working but disables the Camera button with an explanation. Desktop 0.2.1 keeps working with this site; Desktop 0.3.0 adds real fullscreen, camera permission handling and the translated shell.

Suggested GitHub tag: v6.3.0
Release title: SimpleShare v6.3.0 — Camera, languages and saved rooms
Release notes: CHANGELOG.md, entry 6.3.0.

Never upload node_modules, .local, desktop/release, user-data, .dev.vars, personal .env files or credentials.
