import { useSyncExternalStore } from 'react';
import { CLOUD_KEY, readCloudNote, type CloudNote, type CloudState } from '../engine/cloud';

/** Klarheit's hidden page for this app, see engine/cloud.ts. It decides itself when to save. */
const PAGE = '/klarheit/sichern.html#kilo';

const note = (): CloudNote => {
  try {
    return readCloudNote('kilo', localStorage.getItem(CLOUD_KEY));
  } catch {
    return { on: false };
  }
};
const look = (saving: boolean): CloudState => ({ ...note(), saving, online: navigator.onLine });

let state = look(false);
let frame: HTMLIFrameElement | undefined;
const listeners = new Set<() => void>();

function update(saving = state.saving) {
  state = look(saving);
  // Only once Klarheit is connected: before that there is nothing to do.
  if (started && state.on && !frame) {
    frame = document.createElement('iframe');
    frame.src = PAGE;
    frame.hidden = true;
    frame.title = 'Sicherung';
    document.body.append(frame);
  }
  listeners.forEach((f) => f());
}

let started = false;
/** Once per start of the app, after the first screen is there. */
export function startCloudSync() {
  if (started) return;
  started = true;
  window.addEventListener('message', (e) => {
    const said = e.data as { type?: unknown; running?: unknown } | null;
    if (frame && e.source === frame.contentWindow && e.origin === location.origin && said?.type === CLOUD_KEY) update(said.running === true);
  });
  window.addEventListener('storage', (e) => (e.key === CLOUD_KEY || e.key === null) && update());
  window.addEventListener('online', () => update());
  window.addEventListener('offline', () => update());
  update();
}

const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};
export const useCloud = (): CloudState => useSyncExternalStore(subscribe, () => state);
