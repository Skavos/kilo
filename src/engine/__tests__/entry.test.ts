import { describe, expect, it } from 'vitest';
import type { ActiveWorkoutSetDraft } from '../../types/domain';
import { cleanInput, confirmEntry, enteredValues, entryIssue, isAsSuggested, looksLikeTypo, readEntry } from '../entry';

/** Suggested: 60 kg, 10 repetitions */
const set = (more: Partial<ActiveWorkoutSetDraft> = {}): ActiveWorkoutSetDraft => ({
  id: 'a', setIndex: 1, setType: 'work', weightKg: '60', reps: '10', targetWeightKg: 60, targetReps: 10, targetRir: 2,
  previousLabel: '—', completed: false, ...more,
});

describe('what a field says', () => {
  it.each([
    ['', 'empty'], [' ', 'empty'], ['0', 0], ['62,5', 62.5], ['62.5', 62.5], ['62,', 62], [',5', 0.5], ['1,25', 1.25],
    ['600', 600], ['62,5,5', 'unclear'], ['1.250,5', 'unclear'], [',', 'unclear'], ['62..5', 'unclear'],
  ])('weight „%s“ is %s', (raw, value) => {
    expect(readEntry('weightKg', raw)).toBe(value);
  });
  it.each([['', 'empty'], ['0', 0], ['12', 12]])('repetitions „%s“ are %s', (raw, value) => {
    expect(readEntry('reps', raw)).toBe(value);
  });
});

describe('what a set counts as', () => {
  it.each([
    ['', '', 60, 10], ['0', '0', 0, 0], ['62,5', '8', 62.5, 8], ['62.5', '', 62.5, 10], ['', '7', 60, 7],
  ])('„%s“ and „%s“: %d kg, %d repetitions', (weightKg, reps, kg, n) => {
    expect(enteredValues(set({ weightKg, reps }))).toEqual({ weightKg: kg, reps: n });
  });

  it('only what was not touched may change with the gym', () => {
    expect(isAsSuggested(set())).toBe(true);
    expect(isAsSuggested(set({ weightKg: '' }))).toBe(true);
    expect(isAsSuggested(set({ weightKg: '65' }))).toBe(false);
    expect(isAsSuggested(set({ weightKg: '60,0,0' }))).toBe(false);
  });
});

describe('asked once before it counts', () => {
  const kind = (more: Partial<ActiveWorkoutSetDraft>, sets: ActiveWorkoutSetDraft[] = [], limit?: number) =>
    entryIssue(set(more), sets, limit)?.kind;

  it('a number that cannot be read, also in a warm-up', () => {
    expect(kind({ weightKg: '62,5,5' })).toBe('unclear');
    expect(kind({ weightKg: '62,5,5', setType: 'warmup' })).toBe('unclear');
    expect(kind({ weightKg: '' })).toBeUndefined();
  });

  it.each([
    // typed, last time, question
    ['600', 60, true], ['6', 60, true], ['825', 82.5, true], ['0', 60, true], ['240', 60, true],
    ['120', 60, false], ['30', 60, false], ['180', 60, false], ['65', 60, false], ['12', 4, false],
  ])('%s kg after %s kg: %s', (weightKg, previousWeightKg, asks) => {
    expect(kind({ weightKg, previousWeightKg }) === 'unlikely').toBe(asks);
  });

  it('the very first weight: one zero too many is noticed, a strong person is not bothered', () => {
    const first = { targetWeightKg: 20 };
    expect(kind({ ...first, weightKg: '600' })).toBe('unlikely');
    expect(kind({ ...first, weightKg: '200' })).toBe('unlikely');
    for (const kg of ['20', '60', '100', '140', '5']) expect(kind({ ...first, weightKg: kg })).toBeUndefined();
    expect(entryIssue(set({ ...first, weightKg: '600' }))!.text).toBe('600 kg? Vorgeschlagen waren 20 kg.');
  });

  it('what was lifted today counts more than the first guess', () => {
    const done = set({ id: 'b', weightKg: '180', targetWeightKg: 20, completed: true });
    expect(kind({ weightKg: '180', targetWeightKg: 20 }, [done])).toBeUndefined();
    expect(kind({ weightKg: '18', targetWeightKg: 20 }, [done])).toBe('unlikely');
  });

  it('heavier than the machine goes', () => {
    expect(kind({ weightKg: '70' }, [], 65)).toBe('unlikely');
    expect(kind({ weightKg: '65' }, [], 65)).toBeUndefined();
    expect(kind({ weightKg: '70', previousWeightKg: 70 }, [], 65)).toBeUndefined();
  });

  it('100 repetitions instead of 10, but not many of an easy exercise', () => {
    expect(kind({ reps: '100' })).toBe('unlikely');
    expect(kind({ reps: '60' })).toBeUndefined();
    expect(kind({ reps: '100', previousReps: 90 })).toBeUndefined();
  });

  it('never about the suggestion itself or a warm-up', () => {
    expect(kind({ weightKg: '60', previousWeightKg: 600 })).toBeUndefined();
    expect(kind({ weightKg: '600', previousWeightKg: 60, setType: 'warmup' })).toBeUndefined();
  });

  it('answered once, it is settled for the whole exercise', () => {
    const typed = set({ weightKg: '600', previousWeightKg: 60 });
    const sets = confirmEntry([typed, set({ id: 'b', previousWeightKg: 60 })], enteredValues(typed), 'weightKg');
    const again = { ...sets[1], weightKg: '600' };
    expect(entryIssue(sets[0], sets)).toBeUndefined();
    expect(entryIssue(again, sets)).toBeUndefined();
    expect(looksLikeTypo(again, sets)).toBe(false);
    expect(entryIssue({ ...again, weightKg: '6000' }, sets)?.kind).toBe('unlikely');
    expect(entryIssue({ ...again, reps: '100' }, sets)?.field).toBe('reps');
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
