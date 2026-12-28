import * as fc from 'fast-check';
import type { Exercise, GymProfile, PlanDayExercise, ProgressionMode, SetLog } from '../../types/domain';

/**
 * Building blocks for tests that invent their own cases. fast-check shrinks a failing one to the
 * simplest. `fc.assert` returns a promise: always `await` or `return` it, or the test looks green.
 * Normally always the same cases, so a push never fails by chance. New ones every time and
 * many more of them: `npm run test:deep`.
 */
const { CASES, SEED } = process.env;
fc.configureGlobal({
  numRuns: Number(CASES ?? 1500),
  seed: SEED === 'new' ? Date.now() % 2147483647 : Number(SEED ?? 20260105),
});

export const MODES: ProgressionMode[] = ['standard_dp', 'dynamic_dp', 'rir_auto'];

export const baseExercise: Exercise = {
  id: 'e', name: 'Brustpresse', movementPattern: 'horizontal_push', isCompound: true, isBodyweight: false,
  primaryMuscle: 'Brust', secondaryMuscles: [], defaultRestSec: 120, minIncrementKg: 5, sfrTier: 'high',
  gripDemand: 'low', isCustom: false, isExcluded: false, updatedAt: '', isDeleted: false,
} as Exercise;

export function planFor(o: Partial<PlanDayExercise> = {}): PlanDayExercise {
  return {
    id: 'p', exerciseId: 'e', warmupSets: [], targetSets: 3, repMin: 8, repMax: 12, targetRir: 1,
    progressionMode: 'dynamic_dp', orderIndex: 0, ...o,
  };
}

export function log(setIndex: number, weightKg: number, reps: number, rir?: number, sessionId = 's'): SetLog {
  return {
    id: `${sessionId}-${setIndex}`, sessionId, exerciseId: 'e', plannedExerciseId: 'e', setIndex, setType: 'work',
    weightKg, reps, rir, e1rmEst: 0, updatedAt: '', isDeleted: false,
  };
}

/** A machine: even steps or a stack with uneven plates, with or without a limit */
export const machine: fc.Arbitrary<Partial<Exercise>> = fc.oneof(
  fc.record({
    minIncrementKg: fc.constantFrom(1, 1.25, 2, 2.5, 5, 7.5, 10),
    maxWeightKg: fc.option(fc.integer({ min: 20, max: 200 }), { nil: undefined }),
  }),
  fc.record({
    minIncrementKg: fc.constantFrom(2.5, 5, 7),
    weightStepsKg: fc
      .uniqueArray(fc.integer({ min: 2, max: 60 }), { minLength: 3, maxLength: 15 })
      .map((xs) => xs.sort((a, b) => a - b).map((x) => x * 2.5)),
  })
);

export const plan: fc.Arbitrary<PlanDayExercise> = fc
  .record({
    progressionMode: fc.constantFrom(...MODES),
    targetSets: fc.integer({ min: 1, max: 5 }),
    repMin: fc.integer({ min: 3, max: 15 }),
    span: fc.integer({ min: 0, max: 7 }),
    targetRir: fc.integer({ min: 0, max: 3 }),
    initialWeightKg: fc.integer({ min: 1, max: 40 }).map((n) => n * 2.5),
  })
  .map(({ span, ...p }) => planFor({ ...p, repMax: p.repMin + span }));

export const reserve = fc.option(fc.integer({ min: 0, max: 3 }), { nil: undefined });

/** Sets of one workout, mostly with one weight, now and then corrected in between */
export const lastSets = (repsMax = 22): fc.Arbitrary<SetLog[]> =>
  fc
    .record({
      kg: fc.integer({ min: 4, max: 60 }).map((n) => n * 2.5),
      sets: fc.array(
        fc.record({
          other: fc.option(fc.constantFrom(-5, -2.5, 2.5, 5), { nil: 0, freq: 4 }),
          reps: fc.integer({ min: 1, max: repsMax }),
          rir: reserve,
        }),
        { minLength: 1, maxLength: 5 }
      ),
    })
    .map(({ kg, sets }) => sets.map((s, i) => log(i + 1, kg + s.other, s.reps, s.rir)));

export const gymWith = (o: Partial<GymProfile> = {}): GymProfile => ({
  id: 'g', name: 'g', exerciseOverrides: {}, updatedAt: '', isDeleted: false, ...o,
});
