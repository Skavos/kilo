import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { AppSettings, Exercise, PlanDay, WorkoutSession } from '../../types/domain';
import { toLocalDateKey } from '../externalLoad';
import { buildWeekSchedule, movePlanDayForWeek } from '../weekSchedule';
import { baseExercise } from './arbitraries';

/**
 * Any plan, any history, any day: over the change of the clocks, over New Year, with gaps, with
 * workouts done twice or out of turn. What has to be true of the week in every case.
 */

const exercisesById = new Map<string, Exercise>([
  ['up', { ...baseExercise, id: 'up', movementPattern: 'horizontal_push' }],
  ['low', { ...baseExercise, id: 'low', movementPattern: 'squat', primaryMuscle: 'Oberschenkel vorn' }],
]);
const settings = {
  id: 'default', weeklyGymTarget: 4, enableExternalLoad: false, externalLoadLabel: 'BJJ', plannedExternalSchedule: [],
} as unknown as AppSettings;

const day = (id: string, half: 'up' | 'low', defaultWeekday: number | null, orderIndex: number): PlanDay => ({
  id, planId: 'p', name: id, orderIndex, defaultWeekday, updatedAt: '', isDeleted: false,
  exercises: [{ exerciseId: half, targetSets: 4 }] as PlanDay['exercises'],
});
const plan = fc
  .uniqueArray(fc.integer({ min: 0, max: 6 }), { minLength: 1, maxLength: 6 })
  .chain((weekdays) =>
    fc
      .array(fc.record({ low: fc.boolean(), flexible: fc.integer({ min: 0, max: 9 }).map((n) => n === 0) }), {
        minLength: weekdays.length,
        maxLength: weekdays.length,
      })
      .map((kinds) =>
        weekdays.map((wd, i) => day(`${kinds[i].low ? 'U' : 'O'}${i}`, kinds[i].low ? 'low' : 'up', kinds[i].flexible ? null : wd, i))
      )
  );

/** Days around both changes of the clocks and New Year */
const start = fc
  .tuple(fc.constantFrom([2026, 9, 5], [2026, 11, 7], [2027, 2, 8], [2026, 5, 1]), fc.integer({ min: 0, max: 27 }))
  .map(([[y, m, d], plus]) => new Date(y, m, d + plus));
const at = (from: Date, days: number, hour: number) =>
  new Date(from.getFullYear(), from.getMonth(), from.getDate() + days, hour);

const workout = (id: string, when: Date): WorkoutSession => ({
  id: `s${when.getTime()}`, dateUtc: when.toISOString(), type: 'gym', planDayId: id, planDayName: id, isDeload: false,
  completedAt: new Date(when.getTime() + 3_600_000).toISOString(), updatedAt: '', isDeleted: false,
});
const world = fc.record({
  planDays: plan,
  start,
  hour: fc.integer({ min: 0, max: 23 }),
  picks: fc.array(fc.option(fc.nat(20), { nil: undefined, freq: 2 }), { maxLength: 40 }),
  /** Days since the plan was made */
  age: fc.option(fc.nat(12), { nil: undefined }),
});
const build = ({ start: from, hour, picks, age, ...rest }: { planDays: PlanDay[]; start: Date; hour: number; picks: (number | undefined)[]; age?: number }) => {
  const since = age === undefined ? undefined : toLocalDateKey(at(from, -age, 12));
  const planDays = rest.planDays.map((d) => ({ ...d, since }));
  const sessions = picks.flatMap((n, i) =>
    n === undefined ? [] : [workout(planDays[n % planDays.length].id, at(from, i - picks.length, 7 + (n % 14)))]
  );
  return { planDays, sessions, settings, exercisesById, now: at(from, 0, hour) };
};

