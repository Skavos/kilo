import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COUNTDOWN_TICKS, restSignalPattern } from '../audio';

describe('restSignalPattern', () => {
  it('counts down 3-2-1 and then strikes the bell three times', () => {
    const strikes = restSignalPattern(60);
    const taps = strikes.filter((b) => b.at < 60);
    const end = strikes.filter((b) => b.at >= 60);
    expect(taps.map((b) => b.at)).toEqual([57, 58, 59]);
    expect(taps).toHaveLength(COUNTDOWN_TICKS);
    expect(end).toHaveLength(3);
    expect(end[0].at).toBe(60);
    // The end cannot be mistaken for the countdown: higher, louder, longer, and the last one rings out
    for (const b of end) {
      expect(b.rate).toBeGreaterThan(taps[0].rate);
      expect(b.level).toBeGreaterThan(taps[0].level);
      expect(b.duration).toBeGreaterThan(taps[0].duration * 2);
    }
    expect(end[2].duration).toBeGreaterThan(1);
    // They never overlap: ringing into each other, three strikes blur into one
    for (let i = 1; i < strikes.length; i += 1) {
      expect(strikes[i].at + 1e-9).toBeGreaterThanOrEqual(strikes[i - 1].at + strikes[i - 1].duration);
    }
  });

  it('drops taps that would already be in the past', () => {
    expect(restSignalPattern(1.5).filter((b) => b.at < 1.5).map((b) => b.at)).toEqual([0.5]);
    expect(restSignalPattern(0).filter((b) => b.at < 0)).toHaveLength(0);
    expect(restSignalPattern(0)).toHaveLength(3);
  });

  it('the recording has the form it is read in, and is long enough to ring out', () => {
    const file = readFileSync(new URL('../bell.wav', import.meta.url));
    expect(file.toString('latin1', 0, 4)).toBe('RIFF');
    expect(file.readUInt16LE(20)).toBe(1); // plain samples
    expect(file.readUInt16LE(22)).toBe(1); // mono
    expect(file.readUInt16LE(34)).toBe(16);
    expect(file.toString('latin1', 36, 40)).toBe('data');
    expect(file.readUInt32LE(40)).toBe(file.length - 44);
    const seconds = (file.length - 44) / 2 / file.readUInt32LE(24);
    for (const s of restSignalPattern(60)) expect(s.duration * s.rate).toBeLessThanOrEqual(seconds);
  });
});
