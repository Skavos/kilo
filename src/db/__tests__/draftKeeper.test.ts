import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActiveWorkoutState } from '../../types/domain';
import { DraftKeeper } from '../activeWorkoutRepo';
import { db } from '../database';

const workout = (reps: string, sessionId = 's1'): ActiveWorkoutState => ({
  sessionId,
  planDayId: 'd',
  planDayName: 'Tag',
  gymProfileId: 'g',
  isDeload: false,
  startedAt: '2026-03-02T17:00:00.000Z',
  exercises: [
    {
      planDayExerciseId: 'p', plannedExerciseId: 'e', exerciseId: 'e', orderIndex: 0, targetSets: 1, repMin: 8, repMax: 12,
      targetRir: 2, progressionMode: 'standard_dp', restSec: 90, progressionExplanation: '',
      sets: [{ id: 'a', setIndex: 1, setType: 'work', weightKg: '60', reps, targetWeightKg: 60, targetReps: 8, targetRir: 2, previousLabel: '', completed: false }],
    },
  ],
});
const repsOf = (w: { workout: ActiveWorkoutState } | null | undefined) => w?.workout.exercises[0].sets[0].reps;

const windows: DraftKeeper[] = [];
const open = async () => {
  const heard = { failed: vi.fn(), changed: vi.fn() };
  const keeper = new DraftKeeper(heard.failed, heard.changed);
  windows.push(keeper);
  return { keeper, heard, saved: await keeper.load() };
};

beforeEach(async () => {
  const w = await open();
  await w.keeper.save(null);
  await db.workoutSessions.clear();
  await db.setLogs.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
  windows.splice(0).forEach((w) => w.close());
});

describe('DraftKeeper', () => {
  it('an older window never writes over a newer state, and is told to look', async () => {
    const a = await open();
    await a.keeper.save(workout('8'));
    const b = await open();
    expect(repsOf(b.saved)).toBe('8');
    await a.keeper.save(workout('9'));
    await b.keeper.save(workout('5'));
    expect(b.heard.changed).toHaveBeenCalled();
    expect(repsOf((await open()).saved)).toBe('9');
    // From then on it is up to date and may write again
    await b.keeper.news();
    await b.keeper.save(workout('10'));
    expect(repsOf(await a.keeper.news())).toBe('10');
    expect(await a.keeper.news()).toBeUndefined();
  });

  it('a workout that is over elsewhere does not come back from an old window', async () => {
    const a = await open();
    await a.keeper.save(workout('8'));
    const b = await open();
    await a.keeper.save(null);
    expect(await b.keeper.isOutdated()).toBe(true);
    await b.keeper.save(workout('12'));
    expect((await open()).saved).toBeNull();
    // Nor if clearing it did not work: the training data says that it is over
    await a.keeper.save(workout('8'));
    await db.workoutSessions.put({
      id: 's1', dateUtc: '2026-03-02T17:00:00.000Z', type: 'gym', isDeload: false, completedAt: '2026-03-02T18:00:00.000Z', updatedAt: '', isDeleted: false,
    });
    expect(await a.keeper.news()).toBeNull();
    expect((await open()).saved).toBeNull();
  });

  it('refused: keeps only the latest state and stores it with the next try', async () => {
    const a = await open();
    await a.keeper.save(workout('8'));
    const refusal = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw new DOMException('no space left', 'QuotaExceededError');
    });
    await a.keeper.save(workout('9'));
    await a.keeper.save(workout('10'));
    expect(a.heard.failed).toHaveBeenLastCalledWith(true);
    expect(await a.keeper.news()).toBeUndefined(); // never back to the older one
    refusal.mockRestore();
    await a.keeper.flush();
    expect(a.heard.failed).toHaveBeenLastCalledWith(false);
    expect(repsOf((await open()).saved)).toBe('10');
  });

  it('not readable is an error, never an empty phone', async () => {
    const a = await open();
    await a.keeper.save(workout('8'));
    const refusal = vi.spyOn(IDBObjectStore.prototype, 'get').mockImplementation(() => {
      throw new DOMException('refused', 'UnknownError');
    });
    await expect(open()).rejects.toThrow();
    refusal.mockRestore();
    expect(repsOf((await open()).saved)).toBe('8');
  });

  it('whatever the order of two windows: what is stored is always the last accepted state', async () => {
    let x = 11;
    const pick = (n: number) => (x = (x * 16807) % 2147483647) % n;
    for (let round = 0; round < 40; round++) {
      const pair = [await open(), await open()];
      const both = Array.from({ length: 6 }, (_, i) => {
        const w = pair[pick(2)];
        return pick(4) === 0 ? w.keeper.news() : w.keeper.save(workout(String(round * 10 + i)));
      });
      await Promise.all(both);
      await Promise.all(pair.map((w) => w.keeper.news()));
      const [one, two] = await Promise.all(pair.map((w) => w.keeper.load()));
      expect(repsOf(one)).toBe(repsOf(two));
      expect(repsOf((await open()).saved)).toBe(repsOf(one));
    }
  });
});
