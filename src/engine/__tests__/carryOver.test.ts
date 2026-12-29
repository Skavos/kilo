import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { ActiveWorkoutSetDraft, Exercise } from '../../types/domain';
import { carryOver, undoCarryOver } from '../carryOver';
import './arbitraries';

const machine = { id: 'x', name: 'Brustpresse Maschine', isBodyweight: false, isCompound: true, minIncrementKg: 5 } as Exercise;
const make = (setType: 'warmup' | 'work', setIndex: number, target: number, kg: string | number = target, completed = false): ActiveWorkoutSetDraft => ({
  id: `${setType}${setIndex}`, setIndex, setType, weightKg: String(kg), reps: '10', targetWeightKg: target, targetReps: 10,
  targetRir: 1, previousLabel: '—', completed,
});
const work = (i: number, target: number, kg?: string | number, done?: boolean) => make('work', i, target, kg, done);
const warmup = (i: number, target: number, kg?: string | number, done?: boolean) => make('warmup', i, target, kg, done);
const kg = (sets?: ActiveWorkoutSetDraft[]) => sets?.map((s) => Number(s.weightKg));

describe('one corrected weight for the open sets', () => {
  it('after set 1 was lifted with 65 instead of 60', () => {
    const offer = carryOver([work(1, 60, 65, true), work(2, 60), work(3, 60)], machine);
    expect(offer).toMatchObject({ fromId: 'work1', label: '65 kg auch für Satz 2 und 3' });
    expect(kg(offer?.sets)).toEqual([65, 65, 65]);
  });

  it('typed before the first set: the warm-ups belong to it as well', () => {
    const offer = carryOver([warmup(1, 10), warmup(2, 15), work(1, 20, 60), work(2, 20), work(3, 20)], machine);
    expect(offer?.label).toBe('60 kg auch für Satz 2 und 3, Aufwärmen mit 30 und 45 kg');
    expect(kg(offer?.sets)).toEqual([30, 45, 60, 60, 60]);
  });

  it('a warm-up that is done stays, and one as heavy as the work falls away', () => {
    const done = carryOver([warmup(1, 10, 10, true), warmup(2, 15), work(1, 20, 60), work(2, 20)], machine);
    expect(done?.label).toBe('60 kg auch für Satz 2, Aufwärmen mit 45 kg');
    expect(kg(done?.sets)).toEqual([10, 45, 60, 60]);
    const light = carryOver([warmup(1, 10), warmup(2, 15), work(1, 20, 5), work(2, 20)], machine);
    expect(light?.label).toBe('5 kg auch für Satz 2, ohne Aufwärmsatz 1 und 2');
    expect(kg(light?.sets)).toEqual([5, 5]);
  });

  it('too light once more: what was taken over can be taken over again', () => {
    const first = carryOver([warmup(1, 10), work(1, 20, 60), work(2, 20), work(3, 20)], machine)!.sets;
    expect(carryOver(first, machine)).toBeUndefined();
    const heavier = first.map((s) => (s.id === 'work1' ? { ...s, weightKg: '70' } : s));
    expect(carryOver(heavier, machine)?.label).toBe('70 kg auch für Satz 2 und 3, Aufwärmen mit 35 kg');
    const lifted = heavier.map((s) => ({ ...s, completed: s.setIndex === 1 }));
    expect(carryOver(lifted, machine)?.label).toBe('70 kg auch für Satz 2 und 3');
  });

  it('says nothing where nothing was corrected or nothing is left to take it', () => {
    expect(carryOver([work(1, 60, 60, true), work(2, 60)], machine)).toBeUndefined();
    expect(carryOver([work(1, 60), work(2, 60)], machine)).toBeUndefined();
    expect(carryOver([work(1, 60, 65, true)], machine)).toBeUndefined();
    expect(carryOver([work(1, 60, 65, true), work(2, 60, 60, true), work(3, 60)], machine)).toBeUndefined(); // turned down
  });

  it('a set that is meant to be different stays out of it', () => {
    // Set 2 set to 62,5 by hand, set 3 planned lighter
    expect(carryOver([work(1, 60, 65, true), work(2, 60, 62.5), work(3, 50)], machine)).toBeUndefined();
    expect(carryOver([work(1, 60, 65, true), work(2, 60), work(3, 50)], machine)?.label).toBe('65 kg auch für Satz 2');
  });

  it('waits until the number is clear', () => {
    for (const half of ['', ',', '0', '600']) expect(carryOver([work(1, 60, half), work(2, 60)], machine), half).toBeUndefined();
  });

  it('„Rückgängig“ leaves alone what happened since', () => {
    const before = [warmup(1, 10), work(1, 20, 5), work(2, 20), work(3, 20)];
    const after = carryOver(before, machine)!.sets;
    expect(undoCarryOver(after, before, after)).toEqual(before);
    const later = after.map((s) => (s.id === 'work2' ? { ...s, completed: true } : s));
    expect(kg(undoCarryOver(later, before, after))).toEqual([10, 5, 5, 20]);
  });

  it('whatever is entered: only untouched open sets change, and undo brings everything back', () => {
    const weights = fc.constantFrom(5, 10, 20, 40, 62.5);
    const sets = fc
      .record({
        warm: fc.array(fc.record({ target: weights, typed: fc.option(weights, { nil: undefined }), done: fc.boolean() }), { maxLength: 3 }),
        work: fc.array(fc.record({ target: weights, typed: fc.option(weights, { nil: undefined }), done: fc.boolean() }), { minLength: 1, maxLength: 5 }),
      })
      .map(({ warm, work: w }) => [
        ...warm.map((s, i) => warmup(i + 1, s.target, s.typed, s.done)),
        ...w.map((s, i) => work(i + 1, s.target, s.typed, s.done)),
      ]);
    return fc.assert(
      fc.property(sets, (before) => {
        const offer = carryOver(before, machine);
        if (!offer) return;
        const from = before.find((s) => s.id === offer.fromId)!;
        for (const old of before) {
          const now = offer.sets.find((s) => s.id === old.id);
          const touched = old.completed || Number(old.weightKg) !== old.targetWeightKg;
          if (touched) expect(now).toEqual({ ...old, setIndex: now?.setIndex, carriedKg: old === from ? Number(from.weightKg) : undefined });
          else if (old.setType === 'work') expect(Number(now!.weightKg)).toBe(old.targetWeightKg === from.targetWeightKg ? Number(from.weightKg) : old.targetWeightKg);
          else if (now && Number(now.weightKg) !== old.targetWeightKg) expect(Number(now.weightKg)).toBeLessThan(Number(from.weightKg));
        }
        expect(undoCarryOver(offer.sets, before, offer.sets)).toEqual(before);
        expect(carryOver(offer.sets, machine)?.fromId).not.toBe(offer.fromId); // asked once, not again
      })
    );
  });
});
