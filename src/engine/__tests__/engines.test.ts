import { describe, expect, it } from 'vitest';
import { SEED_EXERCISES } from '../../db/seed';
import { parseFitNotesCsv } from '../fitnotesImport';
import { buildGuidedPlan } from '../planBuilder';
import { analyzeExerciseTrend, calculateRirAdjustedE1rm } from '../plateau';
import { calculatePlatesPerSide } from '../plates';
import {
  buildExerciseProgression,
  computeLiveNextSetAdjustment,
} from '../progression';
import { findSwapCandidates, optimizeExerciseOrder } from '../swap';
import { computePlanVolumeCheck, computeRollingConsistency } from '../volume';
import type {
  AppSettings,
  Exercise,
  PlanDay,
  PlanDayExercise,
  SetLog,
  WorkoutSession,
} from '../../types/domain';

const makeExercise = (overrides: Partial<Exercise> = {}): Exercise => ({
  id: 'ex-test',
  name: 'Test Übung',
  movementPattern: 'horizontal_push',
  isCompound: true,
  isBodyweight: false,
  primaryMuscle: 'Brust',
  secondaryMuscles: ['Trizeps'],
  sfrTier: 'high',
  gripDemand: 'low',
  defaultRestSec: 120,
  minIncrementKg: 2.5,
  isCustom: false,
  isExcluded: false,
  updatedAt: '2026-01-01T00:00:00Z',
  isDeleted: false,
  ...overrides,
});

const makePlanExercise = (overrides: Partial<PlanDayExercise> = {}): PlanDayExercise => ({
  id: 'pde-1',
  exerciseId: 'ex-test',
  warmupSets: [],
  targetSets: 3,
  repMin: 8,
  repMax: 12,
  targetRir: 2,
  progressionMode: 'standard_dp',
  orderIndex: 0,
  initialWeightKg: 80,
  ...overrides,
});

const makeLog = (overrides: Partial<SetLog> = {}): SetLog => ({
  id: 'log-1',
  sessionId: 'sess-1',
  exerciseId: 'ex-test',
  plannedExerciseId: 'ex-test',
  setIndex: 1,
  setType: 'work',
  weightKg: 80,
  reps: 12,
  rir: 2,
  e1rmEst: 117.3,
  updatedAt: '2026-01-01T00:00:00Z',
  isDeleted: false,
  ...overrides,
});

