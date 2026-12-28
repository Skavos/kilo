import { describe, expect, it } from 'vitest';
import type { Exercise, PlanDayExercise, ProgressionMode } from '../../types/domain';
import { buildExerciseProgression } from '../progression';

/**
 * Decision tables: every combination of repetitions done and reserve entered, with the expected next
 * set written down by hand. The rows are the boundaries of the rules (one below, exactly at and one
 * above each), because that is where mistakes sit.
 *
 * The case: 60 kg, steps of 5 kg, 8 to 12 repetitions, 2 in reserve planned, one set.
 */

const RESERVES = [undefined, 0, 1, 2, 3];

const BELOW = `
   3 | 55x8  | 50x8  | 50x8  | 55x8  | 55x8
   4 | 55x8  | 50x8  | 55x8  | 55x8  | 55x8
   5 | 55x8  | 55x8  | 55x8  | 55x8  | 55x8
   7 | 55x8  | 55x8  | 55x8  | 55x8  | 60x8`;

const TABLES: Record<ProgressionMode, string> = {
  // reps | nothing entered | 0 | 1 | 2 | 3 or more in reserve
  standard_dp: `${BELOW}
   8 | 60x9  | 60x8  | 60x8  | 60x9  | 60x9
   9 | 60x10 | 60x9  | 60x9  | 60x10 | 60x10
  11 | 60x12 | 60x11 | 60x11 | 60x12 | 60x12
  12 | 65x8  | 60x12 | 60x12 | 65x8  | 65x8
  13 | 65x8  | 60x12 | 60x12 | 65x8  | 65x8
  15 | 65x8  | 60x12 | 60x12 | 65x8  | 65x8`,
  dynamic_dp: `${BELOW}
   8 | 60x9  | 60x8  | 60x8  | 60x9  | 60x9
   9 | 60x10 | 60x9  | 60x9  | 60x10 | 60x10
  11 | 60x12 | 60x11 | 60x11 | 60x12 | 60x12
  12 | 65x8  | 60x12 | 60x12 | 65x8  | 65x8
  13 | 65x8  | 60x13 | 60x13 | 65x8  | 65x8
  15 | 65x8  | 60x15 | 60x15 | 65x8  | 65x8`,
  // Two below the planned reserve is one step less, as long as the repetitions were in the range
  rir_auto: `${BELOW}
   8 | 60x9  | 55x8  | 60x8  | 60x9  | 60x9
   9 | 60x10 | 55x9  | 60x9  | 60x10 | 60x10
  11 | 60x12 | 55x11 | 60x11 | 60x12 | 60x12
  12 | 65x8  | 55x12 | 60x12 | 65x8  | 65x8
  13 | 65x8  | 60x12 | 60x13 | 65x8  | 65x8
  15 | 65x8  | 60x15 | 60x15 | 65x8  | 65x8`,
};

const exercise = {
  id: 'e', name: 'Brustpresse', movementPattern: 'horizontal_push', isCompound: true, isBodyweight: false,
  primaryMuscle: 'Brust', secondaryMuscles: [], minIncrementKg: 5, sfrTier: 'high', gripDemand: 'low',
  isCustom: false, isExcluded: false, updatedAt: '', isDeleted: false,
} as unknown as Exercise;

function next(reps: number, rir: number | undefined, o: Partial<PlanDayExercise>, device: Partial<Exercise> = {}, kg = 60) {
  return buildExerciseProgression({
    exercise: { ...exercise, ...device },
    planExercise: {
      id: 'p', exerciseId: 'e', warmupSets: [], targetSets: 1, repMin: 8, repMax: 12, targetRir: 2,
      progressionMode: 'dynamic_dp', orderIndex: 0, ...o,
    },
    lastSessionWorkLogs: [{
      id: 'l', sessionId: 's', exerciseId: 'e', plannedExerciseId: 'e', setIndex: 1, setType: 'work', weightKg: kg,
      reps, rir, e1rmEst: 0, updatedAt: '', isDeleted: false,
    }],
    isDeload: false,
  });
}
const short = (p: ReturnType<typeof next>) => `${p.sets[0].weightKg}x${p.sets[0].reps}`;

describe('next set after this one', () => {
  for (const [mode, table] of Object.entries(TABLES)) {
    for (const row of table.trim().split('\n')) {
      const [reps, ...cells] = row.split('|').map((c) => c.trim());
      it(`${mode}: ${reps} repetitions`, () => {
        expect(RESERVES.map((rir) => short(next(Number(reps), rir, { progressionMode: mode as ProgressionMode })))).toEqual(cells);
      });
    }
  }
});

describe('the step to the next weight', () => {
  // step, weight, repetitions done | expected: over 12 % more is bridged with up to 3 extra repetitions
  it.each([
    [5, 42.5, 12, '47.5x8'], // 11,8 %
    [5, 41, 12, '41x13'], // 12,2 %
    [5, 41, 13, '41x14'],
    [5, 41, 14, '41x15'],
    [5, 41, 15, '46x8'],
    [7.5, 30, 12, '30x13'],
    [2.5, 60, 12, '62.5x8'],
    [1.25, 60, 12, '61.25x8'],
  ])('steps of %s kg, %s kg x %s', (minIncrementKg, kg, reps, expected) => {
    for (const progressionMode of ['standard_dp', 'dynamic_dp', 'rir_auto'] as const) {
      expect(short(next(reps, undefined, { progressionMode }, { minIncrementKg }, kg))).toBe(expected);
    }
  });

  it.each([
    [70, 65, 12, '70x8'], // the last step up to the limit
    [70, 70, 12, '70x13'], // there it goes on with repetitions
    [70, 70, 13, '70x14'],
    [68, 65, 12, '68x8'], // a limit between two steps
    [70, 70, 9, '70x10'],
    [68, 68, 7, '65x8'], // down from there: the step below the limit
    [70, 70, 7, '65x8'],
    [60, 65, 9, '65x10'], // lifted more than the limit says: then the limit is wrong
  ])('limit %s kg, %s kg x %s', (maxWeightKg, kg, reps, expected) => {
    for (const progressionMode of ['standard_dp', 'dynamic_dp', 'rir_auto'] as const) {
      expect(short(next(reps, undefined, { progressionMode }, { maxWeightKg }, kg))).toBe(expected);
    }
  });

  it.each([
    [40, 12, '40x13'], // 47 kg would be 17,5 % more
    [40, 15, '47x8'],
    [54, 12, '60x8'], // past the last known plate: the usual step
    [54, 7, '47x8'],
    [40, 7, '40x8'], // nothing lighter on this stack
  ])('stack of 40, 47 and 54 kg, %s kg x %s', (kg, reps, expected) => {
    expect(short(next(reps, undefined, {}, { weightStepsKg: [40, 47, 54], minIncrementKg: 6 }, kg))).toBe(expected);
  });
});
