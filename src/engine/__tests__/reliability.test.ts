import { describe, expect, it } from 'vitest';
import type {
  ActiveWorkoutExerciseDraft,
  ActiveWorkoutSetDraft,
  AppSettings,
  Exercise,
  PlanDay,
  PlanDayExercise,
  ProgressionMode,
  SetLog,
  WorkoutSession,
} from '../../types/domain';
import { toLocalDateKey } from '../externalLoad';
import { describeBackup } from '../fitnotesImport';
import { latestReferenceLogs, ownHistoryDayId } from '../lastSession';
import { analyzeExerciseTrend, calculateRirAdjustedE1rm, generateSilverLinings } from '../plateau';
import { buildExerciseProgression, weightGainLabel } from '../progression';
import { detectRepeatedSwaps } from '../swap';
import { buildWeekSchedule, findPlannedIncrease, getMondayOfWeek, movePlanDayForWeek } from '../weekSchedule';
import {
  removeSetFromDraft,
  restoreExerciseInDraft,
  restoreSetInDraft,
  missingLogs,
  resumeWorkout,
  scaleWarmups,
  splitForSwap,
  workoutEnd,
} from '../workoutDraft';
import { enteredValues } from '../entry';

const exercise = (o: Partial<Exercise> = {}): Exercise => ({
  id: 'e', name: 'Übung', movementPattern: 'horizontal_push', isCompound: true, isBodyweight: false,
  primaryMuscle: 'Brust', secondaryMuscles: [], sfrTier: 'high', gripDemand: 'low', defaultRestSec: 120,
  minIncrementKg: 2.5, isCustom: false, isExcluded: false, updatedAt: '', isDeleted: false, ...o,
});
const planned = (o: Partial<PlanDayExercise> = {}): PlanDayExercise => ({
  id: 'p', exerciseId: 'e', warmupSets: [], targetSets: 3, repMin: 8, repMax: 12, targetRir: 2,
  progressionMode: 'dynamic_dp', orderIndex: 0, initialWeightKg: 80, ...o,
});
const day = (id: string, o: Partial<PlanDay> = {}): PlanDay => ({
  id, planId: 'plan', name: id, orderIndex: 0, exercises: [planned()], updatedAt: '', isDeleted: false, ...o,
});
type Sets = [kg: number, reps: number, rir?: number][];

/** A small training log: `add(day of the year, sets)`. */
function diary() {
  const setLogs: SetLog[] = [];
  const sessionsById = new Map<string, WorkoutSession>();
  return {
    setLogs,
    sessionsById,
    add(dayNo: number, sets: Sets, o: Partial<WorkoutSession> = {}) {
      const id = `s${sessionsById.size}`;
      const dateUtc = new Date(2026, 0, dayNo, 18).toISOString();
      sessionsById.set(id, {
        id, dateUtc, type: 'gym', isDeload: false, completedAt: dateUtc, updatedAt: dateUtc, isDeleted: false, ...o,
      });
      sets.forEach(([weightKg, reps, rir], i) =>
        setLogs.push({
          id: `${id}-${i}`, sessionId: id, exerciseId: 'e', plannedExerciseId: 'e', setIndex: i + 1, setType: 'work',
          weightKg, reps, rir, e1rmEst: calculateRirAdjustedE1rm(weightKg, reps, rir), updatedAt: dateUtc, isDeleted: false,
        })
      );
      return id;
    },
    ref(o: { planDayId?: string } = {}) {
      return latestReferenceLogs({ exerciseId: 'e', setLogs, sessionsById, ...o });
    },
    next(p: Partial<PlanDayExercise> = {}, e: Partial<Exercise> = {}, isDeload = false) {
      return buildExerciseProgression({
        exercise: exercise(e), planExercise: planned(p), lastSessionWorkLogs: this.ref(), isDeload,
      });
    },
  };
}
const short = (r: { sets: { weightKg: number; reps: number }[] }) => r.sets.map((s) => `${s.weightKg}x${s.reps}`).join(' ');

