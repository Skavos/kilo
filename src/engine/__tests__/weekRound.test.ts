import { describe, expect, it } from 'vitest';
import { SEED_EXERCISES } from '../../db/seed';
import type { AppSettings, Exercise, PlanDay, WorkoutSession } from '../../types/domain';
import { buildWeekSchedule, movePlanDayForWeek } from '../weekSchedule';

/** The order goes on after skipped workouts, whatever the calendar week says. */

const exercisesById = new Map<string, Exercise>(
  SEED_EXERCISES.map((e) => [e.id, { ...e, isCustom: false, isExcluded: false, updatedAt: '', isDeleted: false }])
);
const UPPER = ['ex-chest-press-machine', 'ex-lat-pulldown', 'ex-overhead-press'];
const LOWER = ['ex-leg-press', 'ex-romanian-deadlift'];

const plan = (weekdays: Record<string, number>): PlanDay[] =>
  Object.entries(weekdays).map(([id, defaultWeekday], orderIndex) => ({
    id, planId: 'p', name: id, shortLabel: id, orderIndex, defaultWeekday, updatedAt: '', isDeleted: false,
    exercises: (id.startsWith('U') ? LOWER : UPPER).map((exerciseId) => ({ exerciseId, targetSets: 4 }) as PlanDay['exercises'][number]),
  }));
const alternating = plan({ O1: 1, U1: 3, O2: 5, U2: 6 });
const mirrored = plan({ O1: 1, U1: 2, U2: 5, O2: 6 });

const settings = {
  id: 'default', weeklyGymTarget: 4, enableExternalLoad: false, externalLoadLabel: 'BJJ', plannedExternalSchedule: [],
} as unknown as AppSettings;

/** Day 0 = Monday, 7 December 2026 */
const date = (day: number, hour = 18) => new Date(2026, 11, 7 + day, hour);
const trained = (days: Record<number, string>): WorkoutSession[] =>
  Object.entries(days).map(([day, id]) => ({
    id: `s${day}`, dateUtc: date(Number(day)).toISOString(), type: 'gym', planDayId: id, planDayName: id, isDeload: false,
    completedAt: date(Number(day), 19).toISOString(), updatedAt: '', isDeleted: false,
  }));
const weekOn = (day: number, days: Record<number, string>, planDays = alternating, s = settings, hour = 9) =>
  buildWeekSchedule({ planDays, sessions: trained(days), settings: s, exercisesById, now: date(day, hour) });
const bar = (...args: Parameters<typeof weekOn>) => weekOn(...args).slots.map((x) => x.shortLabel).join(' ');
const next = (...args: Parameters<typeof weekOn>) => {
  const w = weekOn(...args);
  return `${w.nextRecommendedPlanDay?.id} ${w.nextRecommendedWeekday}`;
};

const full = { 0: 'O1', 2: 'U1', 4: 'O2', 5: 'U2' };

