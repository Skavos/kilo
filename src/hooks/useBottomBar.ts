import { useLayoutEffect, type RefObject } from 'react';

/** What stands at the bottom of the screen says how tall it is: „Rückgängig“ appears right above it. */
export function useBottomBar(ref: RefObject<HTMLElement | null>, name = '--bottom-bar-h'): void {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    // One sheet on top of another: the one below gets its height back
    const before = root.style.getPropertyValue(name);
    const update = () => root.style.setProperty(name, `${Math.round(el.offsetHeight)}px`);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (before) root.style.setProperty(name, before);
      else root.style.removeProperty(name);
    };
  }, [ref, name]);
}
