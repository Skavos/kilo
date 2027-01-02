import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { SEED_EXERCISES } from '../../db/seed';
import type { EquipmentPreference, Exercise } from '../../types/domain';
import { estimateMinutes, shortenDay } from '../dayLength';
import { equipmentOf } from '../equipment';
import { buildEmptyPlan, buildGuidedPlan } from '../planBuilder';
import { buildExerciseProgression, isAssisted, resolveDeviceWeightSpec, snapToDeviceWeight } from '../progression';
import { planDayRegion } from '../recovery';
import { computePlanVolumeCheck, describePlanVolume, musclesLeftOut, type MuscleVolumeSummary } from '../volume';
import { MAIN_MUSCLE_GROUPS } from '../../types/domain';
import './arbitraries';

/** Every plan the assistant can make: all days, all kinds of equipment, any blocked exercise, any second sport. */

const all: Exercise[] = SEED_EXERCISES.map((e) => ({
  ...e, isCustom: false, isExcluded: e.isExcluded ?? false, updatedAt: '', isDeleted: false,
}));
/** All of them, and only real ones: a wrong word would quietly plan with machines */
const PREFERENCES = ['maschinen_kabel', 'gemischt', 'freihantel'] as const satisfies readonly EquipmentPreference[];
const wish = fc.record({
  daysPerWeek: fc.integer({ min: 1, max: 6 }),
  /** The days are chosen, or the best ones are found */
  chosen: fc.option(fc.shuffledSubarray([0, 1, 2, 3, 4, 5, 6], { minLength: 7 }), { nil: undefined }),
  equipmentPreference: fc.constantFrom(...PREFERENCES),
  minutes: fc.constantFrom(undefined, 45, 60, 75),
  blocked: fc.subarray(all.map((e) => e.id), { maxLength: 15 }),
  sport: fc.uniqueArray(fc.integer({ min: 0, max: 6 }), { maxLength: 3 }),
});