describe('the order goes on after skipped workouts', () => {
  it('nothing skipped: every workout stays on its weekday', () => {
    expect(bar(0, {})).toBe('O1 — U1 — O2 U2 —');
    expect(bar(7, full)).toBe('O1 — U1 — O2 U2 —');
    expect(next(6, full)).toBe('O1 1');
  });

  it('reported case: Fr and Sa skipped, O2 made up on So, then U2 instead of O1', () => {
    const before = { 0: 'O1', 2: 'U1' };
    const sunday = weekOn(6, before);
    expect(sunday.missedPlanDaySlots.map((s) => `${s.weekdayLabel} ${s.planDay?.id}`)).toEqual(['Fr O2', 'Sa U2']);

    const after = { ...before, 6: 'O2' };
    expect(next(6, after, alternating, settings, 20)).toBe('U2 1');
    // Fr is made up, only Sa is still open
    expect(bar(6, after, alternating, settings, 20)).toBe('O1 — U1 — — U2 O2');
    expect(bar(7, after)).toBe('U2 — O1 — U1 O2 —');
  });

  it('a workout on a free day brings the week back to the plan', () => {
    const behind = { 0: 'O1', 2: 'U1', 6: 'O2', 7: 'U2' };
    const tuesday = weekOn(8, behind);
    expect(tuesday.catchesUpToday).toBe(true);
    expect(tuesday.nextRecommendedPlanDay?.id).toBe('O1');
    expect(weekOn(8, { ...full, 7: 'O1' }).catchesUpToday).toBe(false);

    const caughtUp = { ...behind, 8: 'O1' };
    expect(bar(8, caughtUp, alternating, settings, 20)).toBe('U2 O1 U1 — O2 U2 —');
    expect(weekOn(9, caughtUp).catchesUpToday).toBe(false);
    expect(bar(14, { ...caughtUp, 9: 'U1', 11: 'O2', 12: 'U2' })).toBe('O1 — U1 — O2 U2 —');
  });

  it('without a free day the order stays behind, week after week', () => {
    const behind = { 0: 'O1', 2: 'U1', 6: 'O2', 7: 'U2', 9: 'O1', 11: 'U1', 12: 'O2' };
    expect(next(12, behind, alternating, settings, 20)).toBe('U2 1');
    expect(bar(14, behind)).toBe('U2 — O1 — U1 O2 —');
    expect(bar(21, { ...behind, 14: 'U2', 16: 'O1', 18: 'U1', 19: 'O2' })).toBe('U2 — O1 — U1 O2 —');
  });

  it('skipped within the week: the rest moves on, what no longer fits is named', () => {
    const w = weekOn(1, {});
    expect(w.slots.map((x) => x.shortLabel).join(' ')).toBe('O1 — O1 — U1 O2 —');
    expect(w.missedPlanDaySlots.map((s) => s.weekdayLabel)).toEqual(['Mo']);
    expect(w.laterPlanDays.map((d) => `${d.planDay.id} ${d.weekday}`)).toEqual(['U2 1']);
    expect(w.catchesUpToday).toBe(true);
    // Two days skipped are two workouts open, both come again
    expect(bar(3, {})).toBe('O1 — U1 — O1 U1 —');
    expect(bar(5, { 4: 'O1' })).toBe('— — U1 — O1 U1 —');
  });

  it('a whole week or three off: it goes on where it stopped', () => {
    expect(bar(14, full)).toBe('O1 — U1 — O2 U2 —');
    expect(bar(28, { 0: 'O1', 2: 'U1', 4: 'O2' })).toBe('U2 — O1 — U1 O2 —');
  });

  it('swapped workouts are only swapped once', () => {
    const swapped = { 0: 'U1', 2: 'O1', 4: 'O2', 5: 'U2' };
    expect(bar(1, { 0: 'U1' })).toBe('U1 — O1 — O2 U2 —');
    expect(bar(7, swapped)).toBe('O1 — U1 — O2 U2 —');
    expect(bar(7, { 0: 'U2', 2: 'O1', 4: 'U1', 5: 'O2' })).toBe('O1 — U1 — O2 U2 —');
  });

  it('done early: the day becomes free, also across the weekend', () => {
    expect(bar(2, { 0: 'O1', 1: 'U1' })).toBe('O1 U1 — — O2 U2 —');
    expect(bar(2, { 0: 'O1', 1: 'O2' })).toBe('O1 O2 U1 — — U2 —');
    expect(bar(7, { ...full, 6: 'O1' })).toBe('— — U1 — O2 U2 —');
  });

  it('old gaps are forgotten, one workout skipped on purpose does not come twice', () => {
    // U2 skipped long ago, then full weeks as Kilo used to plan them
    const old = { 0: 'O1', 2: 'U1', 4: 'O2', 7: 'O1', 9: 'U1', 11: 'O2', 12: 'U2' };
    expect(bar(14, old)).toBe('O1 — U1 — O2 U2 —');
    // Everything but O1
    expect(bar(7, { 2: 'U1', 4: 'O2', 5: 'U2' })).toBe('O1 — U1 — O2 U2 —');
  });

  it('never the same half of the body on two days in a row, unless the plan says so', () => {
    // Di skipped: U1 and U2 would lie on Fr and Sa
    expect(bar(3, { 0: 'O1' }, mirrored)).toBe('O1 U1 — — U1 O2 —');
    expect(bar(7, { 0: 'O1', 4: 'U1', 5: 'O2' }, mirrored)).toBe('U2 O1 — — U1 O2 —');
    // O2 made up on So: not O1 on Mo
    expect(bar(7, { 0: 'O1', 1: 'U1', 5: 'U2', 6: 'O2' }, mirrored)).toBe('U1 O1 — — U2 O2 —');
    // Push, pull, legs on three days in a row is meant that way
    const pushPull = plan({ Push: 1, Pull: 2, U: 3 });
    expect(bar(2, { 1: 'Push' }, pushPull)).toBe('— Push Pull — — — —');
  });

  it('moving a workout keeps the order for the rest of the week', () => {
    const behind = { 0: 'O1', 2: 'U1', 6: 'O2', 7: 'U2' };
    const week = { planDays: alternating, sessions: trained(behind), settings, exercisesById, now: date(8, 9) };
    // O1 from Mi to Do
    const moved = { ...settings, weekScheduleOverrides: movePlanDayForWeek({ ...week, fromWeekday: 3, targetWeekday: 4 }) };
    expect(bar(8, behind, alternating, moved)).toBe('U2 — — O1 U1 O2 —');
    // U1 and O2 swapped as well, then O1 skipped
    const twice = {
      ...settings,
      weekScheduleOverrides: movePlanDayForWeek({ ...week, settings: moved, fromWeekday: 5, targetWeekday: 6 }),
    };
    expect(bar(8, behind, alternating, twice)).toBe('U2 — — O1 O2 U1 —');
    expect(bar(11, behind, alternating, twice)).toBe('U2 — — O1 O1 O2 —'); // Do open, Fr today
    // Next week the plan order counts again
    expect(bar(14, { ...behind, 10: 'O1', 11: 'O2', 12: 'U1' }, alternating, twice)).toBe('U2 — O1 — U1 O2 —');
  });

  it('a move stored by an earlier version still counts', () => {
    const old = { ...settings, weekScheduleOverrides: { weekStartKey: '2026-12-07', planDayWeekdays: { U1: 5, O2: 3 } } };
    expect(bar(1, { 0: 'O1' }, alternating, old)).toBe('O1 — O2 — U1 U2 —');
  });

  it('half a year with random gaps: all workouts equally often, never one half twice in a row', () => {
    for (const planDays of [alternating, mirrored, plan({ O1: 1, U1: 2, O2: 4, U2: 5 }), plan({ O1: 1, U1: 4 })]) {
      for (let seed = 1; seed <= 6; seed++) {
        let x = seed * 7919;
        const chance = (p: number) => (x = (x * 16807) % 2147483647) / 2147483647 < p;
        const days: Record<number, string> = {};
        const count = new Map(planDays.map((d) => [d.id, 0]));
        for (let day = 0; day < 182; day++) {
          const w = weekOn(day, days, planDays);
          const due = w.todaySlot.planDay;
          const yesterday = days[day - 1]?.[0];
          const id = due ? !chance(0.25) && due.id : chance(0.2) && w.nextRecommendedPlanDay!.id;
          if (!id || (!due && id[0] === yesterday)) continue;
          expect(id[0]).not.toBe(yesterday);
          days[day] = id;
          count.set(id, count.get(id)! + 1);
        }
        expect(Math.max(...count.values()) - Math.min(...count.values())).toBeLessThanOrEqual(2);
      }
    }
  });
});

