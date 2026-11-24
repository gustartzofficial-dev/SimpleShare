// Shared input hygiene for names and identifiers that other people can supply.

// C0/C1 controls, zero-width characters, bidirectional overrides/isolates, and BOM can be
// used to hide or reorder text in someone else's view of a name.
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f­؜ᅟᅠ឴឵᠎​-‏‪-‮⁠-⁯ㅤ︀-️﻿ﾠ￰-￸]/g;

export function cleanDisplayName(value, max = 28) {
  const text = String(value ?? '')
    .normalize('NFC')
    .replace(INVISIBLE, '')
    .replace(/\s+/g, ' ')
    .trim();
  // Slice by code points so a surrogate pair is never split.
  return Array.from(text).slice(0, max).join('').trim();
}

export const PEER_ID_RE = /^[A-Za-z0-9-]{8,80}$/;
