import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { SEED_EXERCISES } from '../../db/seed';
import type { Exercise } from '../../types/domain';
import { buildGuidedPlan, estimateMinutes } from '../planBuilder';
import { buildExerciseProgression, isAssisted, resolveDeviceWeightSpec, snapToDeviceWeight } from '../progression';
import { planDayRegion } from '../recovery';
import { computePlanVolumeCheck } from '../volume';
import './arbitraries';

/** Every plan the assistant can make: all days, all kinds of equipment, any blocked exercise, any second sport. */

const all: Exercise[] = SEED_EXERCISES.map((e) => ({
  ...e, isCustom: false, isExcluded: e.isExcluded ?? false, updatedAt: '', isDeleted: false,
}));
const wish = fc.record({
  daysPerWeek: fc.integer({ min: 2, max: 6 }),
  equipmentPreference: fc.constantFrom('maschinen_kabel' as const, 'gemischt' as const, 'freihantel' as const),
  minutes: fc.constantFrom(undefined, 45, 60, 75),
  blocked: fc.subarray(all.map((e) => e.id), { maxLength: 15 }),
  sport: fc.uniqueArray(fc.integer({ min: 0, max: 6 }), { maxLength: 3 }),
});

describe('a new plan', () => {
  it('can be trained as it is', () =>
    fc.assert(
      fc.property(wish, ({ blocked, sport, ...rest }) => {
        const exercises = all.map((e) => ({ ...e, isExcluded: e.isExcluded || blocked.includes(e.id) }));
        const byId = new Map(exercises.map((e) => [e.id, e]));
        const { days, schedulingNote } = buildGuidedPlan({
          ...rest, name: '', availableExercises: exercises,
          externalSchedule: sport.map((dayOfWeek) => ({ dayOfWeek, timeLabel: '18:00' })),
        });
        expect(days).toHaveLength(rest.daysPerWeek);
        expect(new Set(days.map((d) => d.defaultWeekday)).size).toBe(rest.daysPerWeek);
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
    [45, 60, 75].flatMap((m) => (['maschinen_kabel', 'gemischt', 'freihantel'] as const).map((e) => [n, m, e] as const))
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
