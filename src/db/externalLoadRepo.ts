import { planExternalWrite, toLocalDateKey } from '../engine/externalLoad';
import type { ExternalIntensity } from '../types/domain';
import { createId, db, nowIso } from './database';

/**
 * Stores the answer for one local date (Sparring / Technik / Ausgefallen, or `null` to remove it).
 * Reads the current entries inside the transaction – not a possibly stale UI snapshot – so a fast
 * double tap can never leave two contradicting entries; older duplicates are cleaned up.
 */
export async function setExternalForDate(
  dateKey: string,
  intensity: ExternalIntensity | null,
  now: Date = new Date()
): Promise<void> {
  await db.transaction('rw', db.workoutSessions, async () => {
    const sessions = await db.workoutSessions.where('type').equals('external_load').toArray();
    const plan = planExternalWrite(sessions, dateKey, intensity);
    const ts = nowIso();
    for (const id of plan.kind === 'none' ? [] : plan.deleteIds) {
      await db.workoutSessions.update(id, { isDeleted: true, updatedAt: ts });
    }
    if (plan.kind === 'update' && intensity) {
      await db.workoutSessions.update(plan.id, { externalIntensity: intensity, updatedAt: ts });
    } else if (plan.kind === 'create' && intensity) {
      // Today: the actual moment; another day: that evening (local), DST-safe.
      const [y, m, d] = dateKey.split('-').map(Number);
      const dateIso =
        dateKey === toLocalDateKey(now)
          ? now.toISOString()
          : new Date(y, (m || 1) - 1, d || 1, 18, 0, 0, 0).toISOString();
      await db.workoutSessions.put({
        id: createId(),
        dateUtc: dateIso,
        type: 'external_load',
        externalIntensity: intensity,
        isDeload: false,
        completedAt: dateIso,
        updatedAt: ts,
        isDeleted: false,
      });
    }
  });
}
