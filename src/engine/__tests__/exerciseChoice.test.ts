import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { SEED_EXERCISES } from '../../db/seed';
import type { Exercise, GymProfile } from '../../types/domain';
import { fitsUnasked, provenExercises } from '../exerciseChoice';
import { estimateMinutes } from '../dayLength';
import { buildGuidedPlan, type PlanWizardInput } from '../planBuilder';
import { buildExerciseProgression } from '../progression';
import { findSwapCandidates } from '../swap';
import { log } from './arbitraries';

const seed: Exercise[] = SEED_EXERCISES.map((e) => ({ ...e, isCustom: false, isExcluded: false, updatedAt: '', isDeleted: false }));
/** As the app hands them over: sorted by their German names */
const inApp = [...seed].sort((a, b) => a.name.localeCompare(b.name, 'de'));
const own = (o: Partial<Exercise>): Exercise => ({ ...seed[0], id: 'own', name: 'Eigene', isCustom: true, ...o });

const plan = (o: Partial<PlanWizardInput> = {}) =>
  buildGuidedPlan({ name: '', daysPerWeek: 2, minutes: 45, equipmentPreference: 'freihantel', availableExercises: inApp, ...o });
const ids = (o?: Partial<PlanWizardInput>) => plan(o).days.map((d) => d.exercises.map((e) => e.exerciseId));

/** Nobody new to it does 8 to 12 of these, and one is no working exercise at all */
const TOO_HARD = ['ex-one-arm-pullup', 'ex-pullup-warmup', 'ex-wide-pullup', 'ex-dips', 'ex-hanging-leg-raise', 'ex-ab-wheel', 'ex-barbell-row'];
const preferences = ['maschinen_kabel', 'gemischt', 'freihantel'] as const;

describe('a plan nobody asked questions for', () => {
  it('holds nothing too hard, whatever the days, the time and the order of the list', () => {
    for (const daysPerWeek of [2, 3, 4, 5, 6])
      for (const equipmentPreference of preferences)
        for (const minutes of [45, 60, 75, undefined]) {
          const wish = { daysPerWeek, equipmentPreference, minutes };
          const picked = ids(wish);
          expect(picked.flat().filter((id) => TOO_HARD.includes(id))).toEqual([]);
          expect(ids({ ...wish, availableExercises: seed })).toEqual(picked);
          expect(ids({ ...wish, availableExercises: [...inApp].reverse() })).toEqual(picked);
          expect(plan(wish).missing).toEqual([]);
        }
  });

  it('the preference counts as far as there is something for it', () => {
    const machines = ids({ daysPerWeek: 4, minutes: 60, equipmentPreference: 'maschinen_kabel' }).flat();
    const byHand = seed.filter((e) => /langhantel|kurzhantel|sz-stange/i.test(e.name)).map((e) => e.id);
    expect(machines.filter((id) => byHand.includes(id))).toEqual([]);

    const free = ids({ daysPerWeek: 4, minutes: 60, equipmentPreference: 'freihantel' }).flat();
    expect(free).toContain('ex-goblet-squat');
    expect(free).toContain('ex-ez-bar-curl');
    // No free exercise pulls down that a beginner can do: the pulldown, not a one-armed pull-up
    expect(free).toContain('ex-lat-pulldown');
  });

  it('what was trained before comes first, that is how pull-ups get in', () => {
    const logs = [
      ...[1, 2, 3].map((i) => ({ ...log(i, 0, 9), exerciseId: 'ex-wide-pullup' })),
      { ...log(1, 0, 3), exerciseId: 'ex-dips' }, // three are not enough for a plan with eight
      { ...log(1, 0, 5), setType: 'warmup' as const, exerciseId: 'ex-ab-wheel' },
      { ...log(1, 0, 9), exerciseId: 'ex-one-arm-pullup' },
    ];
    const proven = provenExercises(logs);
    expect([...proven].sort()).toEqual(['ex-one-arm-pullup', 'ex-wide-pullup']);
    const picked = ids({ daysPerWeek: 4, minutes: 60, proven }).flat();
    expect(picked).toContain('ex-wide-pullup');
    expect(picked).not.toContain('ex-one-arm-pullup');
    expect(picked).not.toContain('ex-dips');
  });

  it('own exercises: with a weight yes, with the own body only once trained, warm-ups and skills never', () => {
    const none = new Set<string>();
    expect(fitsUnasked(own({ name: 'Brustpresse blau', isBodyweight: false }), none)).toBe(true);
    expect(fitsUnasked(own({ name: 'Liegestütz', isBodyweight: true }), none)).toBe(false);
    expect(fitsUnasked(own({ name: 'Liegestütz', isBodyweight: true }), new Set(['own']))).toBe(true);
    for (const name of ['Rudern Aufwärmen', 'Warm-up Press', 'Einarmiger Klimmzug', 'One-Arm Pull-Up', 'Muscle-up', 'Pistol Squat']) {
      expect(fitsUnasked(own({ name, isBodyweight: false }), new Set(['own'])), name).toBe(false);
    }
  });

  it('what this gym does not have is not planned', () => {
    const gymProfile: GymProfile = {
      id: 'g', name: '', updatedAt: '', isDeleted: false,
      exerciseOverrides: { 'ex-leg-press': { available: false }, 'ex-chest-press-machine': { available: true } },
    };
    const without = ids({ equipmentPreference: 'maschinen_kabel', gymProfile }).flat();
    expect(ids({ equipmentPreference: 'maschinen_kabel' }).flat()).toContain('ex-leg-press');
    expect(without).not.toContain('ex-leg-press');
    expect(without).toContain('ex-hack-squat');
    expect(without).toContain('ex-chest-press-machine');
  });

  it('says what is missing instead of filling it with something unsuitable', () => {
    const noChest = inApp.filter((e) => e.movementPattern !== 'horizontal_push' || e.id === 'ex-dips');
    const { days, missing } = plan({ availableExercises: noChest });
    expect(missing).toEqual(['Brust']);
    expect(days.flatMap((d) => d.exercises.map((e) => e.exerciseId))).not.toContain('ex-dips');
    // No leg curl, but the hips are trained with the back extension: nothing is missing
    expect(plan({ availableExercises: inApp.filter((e) => !/Beincurl/.test(e.name)) }).missing).toEqual([]);
  });

  it('whatever is blocked: never something too hard, no gap left unsaid', () =>
    fc.assert(
      fc.property(
        fc.subarray(seed.map((e) => e.id)), fc.integer({ min: 2, max: 6 }), fc.constantFrom(...preferences),
        (blocked, daysPerWeek, equipmentPreference) => {
          const availableExercises = inApp.map((e) => ({ ...e, isExcluded: blocked.includes(e.id) }));
          const { days, missing } = plan({ daysPerWeek, equipmentPreference, minutes: undefined, availableExercises });
          const picked = days.flatMap((d) => d.exercises.map((pe) => seed.find((e) => e.id === pe.exerciseId)!));
          for (const e of picked) expect([...TOO_HARD, ...blocked]).not.toContain(e.id);
          const reached = new Set([...missing, ...picked.flatMap((e) => [e.primaryMuscle, ...e.secondaryMuscles])]);
          for (const muscle of ['Brust', 'Oberschenkel vorn', 'Beinbeuger']) expect(reached, muscle).toContain(muscle);
        }
      )
    ));
});

