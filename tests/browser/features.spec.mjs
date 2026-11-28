import { test, expect } from '@playwright/test';
import { roomFixture } from './helpers/room-fixture.mjs';

const room = 'abcdef1234567890abcdef12';
const windowsUA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const linuxUA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

// Minimal MQTT broker for direct rooms (same protocol subset as direct.spec.mjs).
function broker() {
  const clients = new Map();
  return (socket) => {
    clients.set(socket, new Set());
    socket.onMessage((message) => {
      const packet = Buffer.from(message);
      let offset = 1,
        length = 0,
        multiplier = 1,
        byte;
      do {
        byte = packet[offset++];
        length += (byte & 127) * multiplier;
        multiplier *= 128;
      } while (byte & 128);
      const body = packet.subarray(offset, offset + length),
        type = packet[0] >> 4;
      if (type === 1) return socket.send(Buffer.from([32, 2, 0, 0]));
      if (type === 8) {
        const size = body.readUInt16BE(2);
        clients.get(socket).add(body.subarray(4, 4 + size).toString());
        return socket.send(Buffer.from([144, 3, body[0], body[1], 0]));
      }
      if (type === 3) {
        const size = body.readUInt16BE(0),
          topic = body.subarray(2, 2 + size).toString();
        for (const [peer, topics] of clients) if (topics.has(topic)) peer.send(packet);
        return;
      }
      if (type === 12) socket.send(Buffer.from([208, 0]));
    });
    socket.onClose(() => clients.delete(socket));
  };
}

// Fake capture devices: the screen is 640x360 and the camera 320x240 so tiles can be told apart.
function fakeDevices() {
  const source = (width, height, color, label) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    setInterval(() => {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#fff';
      ctx.font = '24px sans-serif';
      ctx.fillText(label + ' ' + Date.now(), 20, height / 2);
    }, 80);
    return canvas.captureStream(15);
  };
  Object.defineProperty(navigator.mediaDevices, 'getDisplayMedia', {
    configurable: true,
    value: async () => source(640, 360, '#d76b45', 'screen'),
  });
  Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
    configurable: true,
    value: async (constraints) => {
      window.lastCameraConstraints = constraints;
      return source(320, 240, '#2f6f4f', 'camera');
    },
  });
}

