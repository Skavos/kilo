import { describe, expect, it } from 'vitest';
import type { WorkoutSession } from '../../types/domain';
import { pastDayDe } from '../dateLabel';
import { analyzeExerciseTrend } from '../plateau';
import { doneSetText } from '../setText';
import { log } from './arbitraries';

/** One workout per row, each with its best set first and two weaker ones after it */
function points(...best: [kg: number, reps: number, rir?: number][]) {
  const sessions = new Map<string, WorkoutSession>();
  const logs = best.flatMap(([kg, reps, rir], i) => {
    const id = `s${i}`;
    const dateUtc = new Date(Date.UTC(2026, 11, 1 + 7 * i, 17)).toISOString();
    sessions.set(id, { id, type: 'gym', dateUtc, completedAt: dateUtc, isDeload: false, isDeleted: false, updatedAt: '' } as WorkoutSession);
    return [log(1, kg, reps, rir, id), log(2, kg, reps - 1, rir, id), log(3, kg, reps - 1, rir, id)];
  });
  return analyzeExerciseTrend('e', logs, sessions).points;
}

describe('what was lifted is said as it was lifted', () => {
  it.each<[kg: number, reps: number, rir: number | undefined, said: string]>([
    [120, 9, 1, '120 kg × 9, 1 in Reserve'],
    [7.5, 8, 1, '7,5 kg × 8, 1 in Reserve'],
    [120, 8, 0, '120 kg × 8, 0 in Reserve'],
    [120, 8, 2, '120 kg × 8, 2 in Reserve'],
    [120, 8, 3, '120 kg × 8, 3+ in Reserve'],
    [120, 8, undefined, '120 kg × 8'],
  ])('%s kg × %s with %s left', (kg, reps, rir, said) => {
    const [p] = points([kg, reps, rir]);
    expect(p).toMatchObject({ bestWeightKg: kg, bestReps: reps });
    expect(doneSetText({ weightKg: p.bestWeightKg, reps: p.bestReps, rir: p.bestRir }).replaceAll('\u00a0', ' ')).toBe(said);
  });

  it('every point of the past keeps its own set', () => {
    const all = points([110, 10, 0], [115, 9], [120, 9, 1]);
    expect(all.map((p) => ({ weightKg: p.bestWeightKg, reps: p.bestReps, rir: p.bestRir }))).toEqual([
      { weightKg: 110, reps: 10, rir: 0 },
      { weightKg: 115, reps: 9, rir: undefined },
      { weightKg: 120, reps: 9, rir: 1 },
    ]);
  });

  it('without weight and with help', () => {
    expect(doneSetText({ weightKg: 0, reps: 12, rir: 1 }, true)).toBe('12 Wdh., 1 in Reserve');
    expect(doneSetText({ weightKg: 30, reps: 8 }, true, true)).toBe('30\u00a0kg Hilfe ×\u00a08');
  });
});

it('a day of another year is named with it', () => {
  const now = new Date(2027, 0, 3);
  expect(pastDayDe(new Date(2026, 11, 30), 'long', now)).toBe('30. Dezember 2026');
  expect(pastDayDe(new Date(2027, 0, 2), 'long', now)).toBe('2. Januar');
  expect(pastDayDe(new Date(2026, 11, 30), 'short', now)).toBe('30. Dez. 2026');
});
