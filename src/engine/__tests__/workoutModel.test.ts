import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { ActiveWorkoutExerciseDraft, ActiveWorkoutSetDraft, ActiveWorkoutState, SetLog } from '../../types/domain';
import { enteredValues, isAsSuggested, looksLikeTypo } from '../entry';
import {
  nextOpenSet,
  refreshOpenSets,
  removeSetFromDraft,
  reorderExercises,
  restoreExerciseInDraft,
  restoreOpenSets,
  restoreSetInDraft,
  resumeWorkout,
  splitForSwap,
  undoSwapInDraft,
} from '../workoutDraft';
import './arbitraries';

/**
 * The workout as a machine that can be used in any order: tick, type, add, delete, undo, swap,
 * reorder, close the app and come back. Beside it runs the simplest possible book of what was lifted.
 * After every single step both have to agree.
 */

let ids = 0;
const newId = () => `id${(ids += 1)}`;
const set = (setType: 'warmup' | 'work', setIndex: number, kg = 60): ActiveWorkoutSetDraft => ({
  id: newId(), setIndex, setType, weightKg: String(kg), reps: '10', targetWeightKg: kg, targetReps: 10, targetRir: 1,
  previousLabel: '', completed: false,
});
const exercise = (name: string, orderIndex: number, warmups: number, works: number): ActiveWorkoutExerciseDraft => ({
  planDayExerciseId: newId(), plannedExerciseId: name, exerciseId: name, orderIndex, targetSets: works, repMin: 8,
  repMax: 12, targetRir: 1, progressionMode: 'dynamic_dp', restSec: 90, progressionExplanation: '',
  sets: [
    ...Array.from({ length: warmups }, (_, i) => set('warmup', i + 1, 30)),
    ...Array.from({ length: works }, (_, i) => set('work', i + 1)),
  ],
});

type Step =
  | { do: 'next' | 'tick' | 'type' | 'add' | 'remove' | 'removeExercise' | 'swap' | 'reorder' | 'undo' | 'gym' | 'reopen' | 'lostScreen'; a: number; b: number };
const step: fc.Arbitrary<Step> = fc.record({
  do: fc.constantFrom<Step['do']>(
    'next', 'next', 'next', 'tick', 'type', 'add', 'remove', 'removeExercise', 'swap', 'reorder', 'undo', 'undo', 'gym', 'reopen', 'lostScreen'
  ),
  a: fc.nat(1000),
  b: fc.nat(1000),
});

class Workout {
  state: ActiveWorkoutState;
  /** What the database holds */
  logs = new Map<string, SetLog>();
  undo?: () => void;
  swaps = 0;

  constructor(shape: [number, number][]) {
    this.state = {
      sessionId: 's', planDayId: 'd', planDayName: 'Test', gymProfileId: 'g', isDeload: false, startedAt: '',
      exercises: shape.map(([w, n], i) => exercise(`x${i}`, i, w, n)),
    };
  }

  update(exercises: ActiveWorkoutExerciseDraft[]) {
    this.state = { ...this.state, exercises };
  }

  sets(id: string, change: (sets: ActiveWorkoutSetDraft[]) => ActiveWorkoutSetDraft[]) {
    this.update(this.state.exercises.map((e) => (e.planDayExerciseId === id ? { ...e, sets: change(e.sets) } : e)));
  }

  save(ex: ActiveWorkoutExerciseDraft, s: ActiveWorkoutSetDraft) {
    this.logs.set(s.setLogId!, {
      id: s.setLogId!, sessionId: 's', exerciseId: ex.exerciseId, plannedExerciseId: ex.plannedExerciseId,
      setIndex: s.setIndex, setType: s.setType, ...enteredValues(s), e1rmEst: 0, updatedAt: '', isDeleted: false,
    });
  }

  mark(logIds: (string | undefined)[], isDeleted: boolean) {
    for (const id of logIds) if (id && this.logs.has(id)) this.logs.set(id, { ...this.logs.get(id)!, isDeleted });
  }

  tick(ex: ActiveWorkoutExerciseDraft, s: ActiveWorkoutSetDraft) {
    const next = { ...s, completed: !s.completed, setLogId: s.setLogId ?? newId() };
    this.sets(ex.planDayExerciseId, (sets) => sets.map((x) => (x.id === s.id ? next : x)));
    if (next.completed) this.save(ex, next);
    else this.mark([next.setLogId], true);
  }

