import { describe, expect, it } from 'vitest';
import { SEED_EXERCISES } from '../../db/seed';
import type {
  ActiveWorkoutExerciseDraft,
  ActiveWorkoutSetDraft,
  Exercise,
  PlanDayExercise,
  SetLog,
  WorkoutSession,
} from '../../types/domain';
import { nextTime, takenOverLine } from '../feedback';
import { trainingBreakDays } from '../lastSession';
import { buildGuidedPlan } from '../planBuilder';
import { buildExerciseProgression } from '../progression';
import { startWeightKg, warmupsForToday } from '../startWeight';
import { findSwapCandidates } from '../swap';

const all: Exercise[] = SEED_EXERCISES.map((e) => ({
  ...e, isCustom: false, isExcluded: false, updatedAt: '', isDeleted: false,
}));
const ex = (id: string) => all.find((e) => e.id === id)!;
const press = ex('ex-chest-press-machine');

const plan = (o: Partial<PlanDayExercise> = {}): PlanDayExercise => ({
  id: 'p', exerciseId: press.id, warmupSets: [], targetSets: 3, repMin: 8, repMax: 12, targetRir: 2,
  progressionMode: 'dynamic_dp', orderIndex: 0, initialWeightKg: 80, ...o,
});
const logs = (kg: number, reps: number[], o: Partial<SetLog> = {}): SetLog[] =>
  reps.map((r, i) => ({
    id: `l${i}`, sessionId: 's', exerciseId: press.id, plannedExerciseId: press.id, setIndex: i + 1,
    setType: 'work', weightKg: kg, reps: r, e1rmEst: 0, updatedAt: '', isDeleted: false, ...o,
  }));
const next = (kg: number, reps: number[], breakDays: number, o: Partial<PlanDayExercise> = {}, exercise = press) =>
  buildExerciseProgression({
    exercise, planExercise: plan(o), lastSessionWorkLogs: logs(kg, reps), isDeload: false, breakDays,
  });
const values = (p: ReturnType<typeof next>) => p.sets.map((s) => `${s.weightKg}x${s.reps}`);

describe('after a break nothing goes up', () => {
  it('goes on as usual within two weeks', () => {
    expect(values(next(100, [12, 12, 12], 13))).toEqual(['105x8', '105x8', '105x8']);
  });

  it('from two weeks on: as last time', () => {
    const p = next(100, [12, 11, 10], 14);
    expect(values(p)).toEqual(['100x12', '100x11', '100x10']);
    expect(p.summaryExplanation).toBe('Nach 2 Wochen Pause erst einmal wie letztes Mal, ohne Steigerung.');
  });

  it('from four weeks on lighter, from twelve weeks on much lighter', () => {
    expect(values(next(100, [12, 12, 12], 35))).toEqual(['90x12', '90x12', '90x12']);
    const long = next(100, [12, 12, 12], 210);
    expect(values(long)).toEqual(['80x12', '80x12', '80x12']);
    expect(long.summaryExplanation).toBe('Nach 7 Monaten Pause etwas leichter: 80 kg statt 100 kg.');
  });

  it('never suggests more than last time, in any mode, for any break', () => {
    for (const progressionMode of ['standard_dp', 'dynamic_dp', 'rir_auto'] as const) {
      for (const days of [14, 27, 28, 60, 84, 400]) {
        for (const reps of [[15, 15, 15], [12, 12, 12], [9, 8, 7], [5, 4, 3]]) {
          next(60, reps, days, { progressionMode }).sets.forEach((s) => {
            expect(s.weightKg).toBeLessThanOrEqual(60);
            expect(s.weightKg).toBeGreaterThanOrEqual(45);
            // Never more than last time or than the range asks for
            expect(s.reps).toBeLessThanOrEqual(Math.max(12, Math.max(...reps)));
          });
        }
      }
    }
  });

  it('bodyweight: fewer repetitions instead of less weight', () => {
    const p = next(0, [10, 10, 9], 90, {}, ex('ex-wide-pullup'));
    expect(values(p)).toEqual(['0x8', '0x8', '0x7']);
  });

  const session = (id: string, day: string): WorkoutSession => ({
    id, dateUtc: `${day}T17:00:00.000Z`, completedAt: `${day}T18:00:00.000Z`, type: 'gym', isDeload: false,
    updatedAt: '', isDeleted: false,
  });
  const byId = (...s: WorkoutSession[]) => new Map(s.map((x) => [x.id, x]));

  it('counts the gap without training, not the age of the sets', () => {
    // Twice a week on a four day plan: this exercise comes every two weeks, that is no break
    const regular = byId(session('s', '2026-03-02'), session('b', '2026-03-05'), session('c', '2026-03-09'), session('d', '2026-03-12'));
    expect(trainingBreakDays(logs(100, [12]), regular, new Date('2026-03-16T17:00:00Z'))).toBe(4);
    // The second workout after coming back still remembers the break
    const back = byId(session('s', '2026-01-05'), session('b', '2026-03-10'));
    expect(trainingBreakDays(logs(100, [12]), back, new Date('2026-03-12T17:00:00Z'))).toBe(64);
    expect(trainingBreakDays([], back)).toBe(0);
  });
});

