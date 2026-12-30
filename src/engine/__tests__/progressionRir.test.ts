import { describe, expect, it } from 'vitest';
import { analyzeExerciseTrend } from '../plateau';
import { PIVOT_MAX_EXTRA_REPS, buildExerciseProgression, repIncrement } from '../progression';
import type { Exercise, PlanDayExercise, SetLog, WorkoutSession } from '../../types/domain';

const exercise: Exercise = {
  id: 'ex',
  name: 'Brustpresse',
  movementPattern: 'horizontal_push',
  isCompound: true,
  isBodyweight: false,
  primaryMuscle: 'Brust',
  secondaryMuscles: [],
  sfrTier: 'high',
  gripDemand: 'low',
  defaultRestSec: 120,
  minIncrementKg: 2.5,
  isCustom: false,
  isExcluded: false,
  updatedAt: '2026-01-01T00:00:00Z',
  isDeleted: false,
};

const plan = (o: Partial<PlanDayExercise> = {}): PlanDayExercise => ({
  id: 'pde',
  exerciseId: 'ex',
  warmupSets: [],
  targetSets: 3,
  repMin: 8,
  repMax: 12,
  targetRir: 1,
  progressionMode: 'dynamic_dp',
  orderIndex: 0,
  ...o,
});

const logs = (rows: [number, number, number?][], sessionId = 's1'): SetLog[] =>
  rows.map(([weightKg, reps, rir], i) => ({
    id: `${sessionId}-${i}`,
    sessionId,
    exerciseId: 'ex',
    plannedExerciseId: 'ex',
    setIndex: i + 1,
    setType: 'work',
    weightKg,
    reps,
    rir,
    e1rmEst: 0,
    updatedAt: '2026-01-01T00:00:00Z',
    isDeleted: false,
  }));

const run = (p: PlanDayExercise, last: SetLog[], ex: Exercise = exercise) =>
  buildExerciseProgression({ exercise: ex, planExercise: p, lastSessionWorkLogs: last, isDeload: false });

describe('RIR is optional and only refines', () => {
  it('repIncrement: none → +1, easy → +2, at target → +1, harder → hold', () => {
    expect(repIncrement(undefined, 1)).toBe(1);
    expect(repIncrement(3, 1)).toBe(2);
    expect(repIncrement(1, 1)).toBe(1);
    expect(repIncrement(0, 1)).toBe(0);
  });

  it('a set with "3+" RIR earns +2 reps, sets without RIR the usual +1', () => {
    for (const mode of ['standard_dp', 'dynamic_dp'] as const) {
      const res = run(plan({ progressionMode: mode }), logs([[60, 9, 3], [60, 9], [60, 9, 0]]));
      expect(res.sets.map((s) => s.reps)).toEqual([11, 10, 9]);
      expect(res.sets.every((s) => s.weightKg === 60)).toBe(true);
    }
  });

  it('+2 never jumps past the top of the range', () => {
    const res = run(plan(), logs([[60, 11, 3], [60, 11, 3], [60, 11, 3]]));
    expect(res.sets.map((s) => s.reps)).toEqual([12, 12, 12]);
  });
});

describe('"Nach RIR anpassen" no longer stalls', () => {
  it('without any RIR it progresses like set-wise double progression', () => {
    const res = run(plan({ progressionMode: 'rir_auto' }), logs([[60, 10], [60, 12], [60, 9]]));
    expect(res.sets.map((s) => [s.weightKg, s.reps])).toEqual([
      [60, 11],
      [62.5, 8],
      [60, 10],
    ]);
  });

  it('at target RIR it still adds reps instead of holding forever', () => {
    const res = run(plan({ progressionMode: 'rir_auto' }), logs([[60, 10, 1], [60, 10, 1], [60, 10, 1]]));
    expect(res.sets.map((s) => s.reps)).toEqual([11, 11, 11]);
  });

  it('a logged RIR above target raises the weight (3 % per step, snapped)', () => {
    const res = run(plan({ progressionMode: 'rir_auto', targetRir: 1 }), logs([[100, 10, 3], [100, 10, 3], [100, 10, 3]]));
    expect(res.sets.every((s) => s.weightKg === 105 && s.reps === 10)).toBe(true);
  });

  it('a coarse stack turns "easier than planned" into reps, then into the next step', () => {
    const coarse = { ...exercise, minIncrementKg: 5 };
    const p = plan({ progressionMode: 'rir_auto', targetRir: 2 });
    // 40 kg × 1.03 = 41.2 → snaps back to 40 → reps instead
    expect(run(p, logs([[40, 10, 3]]), coarse).sets[0]).toMatchObject({ weightKg: 40, reps: 11 });
    // at the top of the range → next device step (45 kg = +12.5 % → bridged with reps first)
    expect(run(p, logs([[40, 12, 3]]), coarse).sets[0]).toMatchObject({ weightKg: 40, reps: 13 });
  });

  it('a logged RIR two below target lowers by at least one device step', () => {
    const res = run(plan({ progressionMode: 'rir_auto', targetRir: 2 }), logs([[30, 10, 0]]));
    expect(res.sets[0].weightKg).toBe(27.5);
  });
});

