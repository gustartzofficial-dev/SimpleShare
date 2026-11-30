import test from 'node:test';
import assert from 'node:assert/strict';
import { mediaAllocation } from '../public/lib/media-allocation.js';

test('publisher allocation is lazy and shared across simultaneous video/audio pushes', async () => {
  let allocations = 0;
  const pc = { connectionState: 'new' };
  const session = mediaAllocation(pc, { allocate: async () => { allocations++; return 'fresh'; } });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(allocations, 0);
  assert.equal(session.sessionId, '');
  const ids = await Promise.all([session.ensureSession(), session.ensureSession()]);
  assert.deepEqual(ids, ['fresh', 'fresh']);
  assert.equal(session.sessionId, 'fresh');
  assert.equal(allocations, 1);
});
test('closing during pending allocation releases the eventual session exactly once', async () => {
  let resolve;
  const released = [];
  const session = mediaAllocation({ connectionState: 'new' }, {
    allocate: () => new Promise((done) => { resolve = done; }),
    onClosed: (id) => released.push(id),
  });
  const allocating = session.ensureSession();
  await Promise.resolve();
  session.dispose();
  session.dispose();
  resolve('abandoned');
  await assert.rejects(allocating, /closed during allocation/);
  assert.deepEqual(released, ['abandoned']);
});
test('existing receiving sessions are reused and released without another allocation', async () => {
  const released = [];
  const session = mediaAllocation({ connectionState: 'new' }, {
    initialId: 'receiving', allocate: () => { throw new Error('Unexpected allocation'); },
    onClosed: (id) => released.push(id),
  });
  assert.equal(await session.ensureSession(), 'receiving');
  session.dispose();
  session.dispose();
  assert.deepEqual(released, ['receiving']);
});