describe('a deload is a detour, not a step back', () => {
  it('the next normal workout goes on where the last normal one ended', () => {
    const d = diary();
    d.add(1, [[100, 12], [100, 11], [100, 10]]);
    expect(short(d.next({}, {}, true))).toBe('90x8 90x8');
    d.add(5, [[90, 8], [90, 8]], { isDeload: true });
    expect(short(d.next())).toBe('102.5x8 100x12 100x11');
    // A second deload does not get lighter and lighter
    expect(short(d.next({}, {}, true))).toBe('90x8 90x8');
  });
  it('"Steigerung eingeplant" uses the same starting point', () => {
    const d = diary();
    d.add(1, [[100, 12], [100, 12], [100, 12]]);
    d.add(5, [[90, 8], [90, 8]], { isDeload: true });
    const inc = findPlannedIncrease({
      planDay: day('a'), exercisesById: new Map([['e', exercise()]]), sessions: [...d.sessionsById.values()], setLogs: d.setLogs,
      now: new Date(2026, 0, 8),
    });
    expect(inc).toMatchObject({ weightKg: 102.5, previousKg: 100 });
  });
  it('after a long break the light session is the new start', () => {
    const d = diary();
    d.add(1, [[100, 12]]);
    d.add(60, [[90, 8], [90, 8]], { isDeload: true });
    expect(d.ref().map((l) => l.weightKg)).toEqual([90, 90]);
  });
  it('is not praised as an increase afterwards', () => {
    const d = diary();
    d.add(1, [[100, 10]]);
    d.add(5, [[90, 8]], { isDeload: true });
    const id = d.add(9, [[100, 10]]);
    const praise = generateSilverLinings({
      session: d.sessionsById.get(id)!, sessionLogs: d.setLogs.filter((l) => l.sessionId === id), historicalLogs: d.setLogs,
      exercisesById: new Map([['e', exercise()]]), weeklyMuscleVolumes: [], sessionsById: d.sessionsById,
    });
    expect(praise).toEqual([]);
  });
});

describe('which session counts as "last time"', () => {
  it('ignores deleted and unfinished workouts and hands a failed attempt over behind the lifted sets', () => {
    const d = diary();
    d.add(1, [[80, 10]]);
    d.add(2, [[200, 10]], { isDeleted: true });
    d.add(3, [[200, 10]], { completedAt: undefined });
    d.add(4, [[200, 0]]);
    expect(d.ref().map((l) => [l.weightKg, l.reps])).toEqual([[80, 10], [200, 0]]);
  });
  it('heavy and light days of one exercise keep their own weights', () => {
    const heavy = day('heavy', { exercises: [planned({ repMin: 5, repMax: 8 })] });
    const light = day('light', { exercises: [planned({ repMin: 12, repMax: 15 })] });
    const days = [heavy, light];
    expect(ownHistoryDayId('e', 'heavy', days)).toBe('heavy');
    expect(ownHistoryDayId('e', 'heavy', [heavy, day('b', { exercises: heavy.exercises })])).toBeUndefined();
    const d = diary();
    d.add(1, [[100, 7]], { planDayId: 'heavy' });
    d.add(4, [[75, 13]], { planDayId: 'light' });
    expect(d.ref({ planDayId: 'heavy' })[0].weightKg).toBe(100);
    expect(d.ref({ planDayId: 'light' })[0].weightKg).toBe(75);
    expect(d.ref()[0].weightKg).toBe(75);
  });
});

