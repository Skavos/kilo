import { describe, expect, it } from 'vitest';
import type { ActiveWorkoutExerciseDraft, ActiveWorkoutSetDraft, SetType } from '../../types/domain';
import { cleanInput, nextOpenSet, reorderExercises } from '../workoutDraft';

const set = (id: string, setType: SetType, completed = false): ActiveWorkoutSetDraft => ({
  id,
  setIndex: 1,
  setType,
  weightKg: '20',
  reps: '8',
  targetWeightKg: 20,
  targetReps: 8,
  targetRir: 2,
  previousLabel: '—',
  completed,
});

describe('nextOpenSet', () => {
  it('starts with the warm-ups', () => {
    expect(nextOpenSet([set('w1', 'warmup', true), set('w2', 'warmup'), set('a', 'work')])?.id).toBe('w2');
  });
  it('leaves skipped warm-ups behind once a working set is done', () => {
    expect(nextOpenSet([set('w1', 'warmup'), set('a', 'work', true), set('b', 'work')])?.id).toBe('b');
  });
  it('has nothing left when all working sets are done', () => {
    expect(nextOpenSet([set('w1', 'warmup'), set('a', 'work', true)])).toBeUndefined();
  });
});

describe('reorderExercises', () => {
  const list = (ids: string) =>
    [...ids].map((id, orderIndex) => ({ planDayExerciseId: id, orderIndex, sets: [set(id, 'work')] }) as ActiveWorkoutExerciseDraft);
  const order = (from: string, ids: string) =>
    reorderExercises(list(from), [...ids]).map((e) => e.planDayExerciseId).join('');

  it('puts the open exercises in the new order, finished ones stay where they are', () => {
    expect(order('abcd', 'dabc')).toBe('dabc');
    expect(order('abcde', 'ecd')).toBe('abecd');
    expect(order('abcde', 'dca')).toBe('dbcae');
    expect(reorderExercises(list('abc'), ['c', 'b', 'a']).map((e) => `${e.orderIndex}${e.sets[0].id}`)).toEqual(['0c', '1b', '2a']);
  });

  it('never loses or doubles one, whatever it is given', () => {
    let x = 7;
    const pick = (n: number) => (x = (x * 16807) % 2147483647) % n;
    for (let i = 0; i < 300; i++) {
      const ids = Array.from({ length: pick(9) }, () => 'abcdefxyz'[pick(9)]).join('');
      expect([...order('abcdef', ids)].sort().join('')).toBe('abcdef');
    }
    expect(order('abc', '')).toBe('abc');
  });
});

describe('cleanInput', () => {
  it.each([
    ['weightKg', '62,5', '62,5'], ['weightKg', '-5', '5'], ['weightKg', 'abc', ''], ['weightKg', '60 kg', '60'],
    ['reps', '8.5', '8'], ['reps', '-5', '5'], ['reps', 'x12', '12'], ['reps', '', ''],
  ] as const)('%s „%s“ becomes „%s“', (field, raw, clean) => {
    expect(cleanInput(field, raw)).toBe(clean);
  });
});
