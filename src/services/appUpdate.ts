import { registerSW } from 'virtual:pwa-register';

/**
 * Keeps the app usable offline and brings new versions. A new version waits until nobody is doing
 * anything: the app is in the background, no workout is going on and no sheet is open. Otherwise it
 * takes over at the next start. The page never reloads under somebody's fingers.
 */
let waiting = false;
let busy = true; // until the app has looked whether a workout is going on
let takeOver: (() => Promise<void>) | undefined;

function whenQuiet() {
  if (!waiting || busy || document.visibilityState !== 'hidden' || document.querySelector('[role=dialog]')) return;
  waiting = false;
  // Not left to the library: it does nothing on a page that has been open since the very first start
  navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
  void takeOver?.();
}

/** A workout, also during a rest with the screen off: a reload would swallow the signal. */
export function setBusy(is: boolean) {
  busy = is;
  whenQuiet();
}

export function startUpdates() {
  document.addEventListener('visibilitychange', whenQuiet);
  takeOver = registerSW({
    immediate: true,
    onNeedRefresh() {
      waiting = true;
      whenQuiet();
    },
    onRegisteredSW(_url, registration) {
      // The app can stay open for days without ever being loaded again
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine) void registration?.update().catch(() => undefined);
      });
    },
  });
}
