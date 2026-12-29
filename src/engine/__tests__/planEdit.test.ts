import { describe, expect, it } from 'vitest';
import { SEED_EXERCISES } from '../../db/seed';
import type { ActiveWorkoutState, Exercise, PlanDay } from '../../types/domain';
import {
  canStillAdd,
  hasAddition,
  newPlanExercise,
  planAdditions,
  REP_RANGES,
  repRangeIssue,
  repRangesFor,
  setChoicesFor,
  withAddition,
  withoutAddition,
} from '../planEdit';

describe('what the plan offers', () => {
  it('a range that runs backwards is not saved, one repetition alone is fine', () => {
    expect(repRangeIssue(15, 12)).toBe('Von 15 bis 12 geht nicht. Die zweite Zahl muss mindestens so groß sein.');
    expect(repRangeIssue(12, 15)).toBeUndefined();
    expect(repRangeIssue(5, 5)).toBeUndefined();
    for (const [a, b] of REP_RANGES) expect(repRangeIssue(a, b)).toBeUndefined();
  });
  it('the own range is always there, also one an older Kilo saved the wrong way round', () => {
    expect(repRangesFor({ repMin: 8, repMax: 12 })).toEqual([[5, 8], [8, 12], [10, 15], [12, 20]]);
    expect(repRangesFor({ repMin: 6, repMax: 9 })[0]).toEqual([6, 9]);
    expect(repRangesFor({ repMin: 15, repMax: 12 })).toEqual([[15, 12], [5, 8], [8, 12], [10, 15], [12, 20]]);
  });
  it('the number of sets there is can always be seen, and one more', () => {
    expect(setChoicesFor(3)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(setChoicesFor(0)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(setChoicesFor(8)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(setChoicesFor(12)).toHaveLength(12);
    expect(setChoicesFor(15)).toHaveLength(15);
  });
});

describe('more than planned: what could stay in the plan', () => {
  const [press, row, curl] = SEED_EXERCISES.map((e): Exercise => ({ ...e, isCustom: false, isExcluded: false, updatedAt: '', isDeleted: false }));
  const day = {
    id: 'day',
    exercises: [newPlanExercise(press, 0), { ...newPlanExercise(row, 1), targetSets: 2, repMin: 6, repMax: 9 }],
  } as unknown as PlanDay;
  type Sets = [type: 'work' | 'warmup', reps: string, completed: boolean][];
  const did = (planDayExerciseId: string, exerciseId: string, sets: Sets, isAdHoc = false) => ({
    planDayExerciseId,
    exerciseId,
    isAdHoc,
    sets: sets.map(([setType, reps, completed]) => ({ setType, reps, completed })),
  });
  const work = (n: number): Sets => Array.from({ length: n }, () => ['work', '8', true]);
  const workout = (exercises: ReturnType<typeof did>[], isDeload = false) => ({ exercises, isDeload }) as unknown as ActiveWorkoutState;
  const [a, b] = day.exercises;

  it('a fourth set and another exercise, each on its own', () => {
    const today = workout([did(a.id, press.id, work(4)), did(b.id, row.id, work(2)), did('adhoc-1', curl.id, work(2), true)]);
    const found = planAdditions(today, day);
    expect(found).toEqual([
      { exerciseId: press.id, sets: 4, planned: { id: a.id, sets: 3 } },
      { exerciseId: curl.id, sets: 2 },
    ]);
    const [sets, extra] = found;
    // Only the number of sets changes, and only there
    expect(withAddition(day.exercises, sets, press)).toEqual([{ ...a, targetSets: 4 }, b]);
    const longer = withAddition(day.exercises, extra, curl);
    expect(longer.slice(0, 2)).toEqual(day.exercises);
    expect(longer[2]).toMatchObject({ exerciseId: curl.id, targetSets: 2, orderIndex: 2 });
    // Both, in either order
    for (const [first, then] of [[sets, extra], [extra, sets]]) {
      const both = withAddition(withAddition(day.exercises, first, first === sets ? press : curl), then, then === sets ? press : curl);
      expect(both.map((pe) => [pe.exerciseId, pe.targetSets])).toEqual([[press.id, 4], [row.id, 2], [curl.id, 2]]);
    }
  });

  it('nothing is offered for less, lighter, replaced, failed or open', () => {
    const none = (...args: Parameters<typeof workout>) => expect(planAdditions(workout(...args), day)).toEqual([]);
    none([did(a.id, press.id, work(3))]);
    none([did(a.id, press.id, work(1))]);
    none([did(a.id, press.id, [...work(3), ['work', '0', true]])]);
    none([did(a.id, press.id, [...work(3), ['work', '8', false]])]);
    none([did(a.id, press.id, [['warmup', '8', true], ...work(3)])]);
    none([did(a.id, curl.id, work(5))]);
    none([did('adhoc-1', row.id, work(3), true)]);
    none([did(a.id, press.id, work(5)), did('adhoc-1', curl.id, work(2), true)], true);
    expect(planAdditions(workout([did(a.id, press.id, work(5))]), undefined)).toEqual([]);
    expect(planAdditions(workout([did(a.id, press.id, work(5))]), { ...day, isDeleted: true })).toEqual([]);
  });

  it('twice is once, and what changed in the plan meanwhile stays', () => {
    const [sets, extra] = planAdditions(workout([did(a.id, press.id, work(4)), did('adhoc-1', curl.id, work(2), true), did('adhoc-2', curl.id, work(3), true)]), day);
    const once = withAddition(day.exercises, extra, curl);
    expect(withAddition(once, extra, curl)).toBe(once);
    expect(hasAddition(once, extra)).toBe(true);
    expect(hasAddition(once, sets)).toBe(false);
    // Somebody set it to five already: it does not go down to four
    const five = [{ ...a, targetSets: 5 }, b];
    expect(withAddition(five, sets, press)).toBe(five);
    // Replaced in the plan: no sets for the new one
    const replaced = [{ ...a, exerciseId: curl.id }, b];
    expect(withAddition(replaced, sets, press)).toEqual(replaced);
    // Taken back after the range was changed: only the sets go back
    const changed = withAddition(day.exercises, sets, press).map((pe) => ({ ...pe, repMin: 5 }));
    expect(withoutAddition(changed, sets)).toEqual([{ ...a, repMin: 5 }, { ...b, repMin: 5 }]);
    expect(withoutAddition(once, extra)).toEqual(day.exercises);

    // In another window the same exercise went into the plan by hand: that one is not offered and never taken away
    const mine = { ...extra, rowId: 'mine' };
    const byHand = [...day.exercises, { ...b, id: 'by-hand', exerciseId: curl.id, repMin: 15 }];
    expect(canStillAdd(day.exercises, mine)).toBe(true);
    expect(canStillAdd(byHand, mine)).toBe(false);
    expect(withoutAddition(byHand, mine)).toEqual(byHand.map((pe, orderIndex) => ({ ...pe, orderIndex })));
    const ticked = withAddition(day.exercises, mine, curl);
    expect(ticked.at(-1)!.id).toBe('mine');
    expect(canStillAdd(ticked, mine)).toBe(true);
    expect(withoutAddition([...ticked, byHand.at(-1)!], mine).map((pe) => pe.id)).toEqual([a.id, b.id, 'by-hand']);
    expect(canStillAdd([], sets)).toBe(false);
  });
});
