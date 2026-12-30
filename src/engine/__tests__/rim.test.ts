import { describe, expect, it } from 'vitest';
import { WIDTH, edge, pieces, pushApart, shortNames, stacking } from '../../design/rim';
import type { Exercise, PlanDay, SetLog } from '../../types/domain';
import { setsByExercise } from '../weekSchedule';

const DAYS = [[1], [3], [3, 3, 3, 2, 2], [1, 1], Array<number>(12).fill(3), [10, 1, 10]];

describe('the rim of the plate', () => {
  it.each(DAYS.map((d) => [d]))('%j: one piece per set, none on another, the first exercise at the top', (sets) => {
    const all = pieces(sets);
    expect(all).toHaveLength(sets.reduce((a, b) => a + b, 0));
    all.forEach((p, i) => {
      expect(p.to).toBeGreaterThan(p.from);
      if (i > 0) expect(p.to).toBeLessThan(all[i - 1].from);
    });
    expect(all[0].to).toBeLessThanOrEqual(356);
    expect(all[all.length - 1].from).toBeGreaterThanOrEqual(184);
  });

  it('the gap between two exercises is wider than between two sets', () => {
    const [a, b, c] = pieces([2, 1]);
    expect(b.from - c.to).toBeGreaterThan(a.from - b.to);
  });

  it('the plate is widest in the middle', () => {
    expect(edge(100, 100)).toBeCloseTo(96);
    expect(edge(0, 5)).toBeGreaterThan(edge(60, 80));
    expect(edge(-20, -10)).toBe(WIDTH);
  });

  it('names stand there without the device, unless two would be called the same', () => {
    expect(shortNames(['Latzug', 'Seitheben (Kabel)', 'Kreuzheben (rumänisch) schwer'])).toEqual(['Latzug', 'Seitheben', 'Kreuzheben (rumänisch) schwer']);
    expect(shortNames(['Curl (Kabel)', 'Curl (Langhantel)', 'Rudern (Kabel)'])).toEqual(['Curl (Kabel)', 'Curl (Langhantel)', 'Rudern']);
    expect(shortNames(['Curl', 'Curl (Kabel)'])).toEqual(['Curl', 'Curl (Kabel)']);
  });

  it('names that would touch move apart and stay inside, or are left out together', () => {
    expect(pushApart([50, 100], [20, 20], 200, 4)).toEqual([40, 90]);
    const tops = pushApart([95, 100, 195], [30, 30, 30], 200, 4)!;
    expect(tops[1]).toBeGreaterThanOrEqual(tops[0] + 34);
    expect(tops[2]).toBeGreaterThanOrEqual(tops[1] + 34);
    expect(tops[2] + 30).toBeLessThanOrEqual(200);
    expect(pushApart([50, 100, 150], [80, 80, 80], 200, 4)).toBeUndefined();
  });

  it.each(DAYS.map((d) => [d]))('%j: they land one after the other from below, and it does not take long', (sets) => {
    for (const quick of [true, false]) {
      const { land, fall, end, full } = stacking(sets, quick);
      for (let i = 1; i < land.length; i += 1) expect(land[i]).toBeLessThan(land[i - 1]);
      land.forEach((ms, i) => expect(ms - fall[i]).toBeGreaterThanOrEqual(0));
      expect(end).toBe(land[0]);
      expect(full).toBeGreaterThan(end);
      expect(full).toBeLessThan(quick ? 1300 : 3200);
    }
  });
});

describe('setsByExercise', () => {
  const log = (id: string, exerciseId: string, extra: Partial<SetLog> = {}) =>
    ({ id, sessionId: 's', exerciseId, plannedExerciseId: exerciseId, setIndex: 1, setType: 'work', weightKg: 50, reps: 8, e1rmEst: 0, updatedAt: '', isDeleted: false, ...extra }) as SetLog;
  const names = new Map(['a', 'b', 'c', 'x', 'y'].map((id) => [id, { id, name: id.toUpperCase() } as Exercise]));
  const day = { exercises: [{ exerciseId: 'b' }, { exerciseId: 'c' }, { exerciseId: 'a' }] } as PlanDay;

  it('follows the plan, a replacement stands where the planned one was, the rest comes last by name', () => {
    const logs = [log('1', 'y'), log('2', 'a'), log('3', 'x', { plannedExerciseId: 'c' }), log('4', 'b'), log('5', 'a')];
    const rows = setsByExercise([...logs, log('6', 'c', { setType: 'warmup' }), log('7', 'b', { isDeleted: true })], day, names);
    expect(rows.map((r) => [r.name, r.logs.length])).toEqual([['B', 1], ['X', 1], ['A', 2], ['Y', 1]]);
  });

  it('without a plan by name, and nothing done is no row', () => {
    expect(setsByExercise([log('1', 'b'), log('2', 'a')], undefined, names).map((r) => r.name)).toEqual(['A', 'B']);
    expect(setsByExercise([], day, names)).toEqual([]);
  });
});