describe('Progression Engine', () => {
  it('handles empty history gracefully using plan defaults', () => {
    const plan = buildExerciseProgression({
      exercise: makeExercise(),
      planExercise: makePlanExercise({ initialWeightKg: 60, repMin: 8 }),
      lastSessionWorkLogs: [],
      isDeload: false,
    });
    expect(plan.sets).toHaveLength(3);
    expect(plan.sets[0].weightKg).toBe(60);
    expect(plan.sets[0].reps).toBe(8);
    expect(plan.sets[0].previousLabel).toBe('—');
  });

  it('triggers Rep-Pivot (+1 rep) when next weight step exceeds 12% jump (e.g. 8kg -> 10kg = +25%)', () => {
    const dbExercise = makeExercise({ minIncrementKg: 2, isCompound: false });
    const plan = buildExerciseProgression({
      exercise: dbExercise,
      planExercise: makePlanExercise({
        progressionMode: 'standard_dp',
        repMin: 10,
        repMax: 12,
        targetRir: 1,
        targetSets: 2,
      }),
      lastSessionWorkLogs: [
        makeLog({ setIndex: 1, weightKg: 8, reps: 12, rir: 1 }),
        makeLog({ setIndex: 2, weightKg: 8, reps: 12, rir: 1 }),
      ],
      isDeload: false,
    });
    expect(plan.sets[0].weightKg).toBe(8);
    expect(plan.sets[0].reps).toBe(13);
    expect(plan.summaryExplanation).toContain('12 %');
  });

  it('handles Dynamic Double Progression independently per set', () => {
    const ex = makeExercise({ minIncrementKg: 2.5 });
    const plan = buildExerciseProgression({
      exercise: ex,
      planExercise: makePlanExercise({
        progressionMode: 'dynamic_dp',
        repMin: 8,
        repMax: 10,
        targetRir: 2,
        targetSets: 3,
      }),
      lastSessionWorkLogs: [
        makeLog({ setIndex: 1, weightKg: 100, reps: 10, rir: 2 }), // hits max -> +2.5
        makeLog({ setIndex: 2, weightKg: 100, reps: 9, rir: 2 }),  // mid -> +1 rep
        makeLog({ setIndex: 3, weightKg: 100, reps: 7, rir: 1 }),  // below repMin -> -2.5
      ],
      isDeload: false,
    });
    expect(plan.sets[0].weightKg).toBe(102.5);
    expect(plan.sets[0].reps).toBe(8);
    expect(plan.sets[1].weightKg).toBe(100);
    expect(plan.sets[1].reps).toBe(10);
    expect(plan.sets[2].weightKg).toBe(97.5);
    expect(plan.sets[2].reps).toBe(8);
  });

  it('handles pure bodyweight exercises (0 kg) with rep progression', () => {
    const bw = makeExercise({ isBodyweight: true, minIncrementKg: 0 });
    const plan = buildExerciseProgression({
      exercise: bw,
      planExercise: makePlanExercise({ repMin: 4, repMax: 6, targetRir: 1, targetSets: 2 }),
      lastSessionWorkLogs: [
        makeLog({ setIndex: 1, weightKg: 0, reps: 6, rir: 1 }),
        makeLog({ setIndex: 2, weightKg: 0, reps: 5, rir: 1 }),
      ],
      isDeload: false,
    });
    expect(plan.sets[0].weightKg).toBe(0);
    expect(plan.sets[0].reps).toBe(7);
    expect(plan.sets[1].reps).toBe(6);
  });

  it('freezes load increases when last session had a jointFlag', () => {
    const plan = buildExerciseProgression({
      exercise: makeExercise({ minIncrementKg: 5 }),
      planExercise: makePlanExercise({ repMin: 8, repMax: 10, targetSets: 2 }),
      lastSessionWorkLogs: [
        makeLog({ setIndex: 1, weightKg: 100, reps: 10, rir: 2, jointFlag: 'shoulder' }),
        makeLog({ setIndex: 2, weightKg: 100, reps: 10, rir: 2 }),
      ],
      isDeload: false,
    });
    expect(plan.jointFrozen).toBe(true);
    expect(plan.sets[0].weightKg).toBe(100);
  });

  it('adjusts next set live mid-workout when logged RIR deviates from targetRir', () => {
    const ex = makeExercise({ minIncrementKg: 2.5 });
    const adj = computeLiveNextSetAdjustment({
      loggedWeightKg: 100,
      loggedRir: 0, // 2 below targetRir=2 -> -6% -> 94 -> snapped to 95
      targetRir: 2,
      exercise: ex,
    });
    expect(adj.adjustedWeightKg).toBe(95);
    expect(adj.explanation).toBeTruthy();
  });

  it('applies 1-Tap Deload (-50% sets, -10% load, +2 RIR)', () => {
    const plan = buildExerciseProgression({
      exercise: makeExercise({ minIncrementKg: 5 }),
      planExercise: makePlanExercise({ targetSets: 4, repMin: 8, targetRir: 2 }),
      lastSessionWorkLogs: [
        makeLog({ setIndex: 1, weightKg: 100, reps: 10, rir: 2 }),
      ],
      isDeload: true,
    });
    expect(plan.sets).toHaveLength(2);
    expect(plan.sets[0].weightKg).toBe(90);
    expect(plan.sets[0].targetRir).toBe(4);
  });
});

