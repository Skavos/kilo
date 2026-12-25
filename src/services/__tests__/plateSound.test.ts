import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BOUNCE_S, plateClank } from '../plateSound';

const RATE = 48000;
const wave = plateClank(RATE);
const loudest = (from: number, to: number) => {
  let max = 0;
  for (let i = Math.round(from * RATE); i < Math.round(to * RATE); i += 1) max = Math.max(max, Math.abs(wave[i]));
  return max;
};

describe('plateClank', () => {
  it('hits at once, never clips and ends in silence', () => {
    expect(loudest(0, 0.01)).toBeGreaterThan(0.5);
    expect(loudest(0, wave.length / RATE)).toBeCloseTo(0.7, 5);
    expect(Math.abs(wave[wave.length - 1])).toBeLessThan(0.001);
    expect(wave.every(Number.isFinite)).toBe(true);
  });

  it('bounces once, softer than the hit', () => {
    const before = loudest(BOUNCE_S - 0.02, BOUNCE_S);
    const bounce = loudest(BOUNCE_S, BOUNCE_S + 0.02);
    expect(bounce).toBeGreaterThan(before);
    expect(bounce).toBeLessThan(0.45);
  });

  it('is the same plate every time', () => {
    expect(plateClank(RATE)).toEqual(wave);
  });

  it('bounces together with the plate on screen', () => {
    const css = readFileSync('src/index.css', 'utf8');
    const ms = Number(css.match(/load-plate (\d+)ms/)?.[1]);
    const [hit, back] = ['touches', 'lies still'].map((word) => Number(css.match(new RegExp(`(\\d+)% \\{[^}]*\\} /\\* ${word} \\*/`))?.[1]));
    expect(((back - hit) / 100) * ms).toBeCloseTo(BOUNCE_S * 1000, -1);
  });
});
