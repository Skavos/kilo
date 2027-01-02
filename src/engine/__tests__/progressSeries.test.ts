import { describe, expect, it } from 'vitest';
import { gainSinceStart, isLongEnough, progressSeries } from '../progressSeries';
import type { ExerciseSessionPoint } from '../plateau';

/** The one line of an exercise under „Fortschritt“, and what it claims since the first workout */

const point = (day: string, kg: number, reps: number, max = kg): ExerciseSessionPoint =>
  ({ sessionId: day, dateUtc: `2026-${day}T17:00:00.000Z`, bestWeightKg: kg, bestReps: reps, bestE1rm: max }) as ExerciseSessionPoint;
const press = { id: 'ex-leg-press' };
const pullup = { id: 'ex-pullup' };
const helped = { id: 'ex-assisted-pullup' };

describe('which number tells the story', () => {
  it('weight: the estimated maximum, and only workouts with weight', () => {
    const line = progressSeries(pullup, [point('01-05', 0, 8), point('01-12', 5, 6, 12), point('01-19', 10, 5, 18)]);
    expect(line.by).toBe('max');
    expect(line.points.map(line.valueOf)).toEqual([12, 18]);
  });

  it('only the own body: repetitions', () => {
    const line = progressSeries(pullup, [point('01-05', 0, 5), point('01-12', 0, 8)]);
    expect([line.by, line.points.map(line.valueOf)]).toEqual(['reps', [5, 8]]);
  });

  it('a machine that helps: the help, and with the same help the repetitions', () => {
    const less = progressSeries(helped, [point('01-05', 40, 8), point('01-12', 30, 8)]);
    expect([less.by, less.points.map(less.valueOf)]).toEqual(['help', [40, 30]]);
    const same = progressSeries(helped, [point('01-05', 40, 8), point('01-12', 40, 10)]);
    expect([same.by, same.points.map(same.valueOf)]).toEqual(['reps', [8, 10]]);
  });
});

describe('since the start', () => {
  const gain = (ex: { id: string }, ...points: ExerciseSessionPoint[]) => gainSinceStart(ex, { points })?.replace(/\u00a0/g, ' ');

  it('two weeks are long enough, a day less is not', () => {
    expect(isLongEnough(point('01-05', 0, 0), point('01-19', 0, 0))).toBe(true);
    expect(isLongEnough(point('01-05', 0, 0), point('01-18', 0, 0))).toBe(false);
  });

  it('weight lifted for real, the first against the latest', () => {
    expect(gain(press, point('01-05', 100, 10, 133), point('01-12', 110, 8, 139), point('02-02', 130, 6, 156))).toBe('+30 kg');
  });

  it('nothing to claim: too early, a single workout, or none', () => {
    expect(gain(press, point('01-05', 100, 10), point('01-12', 130, 10))).toBeUndefined();
    expect(gain(press, point('01-05', 100, 10))).toBeUndefined();
    expect(gain(press)).toBeUndefined();
  });

  it('weaker than at the start is no gain', () => {
    expect(gain(press, point('01-05', 100, 10), point('02-02', 90, 10))).toBeUndefined();
  });
});
