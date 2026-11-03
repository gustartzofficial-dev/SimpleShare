import { test, expect } from '@playwright/test';
import { roomFixture } from './helpers/room-fixture.mjs';
test('an idle media engine is disposed instead of creating another disconnected allocation @desktop', async ({
  page,
}) => {
  await roomFixture(page);
  expect(
    await page.evaluate(() => {
      const { state, releaseIdleEngine } = globalThis.__roomFixture;
      const seen = [];
      state.share = null;
      state.watching.clear();
      state.subs.clear();
      state.tracks = {};
      state.tracksSessionSub = { unsubscribe: () => seen.push('session') };
      state.pcStateSub = { unsubscribe: () => seen.push('state') };
      state.pcSub = { unsubscribe: () => seen.push('pc') };
      releaseIdleEngine();
      return { seen, engine: state.tracks };
    }),
  ).toEqual({ seen: ['session', 'state', 'pc'], engine: null });
});
test('terminal media authorization failure is surfaced once without an unhandled rejection @desktop', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await roomFixture(page);
  await page.route('**/partytracks/**', (route) =>
    route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Room membership expired' }),
    }),
  );
  await page.evaluate(() => {
    const f = globalThis.__roomFixture;
    f.state.apiBase = location.origin;
    f.initTracks();
  });
  await expect(page.locator('#status')).toContainText('Media unavailable');
  expect(errors).toEqual([]);
});

test('a failed room announcement retries without resetting the publisher @desktop', async ({
  page,
}) => {
  await roomFixture(page);
  let calls = 0;
  await page.route('**/api/rooms/*/stream/upsert', (route) => {
    calls++;
    return route.fulfill({
      status: calls === 1 ? 503 : 200,
      contentType: 'application/json',
      body: JSON.stringify(calls === 1 ? { error: 'Temporary outage' } : { ok: true }),
    });
  });
  await page.evaluate(() => {
    const f = globalThis.__roomFixture;
    f.state.apiBase = location.origin;
    f.state.roomId = '1234567890abcdef12345678';
    f.state.share = {
      streamId: 'local',
      profile: '720p60',
      videoMeta: { sessionId: 'new-session', trackName: 'video' },
      audioMeta: null,
    };
    f.scheduleAnnounce(f.state.share);
  });
  await expect(page.locator('#status')).toContainText('Sharing');
  expect(calls).toBe(2);
  expect(await page.evaluate(() => globalThis.__roomFixture.state.share.streamId)).toBe('local');
});

test('media session creation sends an explicit JSON object @desktop', async ({ page }) => {
  await roomFixture(page);
  const creation = page.waitForRequest((request) =>
    request.url().includes('/partytracks/sessions/new'),
  );
  await page.route('**/partytracks/**', (route) =>
    route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Test boundary' }),
    }),
  );
  await page.evaluate(() => {
    const f = globalThis.__roomFixture;
    f.state.apiBase = location.origin;
    f.initTracks();
  });
  const request = await creation;
  expect(request.method()).toBe('POST');
  expect(request.postDataJSON()).toEqual({});
  expect(request.headers()['content-type']).toBe('application/json');
  await expect(page.locator('#status')).toContainText('Media unavailable');
});

