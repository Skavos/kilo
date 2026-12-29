import Dexie, { type Table } from 'dexie';
import { missingLogs, resumeWorkout } from '../engine/workoutDraft';
import type { ActiveWorkoutState } from '../types/domain';
import { db, nowIso } from './database';

/**
 * The running workout. It used to live in localStorage, which Chrome writes to the phone with a
 * delay: closing the app right after „Training abschließen“ brought the finished workout back.
 * IndexedDB is written at once. An own small database, so the training data stays untouched and
 * is not read again on every key press.
 */
class ActiveWorkoutDatabase extends Dexie {
  current!: Table<{ id: 'current'; workout: ActiveWorkoutState }, string>;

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

export async function saveActiveWorkout(workout: ActiveWorkoutState | null): Promise<void> {
  if (workout) await drafts.current.put({ id: 'current', workout });
  else await drafts.current.delete('current');
  removeLegacy();
}

/** The workout to go on with after opening the app; null if there is none or it is over. */
export async function loadActiveWorkout(): Promise<ActiveWorkoutState | null> {
  const saved = (await drafts.current.get('current').catch(() => undefined))?.workout ?? readLegacy();
  if (!saved) return null;
  const [session, logs] = await Promise.all([
    db.workoutSessions.get(saved.sessionId),
    db.setLogs.where('sessionId').equals(saved.sessionId).toArray(),
  ]);
  const workout = resumeWorkout(saved, session, logs);
  // Not possible now: they stay ticked and are stored with the end of the workout
  if (workout) await db.setLogs.bulkPut(missingLogs(workout, logs, nowIso())).catch(() => undefined);
  return workout;
}