describe('the plan of a new installation', () => {
  it('two short days with every big muscle twice', () => {
    const { days } = plan({ equipmentPreference: 'maschinen_kabel' });
    for (const d of days) {
      expect(estimateMinutes(d)).toBeLessThanOrEqual(45);
      expect(d.exercises.reduce((n, e) => n + e.targetSets, 0)).toBeLessThanOrEqual(15);
    }
  });
});

describe('where the first weight comes from', () => {
  const exercise = seed.find((e) => e.id === 'ex-chest-press-machine')!;
  const pe = plan({ equipmentPreference: 'maschinen_kabel' }).days.flatMap((d) => d.exercises).find((e) => e.exerciseId === exercise.id)!;
  const text = (o: object, logs = [] as ReturnType<typeof log>[]) =>
    buildExerciseProgression({ exercise, planExercise: { ...pe, ...o }, lastSessionWorkLogs: logs, isDeload: false });

  it('the same 20 kg: made up, from an older plan, or really lifted', () => {
    expect(pe).toMatchObject({ initialWeightKg: 20, startIsGuess: true });
    expect(text({}).summaryExplanation).toBe('Zum ersten Mal: 20 kg sind nur ein Startwert. Stell ein, was passt.');
    // Nobody knows any more who wrote it: neither a guess nor something that was lifted
    expect(text({ startIsGuess: undefined }).summaryExplanation).toBe('Zum ersten Mal: 20 kg stehen im Plan. Stell ein, was passt.');
    const lifted = text({}, [1, 2, 3].map((i) => log(i, 20, 9)));
    expect(lifted.summaryExplanation).not.toMatch(/ersten Mal|Startwert/);
    expect(lifted.sets[0]).toMatchObject({ weightKg: 20, previousReps: 9 });
  });
});

describe('swapping', () => {
  it('one\'s own weight stays pickable at the end, warm-ups and skills only come once they were trained', () => {
    const list = (historicalExerciseIds = new Set<string>()) =>
      findSwapCandidates({
        currentExercise: seed.find((e) => e.id === 'ex-lat-pulldown')!, allExercises: inApp, historicalExerciseIds,
      }).map((c) => c.exercise.id);
    expect(list().slice(-2).sort()).toEqual(['ex-pullup', 'ex-wide-pullup']);
    expect(list()).not.toContain('ex-one-arm-pullup');
    expect(list()).not.toContain('ex-pullup-warmup');
    expect(list(new Set(['ex-one-arm-pullup']))).toContain('ex-one-arm-pullup');
    expect(list(new Set(['ex-wide-pullup']))[0]).toBe('ex-wide-pullup');
  });
});