  run({ do: what, a, b }: Step) {
    const { exercises } = this.state;
    const ex = exercises[a % Math.max(1, exercises.length)];
    if (what === 'undo') {
      this.undo?.();
      this.undo = undefined;
      return;
    }
    if (what === 'reopen') return this.resume(this.state);
    if (what === 'lostScreen') {
      // Closed in the moment of the tick: the set is in the database, the saved screen is one step behind
      const before = this.state;
      this.run({ do: 'next', a, b });
      return this.resume(before);
    }
    if (!ex) return;
    const id = ex.planDayExerciseId;
    const s = ex.sets[b % Math.max(1, ex.sets.length)];
    if (what === 'next') {
      const open = nextOpenSet(ex.sets);
      if (open) this.tick(ex, open);
    } else if (what === 'tick' && s) this.tick(ex, s);
    else if (what === 'type' && s) {
      const typed = { ...s, weightKg: ['', '62,5', '70', '0', 'abc'][a % 5], reps: ['', '8', '12'][b % 3] };
      this.sets(id, (sets) => sets.map((x) => (x.id === s.id ? typed : x)));
      if (typed.completed) this.save(ex, typed);
    } else if (what === 'add') {
      const type = b % 2 ? 'work' : 'warmup';
      const added = { ...set(type, ex.sets.filter((x) => x.setType === type).length + 1), isExtra: true };
      const of = (t: string) => [...ex.sets, added].filter((x) => x.setType === t);
      this.sets(id, () => [...of('warmup'), ...of('work')]);
    } else if (what === 'remove' && s) {
      const index = ex.sets.indexOf(s);
      this.sets(id, (sets) => removeSetFromDraft(sets, s.id));
      if (s.completed) this.mark([s.setLogId], true);
      this.undo = () => {
        const was = this.state.exercises.some((e) => e.planDayExerciseId === id);
        this.sets(id, (sets) => restoreSetInDraft(sets, s, index));
        if (was && s.completed) this.mark([s.setLogId], false);
      };
    } else if (what === 'removeExercise') {
      this.update(exercises.filter((e) => e !== ex));
      const logIds = ex.sets.filter((x) => x.completed).map((x) => x.setLogId);
      this.mark(logIds, true);
      this.undo = () => {
        this.update(restoreExerciseInDraft(this.state.exercises, ex, exercises.indexOf(ex)));
        this.mark(logIds, false);
      };
    } else if (what === 'swap') {
      const { kept, openWorkSets } = splitForSwap(ex);
      if (openWorkSets === 0) return;
      this.swaps += 1;
      const fresh = {
        ...exercise(`y${this.swaps}`, 0, kept ? 0 : 1, openWorkSets),
        plannedExerciseId: ex.plannedExerciseId,
        ...(kept ? {} : { planDayExerciseId: id }),
      };
      const warmups = kept ? [] : ex.sets.filter((x) => x.completed).map((x) => x.setLogId);
      this.mark(warmups, true);
      this.update(exercises.flatMap((e) => (e !== ex ? [e] : kept ? [kept, fresh] : [fresh])));
      this.undo = () => {
        this.update(undoSwapInDraft(this.state.exercises, ex, fresh.planDayExerciseId));
        this.mark(warmups, false);
      };
    } else if (what === 'gym') {
      // Another gym: other numbers for what is open. Taken back: the ones from before
      const other = (e: ActiveWorkoutExerciseDraft) => ({
        ...e,
        sets: [set('warmup', 1, 20), ...[1, 2, 3].map((i) => set('work', i, 40 + a % 20))],
      });
      const typed = exercises.map((e) => e.sets.filter((x) => enteredValues(x).weightKg !== x.targetWeightKg).map((x) => x.weightKg));
      this.update(exercises.map((e) => refreshOpenSets(e, other(e))));
      this.state.exercises.forEach((e, i) => {
        const was = exercises[i];
        // Begun: the open sets belong to what was lifted
        if (was.sets.some((x) => x.setType === 'work' && x.completed)) expect(e).toBe(was);
        // What was ticked is what was lifted. Only a suggested warm-up without a step here falls away,
        // a ticked one behind it moves up a place (`check` looks at the places)
        const ticked = (x: ActiveWorkoutExerciseDraft) => x.sets.filter((y) => y.completed).map((y) => ({ ...y, setIndex: 0 }));
        expect(ticked(e)).toEqual(ticked(was));
        const gone = was.sets.filter((x) => !e.sets.some((y) => y.id === x.id));
        for (const x of gone) expect([x.setType, x.completed, Boolean(x.isExtra), isAsSuggested(x)]).toEqual(['warmup', false, false, true]);
        expect(e.sets.map((x) => x.id)).toEqual(was.sets.filter((x) => !gone.includes(x)).map((x) => x.id));
        for (const kg of typed[i]) expect(e.sets.map((x) => x.weightKg)).toContain(kg);
        expect(restoreOpenSets(e, was)).toEqual(was);
      });
      this.undo = () => this.update(this.state.exercises.map((e) => restoreOpenSets(e, exercises.find((x) => x.planDayExerciseId === e.planDayExerciseId) ?? e)));
    } else if (what === 'reorder') {
      const order = exercises.map((e) => e.planDayExerciseId);
      this.update(reorderExercises(exercises, [...order.slice(b % order.length), ...order.slice(0, a % order.length)]));
    }
  }

