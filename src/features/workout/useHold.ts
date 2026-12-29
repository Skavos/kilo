import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Whatever comes next appears under a thumb that has just tapped the same place: for a moment the big button takes
 * nothing, and that shows. Somebody who goes on tapping holds it a little longer, never for good.
 */
const HOLD_MS = 700;
const TAPPING_MS = 600;
const LIMIT_MS = 2000;

export function useHold(key: string) {
  const until = useRef(0);
  const limit = useRef(0);
  const wake = useRef(0);
  const before = useRef(key);
  const [held, setHeld] = useState(false);

  const show = useCallback(() => {
    setHeld(true);
    window.clearTimeout(wake.current);
    wake.current = window.setTimeout(() => setHeld(false), until.current - performance.now());
  }, []);

  useLayoutEffect(() => {
    if (before.current === key) return;
    before.current = key;
    const now = performance.now();
    until.current = now + HOLD_MS;
    limit.current = now + LIMIT_MS;
    show();
  }, [key, show]);
  useEffect(() => () => window.clearTimeout(wake.current), []);

  /** Asked at every tap of the big button: true means this one does not count */
  const isBusy = useCallback(() => {
    const now = performance.now();
    if (now >= until.current) return false;
    until.current = Math.max(until.current, Math.min(now + TAPPING_MS, limit.current));
    show();
    return true;
  }, [show]);

  return { held, isBusy };
}