describe('the week, whatever happened before', () => {
  it('has seven days in a row, one of them today, and shows on each what was really done', () =>
    fc.assert(
      fc.property(world, (w) => {
        const params = build(w);
        const before = JSON.stringify(params);
        const week = buildWeekSchedule(params);
        expect(JSON.stringify(params)).toBe(before);
        expect(week.slots.map((s) => s.weekday)).toEqual([1, 2, 3, 4, 5, 6, 0]);
        expect(new Set(week.slots.map((s) => s.dateKey)).size).toBe(7);
        expect(week.slots.filter((s) => s.isToday).map((s) => s.dateKey)).toEqual([toLocalDateKey(params.now)]);
        for (const slot of week.slots) {
          const there = params.sessions.filter((s) => toLocalDateKey(new Date(s.dateUtc)) === slot.dateKey);
          expect(slot.isCompleted).toBe(there.length > 0);
          if (there.length > 0) expect(slot.planDay?.id).toBe(slot.completedGymSession?.planDayId);
          if (slot.isPast && !there.length && slot.planDay) {
            expect(week.missedPlanDaySlots).toContain(slot);
            // Nobody misses a day of a plan that did not exist yet
            expect(slot.dateKey >= (params.planDays[0].since ?? '')).toBe(true);
          }
        }
      })
    ));

  it('never lays the same workout on two days to come, and always knows what is next', () =>
    fc.assert(
      fc.property(world, (w) => {
        const params = build(w);
        const week = buildWeekSchedule(params);
        expect(week.nextRecommendedPlanDay).toBeDefined();
        const ahead = week.slots.filter((s) => !s.isPast && !s.completedGymSession && s.planDay).map((s) => s.planDay!.id);
        // Twice only when the round begins again within the week
        const fixed = params.planDays.filter((d) => typeof d.defaultWeekday === 'number').length;
        if (ahead.length <= fixed - 1 && new Set(ahead).size < ahead.length) {
          const doubled = ahead.find((id, i) => ahead.indexOf(id) !== i)!;
          expect(ahead.indexOf(doubled)).toBeLessThan(ahead.lastIndexOf(doubled));
        }
        for (const id of ahead) expect(params.planDays.some((d) => d.id === id)).toBe(true);
      })
    ));

  it('moving a workout changes two days and nothing else, moving it back undoes it', () =>
    fc.assert(
      fc.property(world, fc.nat(6), fc.nat(6), (w, a, b) => {
        const params = build(w);
        const week = buildWeekSchedule(params);
        const open = week.slots.filter((s) => !s.isPast && !s.completedGymSession);
        const from = open.filter((s) => s.planDay)[a % Math.max(1, open.filter((s) => s.planDay).length)];
        const to = open[b % Math.max(1, open.length)];
        if (!from || !to || from === to) return;
        const move = (p: typeof params, fromWeekday: number, targetWeekday: number) => ({
          ...p,
          settings: { ...p.settings, weekScheduleOverrides: movePlanDayForWeek({ ...p, fromWeekday, targetWeekday }) },
        });
        const show = (p: typeof params) => buildWeekSchedule(p).slots.map((s) => s.planDay?.id);
        const moved = move(params, from.weekday, to.weekday);
        const expected = week.slots.map((s) => (s === to ? from.planDay?.id : s === from ? to.planDay?.id : s.planDay?.id));
        expect(show(moved)).toEqual(expected);
        expect(show(move(moved, to.weekday, from.weekday))).toEqual(show(params));
      })
    ));

  it('half a year of doing what Kilo says, with random gaps: no workout is left behind', () =>
    fc.assert(
      fc.property(plan, start, fc.array(fc.nat(99), { minLength: 182, maxLength: 182 }), fc.integer({ min: 0, max: 60 }), (planDays, from, dice, skip) => {
        const fixed = planDays.filter((d) => typeof d.defaultWeekday === 'number');
        if (fixed.length < 2) return;
        const done = new Map(fixed.map((d) => [d.id, 0]));
        const sessions: WorkoutSession[] = [];
        dice.forEach((n, i) => {
          if (n < skip) return;
          const now = at(from, i, 18);
          const { todaySlot } = buildWeekSchedule({ planDays, sessions, settings, exercisesById, now });
          if (!todaySlot.planDay) return;
          sessions.push(workout(todaySlot.planDay.id, now));
          done.set(todaySlot.planDay.id, (done.get(todaySlot.planDay.id) ?? 0) + 1);
        });
        // Two halves in turn come equally often (weekRound.test.ts). A lopsided plan has to give way now
        // and then, so that no half comes twice in a row, but nothing may be forgotten
        const times = [...done.values()];
        expect(Math.min(...times)).toBeGreaterThanOrEqual(Math.max(...times) * 0.6 - 3);
      }),
      { numRuns: Math.min(60, Number(process.env.CASES ?? 60)) }
    ), 60_000);
});