describe('Blacklist, Swap, Plan Wizard & Order Optimizer', () => {
  const fullExercises: Exercise[] = SEED_EXERCISES.map((s) => ({
    ...s,
    isCustom: false,
    isExcluded: s.isExcluded ?? false,
    updatedAt: '2026-01-01T00:00:00Z',
    isDeleted: false,
  }));

  it('never suggests excluded exercises in 1-Tap Swap or Guided Plan Wizard', () => {
    const legPress = fullExercises.find((e) => e.id === 'ex-leg-press')!;
    const swaps = findSwapCandidates({
      currentExercise: legPress,
      allExercises: fullExercises,
      historicalExerciseIds: new Set(),
    });
    expect(swaps.some((s) => s.exercise.id === 'ex-barbell-back-squat')).toBe(false);
    expect(swaps.every((s) => s.exercise.isCompound && s.exercise.movementPattern === 'squat')).toBe(
      true
    );

    const generated = buildGuidedPlan({
      name: 'Testplan',
      daysPerWeek: 4,
      equipmentPreference: 'freihantel',
      availableExercises: fullExercises,
    });
    const allPickedIds = generated.days.flatMap((d) => d.exercises.map((e) => e.exerciseId));
    expect(allPickedIds).not.toContain('ex-barbell-back-squat');
  });

  it('optimizes exercise order: compounds before isolations before core', () => {
    const byId = new Map(fullExercises.map((e) => [e.id, e]));
    const unsorted: PlanDayExercise[] = [
      makePlanExercise({ id: 'a', exerciseId: 'ex-crunch', orderIndex: 0 }),
      makePlanExercise({ id: 'b', exerciseId: 'ex-leg-extension', orderIndex: 1 }),
      makePlanExercise({ id: 'c', exerciseId: 'ex-romanian-deadlift', orderIndex: 2 }),
    ];
    const sorted = optimizeExerciseOrder(unsorted, byId);
    expect(sorted[0].exerciseId).toBe('ex-romanian-deadlift');
    expect(sorted[1].exerciseId).toBe('ex-leg-extension');
    expect(sorted[2].exerciseId).toBe('ex-crunch');
  });
});