  resume(saved: ActiveWorkoutState) {
    this.state = resumeWorkout(saved, undefined, [...this.logs.values()])!;
    this.undo = undefined; // the banner is gone with the app
  }

  check() {
    const { exercises } = this.state;
    const all = exercises.flatMap((e) => e.sets.map((s) => ({ e, s })));
    expect(new Set(all.map(({ s }) => s.id)).size).toBe(all.length);
    expect(new Set(exercises.map((e) => e.planDayExerciseId)).size).toBe(exercises.length);
    for (const e of exercises) {
      for (const type of ['warmup', 'work']) {
        const index = e.sets.filter((s) => s.setType === type).map((s) => s.setIndex);
        expect(index).toEqual(index.map((_, i) => i + 1));
      }
      const types = e.sets.map((s) => s.setType);
      expect(types).toEqual([...types].sort()); // warm-ups first
    }
    // Ticked on the screen = in the database, with the same numbers and the same exercise. No more, no less.
    const shown = all
      .filter(({ s }) => s.completed)
      .map(({ e, s }) => `${s.setLogId} ${e.exerciseId} ${s.setType} ${enteredValues(s).weightKg}x${enteredValues(s).reps}`)
      .sort();
    const saved = [...this.logs.values()]
      .filter((l) => !l.isDeleted)
      .map((l) => `${l.id} ${l.exerciseId} ${l.setType} ${l.weightKg}x${l.reps}`)
      .sort();
    expect(shown).toEqual(saved);
  }
}

describe('a workout used in any order', () => {
  const shape = fc.array(fc.tuple(fc.nat(2), fc.integer({ min: 1, max: 4 })), { minLength: 1, maxLength: 4 });

  it('what is ticked on the screen is exactly what is saved, after every step', () =>
    fc.assert(
      fc.property(shape, fc.array(step, { maxLength: 40 }), (exercises, steps) => {
        ids = 0;
        const w = new Workout(exercises as [number, number][]);
        w.check();
        for (const s of steps) {
          w.run(s);
          w.check();
        }
      }),
      {
        examples: [
          // Third warm-up ticked first, then a gym that needs one less: found by `test:deep`
          [[[0, 1], [0, 1], [2, 1]], [{ do: 'add', a: 2, b: 0 }, { do: 'tick', a: 2, b: 2 }, { do: 'gym', a: 0, b: 0 }]],
        ],
      }
    ));

  it('the big button leads through every open working set exactly once', () =>
    fc.assert(
      fc.property(shape, (exercises) => {
        ids = 0;
        const w = new Workout(exercises as [number, number][]);
        const total = w.state.exercises.flatMap((e) => e.sets).length;
        for (let i = 0; i < total; i++) {
          const ex = w.state.exercises.find((e) => nextOpenSet(e.sets));
          expect(ex).toBeDefined();
          w.tick(ex!, nextOpenSet(ex!.sets)!);
          w.check();
        }
        expect(w.state.exercises.every((e) => e.sets.every((s) => s.completed))).toBe(true);
      })
    ));
});

describe('a slip of the finger', () => {
  const typed = (weightKg: string, previousWeightKg?: number, more: Partial<ActiveWorkoutSetDraft> = {}) =>
    looksLikeTypo({ ...set('work', 1, previousWeightKg ?? 20), weightKg, previousWeightKg, ...more });

  it.each([
    ['600', 60, true], ['6', 60, true], ['825', 82.5, true], ['120', 60, true], ['30', 60, true],
    ['119', 60, false], ['31', 60, false], ['65', 60, false], ['50', 60, false], ['60', 60, false],
    ['8', 4, false], ['13', 4, false], ['14', 4, true], ['', 60, false], ['0', 60, true], ['0', 0, false],
  ])('%s kg after %s kg: %s', (kg, last, slip) => {
    expect(typed(kg, last)).toBe(slip);
  });

  it('knows nothing about the first weight of an exercise, a suggestion or a warm-up', () => {
    expect(typed('100')).toBe(false);
    expect(typed('40', 100, { targetWeightKg: 40 })).toBe(false);
    expect(typed('600', 60, { setType: 'warmup' })).toBe(false);
  });

  it('100 repetitions instead of 10', () => {
    expect(typed('60', 60, { reps: '100' })).toBe(true);
    expect(typed('60', 60, { reps: '30' })).toBe(false);
    expect(typed('0', 0, { reps: '60', targetReps: 40 })).toBe(false);
  });
});
