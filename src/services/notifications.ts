import { APP_CONFIG } from '../config/appConfig';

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
    new Notification(`${APP_CONFIG.name} · Pause beendet`, {
      body: exerciseName
        ? `Nächster Satz bereit: ${exerciseName}`
        : 'Nächster Satz ist bereit.',
      icon: './icon.svg',
      silent: false,
    });
  } catch {
    // Ignore on platforms restricting direct Notification constructor
  }
}
