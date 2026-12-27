import { describe, expect, it } from 'vitest';
import { SEED_EXERCISES } from '../../db/seed';
import {
  getRecentScheduledExternalBanner,
  resolveEffectiveExternalEvents,
} from '../externalLoad';
import { parseFitNotesCsv } from '../fitnotesImport';
import { buildGuidedPlan } from '../planBuilder';
import { analyzeExerciseTrend, calculateRirAdjustedE1rm } from '../plateau';
import {
  buildExerciseProgression,
  stepWeightKg,
} from '../progression';
import { evaluateRecoveryStatus, findSameRegionTrainedRecently } from '../recovery';
import { findSwapCandidates, optimizeExerciseOrder } from '../swap';
import {
  computePlanVolumeCheck,
  daysSinceLastGym,
  formatGapDe,
  isSecondaryMuscleGroup,
} from '../volume';
import { removeSetFromDraft } from '../workoutDraft';
import {
  buildWeekSchedule,
  computeCompletedDayStats,
  derivePlanDayShortLabel,
  findPlannedIncrease,
  movePlanDayForWeek,
} from '../weekSchedule';
import type {
  ActiveWorkoutSetDraft,
  AppSettings,
  Exercise,
  GymProfile,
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

  it('respects equipment maxWeightKg limit (e.g. Adduktoren 105 kg) and switches to +1 rep without repMax cap', () => {
    const adductorSeed = SEED_EXERCISES.find((e) => e.id === 'ex-adductors');
    expect(adductorSeed?.maxWeightKg).toBe(105);

    const adductors = makeExercise({
      id: 'ex-adductors',
      name: 'Adduktoren',
      isCompound: false,
      primaryMuscle: 'Adduktoren',
      secondaryMuscles: [],
      minIncrementKg: 5,
      maxWeightKg: 105,
    });

    // Standard DP at maxWeightKg & repMax (15 -> 16)
    const plan1 = buildExerciseProgression({
      exercise: adductors,
      planExercise: makePlanExercise({
        exerciseId: 'ex-adductors',
        progressionMode: 'standard_dp',
        repMin: 12,
        repMax: 15,
        targetRir: 1,
        targetSets: 2,
      }),
      lastSessionWorkLogs: [
        makeLog({ exerciseId: 'ex-adductors', setIndex: 1, weightKg: 105, reps: 15, rir: 1 }),
        makeLog({ exerciseId: 'ex-adductors', setIndex: 2, weightKg: 105, reps: 15, rir: 1 }),
      ],
      isDeload: false,
    });
    expect(plan1.sets[0].weightKg).toBe(105);
    expect(plan1.sets[0].reps).toBe(16);
    expect(plan1.summaryExplanation).toBe('Mehr als 105 kg gibt das Gerät nicht her. Deshalb eine Wiederholung mehr.');

    // Continues above repMax without artificial ceiling (16 -> 17)
    const plan2 = buildExerciseProgression({
      exercise: adductors,
      planExercise: makePlanExercise({
        exerciseId: 'ex-adductors',
        progressionMode: 'standard_dp',
        repMin: 12,
        repMax: 15,
        targetRir: 1,
        targetSets: 2,
      }),
      lastSessionWorkLogs: [
        makeLog({ exerciseId: 'ex-adductors', setIndex: 1, weightKg: 105, reps: 16, rir: 1 }),
        makeLog({ exerciseId: 'ex-adductors', setIndex: 2, weightKg: 105, reps: 16, rir: 1 }),
      ],
      isDeload: false,
    });
    expect(plan2.sets[0].weightKg).toBe(105);
    expect(plan2.sets[0].reps).toBe(17);

    // GymProfile maxWeightKg override also caps Dynamic DP
    const gymWithLimit: GymProfile = {
      id: 'gym-1',
      name: 'Studio',
      exerciseOverrides: {
        'ex-test': { available: true, maxWeightKg: 100 },
      },
      updatedAt: '2026-01-01T00:00:00Z',
      isDeleted: false,
    };
    const ddpLimitPlan = buildExerciseProgression({
      exercise: makeExercise({ minIncrementKg: 5 }),
      planExercise: makePlanExercise({
        progressionMode: 'dynamic_dp',
        repMin: 8,
        repMax: 12,
        targetRir: 2,
        targetSets: 2,
      }),
      lastSessionWorkLogs: [
        makeLog({ setIndex: 1, weightKg: 100, reps: 12, rir: 2 }),
        makeLog({ setIndex: 2, weightKg: 100, reps: 12, rir: 2 }),
      ],
      gymProfile: gymWithLimit,
      isDeload: false,
    });
    expect(ddpLimitPlan.sets[0].weightKg).toBe(100);
    expect(ddpLimitPlan.sets[0].reps).toBe(13);
    expect(ddpLimitPlan.summaryExplanation).toContain('Mehr als 100 kg gibt das Gerät nicht her');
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

describe('Volume, Main vs Secondary Groups, Consistency, Plateau & FitNotes CSV', () => {
  it('separates main muscle groups (10-16 corridor) from informative secondary groups', () => {
    expect(isSecondaryMuscleGroup('Brust')).toBe(false);
    expect(isSecondaryMuscleGroup('Oberschenkel vorn')).toBe(false);
    expect(isSecondaryMuscleGroup('Unterarme')).toBe(true);
    expect(isSecondaryMuscleGroup('Waden')).toBe(true);
    expect(isSecondaryMuscleGroup('Rumpf')).toBe(true);
    expect(isSecondaryMuscleGroup('Adduktoren')).toBe(true);
    expect(isSecondaryMuscleGroup('Unterer Rücken')).toBe(true);

    const exChest = makeExercise({
      id: 'ex-chest',
      primaryMuscle: 'Brust',
      secondaryMuscles: [],
    });
    const exCalf = makeExercise({
      id: 'ex-calf',
      primaryMuscle: 'Waden',
      secondaryMuscles: [],
      isCompound: false,
    });
    const day: PlanDay = {
      id: 'd1',
      planId: 'p1',
      name: 'Tag 1',
      orderIndex: 0,
      exercises: [
        makePlanExercise({ id: 'p1', exerciseId: 'ex-chest', targetSets: 12 }),
        makePlanExercise({ id: 'p2', exerciseId: 'ex-calf', targetSets: 6 }),
      ],
      updatedAt: '2026-01-01T00:00:00Z',
      isDeleted: false,
    };

    const check = computePlanVolumeCheck(
      [day],
      new Map([
        [exChest.id, exChest],
        [exCalf.id, exCalf],
      ])
    );

    const chestVol = check.weeklyVolume.find((v) => v.muscle === 'Brust');
    const calfVol = check.weeklyVolume.find((v) => v.muscle === 'Waden');
    expect(chestVol?.tier).toBe('main');
    expect(chestVol?.status).toBe('optimal');
    expect(calfVol?.tier).toBe('secondary');
    expect(calfVol?.status).toBe('info');
  });

  it('detects > 11 fractional sets in a single session in Plan-Check', () => {
    const ex = makeExercise({ id: 'ex-q', primaryMuscle: 'Oberschenkel vorn', secondaryMuscles: [] });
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

  it('bodyweight exercises: more repetitions are progress, only equal repetitions are a plateau', () => {
    const run = (reps: number[]) => {
      const sessions = reps.map((_, i) => gymSession(`bw${i}`, new Date(2026, 4, 1 + i * 4, 18)));
      const logs = reps.map((r, i) =>
        makeLog({ id: `bwl${i}`, sessionId: `bw${i}`, exerciseId: 'ex-bw', weightKg: 0, reps: r, e1rmEst: 0 })
      );
      return analyzeExerciseTrend('ex-bw', logs, new Map(sessions.map((s) => [s.id, s])));
    };
    expect(run([5, 6, 7, 8]).status).toBe('progressing');
    expect(run([12, 12, 12, 12]).status).toBe('stimulus_plateau');
    expect(run([12, 13]).points[1].bestReps).toBe(13);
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

  it('orders recovery nudges by priority (leg before BJJ > 3+ days > several weaker exercises)', () => {
    const now = new Date('2026-05-21T10:00:00Z'); // Thursday (dayOfWeek = 4)
    const rdl = makeExercise({
      id: 'ex-rdl',
      movementPattern: 'hinge',
      isCompound: true,
      primaryMuscle: 'Beinbeuger',
    });
    const lowerDay: PlanDay = {
      id: 'd-uk',
      planId: 'p1',
      name: 'Unterkörper 1',
      orderIndex: 0,
      exercises: [makePlanExercise({ exerciseId: 'ex-rdl', targetSets: 3 })],
      updatedAt: '',
      isDeleted: false,
    };
    const settings: AppSettings = {
      id: 'default',
      weeklyGymTarget: 4,
      enableExternalLoad: true,
      externalLoadLabel: 'BJJ',
      weeklyExternalTarget: 2,
      plannedExternalSchedule: [{ dayOfWeek: 4, timeLabel: '17:00–19:00' }],
      pauseRanges: [],
      wakeLockEnabled: true,
      soundEnabled: true,
      hapticsEnabled: true,
      notificationsEnabled: false,
      defaultWarmupRestSec: 45,
      defaultIsolationRestSec: 75,
      defaultCompoundRestSec: 150,
      updatedAt: '',
      isDeleted: false,
    };
    const sessions: WorkoutSession[] = [
      { id: 's1', dateUtc: '2026-05-18T12:00:00Z', type: 'gym', isDeload: false, completedAt: '2026-05-18T13:00:00Z', updatedAt: '', isDeleted: false },
      { id: 's2', dateUtc: '2026-05-19T12:00:00Z', type: 'gym', isDeload: false, completedAt: '2026-05-19T13:00:00Z', updatedAt: '', isDeleted: false },
      { id: 's3', dateUtc: '2026-05-20T18:00:00Z', type: 'external_load', externalIntensity: 'hard_sparring', isDeload: false, completedAt: '2026-05-20T19:00:00Z', updatedAt: '', isDeleted: false },
    ];

    const res = evaluateRecoveryStatus({
      sessions,
      settings,
      nextPlanDay: lowerDay,
      exercisesById: new Map([[rdl.id, rdl]]),
      weakerExercises: ['Beinpresse', 'Latzug'],
      now,
    });

    expect(res.recentHardExternalLoad).toBe(true);
    expect(res.nudges).toHaveLength(3);
    expect(res.nudges[0].id).toContain('leg-before-ext');
    expect(res.nudges[0].title).toBe('BJJ ist heute um 17:00');
    expect(res.nudges[1].id).toBe('consecutive');
    expect(res.nudges[2].offersDeloadWeek).toBe(true);

    // After the class has begun it is no longer ahead; one weaker exercise alone is no pattern
    const evening = evaluateRecoveryStatus({
      sessions: [],
      settings,
      nextPlanDay: lowerDay,
      exercisesById: new Map([[rdl.id, rdl]]),
      weakerExercises: ['Beinpresse'],
      now: new Date(2026, 4, 21, 21, 30),
    });
    expect(evening.nudges).toEqual([]);
    const dayBefore = evaluateRecoveryStatus({
      sessions: [],
      settings,
      nextPlanDay: lowerDay,
      exercisesById: new Map([[rdl.id, rdl]]),
      now: new Date(2026, 4, 20, 21, 30),
    });
    expect(dayBefore.nudges[0].title).toBe('BJJ ist morgen um 17:00');
    for (const n of res.nudges) {
      expect(n.title).not.toMatch(/High-SFR/i);
      expect(n.detail).not.toMatch(/High-SFR/i);
    }
  });

  it('auto-counts scheduled BJJ slots (opt-out via skipped/light_tech) and controls Today banner timing', () => {
    const baseSettings: AppSettings = {
      id: 'default',
      weeklyGymTarget: 4,
      enableExternalLoad: true,
      externalLoadLabel: 'BJJ',
      weeklyExternalTarget: 2,
      defaultExternalIntensity: 'hard_sparring',
      plannedExternalSchedule: [
        { dayOfWeek: 4, timeLabel: '17:00–19:00' }, // Thursday
        { dayOfWeek: 0, timeLabel: '12:00–14:00' }, // Sunday
      ],
      pauseRanges: [],
      wakeLockEnabled: true,
      soundEnabled: true,
      hapticsEnabled: true,
      notificationsEnabled: false,
      defaultWarmupRestSec: 45,
      defaultIsolationRestSec: 75,
      defaultCompoundRestSec: 150,
      updatedAt: '',
      isDeleted: false,
    };

    // Friday morning 10:00 local (day after Thursday 17:00 BJJ)
    const fridayMorning = new Date(2026, 4, 22, 10, 0, 0);
    const eventsDefault = resolveEffectiveExternalEvents([], baseSettings, fridayMorning, 7);
    expect(eventsDefault.length).toBeGreaterThanOrEqual(2); // Thursday + prior Sunday
    expect(eventsDefault[0].source).toBe('scheduled');
    expect(eventsDefault[0].intensity).toBe('hard_sparring');

    // Recovery automatically detects hard sparring within 24h on Friday morning without manual log
    const recDefault = evaluateRecoveryStatus({
      sessions: [],
      settings: baseSettings,
      exercisesById: new Map(),
      now: fridayMorning,
    });
    expect(recDefault.recentHardExternalLoad).toBe(true);

    // Banner shows on Friday morning for yesterday's Thursday slot
    const bannerFriday = getRecentScheduledExternalBanner([], baseSettings, fridayMorning);
    expect(bannerFriday).not.toBeNull();
    expect(bannerFriday?.dayLabel).toBe('Do');
    expect(bannerFriday?.isToday).toBe(false);

    // Opt-out ("Ausgefallen" -> skipped) removes Thursday from count & fatigue
    const skippedThursday: WorkoutSession = {
      id: 'ext-skip-thu',
      dateUtc: new Date(2026, 4, 21, 18, 0, 0).toISOString(),
      type: 'external_load',
      externalIntensity: 'skipped',
      isDeload: false,
      completedAt: new Date(2026, 4, 21, 18, 0, 0).toISOString(),
      updatedAt: '2026-05-21T18:00:00Z',
      isDeleted: false,
    };
    const recSkipped = evaluateRecoveryStatus({
      sessions: [skippedThursday],
      settings: baseSettings,
      exercisesById: new Map(),
      now: fridayMorning,
    });
    expect(recSkipped.recentHardExternalLoad).toBe(false);

    // On Tuesday (off-day, neither today nor yesterday had BJJ), banner is hidden
    const tuesday = new Date(2026, 4, 19, 10, 0, 0);
    expect(getRecentScheduledExternalBanner([], baseSettings, tuesday)).toBeNull();

    // On Thursday at 15:00 (before 17:00 start), banner is NOT shown yet
    const thursdayEarly = new Date(2026, 4, 21, 15, 0, 0);
    expect(getRecentScheduledExternalBanner([], baseSettings, thursdayEarly)).toBeNull();

    // On Thursday at 17:30 (after 17:00 start), banner appears
    const thursdayStarted = new Date(2026, 4, 21, 17, 30, 0);
    const bannerThu = getRecentScheduledExternalBanner([], baseSettings, thursdayStarted);
    expect(bannerThu?.isToday).toBe(true);
    expect(bannerThu?.dayLabel).toBe('Do');
  });

  it('removes any set with clean reindexing', () => {
    const initial: ActiveWorkoutSetDraft[] = [
      { id: 'w1', setIndex: 1, setType: 'warmup', weightKg: '60', reps: '8', targetWeightKg: 60, targetReps: 8, targetRir: 4, previousLabel: 'Warm-up', completed: false },
      { id: 's1', setIndex: 1, setType: 'work', weightKg: '100', reps: '10', targetWeightKg: 100, targetReps: 10, targetRir: 2, previousLabel: '100 × 10', completed: false },
      { id: 's2', setIndex: 2, setType: 'work', weightKg: '100', reps: '10', targetWeightKg: 100, targetReps: 10, targetRir: 2, previousLabel: '100 × 10', completed: false },
    ];

    const afterDelete = removeSetFromDraft(initial, 's1');
    expect(afterDelete.map((s) => `${s.setType}:${s.setIndex}:${s.id}`)).toEqual([
      'warmup:1:w1',
      'work:1:s2',
    ]);
  });

  it('uses clear everyday swap labels with last performance and never "Stabil & effizient"', () => {
    const fullExercises: Exercise[] = SEED_EXERCISES.map((s) => ({
      ...s,
      isCustom: false,
      isExcluded: s.isExcluded ?? false,
      updatedAt: '',
      isDeleted: false,
    }));
    const legPress = fullExercises.find((e) => e.id === 'ex-leg-press')!;
    const swaps = findSwapCandidates({
      currentExercise: legPress,
      allExercises: fullExercises,
      historicalExerciseIds: new Set(['ex-hack-squat']),
      lastPerformanceByExerciseId: new Map([['ex-hack-squat', 'zuletzt 120 kg × 10']]),
    });

    const hack = swaps.find((s) => s.exercise.id === 'ex-hack-squat');
    expect(hack?.reasonTag).toBe('zuletzt 120 kg × 10');
    for (const s of swaps) {
      expect(s.reasonTag ?? '').not.toContain('Stabil & effizient');
    }
  });

  it('builds 7-day Mo–So schedule with BJJ/rest detection and 1-tap weekly rescheduling/swapping', () => {
    const days: PlanDay[] = [
      { id: 'd-ok1', planId: 'p1', name: 'Oberkörper 1', orderIndex: 0, defaultWeekday: 1, shortLabel: 'OK 1', exercises: [], updatedAt: '', isDeleted: false },
      { id: 'd-uk1', planId: 'p1', name: 'Unterkörper 1', orderIndex: 1, defaultWeekday: 2, shortLabel: 'UK 1', exercises: [], updatedAt: '', isDeleted: false },
      { id: 'd-uk2', planId: 'p1', name: 'Unterkörper 2', orderIndex: 2, defaultWeekday: 5, shortLabel: 'UK 2', exercises: [], updatedAt: '', isDeleted: false },
      { id: 'd-ok2', planId: 'p1', name: 'Oberkörper 2', orderIndex: 3, defaultWeekday: 6, shortLabel: 'OK 2', exercises: [], updatedAt: '', isDeleted: false },
    ];
    const settings: AppSettings = {
      id: 'default',
      weeklyGymTarget: 4,
      enableExternalLoad: true,
      externalLoadLabel: 'BJJ',
      weeklyExternalTarget: 2,
      defaultExternalIntensity: 'hard_sparring',
      plannedExternalSchedule: [
        { dayOfWeek: 4, timeLabel: '17:00–19:00' },
        { dayOfWeek: 0, timeLabel: '12:00–14:00' },
      ],
      pauseRanges: [],
      wakeLockEnabled: true,
      soundEnabled: true,
      hapticsEnabled: true,
      notificationsEnabled: false,
      defaultWarmupRestSec: 45,
      defaultIsolationRestSec: 75,
      defaultCompoundRestSec: 150,
      updatedAt: '',
      isDeleted: false,
    };

    // Wednesday (rest day) 2026-04-08
    const wed = new Date(2026, 3, 8, 12, 0, 0);
    const monDone: WorkoutSession = {
      id: 's-mon',
      dateUtc: new Date(2026, 3, 6, 18, 0, 0).toISOString(),
      type: 'gym',
      planDayId: 'd-ok1',
      planDayName: 'Oberkörper 1',
      isDeload: false,
      completedAt: new Date(2026, 3, 6, 19, 0, 0).toISOString(),
      updatedAt: '',
      isDeleted: false,
    };
    const wedSched = buildWeekSchedule({ planDays: days, sessions: [monDone], settings, now: wed });
    expect(wedSched.slots.map((s) => `${s.weekdayLabel}:${s.shortLabel}`)).toEqual([
      'Mo:OK 1',
      'Di:UK 1',
      'Mi:—',
      'Do:BJJ',
      'Fr:UK 1',
      'Sa:UK 2',
      'So:BJJ',
    ]);
    expect(wedSched.todayStatus.kind).toBe('rest');
    expect(wedSched.slots[0].isCompleted).toBe(true);
    // UK 1 was not trained on Di (still open there) and simply comes next
    expect(wedSched.missedPlanDaySlots.map((s) => s.weekdayLabel)).toEqual(['Di']);
    expect(wedSched.nextRecommendedPlanDay?.id).toBe('d-uk1');
    expect(wedSched.laterPlanDays.map((d) => `${d.planDay.id} ${d.weekday}`)).toEqual(['d-ok2 1']);

    // Move UK 1 from Fri (5) to Wed (3) for this week only
    const overrides = movePlanDayForWeek({
      fromWeekday: 5,
      targetWeekday: 3,
      planDays: days,
      sessions: [monDone],
      settings,
      now: wed,
    });
    const movedSched = buildWeekSchedule({
      planDays: days,
      sessions: [monDone],
      settings: { ...settings, weekScheduleOverrides: overrides },
      now: wed,
    });
    expect(movedSched.slots[4].shortLabel).toBe('—');
    expect(movedSched.slots[2].planDay?.id).toBe('d-uk1');
    expect(movedSched.todayStatus.kind).toBe('gym');
    expect(movedSched.nextRecommendedPlanDay?.id).toBe('d-uk1');

    // Sunday BJJ day detection
    const sun = new Date(2026, 3, 12, 10, 0, 0);
    const sunSched = buildWeekSchedule({ planDays: days, sessions: [monDone], settings, now: sun });
    expect(sunSched.todayStatus.kind).toBe('external');
    expect(sunSched.todayStatus.label).toBe('Heute: BJJ');
    expect(sunSched.todayStatus.detail).toBe('12:00–14:00');
    expect(derivePlanDayShortLabel({ name: 'Ganzkörper A' })).toBe('GK A');
  });

  it('computes honest completed-day stats and the next planned weight increase', () => {
    const ex = makeExercise({ id: 'ex-bench', name: 'Brustpresse', minIncrementKg: 2.5 });
    const exercisesById = new Map([[ex.id, ex]]);
    const priorSess: WorkoutSession = {
      id: 's-prev',
      dateUtc: '2026-04-01T17:00:00.000Z',
      type: 'gym',
      planDayId: 'd-ok1',
      planDayName: 'Oberkörper 1',
      isDeload: false,
      completedAt: '2026-04-01T17:50:00.000Z',
      updatedAt: '',
      isDeleted: false,
    };
    const todaySess: WorkoutSession = {
      id: 's-now',
      dateUtc: '2026-04-08T17:00:00.000Z',
      type: 'gym',
      planDayId: 'd-ok1',
      planDayName: 'Oberkörper 1',
      isDeload: false,
      completedAt: '2026-04-08T17:48:00.000Z',
      updatedAt: '',
      isDeleted: false,
    };
    const logs: SetLog[] = [
      makeLog({ id: 'p1', sessionId: 's-prev', exerciseId: 'ex-bench', setIndex: 1, weightKg: 100, reps: 10, rir: 2, e1rmEst: calculateRirAdjustedE1rm(100, 10, 2) }),
      makeLog({ id: 'n1', sessionId: 's-now', exerciseId: 'ex-bench', setIndex: 1, weightKg: 102.5, reps: 12, rir: 2, e1rmEst: calculateRirAdjustedE1rm(102.5, 12, 2) }),
      makeLog({ id: 'n2', sessionId: 's-now', exerciseId: 'ex-bench', setIndex: 2, weightKg: 102.5, reps: 12, rir: 2, e1rmEst: calculateRirAdjustedE1rm(102.5, 12, 2) }),
    ];

    const stats = computeCompletedDayStats({
      session: todaySess,
      allSessions: [todaySess, priorSess],
      setLogs: logs,
      exercisesById,
      weeklyGymDone: 3,
      weeklyGymTarget: 4,
    });
    expect(stats.workSetsCount).toBe(2);
    expect(stats.exercisesCount).toBe(1);
    expect(stats.durationMinutes).toBe(48);
    expect(stats.progressedCount).toBe(1);
    expect(stats.bestPrExercise).toBe('Brustpresse');
    expect(stats.motivationLine).toContain('Neuer Bestwert: Brustpresse');

    const day: PlanDay = {
      id: 'd-ok1',
      planId: 'p1',
      name: 'Oberkörper 1',
      orderIndex: 0,
      exercises: [
        makePlanExercise({ exerciseId: 'ex-bench', targetSets: 2, repMin: 8, repMax: 12, targetRir: 2, progressionMode: 'standard_dp' }),
      ],
      updatedAt: '',
      isDeleted: false,
    };
    expect(
      findPlannedIncrease({ planDay: day, exercisesById, sessions: [todaySess, priorSess], setLogs: logs })
    ).toEqual({ exerciseId: 'ex-bench', exerciseName: 'Brustpresse', weightKg: 105, previousKg: 102.5 });
  });
});

const baseSettings = (overrides: Partial<AppSettings> = {}): AppSettings => ({
  id: 'default',
  weeklyGymTarget: 4,
  enableExternalLoad: false,
  externalLoadLabel: 'BJJ',
  weeklyExternalTarget: 2,
  plannedExternalSchedule: [],
  pauseRanges: [],
  wakeLockEnabled: true,
  soundEnabled: true,
  hapticsEnabled: true,
  notificationsEnabled: false,
  defaultWarmupRestSec: 45,
  defaultIsolationRestSec: 75,
  defaultCompoundRestSec: 150,
  updatedAt: '',
  isDeleted: false,
  ...overrides,
});

const gymSession = (id: string, start: Date, overrides: Partial<WorkoutSession> = {}): WorkoutSession => ({
  id,
  dateUtc: start.toISOString(),
  type: 'gym',
  isDeload: false,
  completedAt: new Date(start.getTime() + 60 * 60 * 1000).toISOString(),
  updatedAt: '',
  isDeleted: false,
  ...overrides,
});

describe('Regression: Wochenstreifen, Plan-Assistent & Anlaufphase', () => {
  it('weekSchedule: ✓ only for a real, non-deleted, completed gym session on exactly that local day', () => {
    const days: PlanDay[] = [
      { id: 'd-ok1', planId: 'p', name: 'Oberkörper 1', orderIndex: 0, defaultWeekday: 1, exercises: [], updatedAt: '', isDeleted: false },
      { id: 'd-uk1', planId: 'p', name: 'Unterkörper 1', orderIndex: 1, defaultWeekday: 2, exercises: [], updatedAt: '', isDeleted: false },
      { id: 'd-uk2', planId: 'p', name: 'Unterkörper 2', orderIndex: 2, defaultWeekday: 5, exercises: [], updatedAt: '', isDeleted: false },
      { id: 'd-ok2', planId: 'p', name: 'Oberkörper 2', orderIndex: 3, defaultWeekday: 6, exercises: [], updatedAt: '', isDeleted: false },
    ];
    const sunday = new Date(2026, 3, 12, 12, 0, 0);
    const sessions: WorkoutSession[] = [
      // the only real session: Mo, but it trained Fr's plan day (pulled forward)
      gymSession('s-mon', new Date(2026, 3, 6, 18, 0, 0), { planDayId: 'd-uk2', planDayName: 'Unterkörper 2' }),
      // deleted session on Sa
      gymSession('s-sat', new Date(2026, 3, 11, 18, 0, 0), { planDayId: 'd-ok2', isDeleted: true }),
      // started but never completed on Di
      gymSession('s-tue', new Date(2026, 3, 7, 18, 0, 0), { planDayId: 'd-uk1', completedAt: undefined }),
    ];
    const sched = buildWeekSchedule({ planDays: days, sessions, settings: baseSettings(), now: sunday });
    const done = sched.slots.filter((s) => s.isCompleted).map((s) => s.weekdayLabel);
    expect(done).toEqual(['Mo']);

    // Late-evening local session never drifts to the next day
    const lateFriday = gymSession('s-fri', new Date(2026, 3, 10, 23, 30, 0), { planDayId: 'd-uk2' });
    const sched2 = buildWeekSchedule({ planDays: days, sessions: [lateFriday], settings: baseSettings(), now: sunday });
    expect(sched2.slots.filter((s) => s.isCompleted).map((s) => s.weekdayLabel)).toEqual(['Fr']);

    // Sunday with half the week skipped: it goes on where it stopped
    const fullWeek = [
      gymSession('w1', new Date(2026, 3, 6, 18, 0, 0), { planDayId: 'd-ok1' }),
      gymSession('w2', new Date(2026, 3, 7, 18, 0, 0), { planDayId: 'd-uk1' }),
    ];
    const sched3 = buildWeekSchedule({ planDays: days, sessions: fullWeek, settings: baseSettings(), now: sunday });
    expect(`${sched3.nextRecommendedPlanDay?.id} ${sched3.nextRecommendedWeekday}`).toBe('d-uk2 1');

    // Missed = open, not gone: past plan days of this week without a session, oldest first
    const wednesday = new Date(2026, 3, 8, 10, 0, 0);
    const sched4 = buildWeekSchedule({
      planDays: days,
      sessions: [gymSession('m1', new Date(2026, 3, 6, 18, 0, 0), { planDayId: 'd-ok1' })],
      settings: baseSettings(),
      now: wednesday,
    });
    expect(sched4.missedPlanDaySlots.map((x) => `${x.weekdayLabel}:${x.planDay?.id}`)).toEqual(['Di:d-uk1']);
    // Done on another day → not missed (only Mo's OK 1 is still open)
    const sched5 = buildWeekSchedule({
      planDays: days,
      sessions: [gymSession('m2', new Date(2026, 3, 6, 18, 0, 0), { planDayId: 'd-uk1' })],
      settings: baseSettings(),
      now: wednesday,
    });
    expect(sched5.missedPlanDaySlots.map((x) => x.planDay?.id)).toEqual(['d-ok1']);
  });

  it('weekSchedule: the week follows what was really trained', () => {
    const day = (id: string, name: string, orderIndex: number, defaultWeekday: number): PlanDay => ({
      id, planId: 'p', name, orderIndex, defaultWeekday, exercises: [], updatedAt: '', isDeleted: false,
    });
    const days = [
      day('ok1', 'Oberkörper 1', 0, 1),
      day('uk1', 'Unterkörper 1', 1, 3),
      day('uk2', 'Unterkörper 2', 2, 6),
      day('ok2', 'Oberkörper 2', 3, 5),
    ];
    const settings: AppSettings = {
      ...baseSettings(),
      enableExternalLoad: true,
      plannedExternalSchedule: [
        { dayOfWeek: 4, timeLabel: '17:00–19:00' },
        { dayOfWeek: 0, timeLabel: '12:00–14:00' },
      ],
    };
    const at = (d: number, h = 18) => new Date(2026, 3, d, h, 0, 0); // 6 = Mo
    const show = (sessions: WorkoutSession[], now: Date, s = settings) => {
      const w = buildWeekSchedule({ planDays: days, sessions, settings: s, now });
      return {
        week: w.slots.map((x) => x.shortLabel).join(' | '),
        missed: w.missedPlanDaySlots.map((x) => x.planDay?.id),
        next: `${w.nextRecommendedPlanDay?.id} ${w.nextRecommendedWeekday}`,
        flexible: w.flexiblePlanDays.map((d) => d.id),
      };
    };
    const okMon = gymSession('a', at(6), { planDayId: 'ok1', planDayName: 'Oberkörper 1' });

    // Reported case: an old swap (UK 1 on Mo, OK 1 on Mi), but OK 1 was trained on Mo after all
    const swapped: AppSettings = {
      ...settings,
      weekScheduleOverrides: { weekStartKey: '2026-04-06', planDayWeekdays: { uk1: 1, ok1: 3 } },
    };
    expect(show([okMon], at(7, 9), swapped)).toEqual({
      week: 'OK 1 | — | UK 1 | BJJ | OK 2 | UK 2 | BJJ', missed: [], next: 'uk1 3', flexible: [],
    });

    // UK 1 planned for Mi, trained on Di already: Mi becomes free, nothing is open
    const ukTue = gymSession('b', at(7), { planDayId: 'uk1', planDayName: 'Unterkörper 1' });
    expect(show([okMon, ukTue], at(8, 9))).toEqual({
      week: 'OK 1 | UK 1 | — | BJJ | OK 2 | UK 2 | BJJ', missed: [], next: 'ok2 5', flexible: [],
    });

    // UK 1 on Mo instead of OK 1: both simply swap
    const ukMon = gymSession('c', at(6), { planDayId: 'uk1', planDayName: 'Unterkörper 1' });
    expect(show([ukMon], at(7, 9)).week).toBe('UK 1 | — | OK 1 | BJJ | OK 2 | UK 2 | BJJ');

    // OK 1 missed on Mo and done on Mi: the rest follows in order, UK 2 comes next week
    const okWed = gymSession('d', at(8), { planDayId: 'ok1', planDayName: 'Oberkörper 1' });
    expect(show([okWed], at(9, 9))).toMatchObject({
      week: '— | — | OK 1 | BJJ | UK 1 | OK 2 | BJJ', missed: [], next: 'uk1 5', flexible: [],
    });

    // Everything done: next week starts with its regular weekday, even if it was moved this week
    const rest = [
      gymSession('e', at(10), { planDayId: 'ok2' }),
      gymSession('f', at(11), { planDayId: 'uk2' }),
      ukMon,
      gymSession('g', at(7), { planDayId: 'ok1' }),
    ];
    expect(show(rest, at(12, 9)).next).toBe('ok1 1');

    // Moving works on what the person sees: OK 2 to Mi swaps with UK 1
    const overrides = movePlanDayForWeek({
      fromWeekday: 5, targetWeekday: 3, planDays: days, sessions: [okMon], settings: swapped, now: at(7, 9),
    });
    expect(show([okMon], at(7, 9), { ...swapped, weekScheduleOverrides: overrides }).week).toBe(
      'OK 1 | — | OK 2 | BJJ | UK 1 | UK 2 | BJJ'
    );
  });

  it('planBuilder: never back-to-back lower/upper days and no leg day right before a fixed external slot', () => {
    const fullExercises: Exercise[] = SEED_EXERCISES.map((s) => ({
      ...s,
      isCustom: false,
      isExcluded: false,
      updatedAt: '',
      isDeleted: false,
    }));
    const externalSchedule = [
      { dayOfWeek: 4, timeLabel: '18:00–20:00' },
      { dayOfWeek: 0, timeLabel: '12:00–14:00' },
    ];
    for (const daysPerWeek of [2, 3, 4, 5]) {
      const generated = buildGuidedPlan({
        name: 'Test',
        daysPerWeek,
        equipmentPreference: 'gemischt',
        availableExercises: fullExercises,
        externalSchedule,
      });
      const byWeekday = new Map<number, string>();
      for (const d of generated.days) {
        expect(d.defaultWeekday).not.toBeNull();
        byWeekday.set(d.defaultWeekday as number, d.name);
      }
      const isLower = (n?: string) => Boolean(n && /^Unterkörper|^Beine/.test(n));
      const isUpper = (n?: string) => Boolean(n && /^Oberkörper/.test(n));
      for (let wd = 0; wd < 7; wd++) {
        const today = byWeekday.get(wd);
        const tomorrow = byWeekday.get((wd + 1) % 7);
        if (isLower(today)) {
          expect(isLower(tomorrow), `${daysPerWeek} Tage: zwei UK-Tage hintereinander`).toBe(false);
          expect(
            externalSchedule.some((s) => s.dayOfWeek === (wd + 1) % 7),
            `${daysPerWeek} Tage: UK direkt vor externem Termin`
          ).toBe(false);
        }
        if (isUpper(today)) expect(isUpper(tomorrow)).toBe(false);
      }
    }

    // Classic 4-day + BJJ Do & So case from the bug report
    const four = buildGuidedPlan({
      name: 'Test',
      daysPerWeek: 4,
      equipmentPreference: 'gemischt',
      availableExercises: fullExercises,
      externalSchedule,
    });
    const lowerWeekdays = four.days
      .filter((d) => d.name.startsWith('Unterkörper'))
      .map((d) => d.defaultWeekday);
    expect(lowerWeekdays).toHaveLength(2);
    expect(lowerWeekdays).not.toContain(3); // Mi = direkt vor Do-BJJ
    expect(lowerWeekdays).not.toContain(6); // Sa = direkt vor So-BJJ
  });

  it('planBuilder: generated 4-day plan puts most main muscles into the 10–16 corridor', () => {
    const fullExercises: Exercise[] = SEED_EXERCISES.map((s) => ({
      ...s,
      isCustom: false,
      isExcluded: false,
      updatedAt: '',
      isDeleted: false,
    }));
    const generated = buildGuidedPlan({
      name: 'Test',
      daysPerWeek: 4,
      equipmentPreference: 'gemischt',
      availableExercises: fullExercises,
    });
    const check = computePlanVolumeCheck(
      generated.days,
      new Map(fullExercises.map((e) => [e.id, e]))
    );
    const optimal = check.weeklyVolume.filter((v) => v.tier === 'main' && v.status === 'optimal');
    expect(optimal.length).toBeGreaterThanOrEqual(8);
  });

  it('recovery: "Vorziehen" is not offered when yesterday already trained the same body region', () => {
    const exercisesById = new Map<string, Exercise>(
      SEED_EXERCISES.map((e) => [e.id, { ...e, isCustom: false, isExcluded: false, updatedAt: '', isDeleted: false }])
    );
    const pe = (exerciseId: string) => ({ exerciseId, targetSets: 3 }) as PlanDay['exercises'][number];
    const ok1: PlanDay = { id: 'd-ok1', planId: 'p', name: 'Oberkörper 1', orderIndex: 0, exercises: [pe('ex-chest-press-machine'), pe('ex-lat-pulldown'), pe('ex-overhead-press')], updatedAt: '', isDeleted: false };
    const uk1: PlanDay = { id: 'd-uk1', planId: 'p', name: 'Unterkörper 1', orderIndex: 1, exercises: [pe('ex-leg-press'), pe('ex-romanian-deadlift')], updatedAt: '', isDeleted: false };
    const sunday = new Date(2026, 11, 20, 10, 0, 0);
    const sat = gymSession('sat', new Date(2026, 11, 19, 18, 0, 0), { planDayId: 'd-ok2', planDayName: 'Oberkörper 2' });
    const log = (exerciseId: string) => ({ sessionId: 'sat', exerciseId, setType: 'work', isDeleted: false }) as SetLog;
    const setLogs = [log('ex-barbell-bench-press'), log('ex-seated-cable-row'), log('ex-db-shoulder-press')];

    const clash = findSameRegionTrainedRecently({ planDay: ok1, sessions: [sat], setLogs, exercisesById, now: sunday });
    expect(clash).toEqual({ region: 'Oberkörper', wasToday: false });
    expect(findSameRegionTrainedRecently({ planDay: uk1, sessions: [sat], setLogs, exercisesById, now: sunday })).toBeNull();
    // two days ago is fine
    expect(findSameRegionTrainedRecently({ planDay: ok1, sessions: [sat], setLogs, exercisesById, now: new Date(2026, 11, 21, 10) })).toBeNull();
  });
});

describe('Satz-Eingabe, Wiedereinstieg & Neustart', () => {
  it('stepper: kg follows the real device steps, respects limits and never goes below 0', () => {
    const stack = { minIncrementKg: 5, weightStepsKg: [10, 15, 22.5, 30], maxWeightKg: undefined };
    expect(stepWeightKg(15, 1, stack)).toBe(22.5);
    expect(stepWeightKg(22.5, -1, stack)).toBe(15);
    expect(stepWeightKg(10, -1, stack)).toBe(10); // lowest plate on the stack stays
    expect(stepWeightKg(30, 1, stack)).toBe(35); // past the stack: plus the increment

    const barbell = { minIncrementKg: 2.5, weightStepsKg: undefined, maxWeightKg: 105 };
    expect(stepWeightKg(100, 1, barbell)).toBe(102.5);
    expect(stepWeightKg(104, 1, barbell)).toBe(105);
    expect(stepWeightKg(105, 1, barbell)).toBe(105);
    expect(stepWeightKg(2.5, -1, barbell)).toBe(0);
    expect(stepWeightKg(0, -1, barbell)).toBe(0);

    // Bodyweight (no increment): + adds 2,5 kg of added weight
    const bodyweight = { minIncrementKg: 0, weightStepsKg: undefined, maxWeightKg: undefined };
    expect(stepWeightKg(0, 1, bodyweight)).toBe(2.5);
  });

  it('re-entry: days since last gym session and a natural German gap phrase', () => {
    const now = new Date(2027, 0, 4, 17, 0, 0);
    expect(daysSinceLastGym([], now)).toBeUndefined();
    expect(daysSinceLastGym([gymSession('a', new Date(2026, 11, 14, 18))], now)).toBe(21);
    expect(formatGapDe(14)).toBe('2 Wochen');
    expect(formatGapDe(21)).toBe('3 Wochen');
    expect(formatGapDe(31)).toBe('einem Monat');
    expect(formatGapDe(65)).toBe('2 Monaten');
  });

});