describe('swapping', () => {
  it('always trains the same muscle', () => {
    for (const current of all) {
      const list = findSwapCandidates({ currentExercise: current, allExercises: all, historicalExerciseIds: new Set() });
      for (const { exercise } of list) {
        expect([exercise.primaryMuscle, ...exercise.secondaryMuscles]).toContain(current.primaryMuscle);
      }
    }
  });

  it('leg extension: a compound for the same muscle, not another machine for other muscles', () => {
    const names = findSwapCandidates({
      currentExercise: ex('ex-leg-extension'), allExercises: all, historicalExerciseIds: new Set(),
    }).map((c) => c.exercise.id);
    expect(names).toContain('ex-leg-press');
    expect(names).not.toContain('ex-adductors');
  });
});

describe('assisted pull-up: more kilos are more help', () => {
  it('does not make the first pull-up harder in a deload', () => {
    const first = (exercise: Exercise, isDeload: boolean) => values(buildExerciseProgression({
      exercise, planExercise: plan({ exerciseId: exercise.id, initialWeightKg: 40 }), lastSessionWorkLogs: [], isDeload,
    }));
    expect(first(ex('ex-assisted-pullup'), true)).toEqual(['40x8', '40x8']);
    expect(first(press, true)).toEqual(['35x8', '35x8']);
    expect(first(press, false)).toEqual(['40x8', '40x8', '40x8']);
  });

  it('uses the easier available step when the machine lacks the requested assistance', () => {
    const onMachine = (steps: number[], exercise = ex('ex-assisted-pullup')) => buildExerciseProgression({
      exercise, planExercise: plan({ exerciseId: exercise.id, targetSets: 1, initialWeightKg: 40 }),
      lastSessionWorkLogs: [], isDeload: false,
      gymProfile: { id: 'g', name: 'g', updatedAt: '', isDeleted: false,
        exerciseOverrides: { [exercise.id]: { available: true, weightStepsKg: steps } } },
    });
    expect(onMachine([35, 50]).sets[0].weightKg).toBe(50);
    expect(onMachine([30, 35]).sets[0].weightKg).toBe(35);
    const exact = onMachine([35, 40, 50]);
    expect(exact.sets[0].weightKg).toBe(40);
    expect(exact.summaryExplanation).not.toContain('nicht gibt');
    expect(onMachine([30, 45], press).sets[0].weightKg).toBe(30);
    expect(onMachine([35, 50], press).sets[0].weightKg).toBe(35);
    expect(onMachine([35, 40, 50], press).sets[0].weightKg).toBe(40);
  });

  it('never changes the help by itself', () => {
    const assisted = ex('ex-assisted-pullup');
    expect(values(next(45, [12, 12, 12], 0, {}, assisted))).toEqual(['45x12', '45x12', '45x12']);
    expect(values(next(45, [9, 8, 6], 0, {}, assisted))).toEqual(['45x10', '45x9', '45x7']);
    const deload = buildExerciseProgression({
      exercise: assisted, planExercise: plan(), lastSessionWorkLogs: logs(45, [10, 10, 10]), isDeload: true,
    });
    expect(deload.sets.every((s) => s.weightKg === 45)).toBe(true);
  });
});