describe('suggestions make sense in odd cases', () => {
  const one = (sets: Sets, p: Partial<PlanDayExercise> = {}, e: Partial<Exercise> = {}, deload = false) => {
    const d = diary();
    d.add(1, sets);
    return d.next(p, e, deload);
  };
  it('added weight on bodyweight exercises really goes up', () => {
    const p = { repMin: 4, repMax: 6 };
    const e = { isBodyweight: true, minIncrementKg: 0 };
    expect(short(one([[5, 6], [5, 6], [5, 5]], p, e))).toBe('7.5x4 7.5x4 5x6');
    expect(short(one([[5, 6], [0, 6], [0, 5]], p, e))).toBe('7.5x4 0x7 0x6');
    expect(short(one([[5, 6], [5, 6], [5, 6]], { ...p, progressionMode: 'standard_dp' }, e))).toBe('7.5x4 7.5x4 7.5x4');
  });
  it('a corrected first set does not decide the next workout', () => {
    const p: Partial<PlanDayExercise> = { progressionMode: 'standard_dp' };
    expect(short(one([[40, 12], [60, 12], [60, 12]], p))).toBe('60x12 60x12 60x12');
    expect(short(one([[100, 5], [80, 10], [80, 10]], p))).toBe('80x11 80x11 80x11');
  });
  it('bridging a big step asks one repetition more than the weakest set', () => {
    expect(short(one([[10, 15], [10, 12], [10, 12]], { progressionMode: 'standard_dp' }, { minIncrementKg: 2 }))).toBe('10x13 10x13 10x13');
  });
  it('never suggests 0 kg for a weighted exercise and says so at the lowest weight', () => {
    const r = one([[2.5, 6], [2.5, 6], [2.5, 6]]);
    expect(short(r)).toBe('2.5x8 2.5x8 2.5x8');
    expect(r.summaryExplanation).toContain('leichter geht es am Gerät nicht');
  });
  it('a set stopped early with plenty in reserve does not lower the weight', () => {
    expect(one([[80, 6, 5]]).sets[0].weightKg).toBe(80);
  });
  it('a deload names the weight it really uses', () => {
    expect(one([[10, 12]], {}, { minIncrementKg: 2 }, true).summaryExplanation).toContain('8 statt 10 kg');
    expect(one([[8.75, 12]], {}, { weightStepsKg: [3.75, 6.25, 8.75] }, true).summaryExplanation).toContain('gleichem Gewicht');
  });
  it('a general limit that was already beaten no longer holds back', () => {
    expect(one([[110, 12], [110, 12], [110, 12]], {}, { maxWeightKg: 105, minIncrementKg: 5 }).sets[0].weightKg).toBe(115);
  });
});

describe('the mark for more weight', () => {
  it('compares every set with the same set last time', () => {
    const d = diary();
    d.add(1, [[100, 12], [97.5, 10]]);
    const sets = d.next().sets;
    expect(sets.map((s) => weightGainLabel(s.weightKg, s.previousWeightKg))).toEqual(['+2,5 kg', undefined, undefined]);
    expect(d.next({}, {}, true).sets.map((s) => weightGainLabel(s.weightKg, s.previousWeightKg))).toEqual([undefined, undefined]);
  });
  it('says nothing for the same or less weight', () => {
    expect(weightGainLabel(80, 80)).toBeUndefined();
    expect(weightGainLabel(77.5, 80)).toBeUndefined();
    expect(weightGainLabel(190, 180)).toBe('+10 kg');
  });
});

describe('many weeks of training', () => {
  const modes: ProgressionMode[] = ['standard_dp', 'dynamic_dp', 'rir_auto'];
  const devices: Partial<Exercise>[] = [
    { minIncrementKg: 2.5 }, { minIncrementKg: 5 }, { minIncrementKg: 1.25 },
    { weightStepsKg: [40, 47, 54, 61, 68, 75, 82, 89, 96, 103, 110] }, { minIncrementKg: 2.5, maxWeightKg: 70 },
  ];
  it.each(modes)('%s: gets stronger, only real weights, hardly ever a false alarm', (progressionMode) => {
    // Many different people: one lucky or unlucky run says nothing about false alarms
    const runs = devices.flatMap((device) => Array.from({ length: 12 }, (_, i) => ({ device, first: 11 + i * 7919 })));
    let alarms = 0;
    for (const { device, first } of runs) {
      let seed = first;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const d = diary();
      const start = device.weightStepsKg?.[1] ?? 50;
      let max = start * 1.5;
      let fatigue = 0;
      for (let i = 0; i < 80; i++) {
        max *= 1.004;
        const isDeload = i % 12 === 11;
        const plan = d.next({ progressionMode, initialWeightKg: start }, device, isDeload);
        for (const s of plan.sets) {
          expect(Number.isFinite(s.weightKg) && s.weightKg > 0 && Number.isInteger(s.reps) && s.reps >= 1).toBe(true);
          if (device.maxWeightKg) expect(s.weightKg).toBeLessThanOrEqual(device.maxWeightKg);
          if (device.weightStepsKg) expect(device.weightStepsKg).toContain(s.weightKg);
        }
        const today = max * (0.985 + rnd() * 0.03);
        d.add(
          1 + i * 4,
          plan.sets.map((s, k) => {
            const possible = Math.floor(((today * (1 - k * 0.025)) / s.weightKg - 1) * 30);
            const reps = Math.max(1, Math.min(s.reps, possible));
            // Reserve is only entered now and then
            return [s.weightKg, reps, rnd() < 0.3 ? Math.min(3, Math.max(0, possible - reps)) : undefined];
          }),
          { isDeload }
        );
        if (analyzeExerciseTrend('e', d.setLogs, d.sessionsById).status === 'falling') fatigue++;
      }
      const last = d.ref();
      const best = Math.max(...last.map((l) => l.weightKg));
      if (device.maxWeightKg) expect(best).toBe(device.maxWeightKg);
      else expect(best).toBeGreaterThan(start * 1.1);
      alarms += fatigue;
    }
    expect(alarms / runs.length).toBeLessThan(2); // of 80 workouts
  });
  it('the step to more weight with fewer repetitions is not a standstill', () => {
    const d = diary();
    d.add(1, [[100, 11], [100, 11]]);
    d.add(5, [[100, 12], [100, 12]]);
    d.add(9, [[102.5, 8], [102.5, 8]]);
    d.add(13, [[102.5, 9], [102.5, 9]]);
    expect(analyzeExerciseTrend('e', d.setLogs, d.sessionsById).status).toBe('progressing');
    for (const n of [17, 21, 25]) d.add(n, [[102.5, 9], [102.5, 9]]);
    expect(analyzeExerciseTrend('e', d.setLogs, d.sessionsById).status).toBe('standing_still');
  });
  it('"less than before" ends with the deload and for exercises no longer trained', () => {
    const d = diary();
    [12, 12, 12, 9, 8].forEach((reps, i) => d.add(1 + 4 * i, [[100, reps]]));
    const falling = (now?: Date) => analyzeExerciseTrend('e', d.setLogs, d.sessionsById, now).status === 'falling';
    expect(falling(new Date(2026, 0, 18))).toBe(true);
    expect(falling(new Date(2026, 2, 18))).toBe(false);
    d.add(20, [[90, 8]], { isDeload: true });
    expect(falling(new Date(2026, 0, 21))).toBe(false);
  });
});

