import { useEffect, useRef } from 'react';

/**
 * Android's back gesture closes what is on top – a sheet, then the settings, then the way back to
 * „Heute“ – and only leaves the app from there. One extra history entry stands in for all of them.
 */
const open: Array<{ close: () => void }> = [];
let armed = false;
/** We took the extra entry away ourselves; the popstate that follows is not a gesture. */
let removing = false;

function sync() {
  if (removing) return; // the popstate still to come calls this again
  if (open.length > 0 && !armed) {
    window.history.pushState({ kilo: true }, '');
    armed = true;
  } else if (open.length === 0 && armed) {
    armed = false;
    removing = true;
    window.history.back();
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    if (removing) removing = false;
    else {
      armed = false;
      open.at(-1)?.close();
    }
    setTimeout(sync, 0);
  });
}

export function useBack(active: boolean, onBack: () => void) {
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    if (!active) return;
    const entry = { close: () => latest.current() };
    open.push(entry);
    sync(); // at once: a quick back gesture on a slow phone would otherwise leave the app
    return () => {
      open.splice(open.indexOf(entry), 1);
      setTimeout(sync, 0); // one sheet may follow the other: only the result counts
    };
  }, [active]);
}
