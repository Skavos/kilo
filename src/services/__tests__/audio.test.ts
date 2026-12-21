import { describe, expect, it } from 'vitest';
import { COUNTDOWN_TICKS, restSignalPattern } from '../audio';

describe('restSignalPattern', () => {
  it('counts down 3-2-1 and then plays two bursts of three beeps', () => {
    const beeps = restSignalPattern(60);
    const ticks = beeps.filter((b) => b.at < 60);
    const end = beeps.filter((b) => b.at >= 60);
    expect(ticks.map((b) => b.at)).toEqual([57, 58, 59]);
    expect(ticks).toHaveLength(COUNTDOWN_TICKS);
    expect(end).toHaveLength(6);
    expect(end[0].at).toBe(60);
    // end beeps are higher and louder than the ticks, so they stand out over music
    for (const b of end) {
      expect(b.freq).toBeGreaterThan(ticks[0].freq);
      expect(b.level).toBeGreaterThan(ticks[0].level);
    }
    // beeps never overlap
    const sorted = [...beeps].sort((a, b) => a.at - b.at);
    for (let i = 1; i < sorted.length; i += 1) {
      expect(sorted[i].at).toBeGreaterThanOrEqual(sorted[i - 1].at + sorted[i - 1].duration);
    }
  });

  it('drops ticks that would already be in the past', () => {
    const beeps = restSignalPattern(1.5);
    expect(beeps.filter((b) => b.at < 1.5).map((b) => b.at)).toEqual([0.5]);
    expect(restSignalPattern(0).filter((b) => b.at < 0)).toHaveLength(0);
    expect(restSignalPattern(0)).toHaveLength(6);
  });
});