test('publisher recovery and stopping capture preserve the separate receiving connection @desktop', async ({
  page,
}) => {
  await roomFixture(page);
  let sessions = 0;
  await page.route('**/partytracks/**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify(
        route.request().url().includes('sessions/new')
          ? { sessionId: 'isolated-' + ++sessions }
          : { iceServers: [] },
      ),
    }),
  );
  await page.evaluate(() => {
    const f = globalThis.__roomFixture;
    f.state.apiBase = location.origin;
    f.initTracks();
    f.initTracks('publish');
  });
  await page.waitForFunction(() => {
    const s = globalThis.__roomFixture.state;
    return s.mediaPc && s.publisher.mediaPc;
  });
  const result = await page.evaluate(async () => {
    const f = globalThis.__roomFixture,
      s = f.state,
      receiver = s.mediaPc,
      publisher = s.publisher.mediaPc;
    const receiveEngine = s.tracks;
    if (receiver === publisher || s.tracks === s.publisher.tracks)
      throw Error('Publisher shares receiving transport');
    publisher.close();
    publisher.dispatchEvent(new Event('connectionstatechange'));
    const deadline = Date.now() + 10000;
    while (s.publisher.mediaPc === publisher) {
      if (Date.now() > deadline) throw Error('No isolated publisher recovery');
      await new Promise((r) => setTimeout(r, 50));
    }
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const media = canvas.captureStream(10);
    s.watching.add('friend');
    s.share = { streamId: 'self-test', media, subs: [] };
    const friend = document.createElement('video');
    const friendMedia = canvas.captureStream(10);
    friend.srcObject = friendMedia;
    await f.stopShare();
    const result = {
      sameReceiver: s.mediaPc === receiver,
      sameEngine: s.tracks === receiveEngine,
      receiverClosed: receiver.connectionState === 'closed',
      publisherReleased: s.publisher.tracks === null,
      captureEnded: media.getTracks().every((t) => t.readyState === 'ended'),
      friendLive: friendMedia.getTracks().every((t) => t.readyState === 'live'),
    };
    friendMedia.getTracks().forEach((t) => t.stop());
    s.watching.clear();
    f.releaseIdleEngine();
    return result;
  });
  expect(result).toEqual({
    sameReceiver: true,
    sameEngine: true,
    receiverClosed: false,
    publisherReleased: true,
    captureEnded: true,
    friendLive: true,
  });
});

test('publication timeout does not diagnose TURN without evidence @desktop', async ({ page }) => {
  await roomFixture(page);
  await page.clock.install();
  await page.evaluate(() => {
    const f = globalThis.__roomFixture;
    const c = document.createElement('canvas');
    f.state.share = { streamId: 'timeout', media: c.captureStream(), subs: [] };
    f.armPublishTimeout(f.state.share);
  });
  await page.clock.fastForward(60001);
  await expect(page.locator('#toast')).toContainText('actual connection error');
  await expect(page.locator('#toast')).not.toContainText('TURN');
});

test('an ended event from an older fullscreen surface cannot stop its replacement @desktop', async ({
  page,
}) => {
  await roomFixture(page);
  const result = await page.evaluate(async () => {
    const f = globalThis.__roomFixture;
    document.getElementById('withAudio').checked = false;
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const old = canvas.captureStream(10),
      replacement = canvas.captureStream(10);
    let calls = 0;
    Object.defineProperty(navigator.mediaDevices, 'getDisplayMedia', {
      configurable: true,
      value: async () => (calls++ === 0 ? old : replacement),
    });
    await f.captureShare();
    const oldShare = f.state.share;
    f.state.share = null;
    await f.captureShare();
    old.getVideoTracks()[0].dispatchEvent(new Event('ended'));
    const survived =
      f.state.share?.media === replacement && replacement.getVideoTracks()[0].readyState === 'live';
    oldShare.audioMixer?.dispose();
    old.getTracks().forEach((t) => t.stop());
    await f.stopShare();
    return survived;
  });
  expect(result).toBe(true);
});

for (const native of [false, true])
  test(
    'display capture ' +
      (native ? 'retains native scoped application audio' : 'rejects browser whole-system audio') +
      ' @desktop',
    async ({ page }) => {
      await roomFixture(page);
      const result = await page.evaluate(async (native) => {
        const f = globalThis.__roomFixture;
        document.getElementById('withAudio').checked = true;
        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 64;
        const media = canvas.captureStream(10);
        const video = media.getVideoTracks()[0],
          getSettings = video.getSettings.bind(video);
        video.getSettings = () => ({ ...getSettings(), displaySurface: 'monitor' });
        const context = new AudioContext(),
          audio = context.createMediaStreamDestination().stream.getAudioTracks()[0];
        media.addTrack(audio);
        if (native)
          window.__simpleShareCapture = {
            audioScope: (stream) => (stream === media ? 'application' : 'none'),
          };
        Object.defineProperty(navigator.mediaDevices, 'getDisplayMedia', {
          configurable: true,
          value: async () => media,
        });
        await f.captureShare();
        const retained = audio.readyState === 'live';
        await f.stopShare();
        audio.stop();
        await context.close();
        return retained;
      }, native);
      expect(result).toBe(native);
    },
  );
