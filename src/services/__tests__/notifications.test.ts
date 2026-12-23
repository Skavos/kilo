import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearRestNotification, notifyRestEndedInBackground } from '../notifications';

/** Like Chrome on Android: the constructor exists but throws. */
function android(visibility: 'hidden' | 'visible', permission = 'granted', active = true) {
  const close = vi.fn();
  const showNotification = vi.fn(async () => undefined);
  const getNotifications = vi.fn(async () => [{ close }]);
  const constructed = vi.fn(() => {
    throw new TypeError('Illegal constructor');
  });
  vi.stubGlobal('window', { Notification: constructed });
  vi.stubGlobal('Notification', Object.assign(constructed, { permission }));
  vi.stubGlobal('document', { visibilityState: visibility });
  vi.stubGlobal('navigator', {
    serviceWorker: { getRegistration: async () => ({ active: active ? {} : null, showNotification, getNotifications }) },
  });
  return { showNotification, constructed, getNotifications, close };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Mitteilung „Pause vorbei“', () => {
  it('goes through the service worker, because the constructor throws on Android', async () => {
    const { showNotification, constructed } = android('hidden');
    await notifyRestEndedInBackground('Bankdrücken');
    expect(constructed).not.toHaveBeenCalled();
    expect(showNotification).toHaveBeenCalledWith('Pause vorbei', expect.objectContaining({ body: 'Weiter mit Bankdrücken' }));
  });

  it('stays quiet while Kilo is on screen or not allowed', async () => {
    const visible = android('visible');
    await notifyRestEndedInBackground();
    expect(visible.showNotification).not.toHaveBeenCalled();
    const denied = android('hidden', 'denied');
    await notifyRestEndedInBackground();
    expect(denied.showNotification).not.toHaveBeenCalled();
  });

  it('never breaks the timer when nothing can be shown', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    android('hidden', 'granted', false);
    await expect(notifyRestEndedInBackground()).resolves.toBeUndefined();
  });

  it('is cleared on return', async () => {
    const { getNotifications, close } = android('visible');
    await clearRestNotification();
    expect(getNotifications).toHaveBeenCalledWith({ tag: 'rest-end' });
    expect(close).toHaveBeenCalledOnce();
  });
});
