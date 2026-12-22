import { describe, expect, it } from 'vitest';
import type { ActiveWorkoutSetDraft, SetType } from '../../types/domain';
import { nextOpenSet } from '../workoutDraft';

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