describe('changing a running workout', () => {
  const set = (id: string, o: Partial<ActiveWorkoutSetDraft> = {}): ActiveWorkoutSetDraft => ({
    id, setIndex: 1, setType: 'work', weightKg: '80', reps: '10', targetWeightKg: 80, targetReps: 10, targetRir: 2,
    previousLabel: '—', completed: false, ...o,
  });
  const draft = (id: string, sets: ActiveWorkoutSetDraft[]): ActiveWorkoutExerciseDraft => ({
    planDayExerciseId: id, plannedExerciseId: 'e', exerciseId: 'e', orderIndex: 0, targetSets: 3, repMin: 8, repMax: 12,
    targetRir: 2, progressionMode: 'dynamic_dp', restSec: 90, sets, progressionExplanation: '',
  });
  it('an empty field means the suggestion, never 0', () => {
    expect(enteredValues(set('a', { weightKg: '', reps: ' ' }))).toEqual({ weightKg: 80, reps: 10 });
    expect(enteredValues(set('a', { weightKg: '82,5', reps: '0' }))).toEqual({ weightKg: 82.5, reps: 0 });
  });
  it('undoing a deleted set keeps what was ticked in between', () => {
    const sets = [set('a'), set('b'), set('c')];
    const later = removeSetFromDraft(sets, 'a').map((s) => (s.id === 'b' ? { ...s, completed: true } : s));
    const back = restoreSetInDraft(later, sets[0], 0);
    expect(back.map((s) => [s.id, s.setIndex, s.completed])).toEqual([['a', 1, false], ['b', 2, true], ['c', 3, false]]);
    expect(restoreSetInDraft(back, sets[0], 0)).toBe(back);
  });
  it('undoing a removed exercise puts it back in its place', () => {
    const [a, b, c] = ['a', 'b', 'c'].map((id) => draft(id, []));
    expect(restoreExerciseInDraft([a, c], b, 1).map((e) => [e.planDayExerciseId, e.orderIndex])).toEqual([['a', 0], ['b', 1], ['c', 2]]);
  });
  it('swapping keeps finished sets and hands over only the open ones', () => {
    const { kept, openWorkSets } = splitForSwap(draft('a', [set('w', { setType: 'warmup', completed: true }), set('1', { completed: true }), set('2'), set('3')]));
    expect(kept?.sets.map((s) => s.id)).toEqual(['w', '1']);
    expect(openWorkSets).toBe(2);
    expect(splitForSwap(draft('a', [set('1'), set('2')]))).toEqual({ openWorkSets: 2 });
    expect(splitForSwap(draft('a', [set('w', { setType: 'warmup' })])).openWorkSets).toBe(0);
  });
  it('warm-up weights fit the new exercise', () => {
    const snap = (kg: number) => Math.round(kg / 2) * 2;
    expect(scaleWarmups([{ weightKg: 60 }, { weightKg: 100 }], 140, 30, snap).map((w) => w.weightKg)).toEqual([12, 22]);
    expect(scaleWarmups([{ weightKg: 60 }], 140, 0, snap)[0].weightKg).toBe(0);
  });
  it('a session swapped halfway still counts for the lasting swap', () => {
    const d = diary();
    for (const n of [1, 5, 9]) {
      const id = d.add(n, [[80, 10], [30, 10]]);
      d.setLogs.find((l) => l.id === `${id}-1`)!.exerciseId = 'neu';
    }
    const current = d.setLogs.filter((l) => l.sessionId === 's2');
    expect(detectRepeatedSwaps({ currentSessionLogs: current, allSetLogs: d.setLogs, sessionsById: d.sessionsById })).toHaveLength(1);
  });
  describe('opening the app again', () => {
    const running = (exercises: ActiveWorkoutExerciseDraft[]) =>
      ({ sessionId: 's0', planDayId: 'd', planDayName: 'D', gymProfileId: 'g', isDeload: false, startedAt: '', exercises });
    it('a finished or discarded workout does not come back', () => {
      const d = diary();
      d.add(1, []);
      const session = d.sessionsById.get('s0')!;
      expect(resumeWorkout(running([]), session, [])).toBeNull();
      expect(resumeWorkout(running([]), { ...session, completedAt: undefined, isDeleted: true }, [])).toBeNull();
      expect(resumeWorkout(running([]), { ...session, completedAt: undefined }, [])).not.toBeNull();
    });
    it('sets saved in the last moment are ticked, taken back ones are open', () => {
      const d = diary();
      d.add(1, [[80, 10], [82.5, 9, 1], [80, 8]]);
      const [l1, l2, l3] = d.setLogs;
      l1.isDeleted = true;
      const open = { ...d.sessionsById.get('s0')!, completedAt: undefined };
      const saved = running([draft('a', [set('1', { completed: true, setLogId: l1.id }), set('2', { setIndex: 2 })])]);
      const back = resumeWorkout(saved, open, [l1, l2, l3])!;
      expect(back.exercises[0].sets.map((s) => [s.setIndex, s.completed, s.weightKg, s.reps, s.rir, s.setLogId])).toEqual([
        [1, true, '80', '8', undefined, l3.id],
        [2, true, '82.5', '9', 1, l2.id],
      ]);
      // Nothing to correct: the same as before
      expect(resumeWorkout(back, open, [l1, l2, l3])).toEqual(back);
    });
    it('a ticked set the phone refused to store is handed over again, exactly once', () => {
      const d = diary();
      d.add(1, [[80, 10]]);
      const [stored] = d.setLogs;
      const workout = running([
        draft('a', [
          set('1', { completed: true, setLogId: stored.id }),
          set('2', { setIndex: 2, completed: true, setLogId: 'lost', weightKg: '82,5', reps: '9', rir: 1 }),
          set('3', { setIndex: 3 }),
        ]),
      ]);
      const missing = missingLogs(workout, [stored], '2026-12-01T18:00:00.000Z');
      expect(missing.map((l) => [l.id, l.setIndex, l.weightKg, l.reps, l.rir])).toEqual([['lost', 2, 82.5, 9, 1]]);
      expect(missingLogs(workout, [stored, ...missing], '')).toEqual([]);
      // Taken back on purpose is not lost
      expect(missingLogs(workout, [stored, { ...missing[0], isDeleted: true }], '')).toEqual([]);
    });
    it('a set without a place on the screen gets one', () => {
      const d = diary();
      d.add(1, [[80, 10], [80, 9]]);
      const open = { ...d.sessionsById.get('s0')!, completedAt: undefined };
      const back = resumeWorkout(running([draft('a', [set('1')])]), open, d.setLogs)!;
      expect(back.exercises[0].sets.map((s) => [s.setIndex, s.completed, s.reps])).toEqual([[1, true, '10'], [2, true, '9']]);
    });
  });
  it('a workout that was forgotten ends with its last set', () => {
    const start = '2026-12-01T17:00:00.000Z';
    expect(workoutEnd(start, '2026-12-01T18:10:00.000Z', '2026-12-03T08:00:00.000Z')).toBe('2026-12-01T18:10:00.000Z');
    expect(workoutEnd(start, '2026-12-01T18:10:00.000Z', '2026-12-01T18:20:00.000Z')).toBe('2026-12-01T18:20:00.000Z');
    expect(workoutEnd(start, undefined, '2026-12-01T18:20:00.000Z')).toBe('2026-12-01T18:20:00.000Z');
  });
});

