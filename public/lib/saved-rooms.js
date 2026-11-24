import { ROOM_RE } from './room.js';
import { cleanDisplayName } from './safety.js';

const KEY = 'simpleshare-saved-rooms';
const MAX_ROOMS = 50;

// Saved rooms live only in this browser's storage. Entries are revalidated on every read
// because storage can be edited by hand or written by an older version.
export function createSavedRooms(storage) {
  const read = () => {
    try {
      const value = JSON.parse(storage.get(KEY) || '[]');
      if (!Array.isArray(value)) return [];
      const seen = new Set();
      const rooms = [];
      for (const item of value.slice(0, MAX_ROOMS * 2)) {
        if (!item || typeof item !== 'object' || !ROOM_RE.test(String(item.id || ''))) continue;
        const direct = item.direct === true;
        const key = item.id + (direct ? '|direct' : '');
        if (seen.has(key)) continue;
        const name = cleanDisplayName(item.name, 48);
        if (!name) continue;
        seen.add(key);
        rooms.push({
          id: item.id,
          direct,
          name,
          savedAt: Number.isFinite(item.savedAt) ? item.savedAt : 0,
          lastOpenedAt: Number.isFinite(item.lastOpenedAt) ? item.lastOpenedAt : 0,
        });
      }
      return rooms.slice(0, MAX_ROOMS);
    } catch {
      return [];
    }
  };
  const write = (rooms) => {
    try {
      storage.set(KEY, JSON.stringify(rooms.slice(0, MAX_ROOMS)));
      return true;
    } catch {
      return false;
    }
  };
  const same = (room, id, direct) => room.id === id && room.direct === Boolean(direct);
  return {
    list() {
      return read().sort((a, b) => (b.lastOpenedAt || b.savedAt) - (a.lastOpenedAt || a.savedAt));
    },
    get(id, direct = false) {
      return read().find((room) => same(room, id, direct)) || null;
    },
    save({ id, direct = false, name }) {
      if (!ROOM_RE.test(String(id || ''))) return null;
      const clean = cleanDisplayName(name, 48);
      if (!clean) return null;
      const rooms = read();
      const now = Date.now();
      const existing = rooms.find((room) => same(room, id, direct));
      if (existing) existing.name = clean;
      else {
        if (rooms.length >= MAX_ROOMS) {
          // Make room by forgetting the least recently opened entry.
          rooms.sort((a, b) => (a.lastOpenedAt || a.savedAt) - (b.lastOpenedAt || b.savedAt));
          rooms.shift();
        }
        rooms.push({ id, direct: Boolean(direct), name: clean, savedAt: now, lastOpenedAt: now });
      }
      if (!write(rooms)) return null;
      return rooms.find((room) => same(room, id, direct));
    },
    remove(id, direct = false) {
      write(read().filter((room) => !same(room, id, direct)));
    },
    touch(id, direct = false) {
      const rooms = read();
      const room = rooms.find((item) => same(item, id, direct));
      if (!room) return;
      room.lastOpenedAt = Date.now();
      write(rooms);
    },
  };
}
