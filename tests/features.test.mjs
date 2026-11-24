import test from 'node:test';
import assert from 'node:assert/strict';
import { MESSAGES, resolveLanguage } from '../public/lib/i18n.js';
import { createSavedRooms } from '../public/lib/saved-rooms.js';
import { cleanDisplayName, PEER_ID_RE } from '../public/lib/safety.js';
import { parseRoomInvite } from '../public/lib/room.js';

const memory = () => {
  const values = new Map();
  return {
    get: (key) => (values.has(key) ? values.get(key) : null),
    set: (key, value) => values.set(key, String(value)),
    values,
  };
};

test('every language has every key with the same placeholders', () => {
  const english = MESSAGES.en;
  for (const [language, table] of Object.entries(MESSAGES)) {
    assert.deepEqual(Object.keys(table).sort(), Object.keys(english).sort(), language);
    for (const [key, text] of Object.entries(english)) {
      const expected = (text.match(/\{\w+\}/g) || []).sort();
      assert.deepEqual((table[key].match(/\{\w+\}/g) || []).sort(), expected, `${language} ${key}`);
      assert.ok(table[key].trim(), `${language} ${key} is empty`);
    }
  }
});
test('translated markup only uses a small set of inline tags', () => {
  for (const table of Object.values(MESSAGES))
    for (const text of Object.values(table))
      for (const tag of text.match(/<\/?([a-z]+)/g) || [])
        assert.ok(['<br', '<em', '</em', '<strong', '</strong'].includes(tag), tag);
});
test('automatic language follows the browser list and falls back to English', () => {
  assert.equal(resolveLanguage('auto', ['pt-PT', 'en']), 'pt-BR');
  assert.equal(resolveLanguage('auto', ['es-419']), 'es');
  assert.equal(resolveLanguage('auto', ['de-DE', 'es-ES']), 'es');
  assert.equal(resolveLanguage('auto', ['fr-FR']), 'en');
  assert.equal(resolveLanguage('es', ['pt-BR']), 'es');
  assert.equal(resolveLanguage('xx', ['pt-BR']), 'pt-BR');
});
test('saved rooms are validated, de-duplicated, ordered, and bounded', () => {
  const storage = memory();
  const rooms = createSavedRooms(storage);
  const a = 'abcdefghijklmnopqrstuvwx',
    b = 'bcdefghijklmnopqrstuvwxy';
  assert.equal(rooms.save({ id: 'short', name: 'Nope' }), null);
  assert.equal(rooms.save({ id: a, name: '   ' }), null);
  assert.equal(rooms.save({ id: a, name: 'Game‮ night' }).name, 'Game night');
  rooms.save({ id: a, direct: true, name: 'Direct twin' });
  rooms.save({ id: b, name: 'Studio' });
  assert.equal(rooms.list().length, 3);
  rooms.save({ id: a, name: 'Renamed' });
  assert.equal(rooms.get(a).name, 'Renamed');
  assert.equal(rooms.get(a, true).name, 'Direct twin');
  rooms.remove(a, true);
  assert.equal(rooms.get(a, true), null);
  for (let i = 0; i < 60; i++) rooms.save({ id: String(i).padStart(24, 'x'), name: 'Room ' + i });
  assert.equal(rooms.list().length, 50);
});
test('saved rooms ignore tampered storage', () => {
  const storage = memory();
  storage.set(
    'simpleshare-saved-rooms',
    JSON.stringify([
      { id: '../../etc', name: 'Bad' },
      {
        id: 'abcdefghijklmnopqrstuvwx',
        name: '<img src=x onerror=alert(1)>'.repeat(4),
      },
      'junk',
      null,
    ]),
  );
  const [only, ...rest] = createSavedRooms(storage).list();
  assert.equal(rest.length, 0);
  assert.equal(only.name.length, 48);
  storage.set('simpleshare-saved-rooms', '{not json');
  assert.deepEqual(createSavedRooms(storage).list(), []);
});
test('display names drop invisible and direction-changing characters', () => {
  assert.equal(cleanDisplayName('  A\u0000l​ex‮  '), 'Alex');
  assert.equal(cleanDisplayName('x'.repeat(40)).length, 28);
  assert.equal(cleanDisplayName('😀'.repeat(30)), '😀'.repeat(28));
  assert.ok(PEER_ID_RE.test('6f1c2a3e-1111-4222-8333-944455556666'));
  assert.ok(!PEER_ID_RE.test('__proto__'));
});
test('invite errors carry a translatable code', () => {
  assert.throws(() => parseRoomInvite('javascript:alert(1)', 'https://a.test'), {
    code: 'protocol',
  });
  assert.throws(() => parseRoomInvite('https://a.test/?room=bad', 'https://a.test'), {
    code: 'room',
  });
  assert.throws(() => parseRoomInvite('x'.repeat(3000), 'https://a.test'), {
    code: 'format',
  });
});