describe('big device steps are bridged, but not forever', () => {
  it(`takes the >12 % step once the reps are ${PIVOT_MAX_EXTRA_REPS} above the range`, () => {
    const db = { ...exercise, minIncrementKg: 2, weightStepsKg: [10, 12, 14] };
    const p = plan({ targetSets: 1, progressionMode: 'standard_dp' });
    expect(run(p, logs([[12, 12]]), db).sets[0]).toMatchObject({ weightKg: 12, reps: 13 });
    expect(run(p, logs([[12, 14]]), db).sets[0]).toMatchObject({ weightKg: 12, reps: 15 });
    expect(run(p, logs([[12, 15]]), db).sets[0]).toMatchObject({ weightKg: 14, reps: 8 });
    const pd = plan({ targetSets: 1, progressionMode: 'dynamic_dp' });
    expect(run(pd, logs([[12, 15]]), db).sets[0]).toMatchObject({ weightKg: 14, reps: 8 });
  });
});

describe('more in reserve is never worth less', () => {
  // 92,5 → 95 is a small step, 105 would be 13,5 % at once
  const next = (rir: number, kg = 92.5) =>
    buildExerciseProgression({
      exercise: { ...exercise, weightStepsKg: [92.5, 95, 105] },
      planExercise: plan({ targetSets: 1, targetRir: 0, progressionMode: 'rir_auto' }),
      lastSessionWorkLogs: [
        { id: 'l', sessionId: 's', exerciseId: 'ex', plannedExerciseId: 'ex', setIndex: 1, setType: 'work', weightKg: kg, reps: 9, rir, e1rmEst: 0, updatedAt: '', isDeleted: false },
      ],
      isDeload: false,
    });

  it('the big step is too much, the small one is not', () => {
    for (const rir of [1, 2, 3]) expect(next(rir).sets[0].weightKg).toBe(95);
    expect(next(1).summaryExplanation).toBe('Satz 1: 95 kg, weil letztes Mal noch eine Wiederholung gegangen wäre.');
    expect(next(3).summaryExplanation).toBe('Satz 1: 95 kg, weil letztes Mal noch 3 Wiederholungen gegangen wären.');
  });

  it('lighter than the lightest known step: no jump, and it comes to an end', () => {
    const [set] = next(3, 40).sets;
    expect(set.weightKg).toBe(40);
    expect(set.reps).toBeGreaterThan(9); // the reserve becomes repetitions instead
  });
});

describe('trend analysis with sporadic RIR', () => {
  const sessions: WorkoutSession[] = ['a', 'b', 'c', 'd', 'e'].map((id, i) => ({
    id,
    dateUtc: `2026-03-0${i + 1}T10:00:00Z`,
    type: 'gym',
    isDeload: false,
    completedAt: `2026-03-0${i + 1}T11:00:00Z`,
    updatedAt: '2026-03-01T00:00:00Z',
    isDeleted: false,
  }));
  const byId = new Map(sessions.map((s) => [s.id, s]));

  const run = (...sets: [kg: number, reps: number, rir?: number][]) =>
    analyzeExerciseTrend('ex', sets.flatMap((set, i) => logs([set], sessions[i].id)), byId);

  it('entering RIR 0 now and then after sessions without RIR is no fake loss', () => {
    const res = run([80, 10], [80, 10], [80, 10], [80, 10, 0], [80, 10, 0]);
    expect(res.points.map((p) => p.avgRir)).toEqual([undefined, undefined, undefined, 0, 0]);
    expect(res.status).not.toBe('falling');
  });

  it('without RIR a clear drop in both of the last workouts is seen', () => {
    expect(run([80, 10], [80, 10], [80, 10], [80, 9], [80, 8]).status).not.toBe('falling'); // 9 instead of 10 is little
    expect(run([80, 10], [80, 10], [80, 10], [80, 8], [80, 8]).status).toBe('falling');
  });
});