describe('the week never loses a workout', () => {
  const settings = (o: Partial<AppSettings> = {}) =>
    ({ id: 'default', weeklyGymTarget: 4, enableExternalLoad: false, externalLoadLabel: 'BJJ', plannedExternalSchedule: [{ dayOfWeek: 4, timeLabel: '17:00' }], ...o }) as AppSettings;
  const planDays = [1, 2, 5, 6].map((wd, i) => day(`d${i}`, { orderIndex: i, defaultWeekday: wd }));

  it('random weeks: every plan day is done, laid on a day or named for next week, done days on their date', () => {
    let seed = 5;
    const pick = (n: number) => Math.floor(((seed = (seed * 16807) % 2147483647) / 2147483647) * n);
    // Includes both clock changes of 2026 and the turn of the year
    for (const base of [new Date(2026, 2, 25), new Date(2026, 9, 21), new Date(2026, 11, 28), new Date(2026, 5, 1)]) {
      for (let run = 0; run < 150; run++) {
        const now = new Date(base.getFullYear(), base.getMonth(), base.getDate() + pick(14), pick(24), pick(60));
        const monday = getMondayOfWeek(now);
        const daysGone = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - monday.getTime()) / 86_400_000);
        const d = diary();
        for (let k = 0; k <= daysGone; k++) {
          if (pick(2) === 0) continue;
          const at = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + k, pick(2) ? 0 : 23, 30);
          d.add(1, [], { dateUtc: at.toISOString(), planDayId: `d${pick(5)}` }); // d4: not in the plan
        }
        const sessions = [...d.sessionsById.values()];
        let s = settings({ enableExternalLoad: pick(2) === 0 });
        if (pick(2)) s = { ...s, weekScheduleOverrides: movePlanDayForWeek({ fromWeekday: pick(7), targetWeekday: pick(7), planDays, sessions, settings: s, now }) };
        const week = buildWeekSchedule({ planDays, sessions, settings: s, now });
        const ahead = week.slots.filter((x) => !x.isPast || x.completedGymSession).flatMap((x) => (x.planDay ? [x.planDay.id] : []));
        const later = week.laterPlanDays.map((x) => x.planDay.id);
        expect(new Set([...ahead, ...later, ...sessions.map((x) => x.planDayId)].filter((x) => x !== 'd4')).size).toBe(4);
        expect(later.filter((x) => ahead.includes(x))).toEqual([]);
        expect(new Set(later).size).toBe(later.length);
        expect(week.slots).toHaveLength(7);
        expect(new Set(week.slots.map((x) => x.dateKey)).size).toBe(7);
        expect(week.slots.filter((x) => x.isToday)).toHaveLength(1);
        for (const ses of sessions) {
          expect(week.slots.find((x) => x.dateKey === toLocalDateKey(new Date(ses.dateUtc)))?.isCompleted).toBe(true);
        }
        for (const m of week.missedPlanDaySlots) {
          // Open on a past day = not trained since
          expect(sessions.some((x) => x.planDayId === m.planDay!.id && toLocalDateKey(new Date(x.dateUtc)) >= m.dateKey)).toBe(false);
        }
      }
    }
  });
});

describe('describeBackup', () => {
  it('counts finished workouts and rejects other files', () => {
    const d = diary();
    d.add(1, []);
    d.add(2, [], { isDeleted: true });
    expect(describeBackup(JSON.stringify({ exportedAt: '2026-12-01T10:00:00Z', workoutSessions: [...d.sessionsById.values()] }))).toEqual({ exportedAt: '2026-12-01T10:00:00Z', workouts: 1 });
    expect(describeBackup('{"a":1}')).toBeUndefined();
    expect(describeBackup('kaputt')).toBeUndefined();
  });
});
