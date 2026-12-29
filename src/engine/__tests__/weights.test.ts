import { describe, expect, it } from 'vitest';
import { SEED_EXERCISES } from '../../db/seed';
import type {
  ActiveWorkoutExerciseDraft,
  Exercise,
  GymProfile,
  PlanDayExercise,
  ProgressionMode,
  SetLog,
  WorkoutSession,
} from '../../types/domain';
import { nextTime } from '../feedback';
import { dependsOnGym, gymOfLogs, latestReferenceLogs, trainingBreakDays, wasLifted } from '../lastSession';
import {
  buildExerciseProgression,
  formatKgDe,
  getNextWeightUp,
  isAssisted,
  resolveDeviceWeightSpec,
  snapToDeviceWeight,
} from '../progression';
import { startWeightKg, warmupsForToday } from '../startWeight';

/**
 * The weight is what one has to be able to trust. Whole training careers with every exercise, every
 * kind of progression, breaks, deloads, two gyms and sloppy sets, and after every single workout
 * the same promises are checked.
 */

const all: Exercise[] = SEED_EXERCISES.map((e) => ({
  ...e, isCustom: false, isExcluded: false, updatedAt: '', isDeleted: false,
}));
const MODES: ProgressionMode[] = ['standard_dp', 'dynamic_dp', 'rir_auto'];
const DAY = 86_400_000;
const gym = (id: string, o: Partial<GymProfile> = {}): GymProfile => ({
  id, name: id, exerciseOverrides: {}, updatedAt: '', isDeleted: false, ...o,
});