test('a direct room carries a screen and a camera from one person independently @desktop', async ({
  browser,
}) => {
  test.setTimeout(120000);
  const contexts = [await browser.newContext(), await browser.newContext()];
  const [sender, viewer] = await Promise.all(contexts.map((context) => context.newPage()));
  const route = broker();
  for (const page of [sender, viewer]) {
    await page.route('**/api/config', (request) => request.fulfill({ json: { roomApiUrl: '' } }));
    await page.routeWebSocket(/broker\.emqx|broker\.hivemq|test\.mosquitto/, route);
    await page.addInitScript(() => {
      const Original = RTCPeerConnection;
      window.RTCPeerConnection = class extends Original {
        constructor(configuration) {
          super({ ...configuration, iceServers: [] });
        }
      };
    });
    await page.addInitScript(fakeDevices);
  }
  await sender.addInitScript(() => localStorage.setItem('simpleshare-name', 'Alex'));
  await viewer.addInitScript(() => localStorage.setItem('simpleshare-name', 'Jules'));
  try {
    await sender.goto('/?room=' + room + '&p2p=1');
    await viewer.goto('/?room=' + room + '&p2p=1');
    await expect(viewer.locator('#peopleCount')).toHaveText('2');
    await sender.locator('#shareBtn').click();
    await expect(sender.locator('#stopBtn')).toBeVisible();
    await sender.locator('#cameraBtn').click();
    await expect(sender.locator('#cameraBtn')).toHaveAttribute('aria-pressed', 'true');
    // The camera is requested without a microphone.
    expect(await sender.evaluate(() => window.lastCameraConstraints.audio)).toBe(false);
    await expect(sender.locator('.tile.local')).toHaveCount(2);
    await expect(sender.locator('.tile.local.camera')).toHaveCount(1);

    await expect(viewer.locator('.tile')).toHaveCount(2);
    await viewer.getByRole('button', { name: 'Watch Stream', exact: true }).click();
    await viewer.getByRole('button', { name: 'Watch camera', exact: true }).click();
    const widths = () =>
      viewer
        .locator('.tile video')
        .evaluateAll((videos) => videos.map((v) => v.videoWidth).sort((a, b) => a - b));
    await expect.poll(widths, { timeout: 25000 }).toEqual([320, 640]);
    await expect(viewer.locator('.tile.camera .tile-name')).toHaveText('Alex · Camera');
    await expect(
      viewer.locator('#people .person').filter({ hasText: 'Alex' }).locator('.person-meta'),
    ).toHaveText('Screen and camera');

    // Turning the camera off leaves the screen playing.
    await sender.locator('#cameraBtn').click();
    await expect(sender.locator('#cameraBtn')).toHaveAttribute('aria-pressed', 'false');
    await expect(viewer.locator('.tile')).toHaveCount(1);
    await expect.poll(widths, { timeout: 15000 }).toEqual([640]);
    await expect(sender.locator('#stopBtn')).toBeVisible();
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});

test('camera announcements use the owner camera id and kind @desktop', async ({ page }) => {
  await roomFixture(page);
  let announced = null;
  await page.route('**/api/rooms/*/stream/upsert', (route) => {
    announced = route.request().postDataJSON().stream;
    return route.fulfill({
      contentType: 'application/json',
      body: '{"ok":true}',
    });
  });
  await page.evaluate(() => {
    const f = globalThis.__roomFixture;
    f.state.apiBase = location.origin;
    f.state.roomId = '1234567890abcdef12345678';
    f.state.camera = {
      kind: 'camera',
      streamId: 'preview-you-camera',
      profile: '720p30',
      videoMeta: { sessionId: 'session', trackName: 'camera-video' },
      audioMeta: null,
    };
    f.scheduleAnnounce(f.state.camera, 0);
  });
  await expect.poll(() => announced?.kind).toBe('camera');
  expect(announced.id).toBe('preview-you-camera');
  expect(announced.audioTrackName).toBe(null);
});

test('the Audio button opens source controls without muting the stream @desktop', async ({
  page,
}) => {
  await page.addInitScript(fakeDevices);
  await page.addInitScript(() => {
    const original = navigator.mediaDevices.getDisplayMedia;
    Object.defineProperty(navigator.mediaDevices, 'getDisplayMedia', {
      configurable: true,
      value: async (options) => {
        const stream = await original(options);
        const context = new AudioContext();
        const tone = context.createOscillator();
        const destination = context.createMediaStreamDestination();
        tone.connect(destination);
        tone.start();
        stream.addTrack(destination.stream.getAudioTracks()[0]);
        return stream;
      },
    });
  });
  await roomFixture(page);
  const toggle = page.locator('#withAudio');
  await page.locator('#shareAudioToggle').click();
  await expect(page.locator('#audioSourcesPanel')).toBeVisible();
  await expect(page.locator('#settingsPanel #shareAudioSources')).toHaveCount(0);
  await expect(toggle).toBeChecked();
  await toggle.uncheck();
  await expect(toggle).not.toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem('simpleshare-share-audio'))).toBe('off');
  await toggle.check();
  await expect(toggle).toBeChecked();
  await page.locator('#audioSourcesClose').click();
  await expect(page.locator('#shareAudioToggle')).toBeFocused();
  await page.locator('#shareBtn').click();
  await expect(page.locator('#stopBtn')).toBeVisible();
  expect(await page.evaluate(() => globalThis.__roomFixture.state.share.audioMixer.muted)).toBe(
    false,
  );
  await page.locator('#shareAudioToggle').click();
  expect(await page.evaluate(() => globalThis.__roomFixture.state.share.audioMixer.muted)).toBe(
    false,
  );
  await toggle.uncheck();
  await expect(toggle).not.toBeChecked();
  expect(await page.evaluate(() => globalThis.__roomFixture.state.share.audioMixer.muted)).toBe(
    true,
  );
  // The picture keeps going and the stored preference is unchanged by a live mute.
  expect(await page.evaluate(() => localStorage.getItem('simpleshare-share-audio'))).toBe('on');
  await page.keyboard.press('Escape');
  await expect(page.locator('#shareAudioToggle')).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#stopBtn')).toBeVisible();
});

