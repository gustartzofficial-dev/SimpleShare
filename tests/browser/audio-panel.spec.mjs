import { test, expect } from '@playwright/test';
import { roomFixture } from './helpers/room-fixture.mjs';
for (const [name, width, height] of [
  ['desktop', 1280, 800],
  ['phone', 390, 844],
]) {
  test(`Audio sources add, replace, cancel and remove without replacing the outgoing track on ${name} @desktop`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await roomFixture(page);
    await page.evaluate(() => {
      const f = globalThis.__roomFixture;
      window.audioTest = { calls: 0, cancel: false };
      const context = new AudioContext(),
        tone = context.createOscillator(),
        destination = context.createMediaStreamDestination();
      tone.connect(destination);
      tone.start();
      window.audioTest.context = context;
      window.audioTest.source = destination.stream.getAudioTracks()[0];
      const mixer = f.createShareAudioMixer(null);
      f.state.share = { audioMixer: mixer };
      window.audioTest.outgoing = mixer.track.id;
      window.__simpleShareCapture = {
        getExtraAudio: async () => {
          window.audioTest.calls++;
          if (window.audioTest.cancel) throw new DOMException('cancel', 'NotAllowedError');
          return new MediaStream([window.audioTest.source.clone()]);
        },
      };
      navigator.mediaDevices.getDisplayMedia = () => {
        throw Error('Extra application audio must not open a second screen picker');
      };
      f.updateShareAudioUi();
    });
    await page.locator('#shareAudioToggle').click();
    await expect(page.locator('#audioSourcesPanel')).toBeVisible();
    await page.locator('#addExtraAudioBtn').click();
    await expect(page.locator('#removeExtraAudioBtn')).toBeVisible();
    await expect(page.locator('#extraAudioStatus')).not.toContainText(
      'MediaStreamAudioDestination',
    );
    const first = await page.evaluate(
      () => globalThis.__roomFixture.state.share.audioMixer.extraTrack.id,
    );
    await page.locator('#extraMixSlider').fill('25');
    await page.locator('#extraMixSlider').dispatchEvent('input');
    await expect(page.locator('#extraMixValue')).toHaveText('25%');
    await page.evaluate(() => (window.audioTest.cancel = true));
    await page.locator('#addExtraAudioBtn').click();
    await expect
      .poll(() =>
        page.evaluate(() => globalThis.__roomFixture.state.share.audioMixer.extraTrack.id),
      )
      .toBe(first);
    await page.evaluate(() => (window.audioTest.cancel = false));
    await page.locator('#addExtraAudioBtn').click();
    await expect
      .poll(() =>
        page.evaluate(() => globalThis.__roomFixture.state.share.audioMixer.extraTrack.id),
      )
      .not.toBe(first);
    expect(
      await page.evaluate(
        () =>
          globalThis.__roomFixture.state.share.audioMixer.track.id === window.audioTest.outgoing,
      ),
    ).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: `work/qa/audio-panel-${name}.png` });
    await page.locator('#removeExtraAudioBtn').click();
    await expect(page.locator('#removeExtraAudioBtn')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page.locator('#shareAudioToggle')).toBeFocused();
    await page.evaluate(() => {
      globalThis.__roomFixture.state.share.audioMixer.dispose();
      globalThis.__roomFixture.state.share = null;
      return window.audioTest.context.close();
    });
  });
}
test('unsupported phones keep listening controls and hide unavailable source capture', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, 'getDisplayMedia', {
      value: undefined,
      configurable: true,
    });
  });
  await roomFixture(page);
  await expect(page.locator('#shareAudioToggle')).toBeHidden();
  await expect(page.locator('#audioBtn')).toBeVisible();
  await expect(page.locator('#settingsPanel #shareAudioSources')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
