import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { axisTicks } from '../axis';

describe('the side of a chart', () => {
  it.each([
    [160, 160, [156, 158, 160, 162, 164]],
    [160, 161, [155, 160, 165]],
    [9, 9, [7, 8, 9, 10, 11]],
    // No help at all is the end of the way: nothing below it
    [0, 0, [0, 1, 2, 3, 4]],
    [160, 176, [160, 165, 170, 175, 180]],
  ])('from %s to %s', (lo, hi, ticks) => {
    expect(axisTicks(lo, hi)).toEqual(ticks);
  });

  it('holds every value, has room to draw and stays readable', async () => {
    const value = fc.double({ min: 0, max: 500, noNaN: true }).map((v) => Math.round(v * 10) / 10);
    await fc.assert(
      fc.property(value, value, (a, b) => {
        const [lo, hi] = [Math.min(a, b), Math.max(a, b)];
        const ticks = axisTicks(lo, hi);
        const [from, to] = [ticks[0], ticks[ticks.length - 1]];
        expect(from).toBeLessThanOrEqual(lo);
        expect(to).toBeGreaterThanOrEqual(hi);
        expect(from).toBeGreaterThanOrEqual(0);
        expect(to - from).toBeGreaterThanOrEqual(4);
        expect(ticks.length).toBeGreaterThanOrEqual(3);
        expect(ticks.length).toBeLessThanOrEqual(6);
        if (lo === hi && lo >= 4) {
          const at = (lo - from) / (to - from);
          expect(at).toBeGreaterThan(0.2);
          expect(at).toBeLessThan(0.8);
        }
      })
    );
  });
});