test('language follows the browser, can be changed, and persists', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'pt-BR' });
  const page = await context.newPage();
  try {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
    await expect(page.locator('.hero h1')).toHaveText('Coisas boas sãomelhores compartilhadas.');
    await expect(page.locator('#createBtn')).toContainText('Criar uma sala');
    await page.locator('#homeLanguage').selectOption('es');
    await expect(page.locator('#createBtn')).toContainText('Crear una sala');
    await page.reload();
    await expect(page.locator('#createBtn')).toContainText('Crear una sala');
    await page.goto('/?demo=1');
    await expect(page.locator('#status')).toHaveText('Vista previa');
    await expect(page.locator('#shareBtn')).toContainText('Compartir pantalla');
    await page.locator('#settingsBtn').click();
    await page.locator('#languageSelect').selectOption('en');
    await expect(page.locator('#status')).toHaveText('Preview');
    await expect(page.locator('#settingsTitle')).toHaveText('Settings');
    await page.locator('#languageSelect').selectOption('auto');
    await expect(page.locator('#settingsTitle')).toHaveText('Configurações');
  } finally {
    await context.close();
  }
});

test('rooms can be named, listed, renamed, and removed on this device', async ({ page }) => {
  await page.route('**/api/config', (route) => route.fulfill({ json: { roomApiUrl: '' } }));
  await page.goto('/?room=' + room);
  await expect(page.locator('#roomCode')).toHaveText('Room abcd · ef12');
  await page.locator('#saveRoomBtn').click();
  await expect(page.locator('#saveRoomDialog')).toBeVisible();
  await page.locator('#saveRoomName').fill('  Friday <b>games</b>  ');
  await page.locator('#saveRoomSubmit').click();
  await expect(page.locator('#saveRoomDialog')).not.toBeVisible();
  await expect(page.locator('#roomCode')).toHaveText('Friday <b>games</b>');
  await expect(page.locator('#roomLabel')).toHaveText('SAVED ROOM');
  await expect(page).toHaveTitle('Friday <b>games</b> · SimpleShare');

  await page.goto('/');
  const item = page.locator('#savedRoomsList .saved-room');
  await expect(item).toHaveCount(1);
  await expect(item.locator('strong')).toHaveText('Friday <b>games</b>');
  await expect(item.locator('a')).toHaveAttribute('href', /\?room=abcdef1234567890abcdef12$/);
  await item.getByRole('button', { name: 'Rename Friday <b>games</b>' }).click();
  await page.locator('.saved-room-input').fill('Studio');
  await page.locator('.saved-room-input').press('Enter');
  await expect(item.locator('strong')).toHaveText('Studio');
  await item.getByRole('button', { name: 'Remove Studio' }).click();
  await item.getByRole('button', { name: 'Remove Studio' }).click();
  await expect(page.locator('#savedRooms')).toBeHidden();
});

test('the Windows app card appears once on the Windows landing page only', async ({ browser }) => {
  const windows = await browser.newContext({ userAgent: windowsUA });
  const linux = await browser.newContext({ userAgent: linuxUA });
  try {
    const page = await windows.newPage();
    await page.route('**/api/config', (route) => route.fulfill({ json: { roomApiUrl: '' } }));
    await page.goto('/?room=' + room);
    await page.waitForTimeout(1600);
    await expect(page.locator('#desktopAppCard')).toBeHidden();
    await page.goto('/');
    await expect(page.locator('#desktopAppCard')).toBeVisible();
    await expect(page.locator('#desktopAppDownload')).toHaveAttribute(
      'href',
      'https://github.com/gustartzofficial-dev/SimpleShare-Desktop/releases/latest',
    );
    await expect(page.locator('#desktopAppDownload')).toHaveAttribute('rel', /noopener/);
    await page.reload();
    await page.waitForTimeout(1600);
    await expect(page.locator('#desktopAppCard')).toBeHidden();

    const desktop = await windows.newPage();
    await desktop.addInitScript(() => {
      localStorage.clear();
      window.__simpleShareNative = {};
    });
    await desktop.goto('/');
    await desktop.waitForTimeout(1600);
    await expect(desktop.locator('#desktopAppCard')).toBeHidden();

    const other = await linux.newPage();
    await other.goto('/');
    await other.waitForTimeout(1600);
    await expect(other.locator('#desktopAppCard')).toBeHidden();
  } finally {
    await windows.close();
    await linux.close();
  }
});

test('pages load without content-security-policy violations', async ({ page }) => {
  const violations = [];
  page.on('console', (message) => {
    if (/Content Security Policy|Refused to/i.test(message.text())) violations.push(message.text());
  });
  for (const path of ['/', '/?demo=1']) {
    await page.goto(path);
    await page.waitForTimeout(300);
  }
  const headers = (await page.request.get('/')).headers();
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(headers['x-frame-options']).toBe('DENY');
  expect(violations).toEqual([]);
});
