import { test, expect } from '@playwright/test';
import { roomFixture } from './helpers/room-fixture.mjs';

test.afterEach(async ({ page }) => {
  await page.evaluate(async () => {
    const o = window.interopFixture,
      f = globalThis.__roomFixture;
    if (!o) return;
    for (const id of [...f.state.watching]) await f.unwatchStream(id);
    clearInterval(o.timer);
    o.source.getTracks().forEach((track) => track.stop());
    o.output.stream.getTracks().forEach((track) => track.stop());
    await o.audio.close();
  });
});

async function prepare(page) {
  await roomFixture(page);
  await page.evaluate(async () => {
    const f = globalThis.__roomFixture;
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 90;
    const painter = canvas.getContext('2d');
    let tick = 0;
    const timer = setInterval(() => {
      painter.fillStyle = tick++ % 2 ? '#f09777' : '#30362d';
      painter.fillRect(0, 0, 160, 90);
    }, 40);
    const source = canvas.captureStream(25),
      audio = new AudioContext(),
      output = audio.createMediaStreamDestination();
    const observations = {
      pulls: [],
      closed: [],
      pending: [],
      canvas,
      timer,
      source,
      audio,
      output,
    };
    window.interopFixture = observations;
    f.state.tracks = {
      pull(request) {
        return {
          subscribe(observer) {
            request.subscribe((meta) => {
              observations.pulls.push(meta.trackName);
              if (meta.trackName === 'video') observations.videoObserver = observer;
              if (meta.trackName.startsWith('pending'))
                observations.pending.push({ meta, observer });
              else
                observer.next(
                  meta.trackName.startsWith('audio')
                    ? output.stream.getAudioTracks()[0]
                    : source.getVideoTracks()[0],
                );
            });
            return {
              unsubscribe() {
                observations.closed.push(observations.pulls.at(-1));
              },
            };
          },
        };
      },
    };
    const ann = {
      id: 'desktop-owner-share',
      ownerId: 'desktop-owner',
      ownerName: 'Desktop sender',
      sessionId: 'desktop-session',
      videoTrackName: 'video',
      audioTrackName: null,
      audio: false,
      profile: '720p60',
    };
    observations.ann = ann;
    f.state.watching.add(ann.id);
    await f.addStream(ann);
  });
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          globalThis.__roomFixture.state.tiles.get(window.interopFixture.ann.id).video.readyState,
      ),
    )
    .toBeGreaterThanOrEqual(2);
}

test('late audio and duplicate announcements keep the same playing desktop video @desktop', async ({
  page,
}) => {
  await prepare(page);
  const result = await page.evaluate(async () => {
    const f = globalThis.__roomFixture,
      o = window.interopFixture,
      tile = f.state.tiles.get(o.ann.id),
      picture = tile.video.srcObject;
    const entry = f.state.subs.get(o.ann.id);
    f.setTileAudioState(tile, true);
    await f.addStream({ ...o.ann, audioTrackName: 'audio-1', audio: true });
    await f.addStream({ ...o.ann, audioTrackName: 'audio-1', audio: true });
    await f.addStream({ ...o.ann, audioTrackName: 'audio-2', audio: true });
    await f.addStream({ ...o.ann, audioTrackName: null, audio: false });
    return {
      sameVideo: picture === tile.video.srcObject,
      sameSubscription: entry === f.state.subs.get(o.ann.id),
      videoPulls: o.pulls.filter((x) => x === 'video').length,
      muted: f.streamAudioPreferences.get(tile.audioPreferenceKey).muted,
    };
  });
  expect(result).toEqual({ sameVideo: true, sameSubscription: true, videoPulls: 1, muted: true });
});

test('replacement keeps playing picture until its first decoded frame and latest announcement wins @desktop', async ({
  page,
}) => {
  await prepare(page);
  const pending = await page.evaluate(async () => {
    const f = globalThis.__roomFixture,
      o = window.interopFixture,
      tile = f.state.tiles.get(o.ann.id);
    o.previous = tile.video.srcObject;
    await Promise.all([
      f.addStream({ ...o.ann, sessionId: 'replacement-1', videoTrackName: 'pending-old' }),
      f.addStream({ ...o.ann, sessionId: 'replacement-2', videoTrackName: 'pending-latest' }),
    ]);
    return {
      keptPicture: tile.video.srcObject === o.previous,
      target: f.state.subs.get(o.ann.id).target.videoTrackName,
    };
  });
  expect(pending).toEqual({ keptPicture: true, target: 'pending-latest' });
  await page.evaluate(() => {
    const o = window.interopFixture;
    for (const p of o.pending) p.observer.next(o.canvas.captureStream(25).getVideoTracks()[0]);
  });
  await expect
    .poll(() =>
      page.evaluate(() => {
        const f = globalThis.__roomFixture,
          o = window.interopFixture;
        return (
          f.state.subs.get(o.ann.id)?.committed &&
          f.state.tiles.get(o.ann.id).video.srcObject !== o.previous
        );
      }),
    )
    .toBe(true);
});

