import { describe, expect, it } from 'vitest';
import type { Exercise, GymExerciseOverride, GymProfile, PlanDayExercise, SetLog } from '../../types/domain';
import { SEED_EXERCISES } from '../../db/seed';
import { readDeviceWeights } from '../entry';
import { buildExerciseProgression, resolveDeviceWeightSpec, snapToDeviceWeight, stepWeightKg } from '../progression';
import { warmupsForToday } from '../startWeight';

/** Steps and limits that do not fit together, or only just. The expected weights are worked out by hand. */

const exercise = (id: string, o: Partial<Exercise> = {}): Exercise => ({
  ...SEED_EXERCISES.find((e) => e.id === id)!, isCustom: false, isExcluded: false, updatedAt: '', isDeleted: false, ...o,
});
const press = exercise('ex-leg-press', { name: 'Brustpresse', weightStepsKg: undefined, maxWeightKg: undefined, minIncrementKg: 5 });
const gym = (id: string, o: Partial<GymExerciseOverride>, more: Partial<GymProfile> = {}): GymProfile => ({
  id: 'g', name: 'g', exerciseOverrides: { [id]: { available: true, ...o } }, updatedAt: '', isDeleted: false, ...more,
});
const plan: PlanDayExercise = {
  id: 'p', exerciseId: press.id, warmupSets: [{ weightKg: 10, reps: 8 }], targetSets: 3, repMin: 8, repMax: 12, targetRir: 2,
  progressionMode: 'standard_dp', orderIndex: 0, initialWeightKg: 25,
};
const logs = (kg: number, reps: number): SetLog[] =>
  [1, 2, 3].map((setIndex) => ({
    id: `l${setIndex}`, sessionId: 's', exerciseId: press.id, plannedExerciseId: press.id, setIndex, setType: 'work', weightKg: kg, reps,
    rir: 2, e1rmEst: 0, updatedAt: '', isDeleted: false,
  }));
const next = (g: GymProfile, last: SetLog[]) =>
  buildExerciseProgression({ exercise: press, planExercise: plan, lastSessionWorkLogs: last, gymProfile: g, isDeload: false }).sets.map((s) => s.weightKg);

describe('a limit between the steps', () => {
  const g = gym(press.id, { weightStepsKg: [20, 30, 40], maxWeightKg: 35 });
  it('ends at the last step below it, however well it went', () => {
    expect(next(g, logs(30, 12))).toEqual([30, 30, 30]);
    expect(next(g, logs(20, 12))).toEqual([20, 20, 20]); // half as much again: more repetitions first
    const spec = resolveDeviceWeightSpec(press, g);
    expect([snapToDeviceWeight(34, spec), stepWeightKg(30, 1, spec), stepWeightKg(20, 1, spec)]).toEqual([30, 30, 30]);
  });
  it('and so do the warm-ups', () => {
    const w = warmupsForToday({ warmups: [{ weightKg: 90, reps: 5 }], plannedForKg: 100, todayKg: 30, exercise: press, gymProfile: g });
    for (const s of w) expect(s.weightKg).toBeLessThanOrEqual(30);
  });
});

describe('steps and limit that exclude each other', () => {
  it('saved earlier for the same machine: neither counts, what was lifted stays', () => {
    const g = gym(press.id, { weightStepsKg: [20, 30, 40], maxWeightKg: 15 });
    expect(next(g, logs(25, 9))).toEqual([25, 25, 25]);
  });
  it('one of them entered here, the other only usual: the one entered here counts', () => {
    const small = exercise(press.id, { ...press, maxWeightKg: 100 });
    expect(resolveDeviceWeightSpec(small, gym(press.id, { weightStepsKg: [120, 140] }))).toMatchObject({ weightStepsKg: [120, 140], maxWeightKg: undefined });
    const heavy = exercise(press.id, { ...press, weightStepsKg: [20, 30] });
    expect(resolveDeviceWeightSpec(heavy, gym(press.id, { maxWeightKg: 15 }))).toMatchObject({ weightStepsKg: undefined, maxWeightKg: 15 });
  });
  it('a limit below the empty bar cannot be meant', () => {
    const bar = exercise(press.id, { ...press, name: 'Bankdrücken (Langhantel)' });
    expect(resolveDeviceWeightSpec(bar, gym(press.id, { maxWeightKg: 15 })).maxWeightKg).toBeUndefined();
    expect(resolveDeviceWeightSpec(bar, gym(press.id, { maxWeightKg: 15 }, { barWeightKg: 10 })).maxWeightKg).toBe(15);
  });
});

describe('entering them', () => {
  it('is asked about right away, and nothing is stored', () => {
    expect(readDeviceWeights({ weightStepsKg: '20 30 40', maxWeightKg: '15' }).unclear.maxWeightKg).toBe('Schon die leichteste Stufe ist 20 kg.');
    expect(readDeviceWeights({ maxWeightKg: '15' }, 20).unclear.maxWeightKg).toBe('Schon die leere Stange wiegt 20 kg.');
    for (const maxWeightKg of ['20', '35', '']) expect(readDeviceWeights({ weightStepsKg: '20 30 40', maxWeightKg }, 20).unclear).toEqual({});
  });
  it('added weight for a bodyweight exercise keeps its limit', () => {
    const dip = exercise('ex-leg-press', { name: 'Dips', isBodyweight: true, minIncrementKg: 0, weightStepsKg: undefined, maxWeightKg: undefined });
    const spec = resolveDeviceWeightSpec(dip, gym(dip.id, { maxWeightKg: 5 }));
    expect([stepWeightKg(0, 1, spec), stepWeightKg(2.5, 1, spec), stepWeightKg(5, 1, spec), snapToDeviceWeight(9, spec)]).toEqual([2.5, 5, 5, 5]);
  });
});