describe('Volume, Consistency, Plateau, Plates & FitNotes CSV', () => {
  it('excludes Pause/Urlaub ranges from 28-day rolling consistency', () => {
    const now = new Date('2026-05-28T12:00:00Z');
    const settings: AppSettings = {
      id: 'default',
      weeklyGymTarget: 4,
      enableExternalLoad: false,
      externalLoadLabel: 'BJJ',
      weeklyExternalTarget: 2,
      plannedExternalSchedule: [],
      pauseRanges: [
        { id: 'p1', start: '2026-05-01', end: '2026-05-14', reason: 'Urlaub' },
      ],
      wakeLockEnabled: true,
      soundEnabled: true,
      hapticsEnabled: true,
      notificationsEnabled: false,
      defaultWarmupRestSec: 45,
      defaultIsolationRestSec: 75,
      defaultCompoundRestSec: 150,
      updatedAt: '2026-05-01T00:00:00Z',
      isDeleted: false,
    };
    const sessions: WorkoutSession[] = Array.from({ length: 8 }, (_, idx) => ({
      id: `s-${idx}`,
      dateUtc: `2026-05-${String(15 + idx).padStart(2, '0')}T12:00:00Z`,
      type: 'gym',
      isDeload: false,
      completedAt: `2026-05-${String(15 + idx).padStart(2, '0')}T13:00:00Z`,
      updatedAt: '2026-05-28T00:00:00Z',
      isDeleted: false,
    }));

    const stats = computeRollingConsistency(sessions, settings, now);
    expect(stats.pausedDaysInWindow).toBe(14);
    expect(stats.expected28DaysGym).toBe(8);
    expect(stats.consistencyPct).toBe(100);
  });

  it('detects > 11 fractional sets in a single session in Plan-Check', () => {
    const ex = makeExercise({ id: 'ex-q', primaryMuscle: 'Quads', secondaryMuscles: [] });
    const day: PlanDay = {
      id: 'd1',
      planId: 'p1',
      name: 'Mega Beine',
      orderIndex: 0,
      exercises: [makePlanExercise({ exerciseId: 'ex-q', targetSets: 12 })],
      updatedAt: '2026-01-01T00:00:00Z',
      isDeleted: false,
    };
    const check = computePlanVolumeCheck([day], new Map([[ex.id, ex]]));
    expect(check.sessionWarnings).toHaveLength(1);
    expect(check.sessionWarnings[0].fractionalSets).toBe(12);
  });

  it('detects fatigue regression when e1RM drops alongside dropping RIR', () => {
    const sessions: WorkoutSession[] = [
      { id: 's1', dateUtc: '2026-01-01T10:00:00Z', type: 'gym', isDeload: false, completedAt: '2026-01-01T11:00:00Z', updatedAt: '', isDeleted: false },
      { id: 's2', dateUtc: '2026-01-08T10:00:00Z', type: 'gym', isDeload: false, completedAt: '2026-01-08T11:00:00Z', updatedAt: '', isDeleted: false },
      { id: 's3', dateUtc: '2026-01-15T10:00:00Z', type: 'gym', isDeload: false, completedAt: '2026-01-15T11:00:00Z', updatedAt: '', isDeleted: false },
    ];
    const logs: SetLog[] = [
      makeLog({ id: 'l1', sessionId: 's1', weightKg: 100, reps: 8, rir: 2, e1rmEst: calculateRirAdjustedE1rm(100, 8, 2) }),
      makeLog({ id: 'l2', sessionId: 's2', weightKg: 100, reps: 8, rir: 1, e1rmEst: calculateRirAdjustedE1rm(100, 8, 1) }),
      makeLog({ id: 'l3', sessionId: 's3', weightKg: 100, reps: 7, rir: 0, e1rmEst: calculateRirAdjustedE1rm(100, 7, 0) }),
    ];
    const res = analyzeExerciseTrend('ex-test', logs, new Map(sessions.map((s) => [s.id, s])));
    expect(res.status).toBe('fatigue_regression');
    expect(res.suggestDeload).toBe(true);
  });

  it('parses FitNotes CSV, converts lbs -> kg, skips invalid lines, and flags <75% warmups', () => {
    const csv = [
      'Date,Exercise,Category,Weight,Weight Unit,Reps,Distance,Distance Unit,Time,Comment',
      '2026-03-01,Leg Press,Legs,100,lbs,10,,,,Warmup',
      '2026-03-01,Leg Press,Legs,220,lbs,10,,,,Top set',
      'invalid-row-without-date',
    ].join('\n');
    const exercises: Exercise[] = SEED_EXERCISES.map((s) => ({
      ...s,
      isCustom: false,
      isExcluded: s.isExcluded ?? false,
      updatedAt: '',
      isDeleted: false,
    }));
    const res = parseFitNotesCsv(csv, exercises);
    expect(res.rows).toHaveLength(2);
    expect(res.skippedRows).toBe(1);
    expect(res.autoMapping['Leg Press']).toBe('ex-leg-press');
    expect(res.rows[0].isSuggestedWarmup).toBe(true);
    expect(res.rows[1].isSuggestedWarmup).toBe(false);
    expect(res.rows[1].weightKg).toBeCloseTo(99.75, 1);
  });

  it('calculates plates per side cleanly', () => {
    const calc = calculatePlatesPerSide(100, 20, [25, 20, 10, 5, 2.5, 1.25]);
    expect(calc.achievableWeightKg).toBe(100);
    expect(calc.perSide).toEqual([
      { plateKg: 25, count: 1 },
      { plateKg: 10, count: 1 },
      { plateKg: 5, count: 1 },
    ]);
  });
});
