import { describe, expect, it } from 'vitest';
import { shortNames } from '../../design/rim';
import type { Exercise, PlanDay, SetLog } from '../../types/domain';
import { inWeekOrder, setsByExercise } from '../weekSchedule';

describe('the names of exercises', () => {
  it('names stand there without the device, unless two would be called the same', () => {
    expect(shortNames(['Latzug', 'Seitheben (Kabel)', 'Kreuzheben (rumänisch) schwer'])).toEqual(['Latzug', 'Seitheben', 'Kreuzheben (rumänisch) schwer']);
    expect(shortNames(['Curl (Kabel)', 'Curl (Langhantel)', 'Rudern (Kabel)'])).toEqual(['Curl (Kabel)', 'Curl (Langhantel)', 'Rudern']);
    expect(shortNames(['Curl', 'Curl (Kabel)'])).toEqual(['Curl', 'Curl (Kabel)']);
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

describe('inWeekOrder', () => {
  const day = (id: string, orderIndex: number, defaultWeekday?: number) => ({ id, orderIndex, defaultWeekday }) as PlanDay;

  it('reads from Monday to Sunday whatever was added first, flexible days last in their own order', () => {
    const days = [day('so', 0, 0), day('flex 1', 1), day('do', 2, 4), day('mo', 3, 1), day('flex 2', 4)];
    expect(inWeekOrder(days).map((d) => d.id)).toEqual(['mo', 'do', 'so', 'flex 1', 'flex 2']);
    expect(days[0].id).toBe('so'); // the plan itself stays as it is
  });
});