describe('a new plan', () => {
  it('can be trained as it is', () =>
    fc.assert(
      fc.property(wish, ({ blocked, sport, chosen, ...rest }) => {
        const weekdays = chosen?.slice(0, rest.daysPerWeek);
        const exercises = all.map((e) => ({ ...e, isExcluded: e.isExcluded || blocked.includes(e.id) }));
        const byId = new Map(exercises.map((e) => [e.id, e]));
        const { days, schedulingNote } = buildGuidedPlan({
          ...rest, weekdays, name: '', availableExercises: exercises,
          externalSchedule: sport.map((dayOfWeek) => ({ dayOfWeek, timeLabel: '18:00' })),
        });
        expect(days).toHaveLength(rest.daysPerWeek);
        expect(new Set(days.map((d) => d.defaultWeekday)).size).toBe(rest.daysPerWeek);
        if (weekdays) expect(days.map((d) => d.defaultWeekday).sort()).toEqual([...weekdays].sort());
        for (const d of days) {
          if (rest.minutes) expect(estimateMinutes(d)).toBeLessThanOrEqual(rest.minutes);
          expect(d.exercises.length).toBeGreaterThanOrEqual(2);
          expect(new Set(d.exercises.map((e) => e.exerciseId)).size).toBe(d.exercises.length);
          expect(d.exercises.map((e) => e.orderIndex)).toEqual(d.exercises.map((_, i) => i));
          for (const pe of d.exercises) {
            const ex = byId.get(pe.exerciseId)!;
            expect(ex.isExcluded).toBe(false);
            expect(isAssisted(ex)).toBe(false);
            expect(pe.targetSets).toBeGreaterThan(0);
            expect(pe.repMin).toBeLessThanOrEqual(pe.repMax);
            const kg = pe.initialWeightKg ?? 0;
            expect(kg).toBeCloseTo(ex.isBodyweight ? 0 : snapToDeviceWeight(kg, resolveDeviceWeightSpec(ex)));
            expect(kg > 0).toBe(!ex.isBodyweight);
            for (const w of pe.warmupSets) expect(w.weightKg).toBeLessThan(kg);
            const first = buildExerciseProgression({ exercise: ex, planExercise: pe, lastSessionWorkLogs: [], isDeload: false });
            expect(first.sets).toHaveLength(pe.targetSets);
            for (const s of first.sets) expect(s.weightKg).toBeCloseTo(kg);
          }
        }
        // Whoever has no hint about it never gets legs the day before the other sport
        if (!schedulingNote?.startsWith('Bei so vielen')) {
          for (const d of days) {
            if (planDayRegion(d, byId) === 'Unterkörper') expect(sport).not.toContain((d.defaultWeekday! + 1) % 7);
          }
        }
      }),
      { numRuns: Math.min(400, Number(process.env.CASES ?? 400)) }
    ));

  // At least 4 sets a week for each big muscle (Iversen et al. 2021), each one twice a week (ACSM 2026).
  // Counted as in that review: every set in which the muscle works
  const byId = new Map(all.map((e) => [e.id, e]));
  const cases = [2, 3, 4, 5, 6].flatMap((n) =>
    [45, 60, 75].flatMap((m) => PREFERENCES.map((e) => [n, m, e] as const))
  );
  it.each(cases)('%i days, %i minutes, %s: chest, back and legs get enough', (daysPerWeek, minutes, equipmentPreference) => {
    const { days } = buildGuidedPlan({ name: '', daysPerWeek, minutes, equipmentPreference, availableExercises: all });
    const sets = new Map(computePlanVolumeCheck(days, byId).weeklyVolume.map((v) => [v.muscle, v.directSets + 2 * v.secondarySets]));
    for (const muscle of ['Brust', 'Rücken (Lat)', 'Oberschenkel vorn', 'Beinbeuger']) {
      expect(sets.get(muscle) ?? 0, muscle).toBeGreaterThanOrEqual(4);
      const daysWithIt = days.filter((d) =>
        d.exercises.some((pe) => {
          const ex = byId.get(pe.exerciseId)!;
          return ex.primaryMuscle === muscle || ex.secondaryMuscles.includes(muscle);
        })
      ).length;
      expect(daysWithIt, muscle).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('a plan of one\'s own', () => {
  it('has a day for every chosen weekday, Monday first, still without exercises', () => {
    const { plan, days } = buildEmptyPlan('Mein Plan', [0, 5, 2]);
    expect(days.map((d) => [d.name, d.shortLabel, d.defaultWeekday, d.orderIndex, d.exercises.length])).toEqual([
      ['Training A', 'A', 2, 0, 0],
      ['Training B', 'B', 5, 1, 0],
      ['Training C', 'C', 0, 2, 0],
    ]);
    expect(days.every((d) => d.planId === plan.id && d.since)).toBe(true);
  });
});

describe('what the plan page says about it', () => {
  const byId = new Map(all.map((e) => [e.id, e]));
  /** Sets that train the muscle itself, everything else not at all */
  const only = (sets: Record<string, number>) =>
    describePlanVolume(
      Object.entries(sets).map(([muscle, n]) => ({ muscle, sets: n, directSets: n, secondarySets: 0 }) as MuscleVolumeSummary)
    );
  const everything = (n: number) => Object.fromEntries(MAIN_MUSCLE_GROUPS.map((m) => [m, n]));

  it('does not run down a small plan it has made itself', () => {
    for (const minutes of [45, 60, 75]) {
      const { days } = buildGuidedPlan({ name: '', daysPerWeek: 2, minutes, equipmentPreference: 'maschinen_kabel', availableExercises: all });
      expect(describePlanVolume(computePlanVolumeCheck(days, byId).weeklyVolume)).toMatch(/^Am wenigsten bekommen/);
    }
  });

  it('says yes only when no big muscle is left out', () => {
    expect(only(everything(10))).toMatch(/^Alle großen Muskeln/);
    expect(only({ Brust: 12, Bizeps: 12 })).toBe('Nicht dabei: Rücken (Lat), Oberer Rücken und 7 weitere');
    expect(only({ ...everything(12), Trizeps: 0 })).toBe('Nicht dabei: Trizeps');
    expect(only({ ...everything(12), Trizeps: 8, Brust: 9 })).toBe('Weniger als 10 Sätze pro Woche: Trizeps und Brust');
  });

  it('every muscle it calls missing is among those the overview shows without sets', () => {
    const volume = (sets: Record<string, number>) =>
      Object.entries(sets).map(([muscle, n]) => ({ muscle, sets: n, directSets: n, secondarySets: 0 }) as MuscleVolumeSummary);
    expect(musclesLeftOut(volume(everything(10)))).toEqual([]);
    expect(musclesLeftOut(volume({ ...everything(12), 'Hintere Schulter': 0 }))).toEqual(['Hintere Schulter']);
    const { 'Hintere Schulter': _, ...rest } = everything(12) as Record<string, number>;
    expect(musclesLeftOut(volume(rest))).toEqual(['Hintere Schulter']);
    expect(musclesLeftOut(volume({ Brust: 12, Bizeps: 12 }))).toHaveLength(9);
  });

  it('a plan without legs is no good start', () => {
    expect(only({ ...everything(6), Beinbeuger: 3 })).toMatch(/^Weniger als 10/);
    expect(only({ ...everything(6), Beinbeuger: 4 })).toMatch(/^Am wenigsten bekommen/);
  });
});

describe('little time today', () => {
  const byId = new Map(all.map((e) => [e.id, e]));

  const wanted = fc.record({
    daysPerWeek: fc.integer({ min: 1, max: 6 }),
    minutes: fc.constantFrom(45, 60, 75),
    equipmentPreference: fc.constantFrom(...PREFERENCES),
  });

  it('about half an hour, with the big exercises of the day', () => {
    return fc.assert(
      fc.property(wanted, (w) => {
        const { days } = buildGuidedPlan({ name: '', availableExercises: all, ...w });
        for (const day of days) {
          const before = JSON.stringify(day);
          const short = shortenDay(day, byId);
          expect(JSON.stringify(day)).toBe(before); // the plan itself stays
          if (!short) {
            expect(estimateMinutes(day)).toBeLessThan(45);
            continue;
          }
          expect(short.minutes).toBeLessThanOrEqual(40);
          expect(short.fullMinutes - short.minutes).toBeGreaterThanOrEqual(10);
          expect(short.sets.size).toBeGreaterThanOrEqual(3);
          for (const pe of day.exercises) {
            const sets = short.sets.get(pe.id);
            if (sets === undefined) expect(byId.get(pe.exerciseId)!.isCompound, 'left out').toBe(false);
            else expect(sets).toBeGreaterThanOrEqual(2);
            expect(sets ?? 0).toBeLessThanOrEqual(pe.targetSets);
          }
        }
      })
    );
  });

  it('is another half hour with each kind of equipment', () => {
    const [machines, mixed, free] = PREFERENCES.map((equipmentPreference) =>
      buildGuidedPlan({ name: '', daysPerWeek: 2, minutes: 60, equipmentPreference, availableExercises: all }).days.flatMap((day) => {
        const { sets } = shortenDay(day, byId)!;
        return day.exercises.filter((pe) => sets.has(pe.id)).map((pe) => byId.get(pe.exerciseId)!);
      })
    );
    const byHand = (list: Exercise[]) => list.filter((e) => ['barbell', 'dumbbell'].includes(equipmentOf(e))).length / list.length;
    expect(byHand(machines)).toBe(0);
    expect(byHand(mixed)).toBeGreaterThan(0);
    // A wish, not a ban: the lat pulldown stays, pull-ups are too hard to be planned unasked
    expect(byHand(free)).toBeGreaterThan(0.5);
    expect(new Set([machines, mixed, free].map((list) => list.map((e) => e.id).join())).size).toBe(3);
  });

  it('goes by the real time as soon as it is known', () => {
    const [day] = buildGuidedPlan({ name: '', daysPerWeek: 2, minutes: 60, equipmentPreference: 'maschinen_kabel', availableExercises: all }).days;
    const estimated = shortenDay(day, byId)!;
    const slow = shortenDay(day, byId, estimated.fullMinutes * 1.5)!;
    expect(slow.fullMinutes).toBe(estimated.fullMinutes * 1.5);
    expect(slow.minutes).toBeGreaterThan(estimated.minutes);
    expect([...slow.sets]).toEqual([...estimated.sets]);
  });

  it('says nothing about a day that is short anyway', () => {
    const [day] = buildGuidedPlan({ name: '', daysPerWeek: 2, minutes: 45, equipmentPreference: 'maschinen_kabel', availableExercises: all }).days;
    const two = { exercises: day.exercises.slice(0, 2) };
    expect(shortenDay(two, byId)).toBeUndefined();
    expect(shortenDay({ exercises: [] }, byId)).toBeUndefined();
  });
});
