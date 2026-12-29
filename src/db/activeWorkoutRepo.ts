import Dexie, { type Table } from 'dexie';
import { missingLogs, resumeWorkout } from '../engine/workoutDraft';
import type { ActiveWorkoutState, RunningRest } from '../types/domain';
import { createId, db, nowIso } from './database';

/**
 * `rest`: the pause that runs right now. `rev`: changes with every write, so a window notices that
 * another one has gone on in the meantime. Older entries have neither.
 */
interface Entry {
  id: 'current';
  workout: ActiveWorkoutState;
  rest?: RunningRest;
  rev?: string;
}

export interface SavedWorkout {
  workout: ActiveWorkoutState;
  rest?: RunningRest;
}

/**
 * The running workout. It used to live in localStorage, which Chrome writes to the phone with a
 * delay: closing the app right after „Training abschließen“ brought the finished workout back.
 * IndexedDB is written at once. An own small database, so the training data stays untouched and
 * is not read again on every key press.
 */
class ActiveWorkoutDatabase extends Dexie {
  current!: Table<Entry, string>;

  constructor() {
    super('kilo-active-workout');
    this.version(1).stores({ current: 'id' });
  }
}

const drafts = new ActiveWorkoutDatabase();
const LEGACY_KEY = 'kilo_active_workout_v1';

function readLegacy(): ActiveWorkoutState | undefined {
  try {
    const saved = localStorage.getItem(LEGACY_KEY);
    return saved ? (JSON.parse(saved) as ActiveWorkoutState) : undefined;
  } catch {
    return undefined;
  }
}

function removeLegacy(): void {
  try {
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    // Not available: then there is nothing to remove either
  }
}

const asText = (workout: ActiveWorkoutState | null, rest?: RunningRest | null) =>
  JSON.stringify(workout ? { workout, rest: rest ?? undefined } : null);

/**
 * Keeps the running workout of this window and the stored one the same. Three rules:
 * - Not readable is not the same as empty: `load` throws, and nothing is written before it worked.
 * - Only the latest state counts. One that could not be stored is tried again with the next change.
 * - Never over something newer: if another window has written in the meantime, nothing is stored and
 *   `onChange` asks to load again. Ticked sets are safe either way, they are in the training data.
 */
export class DraftKeeper {
  private rev: string | undefined;
  private exists = false;
  /** What is stored, as far as this window knows. Undefined before the first look */
  private text: string | undefined;
  private next: { workout: ActiveWorkoutState | null; rest?: RunningRest | null; text: string } | undefined;
  private round: Promise<void> | undefined;
  private changes = 0;
  private readonly channel =
    typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel('kilo-active-workout');

  /** `onFailed` hears whether the last write worked, `onChange` that another window has written */
  constructor(private readonly onFailed: (failed: boolean) => void, private readonly onChange: () => void) {
    if (this.channel) this.channel.onmessage = () => this.onChange();
  }

  close(): void {
    this.channel?.close();
  }

  /** The workout to go on with; null if there is none or it is over. Throws if the phone cannot tell. */
  async load(): Promise<SavedWorkout | null> {
    const entry = await drafts.current.get('current');
    const saved = entry?.workout ?? readLegacy();
    let workout: ActiveWorkoutState | null = null;
    if (saved) {
      const [session, logs] = await Promise.all([
        db.workoutSessions.get(saved.sessionId),
        db.setLogs.where('sessionId').equals(saved.sessionId).toArray(),
      ]);
      workout = resumeWorkout(saved, session, logs);
      // Not possible now: they stay ticked and are stored with the end of the workout
      if (workout) await db.setLogs.bulkPut(missingLogs(workout, logs, nowIso())).catch(() => undefined);
    }
    this.rev = entry?.rev;
    this.exists = Boolean(entry);
    this.text = asText(entry?.workout ?? null, entry?.rest);
    this.next = undefined;
    return workout ? { workout, rest: entry?.rest } : null;
  }

  /**
   * What another window has made of the workout; undefined if nothing is new. Something changed here
   * while looking? Then it looks again, so no tap is lost.
   */
  async news(): Promise<SavedWorkout | null | undefined> {
    for (;;) {
      await this.flush();
      if (this.next) return undefined; // not stored yet, so what is on the screen is the newest
      const [before, changes] = [this.text, this.changes];
      const saved = await this.load();
      if (changes !== this.changes) continue;
      return asText(saved?.workout ?? null, saved?.rest) === before ? undefined : saved;
    }
  }

  save(workout: ActiveWorkoutState | null, rest?: RunningRest | null): Promise<void> {
    const text = asText(workout, rest);
    if (text === (this.next?.text ?? this.text)) return Promise.resolve();
    this.changes += 1;
    this.next = { workout, rest, text };
    return this.flush();
  }

  /** Tries again what is not stored yet */
  flush(): Promise<void> {
    this.round ??= this.run().finally(() => {
      this.round = undefined;
    });
    return this.round;
  }

  /** Whether another window has written since. Not readable: nothing speaks against going on */
  async isOutdated(): Promise<boolean> {
    await this.flush();
    try {
      return !this.isMine(await drafts.current.get('current'));
    } catch {
      return false;
    }
  }

  private isMine(entry: Entry | undefined): boolean {
    return Boolean(entry) === this.exists && entry?.rev === this.rev;
  }

  private async run(): Promise<void> {
    while (this.next) {
      const now = this.next;
      try {
        if (!(await this.write(now.workout, now.rest))) {
          this.next = undefined;
          this.onChange();
          return;
        }
      } catch {
        this.onFailed(true);
        return;
      }
      this.text = now.text;
      if (this.next === now) this.next = undefined;
      this.onFailed(false);
      this.channel?.postMessage('changed');
    }
  }

  /** False: another window was faster, nothing is written */
  private async write(workout: ActiveWorkoutState | null, rest?: RunningRest | null): Promise<boolean> {
    const rev = createId();
    const written = await drafts.transaction('rw', drafts.current, async () => {
      const there = await drafts.current.get('current');
      if (!this.isMine(there)) return false;
      if (workout) await drafts.current.put({ id: 'current', workout, ...(rest ? { rest } : {}), rev });
      else await drafts.current.delete('current');
      return true;
    });
    if (!written) return false;
    this.exists = Boolean(workout);
    this.rev = workout ? rev : undefined;
    removeLegacy();
    return true;
  }
}
