import { describe, expect, it } from 'vitest';
import { deloadSetCount, isDeloadDay, startDeloadWeek } from '../deload';
import { isNewBest } from '../plateau';

describe('deload week', () => {
  it('covers exactly seven days, also across month, year and clock change', () => {
    for (const start of [new Date(2026, 11, 28, 23, 50), new Date(2027, 1, 25), new Date(2027, 2, 26, 1), new Date(2026, 9, 22)]) {
      const week = startDeloadWeek(start);
      let days = 0;
      for (let i = -3; i < 14; i++) {
        const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 12);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const on = isDeloadDay(week, key);
        expect(on).toBe(i >= 0 && i < 7);
        if (on) days++;
      }
      expect(days).toBe(7);
    }
  });
  it('is off without a week', () => expect(isDeloadDay(undefined, '2026-12-22')).toBe(false));
  it('halves the sets', () => expect([0, 1, 2, 3, 4, 5, 8].map(deloadSetCount)).toEqual([0, 1, 1, 2, 2, 2, 2]));
});

describe('new best', () => {
  it('is only claimed when it is more than noise', () => {
    expect(isNewBest(116.7, 116.2)).toBe(false);
    expect(isNewBest(168.7, 164.8)).toBe(true);
    expect(isNewBest(31, 30)).toBe(true);
    expect(isNewBest(30.5, 30)).toBe(false);
    expect(isNewBest(50, 0)).toBe(false);
  });
});
