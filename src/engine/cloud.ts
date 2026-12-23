/**
 * The backup in the own Nextcloud. This app never talks to a server itself: a hidden page of Klarheit
 * (`/klarheit/sichern.html`) reads this app's data, uploads it and leaves a note in the shared storage.
 * It only goes that way. Nothing is ever loaded back on its own, so an old state can never replace a
 * newer one here; loading is always a tap on „Sicherung laden“.
 */
export const CLOUD_KEY = 'nextcloud-sicherung';

export interface CloudNote {
  /** Klarheit is connected to Nextcloud. */
  on: boolean;
  /** When everything in this app was last known to be in Nextcloud. */
  at?: number;
  /** Why the last try failed, as a sentence. */
  trouble?: string;
}

export function readCloudNote(app: string, raw: string | null): CloudNote {
  try {
    const note = JSON.parse(raw ?? '') as { v?: number; on?: unknown; apps?: Record<string, { at?: unknown }>; tries?: Record<string, { message?: unknown }> } | null;
    if (note?.v !== 1) return { on: false };
    const at = note.apps?.[app]?.at;
    const trouble = note.tries?.[app]?.message;
    return { on: note.on === true, ...(typeof at === 'number' ? { at } : {}), ...(typeof trouble === 'string' && trouble ? { trouble } : {}) };
  } catch {
    return { on: false };
  }
}

const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** „heute um 14:20“, „gestern um 9:05“, „am 3. Dezember“ */
export function cloudWhen(at: number, now = new Date()): string {
  const d = new Date(at);
  const days = Math.round((day(now) - day(d)) / 86_400_000);
  const time = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (days <= 0) return `heute um ${time}`;
  if (days === 1) return `gestern um ${time}`;
  return `am ${d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) })}`;
}

/** Nextcloud has it and the last try went well: no need to remind of a backup by hand. */
export const cloudCares = ({ on, at, trouble }: CloudNote): boolean => on && at !== undefined && !trouble;

/** Whole sentences for the settings. `local`: what to say as long as nothing is in Nextcloud. */
export function cloudText({ on, at, trouble }: CloudNote, name: string, local: string, now = new Date()): string {
  const saved = at === undefined ? local : `In Nextcloud gesichert: ${cloudWhen(at, now)}.`;
  if (on) return `${saved} ${trouble ?? (at === undefined ? 'Die erste Sicherung in Nextcloud kommt gleich.' : 'Das geht von selbst.')}`;
  return `${saved} ${at === undefined ? `Verbinde Klarheit mit Nextcloud, dann sichert sich ${name} dort von selbst.` : 'Klarheit ist nicht mehr mit Nextcloud verbunden.'}`;
}

export interface CloudState extends CloudNote {
  saving: boolean;
  online: boolean;
}

/** The symbol at the top: arrows while saving, a cloud with a tick, a crossed-out cloud. None: nothing to say. */
export function cloudSign({ on, at, trouble, saving, online }: CloudState, now = new Date()): { shape: 'sync' | 'ok' | 'off'; label: string } | null {
  if (!on) return null;
  const saved = at === undefined ? 'Noch nicht in Nextcloud gesichert' : `In Nextcloud gesichert: ${cloudWhen(at, now)}`;
  if (saving) return { shape: 'sync', label: 'Sichert in Nextcloud' };
  if (!online) return { shape: 'off', label: `Offline. ${saved}` };
  if (trouble) return { shape: 'off', label: `${saved}. ${trouble}` };
  return at === undefined ? null : { shape: 'ok', label: saved };
}
