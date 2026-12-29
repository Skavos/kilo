import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Exercise, PlanDayExercise, SetLog } from '../../types/domain';
import {
  buildExerciseProgression, formatKgDe, getNextWeightDown, getNextWeightUp, isAssisted, resolveDeviceWeightSpec,
  snapToDeviceWeight, stepWeightKg,
} from '../progression';
import { MODES, baseExercise, gymWith, lastSets, log, machine, plan, planFor } from './arbitraries';

/** Rules that hold for every case there is, not only for the ones somebody thought of. */

type Params = Parameters<typeof buildExerciseProgression>[0];
const run = (o: Partial<Params> & { exercise?: Exercise }) =>
  buildExerciseProgression({ exercise: baseExercise, planExercise: planFor(), lastSessionWorkLogs: [], isDeload: false, ...o });
const weights = (p: ReturnType<typeof run>) => p.sets.map((s) => s.weightKg);
const EPS = 1e-6;

describe('the next workout, whatever happened in the last one', () => {
  const situation = fc.record({
    device: machine,
    planExercise: plan,
    logs: lastSets(),
    breakDays: fc.constantFrom(0, 3, 13, 14, 27, 28, 83, 84, 400),
    isDeload: fc.boolean(),
    otherGym: fc.boolean(),
  });
  const next = (s: { device: Partial<Exercise>; planExercise: PlanDayExercise; logs: SetLog[] } & Partial<Params>) =>
    run({ ...s, exercise: { ...baseExercise, ...s.device }, lastSessionWorkLogs: s.logs });

  /**
   * One weight for all sets, and one this machine has. With several weights, more repetitions can
   * make another one count, and between two steps rounding may differ by half a step.
   */
  const oneRealWeight = (s: { device: Partial<Exercise>; logs: SetLog[] }) => {
    const weightKg = snapToDeviceWeight(s.logs[0].weightKg, resolveDeviceWeightSpec({ ...baseExercise, ...s.device }));
    return s.logs.map((l) => ({ ...l, weightKg }));
  };

  it('is complete: every planned set, real numbers, a sentence', () => {
    return fc.assert(
      fc.property(situation, (s) => {
        const p = next(s);
        if (!s.isDeload) expect(p.sets).toHaveLength(s.planExercise.targetSets);
        expect(p.sets.length).toBeGreaterThan(0);
        p.sets.forEach((set, i) => {
          expect(set.setIndex).toBe(i + 1);
          expect(Number.isFinite(set.weightKg) && set.weightKg > 0).toBe(true);
          expect(Number.isInteger(set.reps) && set.reps > 0).toBe(true);
          // The sets from another machine are no „last time“
          expect(set.previousWeightKg).toBe(s.otherGym ? undefined : s.logs[i]?.weightKg);
          expect(set.previousReps).toBe(s.otherGym ? undefined : s.logs[i]?.reps);
        });
        expect(p.summaryExplanation).toMatch(/^[^…→·]+[.]$/);
        expect(p.summaryExplanation).not.toMatch(/undefined|NaN|Infinity|-\d/);
      })
    );
  });

  it('changes nothing it was given and always comes to the same result, in whatever order the sets arrive', () => {
    return fc.assert(
      fc.property(situation, (s) => {
        const before = JSON.stringify(s);
        const p = next(s);
        expect(JSON.stringify(s)).toBe(before);
        expect(next({ ...s, logs: [...s.logs].reverse() })).toEqual(p);
      })
    );
  });

  it('more repetitions last time never lead to less weight', () => {
    return fc.assert(
      fc.property(situation, fc.integer({ min: 1, max: 5 }), (s, more) => {
        const logs = oneRealWeight(s);
        const a = weights(next({ ...s, logs }));
        const b = weights(next({ ...s, logs: logs.map((l) => ({ ...l, reps: l.reps + more })) }));
        a.forEach((kg, i) => expect(b[i]).toBeGreaterThanOrEqual(kg - EPS));
      })
    );
  });

  it('more in reserve last time never leads to less weight', () => {
    return fc.assert(
      fc.property(situation, fc.integer({ min: 0, max: 2 }), (s, rir) => {
        const logs = (r: number) => oneRealWeight(s).map((l) => ({ ...l, rir: r }));
        const a = weights(next({ ...s, logs: logs(rir) }));
        const b = weights(next({ ...s, logs: logs(rir + 1) }));
        a.forEach((kg, i) => expect(b[i]).toBeGreaterThanOrEqual(kg - EPS));
      })
    );
  });

  it('a longer break never leads to more weight, and from two weeks on nothing goes up', () => {
    return fc.assert(
      fc.property(situation, (s) => {
        const heaviest = Math.max(...s.logs.map((l) => l.weightKg));
        let before = Infinity;
        for (const breakDays of [0, 13, 14, 27, 28, 83, 84, 400]) {
          const kg = Math.max(...weights(next({ ...s, breakDays, isDeload: false, otherGym: false })));
          expect(kg).toBeLessThanOrEqual(before + EPS);
          if (breakDays >= 14) expect(kg).toBeLessThanOrEqual(heaviest + EPS);
          before = kg;
        }
      })
    );
  });

  it('a deload and a new gym are never heavier than last time', () => {
    return fc.assert(
      fc.property(situation, (s) => {
        const heaviest = Math.max(...s.logs.map((l) => l.weightKg));
        for (const o of [{ isDeload: true }, { isDeload: false, otherGym: true }]) {
          expect(Math.max(...weights(next({ ...s, ...o })))).toBeLessThanOrEqual(heaviest + EPS);
        }
      })
    );
  });

  it('counts in pounds as well: everything twice as heavy gives everything twice as heavy', () => {
    return fc.assert(
      fc.property(situation, (s) => {
        const twice = {
          ...s,
          device: {
            minIncrementKg: s.device.minIncrementKg! * 2,
            maxWeightKg: s.device.maxWeightKg && s.device.maxWeightKg * 2,
            weightStepsKg: s.device.weightStepsKg?.map((x) => x * 2),
          },
          logs: s.logs.map((l) => ({ ...l, weightKg: l.weightKg * 2 })),
        };
        const a = next(s);
        const b = next(twice);
        expect(b.sets.map((x) => x.reps)).toEqual(a.sets.map((x) => x.reps));
        b.sets.forEach((x, i) => expect(x.weightKg).toBeCloseTo(a.sets[i].weightKg * 2, 1));
      })
    );
  });

  it('says why whenever the weight is another one than last time', () => {
    return fc.assert(
      fc.property(situation, (s) => {
        const p = next(s);
        const other = p.sets.some((x) => x.previousWeightKg !== undefined && Math.abs(x.weightKg - x.previousWeightKg) > EPS);
        // Sets corrected in between go back to the one weight of the exercise, that is the rule itself
        if (other && new Set(s.logs.map((l) => l.weightKg)).size === 1) expect(p.isReason).toBe(true);
      })
    );
  });

  it('repeats what is reached until it is reached: nobody gets stuck and nobody goes round in circles', () => {
    return fc.assert(
      fc.property(machine, plan, fc.integer({ min: 4, max: 40 }), (device, planExercise, n) => {
        const exercise = { ...baseExercise, ...device, maxWeightKg: undefined };
        const start = snapToDeviceWeight(n * 2.5, resolveDeviceWeightSpec(exercise));
        // Somebody who always does exactly what is asked, never enters a reserve and never fails
        let logs = Array.from({ length: planExercise.targetSets }, (_, i) => log(i + 1, start, planExercise.repMin));
        let kg = start;
        let last = 0;
        for (let i = 0; i < 120; i++) {
          const p = run({ exercise, planExercise, lastSessionWorkLogs: logs });
          expect(p.sets[0].weightKg).toBeGreaterThanOrEqual(kg - EPS);
          if (p.sets[0].weightKg > kg + EPS) last = i;
          // The range plus the three extra repetitions of the bridge and the step itself
          expect(i - last).toBeLessThanOrEqual(planExercise.repMax - planExercise.repMin + 5);
          kg = p.sets[0].weightKg;
          logs = p.sets.map((x) => log(x.setIndex, x.weightKg, x.reps));
        }
      }),
      { numRuns: 300 }
    );
  });
});

