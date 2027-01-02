import { describe, expect, it } from 'vitest';
import { SEED_EXERCISES } from '../../db/seed';
import type { Exercise, PlanDayExercise } from '../../types/domain';
import { estimateMinutes } from '../dayLength';
import { newPlanExercise } from '../planEdit';
import { oneMoreWarmup, warmupCount, warmupsForToday, warmupsOf } from '../startWeight';

/** Warm-ups come by themselves, but only where a muscle is cold. All expected values by hand */

const all: Exercise[] = SEED_EXERCISES.map((e) => ({ ...e, isCustom: false, isExcluded: false, updatedAt: '', isDeleted: false }));
const byId = new Map(all.map((e) => [e.id, e]));
const ex = (id: string) => byId.get(id)!;
const day = (...ids: string[]): PlanDayExercise[] => ids.map((id, i) => newPlanExercise(ex(id), i));
const counts = (list: PlanDayExercise[]) => list.map((pe, i) => warmupsOf(pe, ex(pe.exerciseId), list.slice(0, i), byId).warmups.length);

describe('warm-ups of a day put together by hand', () => {
  it('two for the first big exercise, one for the next cold muscle, none for the rest', () => {
    // Legs, chest, back are cold in turn. Rowing comes after the lat pulldown, lateral raises are small
    expect(counts(day('ex-leg-press', 'ex-chest-press-machine', 'ex-lat-pulldown', 'ex-seated-cable-row', 'ex-lateral-cable-raise'))).toEqual([2, 1, 1, 0, 0]);
  });

  it('a muscle that helped in a big exercise is warm, in both orders', () => {
    expect(warmupCount(ex('ex-shoulder-press-machine'), [ex('ex-chest-press-machine')])).toBe(0);
    expect(warmupCount(ex('ex-chest-press-machine'), [ex('ex-shoulder-press-machine')])).toBe(0);
    expect(warmupCount(ex('ex-seated-cable-row'), [ex('ex-lat-pulldown')])).toBe(0);
    expect(warmupCount(ex('ex-lat-pulldown'), [ex('ex-seated-cable-row')])).toBe(0);
  });

  it('the back of the legs is still cold after the leg press', () => {
    expect(warmupCount(ex('ex-romanian-deadlift'), [ex('ex-leg-press')])).toBe(1);
  });

  it('own body and help instead of weight have none', () => {
    expect(warmupCount(ex('ex-pullup'), [])).toBe(0);
    expect(warmupCount(ex('ex-assisted-pullup'), [])).toBe(0);
  });

  it('what stands in the plan counts, and so does „none“', () => {
    const [press] = day('ex-leg-press');
    expect(warmupsOf({ ...press, noWarmup: true }, ex('ex-leg-press'), [], byId).warmups).toEqual([]);
    const own = { ...press, initialWeightKg: 100, warmupSets: [{ weightKg: 40, reps: 5 }] };
    expect(warmupsOf(own, ex('ex-leg-press'), [], byId)).toEqual({ warmups: [{ weightKg: 40, reps: 5 }], plannedForKg: 100 });
    // Only for warming up itself
    expect(warmupsOf({ ...press, targetSets: 0 }, ex('ex-leg-press'), [], byId).warmups).toEqual([]);
  });

  it('they follow the weight of the day', () => {
    const [pulldown] = day('ex-lat-pulldown');
    const warmUp = warmupsOf(pulldown, ex('ex-lat-pulldown'), [], byId);
    const at = (todayKg: number) =>
      warmupsForToday({ ...warmUp, todayKg, exercise: ex('ex-lat-pulldown') }).map((w) => [w.weightKg, w.reps]);
    expect(at(60)).toEqual([[30, 8], [45, 4]]);
    expect(at(80)).toEqual([[40, 8], [60, 4]]);
  });

  it('the length of the day counts them', () => {
    // Two warm-ups of a minute each, change 90 s, three sets of 40 s with their rest
    const list = [{ ...day('ex-leg-press')[0], defaultRestSec: 230 }]; // 90 + 3 × 270 = 900 s = 15 min
    expect(estimateMinutes({ exercises: list })).toBe(15);
    expect(estimateMinutes({ exercises: [{ ...list[0], defaultRestSec: 270 }] }, byId)).toBe(20); // 90 + 120 + 930 = 19 min
    expect(estimateMinutes({ exercises: [{ ...list[0], defaultRestSec: 270 }] })).toBe(15); // without them 17 min
  });
});

describe('one more warm-up while training', () => {
  const pulldown = ex('ex-lat-pulldown');
  const more = (workKg: number, ...warmups: [kg: number, reps: number, done?: boolean][]) => {
    const w = oneMoreWarmup({ exercise: pulldown, workKg, warmups: warmups.map(([weightKg, reps, done = false]) => ({ weightKg, reps, done })) });
    return w && [w.weightKg, w.reps];
  };

  it('the recommended one that is missing, never 0 kg', () => {
    expect(more(60)).toEqual([45, 4]);
    expect(more(60, [45, 4])).toEqual([30, 8]);
  });

  it('nothing lighter after a heavier one, then the last one again', () => {
    expect(more(60, [45, 4, true])).toEqual([45, 4]);
    expect(more(60, [30, 8], [45, 4])).toEqual([45, 4]);
    expect(more(60, [30, 8, true])).toEqual([45, 4]);
  });

  it('without weight there is nothing to recommend', () => {
    expect(oneMoreWarmup({ exercise: ex('ex-pullup'), workKg: 0, warmups: [] })).toBeUndefined();
  });
});
