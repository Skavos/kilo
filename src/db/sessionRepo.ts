import { calculateRirAdjustedE1rm } from '../engine/plateau';
import type { SetLog } from '../types/domain';
import { db, nowIso } from './database';

/** A workout with all its sets, or one entry of the other sport. Only marked, so that it can come back: returns the way */
export async function deleteSession(sessionId: string): Promise<() => Promise<void>> {
  const logs = await db.setLogs.where('sessionId').equals(sessionId).toArray();
  const logIds = logs.filter((l) => !l.isDeleted).map((l) => l.id);
  const mark = (isDeleted: boolean) =>
    db.transaction('rw', [db.workoutSessions, db.setLogs], async () => {
      const updatedAt = nowIso();
      await db.workoutSessions.update(sessionId, { isDeleted, updatedAt });
      for (const id of logIds) await db.setLogs.update(id, { isDeleted, updatedAt });
    });
  await mark(true);
  return () => mark(false);
}

/**
 * One set of a finished workout. The sets after it move up, as they do during a workout: otherwise it would look like
 * one that was left out. A workout without any set would still count as done, so it goes with its last one.
 */
export async function deleteSet(sessionId: string, logId: string): Promise<{ withSession: boolean; undo: () => Promise<void> }> {
  const updatedAt = nowIso();
  return db.transaction('rw', [db.workoutSessions, db.setLogs], async () => {
    const logs = (await db.setLogs.where('sessionId').equals(sessionId).toArray()).filter((l) => !l.isDeleted);
    const gone = logs.find((l) => l.id === logId);
    if (!gone) return { withSession: false, undo: async () => undefined };
    const after = logs.filter((l) => l.exerciseId === gone.exerciseId && l.setType === gone.setType && l.setIndex > gone.setIndex);
    const withSession = logs.length === 1;
    await db.setLogs.update(logId, { isDeleted: true, updatedAt });
    for (const l of after) await db.setLogs.update(l.id, { setIndex: l.setIndex - 1, updatedAt });
    if (withSession) await db.workoutSessions.update(sessionId, { isDeleted: true, updatedAt });
    const undo = () =>
      db.transaction('rw', [db.workoutSessions, db.setLogs], async () => {
        const back = nowIso();
        await db.setLogs.update(logId, { isDeleted: false, updatedAt: back });
        for (const l of after) await db.setLogs.update(l.id, { setIndex: l.setIndex, updatedAt: back });
        if (withSession) await db.workoutSessions.update(sessionId, { isDeleted: false, updatedAt: back });
      });
    return { withSession, undo };
  });
}

/**
 * Other numbers for one set of a finished workout. When it was, what was noted and everything else stays. The stored
 * estimate belongs to the numbers, so it is worked out again, and with it records, curve and the next suggestion.
 * No reserve stays no reserve. Returns the way back.
 */
export async function correctSet(logId: string, now: Pick<SetLog, 'weightKg' | 'reps' | 'rir'>): Promise<() => Promise<void>> {
  return db.transaction('rw', db.setLogs, async () => {
    const before = await db.setLogs.get(logId);
    if (!before || before.isDeleted) throw new Error('This set is gone');
    const { weightKg, reps, rir } = now;
    // „undefined“ takes the field away: that is a set without an entry
    const put = (values: Pick<SetLog, 'weightKg' | 'reps' | 'rir' | 'e1rmEst'>) =>
      db.setLogs.update(logId, { ...values, updatedAt: nowIso() });
    await put({ weightKg, reps, rir, e1rmEst: before.setType === 'work' ? calculateRirAdjustedE1rm(weightKg, reps, rir) : 0 });
    return async () => void (await put({ weightKg: before.weightKg, reps: before.reps, rir: before.rir, e1rmEst: before.e1rmEst }));
  });
}
