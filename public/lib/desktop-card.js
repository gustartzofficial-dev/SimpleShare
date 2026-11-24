const KEY = 'simpleshare-desktop-card';

// The desktop client injects its native bridge before page scripts run.
export const isDesktopApp = () =>
  Boolean(
    globalThis.__simpleShareNative ||
    globalThis.__simpleShareCaptureInstalled ||
    globalThis.__simpleShareCapture,
  );

const isWindowsDesktop = () => {
  const platform = navigator.userAgentData?.platform || '';
  const mobile =
    navigator.userAgentData?.mobile === true || /Mobi|Android/i.test(navigator.userAgent);
  return !mobile && (platform === 'Windows' || /Windows NT/i.test(navigator.userAgent));
};

// A one-time card for Windows browsers: it is recorded as shown when it appears, then stays on
// that page until the visitor dismisses it or follows the download link.
export function setupDesktopAppCard(storage, { delay = 1200 } = {}) {
  const card = document.getElementById('desktopAppCard');
  if (!card) return;
  const dismiss = () => {
    storage.set(KEY, 'seen');
    card.hidden = true;
  };
  for (const id of ['desktopAppLater', 'desktopAppClose'])
    document.getElementById(id)?.addEventListener('click', dismiss);
  document.getElementById('desktopAppDownload')?.addEventListener('click', () => {
    storage.set(KEY, 'seen');
    setTimeout(() => {
      card.hidden = true;
    }, 0);
  });
  if (storage.get(KEY) || isDesktopApp() || !isWindowsDesktop()) return;
  setTimeout(() => {
    if (storage.get(KEY) || isDesktopApp()) return;
    storage.set(KEY, 'shown');
    card.hidden = false;
  }, delay);
}
