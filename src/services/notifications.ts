export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isNotificationSupported()) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

const REST_TAG = 'rest-end';

/**
 * Chrome on Android shows notifications only through the service worker; `new Notification()`
 * throws there. The constructor stays as the way out where no worker is running (dev server).
 */
export async function notifyRestEndedInBackground(exerciseName?: string): Promise<void> {
  if (!isNotificationSupported()) return;
  if (Notification.permission !== 'granted') return;
  if (document.visibilityState === 'visible') return;

  const title = 'Pause vorbei';
  const options: NotificationOptions & { renotify?: boolean } = {
    body: exerciseName ? `Weiter mit ${exerciseName}` : 'Der nächste Satz wartet.',
    icon: './icon-192.png', // Android does not draw SVG icons here
    // One notification at a time: the next rest replaces it, but signals again
    tag: REST_TAG,
    renotify: true,
  };
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration?.active) await registration.showNotification(title, options);
    else new Notification(title, options);
  } catch (err) {
    console.error('Mitteilung fehlgeschlagen:', err);
  }
}

/** Back in Kilo, the notification has done its job. */
export async function clearRestNotification(): Promise<void> {
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    const shown = await registration?.getNotifications({ tag: REST_TAG });
    shown?.forEach((n) => n.close());
  } catch {
    // nothing to clear
  }
}