describe('the week a plan was made in', () => {
  /** Made on that day: Monday, 7 December 2026 is day 0 */
  const madeOn = (day: number, p = alternating) =>
    p.map((d) => ({ ...d, since: `2026-12-${String(7 + day).padStart(2, '0')}` }));

  it('knows no missed Monday, and every other day has what the plan says', () => {
    const tuesday = weekOn(1, {}, madeOn(1));
    expect(tuesday.slots.map((x) => x.shortLabel).join(' ')).toBe('— — U1 — O2 U2 —');
    expect(tuesday.missedPlanDaySlots).toEqual([]);
    expect(tuesday.laterPlanDays).toEqual([]);
    expect(tuesday.catchesUpToday).toBe(false);
    expect(tuesday.nextRecommendedPlanDay?.id).toBe('U1');
    // The day it was made on counts
    expect(bar(2, {}, madeOn(2))).toBe('— — U1 — O2 U2 —');
  });

  it('is followed by the whole round from the top, whatever was trained before by another plan', () => {
    expect(bar(7, { 2: 'U1', 4: 'O2', 5: 'U2' }, madeOn(1))).toBe('O1 — U1 — O2 U2 —');
    expect(bar(7, { [-7]: 'old', [-5]: 'old', 4: 'O2', 5: 'U2' }, madeOn(3))).toBe('O1 — U1 — O2 U2 —');
    expect(bar(7, {}, madeOn(6))).toBe('O1 — U1 — O2 U2 —');
  });

  it('a day missed after that is open as always', () => {
    const w = weekOn(3, {}, madeOn(1));
    expect(w.missedPlanDaySlots.map((s) => `${s.weekdayLabel} ${s.planDay?.id}`)).toEqual(['Mi U1']);
    expect(w.nextRecommendedPlanDay?.id).toBe('U1');
  });

  it('made at the end of the week: nothing is due before Monday, but it can start today', () => {
    const sunday = weekOn(6, {}, madeOn(6));
    expect(sunday.todayStatus.kind).toBe('rest');
    expect(sunday.missedPlanDaySlots).toEqual([]);
    expect(`${sunday.nextRecommendedPlanDay?.id} ${sunday.nextRecommendedWeekday}`).toBe('O1 1');
  });

  it('moved in its first week: the missing Monday does not come back', () => {
    const planDays = madeOn(1);
    const moved = movePlanDayForWeek({
      planDays, sessions: [], settings, exercisesById, now: date(1, 9), fromWeekday: 3, targetWeekday: 4,
    });
    expect(bar(1, {}, planDays, { ...settings, weekScheduleOverrides: moved })).toBe('— — — U1 O2 U2 —');
  });
});
