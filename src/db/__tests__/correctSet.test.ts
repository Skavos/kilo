import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { analyzeExerciseTrend } from '../../engine/plateau';
import { standingRecord } from '../../engine/records';
import { buildExerciseProgression } from '../../engine/progression';
import { baseExercise, planFor } from '../../engine/__tests__/arbitraries';
import type { SetLog, WorkoutSession } from '../../types/domain';
import { db } from '../database';
import { correctSet, deleteSet } from '../sessionRepo';

/** Numbers of a finished workout put right. Estimates by hand: kg × (1 + (repetitions + reserve) / 30), without an entry 2. */

const at = '2026-03-02T18:00:00.000Z';
const session: WorkoutSession = {
  id: 's', dateUtc: at, type: 'gym', planDayId: 'd', planDayName: 'A', gymProfileId: 'nord', isDeload: false,
  completedAt: at, updatedAt: at, isDeleted: false, sessionNote: 'müde',
} as WorkoutSession;
const set = (id: string, setIndex: number, weightKg: number, reps: number, o: Partial<SetLog> = {}): SetLog => ({
  id, sessionId: 's', exerciseId: baseExercise.id, plannedExerciseId: 'other', setIndex, setType: 'work', weightKg, reps,
  e1rmEst: weightKg * (1 + (reps + (o.rir ?? 2)) / 30), updatedAt: at, isDeleted: false, ...o,
});
const all = async () => (await db.setLogs.toArray()).map(({ updatedAt: _, ...l }) => l);
const latest = async () => analyzeExerciseTrend(baseExercise.id, await db.setLogs.toArray(), new Map([['s', session]])).points.at(-1)!;

beforeEach(async () => {
  await db.setLogs.clear();
  await db.workoutSessions.clear();
  await db.workoutSessions.put(session);
  await db.setLogs.bulkPut([
    set('w', 1, 50, 8, { setType: 'warmup', e1rmEst: 0 }),
    set('a', 1, 100, 10, { sessionNote: 'Griff eng' }),
    set('b', 2, 100, 9, { rir: 1 }),
  ]);
});

describe('one set put right', () => {
  it('changes the numbers and what is worked out from them, nothing else', async () => {
    const [wasA, others, wasSession] = [await db.setLogs.get('a'), (await all()).filter((l) => l.id !== 'a'), await db.workoutSessions.get('s')];
    await correctSet('a', { weightKg: 90, reps: 10 });
    const now = await db.setLogs.get('a');
    expect(now).toEqual({ ...wasA, weightKg: 90, e1rmEst: expect.closeTo(126, 1), updatedAt: expect.any(String) });
    expect(now).not.toHaveProperty('rir', expect.anything());
    expect((await all()).filter((l) => l.id !== 'a')).toEqual(others);
    expect(await db.workoutSessions.get('s')).toEqual(wasSession);
  });

  it('the reserve: entered, changed, taken away', async () => {
    await correctSet('a', { weightKg: 100, reps: 10, rir: 0 });
    expect(await db.setLogs.get('a')).toMatchObject({ rir: 0, e1rmEst: expect.closeTo(133.3, 1) });
    await correctSet('b', { weightKg: 100, reps: 9 });
    expect((await db.setLogs.get('b'))!.rir).toBeUndefined();
    expect((await db.setLogs.get('b'))!.e1rmEst).toBeCloseTo(136.7, 1);
  });

  it('a warm-up never gets an estimate', async () => {
    await correctSet('w', { weightKg: 60, reps: 8 });
    expect(await db.setLogs.get('w')).toMatchObject({ weightKg: 60, e1rmEst: 0 });
  });

  it('undo brings back exactly what was there', async () => {
    const before = await all();
    const undo = await correctSet('b', { weightKg: 45, reps: 3 });
    await undo();
    expect(await all()).toEqual(before);
  });

  it('a slip that was a record is none any more', async () => {
    const before = ['r1', 'r2', 'r3'].map((id, i): WorkoutSession => ({ ...session, id, dateUtc: `2026-02-0${i + 2}T18:00:00.000Z` }));
    await db.setLogs.bulkPut(before.map((s, i) => set(`${s.id}-1`, 1, 95 + i, 8, { sessionId: s.id })));
    await db.setLogs.update('a', { weightKg: 1000, e1rmEst: 1400 });
    const record = async () =>
      standingRecord({
        exercise: baseExercise, setLogs: await db.setLogs.toArray(), sessionsById: new Map([...before, session].map((s) => [s.id, s])), gymProfileId: 'nord',
      })?.set.weightKg;
    expect(await record()).toBe(1000);
    await correctSet('a', { weightKg: 90, reps: 10 });
    expect(await record()).toBe(100); // set b
  });

  it('curve and next suggestion go by the new numbers', async () => {
    // 1000 kg typed for 100
    await db.setLogs.update('a', { weightKg: 1000, e1rmEst: 1400 });
    expect((await latest()).bestWeightKg).toBe(1000);
    await correctSet('a', { weightKg: 100, reps: 10 });
    expect((await latest()).bestWeightKg).toBe(100);
    const { sets } = buildExerciseProgression({
      exercise: baseExercise, planExercise: planFor({ repMin: 8, repMax: 12, targetSets: 2 }), isDeload: false,
      lastSessionWorkLogs: (await db.setLogs.toArray()).filter((l) => l.setType === 'work'),
    });
    expect([sets[0].weightKg, sets[0].reps]).toEqual([100, 11]);
  });

  it('a set that is gone, or a phone that refuses: nothing half done', async () => {
    await deleteSet('s', 'b');
    await expect(correctSet('b', { weightKg: 1, reps: 1 })).rejects.toThrow();
    const before = await all();
    const spy = vi.spyOn(db.setLogs, 'update').mockRejectedValueOnce(new Error('full'));
    await expect(correctSet('a', { weightKg: 1, reps: 1 })).rejects.toThrow('full');
    spy.mockRestore();
    expect(await all()).toEqual(before);
  });
});