describe('weights of a device', () => {
  const spec = machine.map((m) => resolveDeviceWeightSpec({ ...baseExercise, ...m }));
  const kg = fc.integer({ min: 1, max: 1200 }).map((n) => n / 4);

  it('rounding finds a weight that exists, the nearest one, and leaves it alone the second time', () => {
    return fc.assert(
      fc.property(spec, kg, (s, x) => {
        const snapped = snapToDeviceWeight(x, s);
        expect(snapToDeviceWeight(snapped, s)).toBeCloseTo(snapped, 6);
        if (s.maxWeightKg) expect(snapped).toBeLessThanOrEqual(s.maxWeightKg);
        if (s.weightStepsKg) {
          expect(s.weightStepsKg).toContain(snapped);
          for (const step of s.weightStepsKg) expect(Math.abs(snapped - x)).toBeLessThanOrEqual(Math.abs(step - x) + EPS);
        } else if (x >= s.minIncrementKg && x <= (s.maxWeightKg ?? Infinity)) {
          expect(Math.abs(snapped - x)).toBeLessThanOrEqual(s.minIncrementKg / 2 + 0.01);
        }
      })
    );
  });

  it('one step up is heavier, one step down lighter, and back again is the same', () => {
    return fc.assert(
      fc.property(spec, kg, (s, x) => {
        const here = snapToDeviceWeight(x, { ...s, maxWeightKg: undefined });
        const up = getNextWeightUp(here, s);
        expect(up).toBeGreaterThan(here);
        expect(getNextWeightDown(here, s)).toBeLessThanOrEqual(here);
        if (!s.weightStepsKg || up <= s.weightStepsKg.at(-1)!) expect(getNextWeightDown(up, s)).toBeCloseTo(here, 2);
      })
    );
  });

  it('the buttons plus and minus stay between nothing and the limit', () => {
    return fc.assert(
      fc.property(spec, fc.array(fc.constantFrom(1 as const, -1 as const), { maxLength: 60 }), (s, taps) => {
        let x = snapToDeviceWeight(30, s);
        for (const dir of taps) {
          const y = stepWeightKg(x, dir, s);
          expect((y - x) * dir).toBeGreaterThanOrEqual(-EPS);
          expect(y).toBeGreaterThanOrEqual(0);
          if (s.maxWeightKg) expect(y).toBeLessThanOrEqual(s.maxWeightKg);
          x = y;
        }
      })
    );
  });

  it('nonsense in means nothing out', () => {
    const s = resolveDeviceWeightSpec(baseExercise);
    for (const x of [NaN, Infinity, -Infinity, -5, 0]) expect(snapToDeviceWeight(x, s)).toBe(0);
    expect(formatKgDe(NaN)).toBe('0');
    expect(formatKgDe(42.5)).toBe('42,5');
    const strange = { ...baseExercise, minIncrementKg: -2, weightStepsKg: [NaN, 10, -5, 5, 10], maxWeightKg: 0 };
    expect(resolveDeviceWeightSpec(strange)).toEqual({ minIncrementKg: 0, weightStepsKg: [5, 10], maxWeightKg: undefined, minWeightKg: undefined });
  });
});

