# SimpleShare website 6.3.1 — Audio sources in the room controls

Upload the contents of `changed-files-upload` at the website repository root, preserving paths. Commit: `Fix room Audio button to manage extra audio sources`. Vercel rebuilds the frontend normally. No Worker deployment, secret changes or counter reset is needed for this update.

The Audio button opens the existing extra-source picker and mix levels. These controls were removed from Settings. The source-audio preference/live mute is inside the Audio panel. Browser capture limitations still apply. Desktop 0.4.0 uses its dedicated audio-only picker; earlier desktop clients keep the existing capture fallback.

Do not upload node_modules, .local, test results, temporary downloads or credentials.
