import { useEffect, useState } from 'react';
import { toLocalDateKey } from '../engine/externalLoad';

const read = () => `${toLocalDateKey(new Date())} ${String(new Date().getHours()).padStart(2, '0')}`;

/**
 * Day and hour, „2026-12-23 08“. Changes while the app is open and when it comes back to the screen.
 * Without it a phone that kept the app open overnight still offered yesterday's workout as today's.
 */
export function useClock(): string {
  const [clock, setClock] = useState(read);
  useEffect(() => {
    const update = () => setClock(read());
    const timer = window.setInterval(update, 60_000);
    document.addEventListener('visibilitychange', update);
    window.addEventListener('focus', update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('focus', update);
    };
  }, []);
  return clock;
}