/**
 * All combinations instead of a sample: faults come from the interaction of two or three
 * conditions, hardly ever of more (Kuhn et al., NIST). The logic is fast enough to try every one.
 */
describe('every combination of the conditions', () => {
  const kinds: [string, Partial<Exercise>, number][] = [
    ['5 kg steps', { minIncrementKg: 5 }, 60],
    ['1.25 kg steps', { minIncrementKg: 1.25 }, 20],
    ['at the limit', { minIncrementKg: 5, maxWeightKg: 60 }, 60],
    ['just below the limit', { minIncrementKg: 5, maxWeightKg: 62 }, 60],
    ['stack', { weightStepsKg: [10, 17, 24, 31, 38], minIncrementKg: 7 }, 24],
    ['lowest plate', { weightStepsKg: [10, 17, 24], minIncrementKg: 7 }, 10],
    ['barbell', { name: 'Kniebeuge (Langhantel)', minIncrementKg: 2.5 }, 60],
    ['empty bar', { name: 'Kniebeuge (Langhantel)', minIncrementKg: 2.5 }, 20],
    ['dumbbell', { name: 'Curls (Kurzhantel)', minIncrementKg: 2 }, 8],
    ['bodyweight', { isBodyweight: true, minIncrementKg: undefined }, 0],
    ['belt', { isBodyweight: true, minIncrementKg: undefined }, 5],
    ['assisted', { id: 'ex-assisted-pullup', minIncrementKg: 5 }, 40],
  ];
  const own = (kg: number) => gymWith({ exerciseOverrides: { e: { available: true, minIncrementKg: kg } } });

  it.each(kinds)('%s', (_, device, kg) => {
    const exercise = { ...baseExercise, ...device } as Exercise;
    let cases = 0;
    for (const progressionMode of MODES)
      for (const [repMin, repMax] of [[8, 12], [5, 5]])
        for (const targetRir of [0, 2])
          for (const doneSets of [1, 2, 3])
            for (const reps of [1, repMin - 4, repMin - 1, repMin, repMax - 1, repMax, repMax + 1, repMax + 3])
              for (const rir of [undefined, 0, 1, 2, 3])
                for (const isDeload of [false, true])
                  for (const breakDays of [0, 14, 28, 84])
                    for (const [elsewhere, otherGym] of [[false, false], [true, false], [true, true]])
                      for (const gymProfile of [undefined, own(5)]) {
                        const planExercise = planFor({ progressionMode, repMin, repMax, targetRir });
                        const p = run({
                          exercise, planExercise, isDeload, breakDays, elsewhere, otherGym, gymProfile,
                          lastSessionWorkLogs: Array.from({ length: doneSets }, (_x, i) => log(i + 1, kg, Math.max(1, reps), rir)),
                        });
                        cases++;
                        const spec = resolveDeviceWeightSpec(exercise, gymProfile);
                        const ok =
                          p.sets.length === (isDeload ? 2 : 3) &&
                          p.sets.every(
                            (s) =>
                              Number.isFinite(s.weightKg) &&
                              (kg > 0 && !exercise.isBodyweight ? s.weightKg > 0 : s.weightKg >= 0) &&
                              s.weightKg <= (spec.maxWeightKg ?? Infinity) &&
                              s.weightKg >= (/Langhantel/.test(exercise.name) ? 20 : 0) &&
                              Number.isInteger(s.reps) && s.reps >= 1 &&
                              // Only one step up, and none after a break, in a deload or on another machine
                              s.weightKg <= Math.max(getNextWeightUp(kg, spec), kg * 1.12) + EPS &&
                              (!(isDeload || breakDays >= 14 || otherGym) || s.weightKg <= Math.max(kg, spec.minIncrementKg)) &&
                              // Too hard is never answered with more
                              (reps >= repMin || isAssisted(exercise) || s.weightKg <= Math.max(kg, spec.minIncrementKg)) &&
                              (rir !== 0 || targetRir === 0 || isAssisted(exercise) || s.weightKg <= Math.max(kg, spec.minIncrementKg))
                          ) &&
                          !/undefined|NaN|Infinity/.test(p.summaryExplanation);
                        if (!ok) {
                          expect({ progressionMode, repMin, repMax, targetRir, doneSets, reps, rir, isDeload, breakDays, elsewhere, otherGym, own: Boolean(gymProfile), p }).toBe('fine');
                        }
                      }
    expect(cases).toBe(3 * 2 * 2 * 3 * 8 * 5 * 2 * 4 * 3 * 2);
  });
});
