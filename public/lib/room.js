export const ROOM_RE = /^[A-Za-z0-9_-]{20,80}$/;
export const storage = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, String(value));
    } catch {}
  },
};
const inviteError = (message, code) => Object.assign(new Error(message), { code });
export function parseRoomInvite(raw, base) {
  const text = String(raw || '').trim();
  if (ROOM_RE.test(text)) return { room: text, direct: false };
  let url;
  if (text.length > 2048)
    throw inviteError('Paste a complete room link or a valid room code.', 'format');
  try {
    url = new URL(text, base);
  } catch {
    throw inviteError('Paste a complete room link or a valid room code.', 'format');
  }
  if (!['http:', 'https:'].includes(url.protocol))
    throw inviteError('Use an http or https room link.', 'protocol');
  const room = url.searchParams.get('room');
  if (!ROOM_RE.test(room || ''))
    throw inviteError(
      'That link doesn’t contain a valid room. Copy the invite from SimpleShare.',
      'room',
    );
  return { room, direct: url.searchParams.get('p2p') === '1' };
}
export function canonicalInvite(base, room, direct = false) {
  if (!ROOM_RE.test(room)) throw new Error('Invalid room code.');
  const url = new URL('/', base);
  url.searchParams.set('room', room);
  if (direct) url.searchParams.set('p2p', '1');
  return url.toString();
}