test('unwatching during a replacement prevents late track callbacks restoring playback @desktop', async ({
  page,
}) => {
  await prepare(page);
  const result = await page.evaluate(async () => {
    const f = globalThis.__roomFixture,
      o = window.interopFixture;
    await f.addStream({ ...o.ann, sessionId: 'next', videoTrackName: 'pending-next' });
    await f.unwatchStream(o.ann.id);
    for (const p of o.pending) p.observer.next(o.source.getVideoTracks()[0]);
    await new Promise((r) => setTimeout(r, 100));
    return {
      watching: f.state.watching.has(o.ann.id),
      subscription: f.state.subs.has(o.ann.id),
      picture: f.state.tiles.get(o.ann.id).video.srcObject,
    };
  });
  expect(result).toEqual({ watching: false, subscription: false, picture: null });
});

test('duplicate notifications of the same received track do not reload the media element @desktop', async ({
  page,
}) => {
  await prepare(page);
  const result = await page.evaluate(async () => {
    const f = globalThis.__roomFixture,
      o = window.interopFixture,
      tile = f.state.tiles.get(o.ann.id);
    let reloads = 0;
    tile.video.addEventListener('emptied', () => reloads++);
    const before = tile.video.srcObject;
    for (let i = 0; i < 10; i++) o.videoObserver.next(o.source.getVideoTracks()[0]);
    await new Promise((r) => setTimeout(r, 100));
    return { same: before === tile.video.srcObject, reloads };
  });
  expect(result).toEqual({ same: true, reloads: 0 });
});

test('publisher never announces audio metadata from an older video session @desktop', async ({
  page,
}) => {
  await roomFixture(page);
  let announced;
  await page.route('**/api/rooms/*/stream/upsert', (route) => {
    announced = route.request().postDataJSON().stream;
    return route.fulfill({ contentType: 'application/json', body: '{"ok":true}' });
  });
  await page.evaluate(() => {
    const f = globalThis.__roomFixture;
    f.state.apiBase = location.origin;
    f.state.share = {
      streamId: 'self',
      profile: '720p60',
      videoMeta: { sessionId: 'new-session', trackName: 'new-video' },
      audioMeta: { sessionId: 'old-session', trackName: 'old-audio' },
    };
    f.scheduleAnnounce(f.state.share, 0);
  });
  await expect.poll(() => announced?.videoTrackName).toBe('new-video');
  expect(announced.audioTrackName).toBe(null);
  expect(announced.audio).toBe(false);
});

test('brief ICE disconnects and completed recovery preserve the media session @desktop', async ({
  page,
}) => {
  await roomFixture(page);
  let sessions = 0;
  await page.route('**/partytracks/**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify(
        route.request().url().includes('sessions/new')
          ? { sessionId: 'grace-' + ++sessions }
          : { iceServers: [] },
      ),
    }),
  );
  await page.evaluate(() => {
    const f = globalThis.__roomFixture;
    f.state.apiBase = location.origin;
    f.initTracks();
  });
  await page.waitForFunction(() => globalThis.__roomFixture.state.mediaPc);
  await page.clock.install();
  await page.evaluate(() => {
    const pc = (window.gracePc = globalThis.__roomFixture.state.mediaPc);
    window.fakeIce = 'disconnected';
    Object.defineProperty(pc, 'iceConnectionState', { get: () => window.fakeIce });
    pc.dispatchEvent(new Event('iceconnectionstatechange'));
  });
  await page.clock.fastForward(10000);
  expect(await page.evaluate(() => globalThis.__roomFixture.state.mediaPc === window.gracePc)).toBe(
    true,
  );
  await page.evaluate(() => {
    window.fakeIce = 'completed';
    window.gracePc.dispatchEvent(new Event('iceconnectionstatechange'));
  });
  await page.clock.fastForward(20000);
  expect(await page.evaluate(() => globalThis.__roomFixture.state.mediaPc === window.gracePc)).toBe(
    true,
  );
  await page.evaluate(() => {
    window.fakeIce = 'disconnected';
    window.gracePc.dispatchEvent(new Event('iceconnectionstatechange'));
  });
  await page.clock.fastForward(16000);
  await expect
    .poll(() => page.evaluate(() => globalThis.__roomFixture.state.mediaPc !== window.gracePc))
    .toBe(true);
});

test('closed sessions do not generate misleading empty-candidate TURN diagnostics @desktop', async ({
  page,
}) => {
  await roomFixture(page);
  const called = await page.evaluate(async () => {
    let queried = false;
    await globalThis.__roomFixture.reportIceOutcome({
      connectionState: 'closed',
      getStats: async () => {
        queried = true;
        return new Map();
      },
    });
    return queried;
  });
  expect(called).toBe(false);
});
