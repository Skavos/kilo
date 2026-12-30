import { describe, expect, it } from 'vitest';
import type { AppSettings, Exercise, PlanDay, SetLog, WorkoutSession } from '../../types/domain';
import { isDeloadDay, startDeloadWeek } from '../deload';
import { plannedSets } from '../nextSets';
import { buildExerciseProgression } from '../progression';
import { nextWorkoutWith } from '../weekSchedule';
import { baseExercise, log, planFor } from './arbitraries';

/** „Nächstes Mal“ is the workout this exercise really comes up in next. The dates are read off a calendar. */

const press: Exercise = { ...baseExercise, id: 'press', name: 'Beinpresse' };
const settings = { weeklyGymTarget: 3, enableExternalLoad: false, plannedExternalSchedule: [] } as unknown as AppSettings;
const day = (id: string, defaultWeekday: number | undefined, exercises: [id: string, repMin?: number, repMax?: number][]): PlanDay => ({
  id, planId: 'p', name: id, orderIndex: 0, defaultWeekday, updatedAt: '', isDeleted: false,
  exercises: exercises.map(([exerciseId, repMin = 8, repMax = 12], i) => ({ ...planFor(), id: `${id}-${i}`, exerciseId, repMin, repMax, targetSets: 3 })),
});
const at = (date: string, planDayId: string, o: Partial<WorkoutSession> = {}): WorkoutSession => {
  const dateUtc = new Date(`${date}T18:00:00`).toISOString();
  return { id: `${date}-${planDayId}`, dateUtc, type: 'gym', planDayId, isDeload: false, completedAt: dateUtc, updatedAt: '', isDeleted: false, ...o };
};
/** 2 March 2026 is a Monday */
const now = (date: string) => new Date(`${date}T12:00:00`);
const next = (planDays: PlanDay[], sessions: WorkoutSession[], date: string, exerciseId = 'press') => {
  const n = nextWorkoutWith(exerciseId, { planDays, sessions, settings, now: now(date) });
  return n && [n.planDay.id, n.dateKey];
};

describe('the next workout with an exercise', () => {
  const abc = [day('A', 1, [['press'], ['row']]), day('B', 3, [['row']]), day('C', 5, [['press', 4, 6]])];

  it('goes by the days, not by the order in the plan', () => {
    expect(next(abc, [], '2026-03-02')).toEqual(['A', '2026-03-02']);
    expect(next(abc, [at('2026-03-02', 'A')], '2026-03-02')).toEqual(['C', '2026-03-06']);
    expect(next(abc, [at('2026-03-02', 'A')], '2026-03-02', 'row')).toEqual(['B', '2026-03-04']);
  });

  it('after the last one of the week it is the first of the next week', () => {
    const done = [at('2026-03-02', 'A'), at('2026-03-04', 'B'), at('2026-03-06', 'C')];
    expect(next(abc, done, '2026-03-06')).toEqual(['A', '2026-03-09']);
    expect(next(abc, done, '2026-03-08')).toEqual(['A', '2026-03-09']);
  });

  it('what is still to come this week counts as done for the week after', () => {
    // Only A has it, and A was today: B and C come first, then A again on Monday
    const one = [day('A', 1, [['press']]), day('B', 3, [['row']]), day('C', 5, [['row']])];
    expect(next(one, [at('2026-03-02', 'A')], '2026-03-02')).toEqual(['A', '2026-03-09']);
  });

  it('a workout that was left out comes first, as on „Heute“', () => {
    // Monday was skipped: on Wednesday A is due, not B
    expect(next(abc, [at('2026-02-23', 'A'), at('2026-02-25', 'B'), at('2026-02-27', 'C')], '2026-03-04')).toEqual(['A', '2026-03-04']);
  });

  it('days without a weekday: the one after the last', () => {
    const free = [day('A', undefined, [['press']]), day('B', undefined, [['press', 4, 6]]), day('C', undefined, [['row']])];
    expect(next(free, [], '2026-03-02')).toEqual(['A', undefined]);
    expect(next(free, [at('2026-03-01', 'A')], '2026-03-02')).toEqual(['B', undefined]);
    expect(next(free, [at('2026-03-01', 'B')], '2026-03-02')).toEqual(['A', undefined]);
  });

  it('not in the plan any more, or without sets: nothing is promised', () => {
    expect(next(abc, [], '2026-03-02', 'curl')).toBeUndefined();
    const off = day('A', 1, [['press']]);
    off.exercises[0].targetSets = 0;
    expect(next([off], [], '2026-03-02')).toBeUndefined();
  });

  it('seven days of deload: lighter inside, as before afterwards', () => {
    const week = startDeloadWeek(now('2026-03-02')); // up to and with Sunday the 8th
    const one = [day('A', 1, [['press']])];
    expect(isDeloadDay(week, next(one, [], '2026-03-02')![1]!)).toBe(true);
    expect(isDeloadDay(week, next(one, [at('2026-03-02', 'A', { isDeload: true })], '2026-03-02')![1]!)).toBe(false);
  });
});

describe('what it is done with there', () => {
  const heavyAndLight = [day('A', 1, [['press', 8, 12]]), day('C', 5, [['press', 4, 6]])];
  const sessions = [at('2026-02-23', 'A'), at('2026-02-27', 'C')];
  const sets = (kg: number, reps: number, s: WorkoutSession): SetLog[] => [1, 2, 3].map((n) => ({ ...log(n, kg, reps, 2, s.id), exerciseId: 'press' }));
  const setLogs = [...sets(100, 9, sessions[0]), ...sets(130, 5, sessions[1])];
  const first = (planDayId: string, isDeload = false, date = '2026-03-02') => {
    const { progression } = plannedSets({
      exercise: press, planExercise: heavyAndLight.find((d) => d.id === planDayId)!.exercises[0], planDayId, planDays: heavyAndLight,
      setLogs, sessionsById: new Map(sessions.map((s) => [s.id, s])), isDeload, now: now(date),
    });
    return [progression.sets[0].weightKg, progression.sets[0].reps];
  };

  it('a light and a heavy day each go on from their own last time', () => {
    expect(first('A')).toEqual([100, 10]);
    expect(first('C')).toEqual([130, 6]);
  });
  it('lighter in a deload and after a long break', () => {
    expect(first('A', true)).toEqual([90, 8]);
    expect(first('A', false, '2026-04-20')[0]).toBeLessThan(100);
  });
});

describe('own body, more repetitions than the range has', () => {
  const next = (reps: number, rir?: number) =>
    buildExerciseProgression({
      exercise: { ...press, id: 'raise', isBodyweight: true }, planExercise: planFor({ repMin: 8, repMax: 12, targetRir: 2, targetSets: 1 }),
      lastSessionWorkLogs: [log(1, 0, reps, rir)], isDeload: false,
    }).sets[0].reps;

  it('goes on one by one, and holds when there was less in reserve than planned', () => {
    expect(next(12, 2)).toBe(13);
    expect(next(15, 2)).toBe(16);
    expect(next(15)).toBe(16);
    // Below the range it holds as well. Three fewer because of one in reserve would be a loss nobody asked for
    expect(next(10, 0)).toBe(10);
    expect(next(12, 0)).toBe(12);
    expect(next(15, 0)).toBe(15);
    expect(next(15, 1)).toBe(15);
  });
});