describe('warm-ups', () => {
  const today = (todayKg: number, plannedForKg = 140) =>
    warmupsForToday({
      warmups: [{ weightKg: 60, reps: 7 }, { weightKg: 100, reps: 8 }], plannedForKg, todayKg, exercise: press,
    }).map((w) => w.weightKg);

  it('grow and shrink with the working weight', () => {
    expect(today(140)).toEqual([60, 100]);
    expect(today(180)).toEqual([75, 130]);
    expect(today(100)).toEqual([45, 70]);
  });

  it('are always lighter than the working set and never lighter than the empty bar', () => {
    const rdl = ex('ex-romanian-deadlift');
    for (let kg = 20; kg <= 200; kg += 2.5) {
      const list = warmupsForToday({
        warmups: [{ weightKg: 10, reps: 8 }, { weightKg: 15, reps: 4 }], plannedForKg: 20, todayKg: kg, exercise: rdl,
      });
      for (const w of list) {
        expect(w.weightKg).toBeLessThan(kg);
        expect(w.weightKg).toBeGreaterThanOrEqual(20);
      }
    }
  });

  it('a new plan starts light, and only compounds warm up', () => {
    for (const equipmentPreference of ['maschinen_kabel', 'gemischt', 'freihantel'] as const) {
      const { days } = buildGuidedPlan({ name: '', daysPerWeek: 4, equipmentPreference, availableExercises: all });
      for (const pe of days.flatMap((d) => d.exercises)) {
        const e = ex(pe.exerciseId);
        expect(pe.initialWeightKg).toBe(startWeightKg(e));
        expect(pe.initialWeightKg).toBeLessThanOrEqual(40);
        if (!e.isCompound) expect(pe.warmupSets).toHaveLength(0);
      }
    }
  });
});

describe('what Kilo says about its numbers', () => {
  const draft = (
    done: [number, number][],
    o: Partial<ActiveWorkoutExerciseDraft> = {},
    prev?: [number, number][]
  ): ActiveWorkoutExerciseDraft => ({
    planDayExerciseId: 'p', plannedExerciseId: press.id, exerciseId: press.id, orderIndex: 0, targetSets: done.length,
    repMin: 8, repMax: 12, targetRir: 2, progressionMode: 'dynamic_dp', restSec: 120, progressionExplanation: '',
    sets: done.map(([kg, reps], i): ActiveWorkoutSetDraft => ({
      id: `s${i}`, setIndex: i + 1, setType: 'work', weightKg: String(kg), reps: String(reps), targetWeightKg: kg,
      targetReps: reps, targetRir: 2, previousLabel: '', completed: true,
      previousWeightKg: prev?.[i]?.[0], previousReps: prev?.[i]?.[1],
    })),
    ...o,
  });

  it('says what was taken over from last time', () => {
    const line = (now: [number, number][], prev: [number, number][]) => takenOverLine(draft(now, {}, prev));
    expect(line([[60, 10], [60, 9]], [[60, 9], [60, 8]])).toBe('Wie letztes Mal, eine Wiederholung mehr.');
    expect(line([[60, 12], [60, 9]], [[60, 12], [60, 8]])).toBe('Wie letztes Mal, eine Wiederholung mehr in Satz 2.');
    expect(line([[60, 12], [60, 9]], [[60, 12], [60, 9]])).toBe('Genau wie letztes Mal.');
    expect(line([[65, 8], [60, 9]], [[60, 12], [60, 8]])).toBeUndefined();
    expect(takenOverLine(draft([[60, 8]]))).toBeUndefined();
  });

  it('says what follows from today', () => {
    const say = (done: [number, number][], o = {}, deload = false) => nextTime(draft(done, o), press, deload);
    expect(say([[60, 12], [60, 12]])).toEqual({ text: 'Nächstes Mal 65 kg', heavier: true });
    expect(say([[60, 12], [60, 10]])).toEqual({ text: 'Nächstes Mal Satz 1 mit 65 kg', heavier: true });
    expect(say([[60, 10], [60, 9]])).toEqual({ text: 'Nächstes Mal mehr Wiederholungen', heavier: false });
    expect(say([[60, 6], [60, 5]])).toEqual({ text: 'Nächstes Mal 55 kg', heavier: false });
    expect(say([[60, 12]], {}, true)).toBeUndefined();
    expect(say([[60, 12]], { isAdHoc: true })).toBeUndefined();
    expect(say([[60, 12]], { exerciseId: 'other' })).toBeUndefined();
  });

  it('keeps its word: the next workout suggests exactly that', () => {
    for (const progressionMode of ['standard_dp', 'dynamic_dp', 'rir_auto'] as const) {
      for (const reps of [[12, 12, 12], [12, 11, 9], [10, 9, 8], [7, 6, 5], [15, 15, 15]]) {
        const said = nextTime(draft(reps.map((r) => [60, r]), { progressionMode }), press, false)!;
        const then = next(60, reps, 0, { progressionMode });
        expect(said.heavier).toBe(then.sets.some((s) => s.weightKg > 60));
        const kg = said.text.match(/([\d,]+) kg/)?.[1];
        if (kg) expect(then.sets.map((s) => s.weightKg)).toContain(Number(kg.replace(',', '.')));
      }
    }
  });
});
