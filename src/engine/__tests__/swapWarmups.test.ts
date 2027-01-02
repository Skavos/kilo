import { describe, expect, it } from 'vitest';
import { SEED_EXERCISES } from '../../db/seed';
import type { Exercise } from '../../types/domain';
import { isAssisted } from '../progression';
import { warmupCount, warmupsAfterSwap, warmupsForToday } from '../startWeight';
import { findSwapCandidates } from '../swap';

/** Another exercise for today: it warms up for its own weight, never with the kilos of the one before. By hand. */

const all: Exercise[] = SEED_EXERCISES.map((e) => ({ ...e, isCustom: false, isExcluded: false, updatedAt: '', isDeleted: false }));
const ex = (id: string) => all.find((e) => e.id === id)!;
/** Something big for a muscle none of the others uses */
const elsewhere: Exercise = { ...ex('ex-leg-press'), id: 'x', primaryMuscle: 'Anderes', secondaryMuscles: [] };

type Warm = [kg: number, reps: number][];
/** What stands there after the swap: `workKg` is what the new exercise is done with today */
const swap = (from: string, fromKg: number, old: Warm, to: string, workKg: number, isFirst = false): Warm => {
  const { warmups, plannedForKg } = warmupsAfterSwap({
    from: ex(from), old: { warmups: old.map(([weightKg, reps]) => ({ weightKg, reps })), plannedForKg: fromKg }, to: ex(to),
    count: warmupCount(ex(to), isFirst ? [] : [elsewhere]),
  });
  return warmupsForToday({ warmups, plannedForKg, todayKg: workKg, exercise: ex(to) }).map((w) => [w.weightKg, w.reps]);
};

describe('warm-ups after a swap', () => {
  it('own body or help instead of weight: no kilos of the lat pulldown', () => {
    expect(swap('ex-lat-pulldown', 52.5, [[40, 4]], 'ex-pullup', 0)).toEqual([]);
    expect(swap('ex-lat-pulldown', 52.5, [[27.5, 8], [40, 4]], 'ex-wide-pullup', 0, true)).toEqual([]);
    expect(swap('ex-lat-pulldown', 52.5, [[40, 4]], 'ex-assisted-pullup', 35)).toEqual([]);
    // With 10 kg on the belt as well: three quarters of ten kilos would be no warm-up for the whole body
    expect(swap('ex-lat-pulldown', 52.5, [[40, 4]], 'ex-pullup', 10)).toEqual([]);
  });

  it('from there to a machine: as in a new plan', () => {
    expect(swap('ex-pullup', 0, [], 'ex-lat-pulldown', 60)).toEqual([[45, 4]]);
    expect(swap('ex-pullup', 0, [], 'ex-lat-pulldown', 60, true)).toEqual([[30, 8], [45, 4]]);
    // 20 kg on the belt or 35 kg of help are no working weight for this machine
    expect(swap('ex-pullup', 20, [[0, 5]], 'ex-lat-pulldown', 60)).toEqual([[45, 4]]);
    expect(swap('ex-assisted-pullup', 35, [[45, 6]], 'ex-lat-pulldown', 60)).toEqual([[45, 4]]);
  });

  it('machine, barbell, dumbbells: the same share of another weight, on steps that exist', () => {
    expect(swap('ex-lat-pulldown', 60, [[30, 8], [45, 4]], 'ex-high-row-machine', 80)).toEqual([[40, 8], [60, 4]]);
    expect(swap('ex-barbell-bench-press', 80, [[40, 8], [60, 4]], 'ex-db-incline-press', 24)).toEqual([[12, 8], [18, 4]]);
    // Whoever does without them on purpose gets none
    expect(swap('ex-barbell-bench-press', 80, [], 'ex-chest-press-machine', 60)).toEqual([]);
  });

  it('a small exercise has none, and a compound instead of it warms up', () => {
    expect(swap('ex-leg-press', 100, [[50, 8], [75, 4]], 'ex-leg-extension', 40)).toEqual([]);
    expect(swap('ex-leg-extension', 40, [], 'ex-leg-press', 120)).toEqual([[90, 4]]);
  });

  it('swapped again and again: nothing of an earlier one comes back', () => {
    let old: Warm = [[27.5, 8], [40, 4]];
    old = swap('ex-lat-pulldown', 52.5, old, 'ex-pullup', 0, true);
    old = swap('ex-pullup', 0, old, 'ex-assisted-pullup', 35, true);
    expect(old).toEqual([]);
    expect(swap('ex-assisted-pullup', 35, old, 'ex-high-row-machine', 80, true)).toEqual([[40, 8], [60, 4]]);
  });

  it('every exercise Kilo brings along for every one it can stand in for', () => {
    for (const from of all) {
      for (const { exercise: to } of findSwapCandidates({ currentExercise: from, allExercises: all, historicalExerciseIds: new Set() })) {
        const list = swap(from.id, 60, [[30, 8], [45, 4]], to.id, 20);
        if (to.isBodyweight || isAssisted(to)) expect(list, `${from.name}, ${to.name}`).toEqual([]);
        for (const [kg] of list) expect(kg, `${from.name}, ${to.name}`).toBeLessThan(20);
      }
    }
  });
});

describe('what is offered instead', () => {
  const instead = (id: string, trained: string[] = []) =>
    findSwapCandidates({ currentExercise: ex(id), allExercises: all, historicalExerciseIds: new Set(trained) });

  it('lat pulldown: machines first, then the plain pull-up, no skill and no mere warm-up', () => {
    const ids = instead('ex-lat-pulldown').map((c) => c.exercise.id);
    expect(ids).toEqual(['ex-assisted-pullup', 'ex-neutral-lat-pulldown', 'ex-high-row-machine', 'ex-pullup', 'ex-wide-pullup']);
    // Whoever does one-arm pull-ups keeps them
    expect(instead('ex-lat-pulldown', ['ex-one-arm-pullup']).map((c) => c.exercise.id)).toContain('ex-one-arm-pullup');
  });

  it('says only what is known about it', () => {
    for (const e of all) for (const c of instead(e.id)) expect(c.reasonTag).toBeUndefined();
  });
});
