import { describe, expect, it } from 'vitest';
import type { SetLog, WorkoutSession } from '../../types/domain';
import { analyzeExerciseTrend } from '../plateau';
import { log } from './arbitraries';

/**
 * „Seit N Trainings gleich“ and „du schaffst weniger“ are claims about somebody's training. Every row here is a
 * history written by hand together with what an observant person would say about it. Silence is always allowed
 * where the numbers do not carry a claim, a wrong claim never is.
 */

type Set = [kg: number, reps: number, rir?: number];
interface Workout {
  /** Days since the first workout */
  day: number;
  sets: Set[];
  deload?: boolean;
}

const x = (n: number, ...set: Set): Set[] => Array.from({ length: n }, () => set);
const weekly = (...sets: Set[][]): Workout[] => sets.map((s, i) => ({ day: i * 7, sets: s }));

function look(workouts: Workout[]) {
  const logs: SetLog[] = [];
  const sessions = new Map<string, WorkoutSession>();
  const date = (day: number) => new Date(Date.UTC(2026, 11, 1 + day, 17));
  workouts.forEach((w, i) => {
    const id = `s${i}`;
    const dateUtc = date(w.day).toISOString();
    sessions.set(id, { id, type: 'gym', dateUtc, completedAt: dateUtc, isDeload: Boolean(w.deload), isDeleted: false, updatedAt: '' } as WorkoutSession);
    w.sets.forEach(([kg, reps, rir], k) => logs.push(log(k + 1, kg, reps, rir, id)));
  });
  return analyzeExerciseTrend('e', logs, sessions, date(workouts[workouts.length - 1].day + 1));
}

describe('standing still', () => {
  it.each<[string, Workout[]]>([
    ['the same four times', weekly(...Array.from({ length: 4 }, () => x(3, 120, 8, 2)))],
    ['the same, no reserve entered', weekly(...Array.from({ length: 4 }, () => x(3, 120, 8)))],
    ['repetitions that fall from set to set, the same every time', weekly(...Array.from({ length: 4 }, (): Set[] => [[60, 10], [60, 9], [60, 8]]))],
    ['one repetition of one set to and fro', weekly([...x(2, 60, 8), [60, 7]], x(3, 60, 8), [...x(2, 60, 8), [60, 7]], [...x(2, 60, 8), [60, 7]])],
    ['only bodyweight', weekly(...Array.from({ length: 4 }, () => x(3, 0, 9)))],
    ['a deload in between is not part of it', [
      ...weekly(x(3, 120, 8, 2), x(3, 120, 8, 2)),
      { day: 14, sets: x(2, 60, 8, 4), deload: true },
      { day: 21, sets: x(3, 120, 8, 2) },
      { day: 28, sets: x(3, 120, 8, 2) },
    ]],
  ])('says so: %s', (_, workouts) => {
    const t = look(workouts);
    expect(t.status).toBe('stimulus_plateau');
    expect(t.message).toMatch(/^Seit 4 Trainings gleich/);
    // What helps depends on things Kilo does not know: sleep, food, effort, the plan as a whole
    expect(t.message).not.toMatch(/Sätze mehr|andere Übung|Entlastung/);
  });

  it.each<[string, Workout[]]>([
    ['up and down again (160, 168, 176, 160)', weekly(...[8, 10, 12, 8].map((r) => x(3, 120, r, 2)))],
    ['one weaker day in between', weekly(...[8, 6, 8, 8].map((r) => x(3, 120, r, 2)))],
    ['more weight tried in between', weekly(x(3, 120, 8, 2), x(3, 125, 6, 2), x(3, 120, 8, 2), x(3, 120, 8, 2))],
    ['another number of sets', weekly(x(2, 120, 8, 2), x(3, 120, 8, 2), x(4, 120, 8, 2), x(4, 120, 8, 2))],
    ['the same with ever more in reserve: that is progress', weekly(...[0, 1, 2, 3].map((r) => x(3, 120, 8, r)))],
    ['the same with ever less in reserve', weekly(...[3, 3, 2, 2].map((r) => x(3, 120, 8, r)))],
    ['more weight, fewer repetitions', weekly(x(3, 120, 10, 2), x(3, 120, 10, 2), x(3, 125, 8, 2), x(3, 125, 8, 2))],
    ['a break of three weeks in the middle', [0, 7, 28, 35].map((day) => ({ day, sets: x(3, 120, 8, 2) }))],
  ])('says nothing: %s', (_, workouts) => {
    const t = look(workouts);
    expect(t.status).toBe('progressing');
    expect(t.message).toBeUndefined();
  });

  it('after a break it counts from the return on', () => {
    const back = [0, 28, 35].map((day) => ({ day, sets: x(3, 120, 8, 2) }));
    expect(look(back).message).toBeUndefined();
    expect(look([...back, { day: 42, sets: x(3, 120, 8, 2) }]).message).toMatch(/^Seit 3 Trainings gleich/);
  });
});

describe('getting weaker', () => {
  it('two workouts in a row clearly down', () => {
    expect(look(weekly(...[10, 9, 7].map((r) => x(3, 120, r)))).status).toBe('fatigue_regression');
  });

  it.each<[string, Workout[]]>([
    // Kilo itself puts less on the bar after a break. Nobody is told to be tired for having listened
    ['lighter after a break, because Kilo said so', [
      { day: 0, sets: x(3, 100, 8) }, { day: 42, sets: x(3, 90, 8) }, { day: 46, sets: x(3, 87.5, 8) },
    ]],
    ['back after a break, less in reserve', [
      { day: 0, sets: x(3, 100, 8, 3) }, { day: 21, sets: x(3, 100, 8, 1) }, { day: 25, sets: x(3, 100, 8, 1) },
    ]],
    // With fewer sets the best one shifts by itself, one bad day is one bad day
    ['one bad day', weekly(...[10, 10, 7].map((r) => x(3, 120, r)))],
  ])('says nothing: %s', (_, workouts) => {
    const t = look(workouts);
    expect(t.message).toBeUndefined();
    expect(t.suggestDeload).toBe(false);
  });
});
