/**
 * Screen Wake Lock API manager.
 * Cleanly acquires during active workouts, re-acquires on visibility change,
 * and releases on workout end or tab switch.
 */
interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

let activeSentinel: WakeLockSentinelLike | null = null;
let wantWakeLock = false;
let visibilityBound = false;

export function isWakeLockSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean((navigator as unknown as NavigatorWithWakeLock).wakeLock)
  );
}

async function requestLock(): Promise<void> {
  if (!wantWakeLock || !isWakeLockSupported()) return;
  if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
  try {
    const nav = navigator as unknown as NavigatorWithWakeLock;
    if (activeSentinel && !activeSentinel.released) return;
    activeSentinel = (await nav.wakeLock?.request('screen')) ?? null;
  } catch {
    // Graceful fallback if denied or unsupported (e.g. Low Power Mode)
  }
}

async function releaseLock(): Promise<void> {
  if (!activeSentinel) return;
  try {
    await activeSentinel.release();
  } catch {
    // Ignore release error
  } finally {
    activeSentinel = null;
  }
}

function handleVisibilityChange(): void {
  if (typeof document === 'undefined') return;
  if (document.visibilityState === 'visible' && wantWakeLock) {
    void requestLock();
  } else if (document.visibilityState === 'hidden') {
    void releaseLock();
  }
}

export async function enableWorkoutWakeLock(): Promise<void> {
  wantWakeLock = true;
  if (!visibilityBound && typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange);
    visibilityBound = true;
  }
  await requestLock();
}

export async function disableWorkoutWakeLock(): Promise<void> {
  wantWakeLock = false;
  if (visibilityBound && typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    visibilityBound = false;
  }
  await releaseLock();
}
