import { describe, expect, it } from 'vitest';
import type { AppSettings, SetLog, WorkoutSession } from '../../types/domain';
import { analyzeExerciseTrend, findWeakerExercises } from '../plateau';
import { evaluateRecoveryStatus } from '../recovery';
import { baseExercise, log } from './arbitraries';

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
    expect(t.status).toBe('standing_still');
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
  /** Eight repetitions with 100 kg and two in reserve are 133 kg by the estimate, 3 % less are 129: 100 × 6 or fewer */
  it.each<[string, Workout[]]>([
    ['two workouts in a row clearly down', weekly(...[8, 8, 8, 6, 6].map((r) => x(3, 100, r)))],
    ['with the reserve entered', weekly(...[8, 8, 8, 6, 6].map((r) => x(3, 100, r, 1)))],
    ['less weight for the same repetitions', weekly(...[100, 100, 100, 90, 90].map((kg) => x(3, kg, 8)))],
    ['one good day before does not hide it', weekly(...[8, 10, 8, 6, 5].map((r) => x(3, 100, r)))],
    ['only bodyweight', weekly(...[12, 11, 12, 9, 10].map((r) => x(3, 0, r)))],
  ])('sees it: %s', (_, workouts) => {
    const t = look(workouts);
    expect(t.status).toBe('falling');
    // The curve shows it. Why it was less Kilo does not know
    expect(t.message).toBeUndefined();
  });

  it.each<[string, Workout[]]>([
    // Kilo itself puts less on the bar after a break. Nobody is told to be weaker for having listened
    ['lighter after a break, because Kilo said so', [0, 7, 14, 56, 60].map((day) => ({ day, sets: x(3, day < 50 ? 100 : 90, 8) }))],
    ['one bad day', weekly(...[8, 8, 8, 8, 5].map((r) => x(3, 100, r)))],
    ['two bad days that are not one after the other', weekly(...[8, 8, 6, 8, 6].map((r) => x(3, 100, r)))],
    ['the usual ups and downs', weekly(...[9, 8, 8, 7, 8].map((r) => x(3, 100, r)))],
    ['more weight, fewer repetitions', weekly(...[12, 12, 12].map((r) => x(3, 100, r)), x(3, 105, 6), x(3, 105, 7))],
    ['stopped earlier on purpose', weekly(...[10, 10, 10].map((r) => x(3, 100, r, 0)), x(3, 100, 7, 3), x(3, 100, 7, 3))],
    ['the same with less in reserve, which is a guess', weekly(...[3, 3, 2, 0, 0].map((r) => x(3, 100, 8, r)))],
    ['too few workouts to tell', weekly(...[10, 9, 7].map((r) => x(3, 100, r)))],
    ['half a year ago it was more', [0, 7, 14, 190, 197].map((day) => ({ day, sets: x(3, 100, day < 20 ? 10 : 6) }))],
    ['a deload has answered it', [...weekly(...[8, 8, 8, 6, 6].map((r) => x(3, 100, r))), { day: 32, sets: x(2, 90, 8), deload: true }]],
  ])('says nothing: %s', (_, workouts) => {
    expect(look(workouts).status).not.toBe('falling');
  });

  it('twelve weeks are compared, not more, even if other exercises went on all the time', () => {
    const between = (last: number) =>
      look([0, 7, 14, 24, 34, 44, 54, 64, last - 7, last].map((day) => ({
        day, sets: day <= 14 ? x(3, 100, 10) : day >= last - 7 ? x(3, 100, 6) : [],
      }))).status;
    expect(between(84)).toBe('falling');
    expect(between(85)).not.toBe('falling');
  });
});

describe('the hint on „Heute“', () => {
  const settings = { enableExternalLoad: false, plannedExternalSchedule: [] } as unknown as AppSettings;
  const nudge = (weaker: number, of: number) =>
    evaluateRecoveryStatus({
      sessions: [], settings, exercisesById: new Map(),
      weaker: { names: Array.from({ length: weaker }, (_, i) => `Übung ${i + 1}`), of },
    }).nudges[0];

  it.each<[weaker: number, of: number, said: boolean]>([
    [1, 2, false], [2, 6, true], [2, 7, false], [3, 9, true], [4, 18, false], [5, 18, false], [6, 18, true], [9, 30, false], [10, 30, true],
  ])('%i of %i: %s', (weaker, of, said) => expect(Boolean(nudge(weaker, of))).toBe(said));

  it('says what was counted and offers, nothing more', () => {
    expect(nudge(6, 18)).toMatchObject({
      title: 'Bei 6 von 18 Übungen schaffst du zuletzt weniger',
      detail: 'Übung 1 und Übung 2 zum Beispiel. Bist du müde, kannst du eine Woche leichter trainieren.',
      offersDeloadWeek: true,
    });
  });

  it('counts only what was trained lately', () => {
    const names = ['a', 'b', 'c', 'old'];
    const exercises = names.map((id) => ({ ...baseExercise, id, name: id }));
    const now = new Date(Date.UTC(2026, 11, 30, 12));
    const sessions = new Map<string, WorkoutSession>();
    const logs: SetLog[] = [];
    [100, 93, 86, 79, 30, 23, 16, 9, 2].forEach((ago, i) => {
      const dateUtc = new Date(now.getTime() - ago * 86_400_000).toISOString();
      const id = `s${i}`;
      sessions.set(id, { id, type: 'gym', dateUtc, completedAt: dateUtc, isDeload: false, isDeleted: false, updatedAt: '' } as WorkoutSession);
      if (ago > 60) logs.push({ ...log(1, 50, 8, undefined, id), exerciseId: 'old' });
      else for (const e of ['a', 'b', 'c']) logs.push({ ...log(1, 100, ago < 10 && e !== 'c' ? 5 : 8, undefined, id), exerciseId: e });
    });
    expect(findWeakerExercises(exercises, logs, sessions, now)).toEqual({ names: ['a', 'b'], of: 3 });
  });
});
