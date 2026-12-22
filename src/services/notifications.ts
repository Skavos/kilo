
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

export function notifyRestEndedInBackground(exerciseName?: string): void {
  if (!isNotificationSupported()) return;
  if (Notification.permission !== 'granted') return;
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') return;

  try {
    new Notification('Pause vorbei', {
      body: exerciseName
        ? `Weiter mit ${exerciseName}`
        : 'Der nächste Satz wartet.',
      icon: './icon.svg',
      silent: false,
    });
  } catch {
    // Ignore on platforms restricting direct Notification constructor
  }
}