function random(first: number) {
  let seed = first;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

const onDevice = (kg: number, ex: Exercise, g: GymProfile) =>
  Math.abs(snapToDeviceWeight(kg, resolveDeviceWeightSpec(ex, g)) - kg) < 1e-6;

describe('every weight Kilo ever suggests', () => {
  it.each(MODES)('%s: keeps all promises for every exercise over a whole career', (progressionMode) => {
    let checked = 0;
    let raised = 0;
    let refused = 0;
    all.forEach((exercise, n) => {
      const rnd = random(101 + n * 7919);
      const spec0 = resolveDeviceWeightSpec(exercise);
      // The second gym has other machines: coarser stacks, some of them with a limit
      const gyms = [
        gym('a'),
        gym('b', {
          exerciseOverrides: exercise.isBodyweight
            ? {}
            : { [exercise.id]: { available: true, minIncrementKg: Math.max(5, spec0.minIncrementKg), maxWeightKg: 80 } },
        }),
      ];
      const setLogs: SetLog[] = [];
      const sessionsById = new Map<string, WorkoutSession>();
      const planExercise: PlanDayExercise = {
        id: 'p', exerciseId: exercise.id, targetSets: 3, repMin: 8, repMax: 12, targetRir: 1, progressionMode,
        orderIndex: 0, initialWeightKg: startWeightKg(exercise),
        warmupSets: [{ weightKg: startWeightKg(exercise) * 0.5, reps: 8 }, { weightKg: startWeightKg(exercise) * 0.75, reps: 4 }],
      };
      let time = new Date(2026, 0, 5, 18).getTime();
      const strength = new Map([['a', Math.max(30, startWeightKg(exercise) * 1.6)], ['b', Math.max(24, startWeightKg(exercise) * 1.1)]]);
      let promised: { text: string; gymId: string } | undefined;

      for (let i = 0; i < 60; i++) {
        // Mostly every four days, now and then a real break
        const pause = rnd() < 0.08 ? 14 + Math.floor(rnd() * 120) : 3 + Math.floor(rnd() * 4);
        time += pause * DAY;
        const now = new Date(time);
        const g = gyms[rnd() < 0.2 ? 1 : 0];
        const isDeload = rnd() < 0.08;
        const reference = latestReferenceLogs({
          exerciseId: exercise.id, setLogs, sessionsById, gymProfileId: dependsOnGym(exercise) ? g.id : undefined,
        });
        const last = reference.filter(wasLifted);
        const failed = reference.filter((l) => !wasLifted(l));
        const breakDays = trainingBreakDays(last, sessionsById, now);
        const { elsewhere, otherGym } = gymOfLogs(last, sessionsById, exercise, g.id);
        const plan = buildExerciseProgression({
          exercise, planExercise, lastSessionWorkLogs: reference, gymProfile: g, isDeload, breakDays, elsewhere, otherGym,
        });
        const spec = resolveDeviceWeightSpec(exercise, g);
        const where = `${exercise.name}, ${progressionMode}, Training ${i}: ${JSON.stringify(plan)}`;
        const text = plan.summaryExplanation;

        for (const s of plan.sets) {
          checked++;
          // A set left out goes by the one after it, the last one by the one before
          const before = last.find((l) => l.setIndex >= s.setIndex) ?? last[last.length - 1];

          // A weight that exists on this machine, within its limit
          expect(Number.isFinite(s.weightKg) && s.weightKg >= 0, where).toBe(true);
          // (lifted here before: then it exists here, and the steps start from it)
          const ownSteps = (elsewhere || last.length === 0) && Boolean(g.exerciseOverrides[exercise.id]);
          const fromLogged = last.some((l) => {
            const steps = (s.weightKg - l.weightKg) / (spec.minIncrementKg || 2.5);
            return Math.abs(steps - Math.round(steps)) < 1e-6;
          });
          expect(onDevice(s.weightKg, exercise, g) || (!ownSteps && fromLogged), where).toBe(true);
          if (!exercise.isBodyweight) expect(s.weightKg, where).toBeGreaterThan(0);
          if (spec.maxWeightKg) expect(s.weightKg, where).toBeLessThanOrEqual(spec.maxWeightKg);
          if (/Langhantel/.test(exercise.name)) expect(s.weightKg, where).toBeGreaterThanOrEqual(20);
          expect(Number.isInteger(s.reps) && s.reps >= 1 && s.reps <= 40, where).toBe(true);
          if (!before) continue;

          // Never heavier after a break, in a new gym or in a deload
          const heaviest = Math.max(...last.map((l) => l.weightKg));
          const lightest = getNextWeightUp(0, spec);
          if (isDeload || otherGym || breakDays >= 14) {
            expect(s.weightKg, where).toBeLessThanOrEqual(Math.max(heaviest, exercise.isBodyweight ? 0 : lightest));
          }

          // (A deload gives all sets one weight, checked above)
          if (s.weightKg > before.weightKg + 1e-6 && !isAssisted(exercise) && !isDeload) {
            raised++;
            // More weight only after enough repetitions or with more in reserve than planned …
            // (the lightest one this gym has, instead of a still lighter one)
            if (s.weightKg === lightest && text.includes(`${formatKgDe(lightest)} kg, weil es`)) continue;
            const evidence =
              progressionMode === 'standard_dp'
                ? last.filter((l) => l.reps >= planExercise.repMax || l.weightKg >= s.weightKg).length > 0
                : before.reps >= planExercise.repMax || (before.rir ?? 0) > planExercise.targetRir;
            expect(evidence, where).toBe(true);
            // … never after a set without reserve …
            if (progressionMode !== 'standard_dp') expect(before.rir ?? 1, where).toBeGreaterThanOrEqual(1);
            // … one step at a time (by reserve at most 12 %) …
            if (progressionMode === 'dynamic_dp') {
              expect(s.weightKg, where).toBeLessThanOrEqual(getNextWeightUp(before.weightKg, spec) + 1e-6);
            } else if (progressionMode === 'rir_auto') {
              expect(
                s.weightKg <= getNextWeightUp(before.weightKg, spec) + 1e-6 || s.weightKg <= before.weightKg * 1.12 + 1e-6,
                where
              ).toBe(true);
            }
            // … and always with the reason and the number in words
            expect(plan.isReason, where).toBe(true);
          }
          if (s.weightKg < before.weightKg - 1e-6) expect(plan.isReason, where).toBe(true);
        }

        // What did not move once is not asked for again in the same set
        for (const f of failed) {
          const s = plan.sets.find((x) => x.setIndex === f.setIndex);
          const isLightest = f.weightKg <= getNextWeightUp(0, spec) + 1e-6 || f.weightKg <= (spec.minWeightKg ?? 0);
          if (!s || f.weightKg === 0 || isLightest || isAssisted(exercise)) continue;
          refused++;
          if (progressionMode !== 'standard_dp') expect(s.weightKg, `${f.weightKg} x 0 / ${where}`).toBeLessThan(f.weightKg);
        }

        // Every „X kg“ the text says is a real one: of today or of last time, or the next step
        if (plan.isReason && last.length > 0) {
          const known = [
            ...plan.sets.map((s) => s.weightKg), ...reference.map((l) => l.weightKg),
            ...last.map((l) => getNextWeightUp(l.weightKg, spec)), spec.maxWeightKg ?? -1,
          ].map(formatKgDe);
          for (const [, kg] of text.matchAll(/weil es ([\d,]+) kg in diesem Studio nicht gibt/g)) known.push(kg);
          for (const [, kg] of text.matchAll(/([\d,]+)(?: statt [\d,]+)? kg/g)) expect(known, where).toContain(kg);
        }
        // „Nächstes Mal 60 kg“ was no empty promise (after four weeks a deload is the new start)
        const fromDeload = last.length > 0 && sessionsById.get(last[0].sessionId)!.isDeload;
        if (promised && promised.gymId === g.id && !isDeload && breakDays < 14 && !otherGym && !fromDeload) {
          const kg = promised.text.match(/([\d,]+) kg/)?.[1];
          if (kg) expect(plan.sets.map((s) => formatKgDe(s.weightKg)), `${promised.text} / ${where}`).toContain(kg);
        }

        // Warm-ups: real weights, getting heavier, always below the working set
        const warm = warmupsForToday({
          warmups: planExercise.warmupSets, plannedForKg: planExercise.initialWeightKg!, todayKg: plan.sets[0].weightKg,
          exercise, gymProfile: g,
        }).map((w) => w.weightKg);
        if (!exercise.isBodyweight && !isAssisted(exercise)) {
          warm.forEach((kg, k) => {
            expect(kg, where).toBeLessThan(plan.sets[0].weightKg);
            expect(onDevice(kg, exercise, g), where).toBe(true);
            if (k > 0) expect(kg, where).toBeGreaterThanOrEqual(warm[k - 1]);
          });
        }

        // The workout itself: good and bad days, now and then a set left out, stopped early, too heavy
        // or not lifted once
        const nothingMoves = rnd() < 0.03;
        const id = `s${i}`;
        const date = now.toISOString();
        sessionsById.set(id, {
          id, dateUtc: date, type: 'gym', gymProfileId: g.id, isDeload, completedAt: date, updatedAt: '', isDeleted: false,
        });
        const max = strength.get(dependsOnGym(exercise) ? g.id : 'a')! * (0.94 + rnd() * 0.1);
        strength.set('a', strength.get('a')! * 1.003);
        const done: SetLog[] = [];
        plan.sets.forEach((s, k) => {
          if (k > 0 && rnd() < 0.05) return;
          const possible = exercise.isBodyweight || isAssisted(exercise)
            ? 8 + Math.floor(rnd() * 6)
            : Math.max(0, Math.floor(((max * (1 - k * 0.03)) / Math.max(1, s.weightKg) - 1) * 30));
          const failedNow = nothingMoves || (k > 0 && rnd() < 0.03);
          const reps = failedNow ? 0 : Math.max(1, Math.min(s.reps + (rnd() < 0.1 ? 2 : 0), possible) - (rnd() < 0.05 ? 3 : 0));
          done.push({
            id: `${id}-${k}`, sessionId: id, exerciseId: exercise.id, plannedExerciseId: exercise.id, setIndex: k + 1,
            setType: 'work', weightKg: s.weightKg, reps, rir: rnd() < 0.4 ? Math.max(0, Math.min(3, possible - reps)) : undefined,
            e1rmEst: 0, updatedAt: '', isDeleted: false,
          });
        });
        setLogs.push(...done);
        const said = nextTime(
          {
            planDayExerciseId: 'p', plannedExerciseId: exercise.id, exerciseId: exercise.id, orderIndex: 0, targetSets: 3,
            repMin: 8, repMax: 12, targetRir: 1, progressionMode, restSec: 90, progressionExplanation: '',
            sets: done.map((l) => ({
              id: l.id, setIndex: l.setIndex, setType: 'work', weightKg: String(l.weightKg), reps: String(l.reps),
              targetWeightKg: l.weightKg, targetReps: l.reps, targetRir: 1, previousLabel: '', rir: l.rir, completed: true,
            })),
          } satisfies ActiveWorkoutExerciseDraft,
          exercise, isDeload, g
        );
        promised = said ? { text: said.text, gymId: g.id } : isDeload ? promised : undefined;
      }
    });
    expect(checked).toBeGreaterThan(9000);
    expect(raised).toBeGreaterThan(300);
    expect(refused).toBeGreaterThan(100);
  });
});

describe('situations where trust is lost easily', () => {
  const press = all.find((e) => e.id === 'ex-chest-press-machine')!;
  const barbell = all.find((e) => e.id === 'ex-romanian-deadlift')!;
  const next = (
    sets: [kg: number, reps: number, rir?: number][],
    o: Partial<PlanDayExercise> = {},
    exercise = press,
    gymProfile?: GymProfile,
    elsewhere = false
  ) =>
    buildExerciseProgression({
      exercise, gymProfile, elsewhere, isDeload: false,
      planExercise: {
        id: 'p', exerciseId: exercise.id, warmupSets: [], targetSets: sets.length, repMin: 8, repMax: 12, targetRir: 1,
        progressionMode: 'dynamic_dp', orderIndex: 0, ...o,
      },
      lastSessionWorkLogs: sets.map(([weightKg, reps, rir], i) => ({
        id: `${i}`, sessionId: 's', exerciseId: exercise.id, plannedExerciseId: exercise.id, setIndex: i + 1, setType: 'work',
        weightKg, reps, rir, e1rmEst: 0, updatedAt: '', isDeleted: false,
      })),
    });
  const short = (p: ReturnType<typeof next>) => p.sets.map((s) => `${s.weightKg}x${s.reps}`).join(' ');

  it('all repetitions done but nothing in reserve: same weight again, and the reason is the reserve', () => {
    for (const progressionMode of ['standard_dp', 'dynamic_dp'] as const) {
      const p = next([[60, 12, 0], [60, 12, 0]], { progressionMode });
      expect(short(p)).toBe('60x12 60x12');
      expect(p.isReason).toBe(true);
      expect(p.summaryExplanation.toLowerCase()).toContain('noch einmal 60 kg, weil letztes mal nur 0 in reserve waren');
    }
  });

  it('another repetition range in the plan: the weight follows, not just one step', () => {
    // 100 kg for 5 repetitions is roughly 84 kg for 12 with the same reserve
    for (const progressionMode of MODES) {
      const p = next([[100, 5], [100, 5]], { repMin: 12, repMax: 15, progressionMode });
      expect(p.sets.map((s) => s.weightKg)).toEqual([85, 85]);
      expect(p.summaryExplanation).toContain('unter 12 Wiederholungen');
    }
    // The other way round nothing jumps: one step up
    expect(short(next([[60, 15]], { repMin: 4, repMax: 6 }))).toBe('65x4');
  });

  it('a little below the range: one step', () => {
    expect(short(next([[60, 6], [60, 5]]))).toBe('55x8 55x8');
    expect(short(next([[60, 7], [60, 5]], { progressionMode: 'standard_dp' }))).toBe('55x8 55x8');
    expect(short(next([[60, 9], [60, 5]], { progressionMode: 'standard_dp' }))).toBe('60x10 60x6');
  });

  it('never lighter than the empty bar', () => {
    expect(short(next([[20, 5]], {}, barbell))).toBe('20x8');
    expect(short(next([[22.5, 6]], {}, barbell))).toBe('20x8');
    // Someone uses a lighter bar: it stays what it was
    expect(short(next([[15, 5]], {}, barbell))).toBe('15x8');
    const light = gym('a', { barWeightKg: 10 });
    expect(short(next([[20, 5]], {}, barbell, light))).toBe('17.5x8');
  });

  it('a weight this gym does not have is replaced by the next lower one, and that is said', () => {
    const g = gym('a', { exerciseOverrides: { [barbell.id]: { available: true, minIncrementKg: 5 } } });
    const p = next([[62.5, 9]], {}, barbell, g, true);
    expect(short(p)).toBe('60x10');
    expect(p.summaryExplanation).toBe('60 kg, weil es 62,5 kg in diesem Studio nicht gibt.');
    // Lifted in this very gym (an extra small plate on the stack): then it exists, whatever the steps say
    expect(short(next([[62.5, 9]], {}, barbell, g))).toBe('62.5x10');
    // The steps were entered at the machine after that: then they are right (sets of the test: updatedAt '')
    const later = gym('a', {
      exerciseOverrides: { [barbell.id]: { available: true, weightStepsKg: [50, 55, 61], changedAt: '2026-01-01' } },
    });
    expect(short(next([[62.5, 9]], {}, barbell, later))).toBe('61x10');
    // Nobody entered steps for this gym: nobody knows that something is missing
    expect(short(next([[57.5, 9]], {}, press, undefined, true))).toBe('57.5x10');
  });

  it('a set that was not done has not earned more weight', () => {
    expect(short(next([[60, 12]], { targetSets: 3 }))).toBe('65x8 60x12 60x12');
  });

  it('by reserve: neither heavier below the range nor lighter after extra repetitions', () => {
    const progressionMode = 'rir_auto';
    expect(next([[100, 6, 3]], { progressionMode }).sets[0].weightKg).toBe(100);
    expect(next([[100, 14, 0]], { progressionMode }).sets[0].weightKg).toBe(100);
    expect(next([[100, 10, 3]], { progressionMode }).sets[0].weightKg).toBe(105);
  });
});
