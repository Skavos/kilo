/**
 * Vibration API wrapper with graceful fallback for iOS Safari & desktop browsers.
 */
export function isVibrationSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function vibrateSetConfirmed(): void {
  if (!isVibrationSupported()) return;
  try {
    navigator.vibrate(25);
  } catch {
    // Ignore
  }
}

export function vibrateRestEnd(): void {
  if (!isVibrationSupported()) return;
  try {
    navigator.vibrate([120, 70, 160]);
  } catch {
    // Ignore
  }
}
