import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COUNTDOWN_TICKS, restSignalPattern } from '../audio';

describe('restSignalPattern', () => {
  it('counts down 3-2-1 and then plays two notes, the second one higher', () => {
    const notes = restSignalPattern(60);
    const taps = notes.filter((n) => n.at < 60);
    const end = notes.filter((n) => n.at >= 60);
    expect(taps.map((n) => n.at)).toEqual([57, 58, 59]);
    expect(taps).toHaveLength(COUNTDOWN_TICKS);
    expect(end).toHaveLength(2);
    expect(end[0].at).toBe(60);
    expect(end[1].rate / end[0].rate).toBeCloseTo(4 / 3); // a fourth
    // The end cannot be mistaken for the countdown: higher, louder, longer
    for (const n of end) {
      expect(n.rate).toBeGreaterThan(taps[0].rate);
      expect(n.level).toBeGreaterThan(taps[0].level);
      expect(n.duration).toBeGreaterThan(taps[0].duration * 3);
    }
  });

  it('drops taps that would already be in the past', () => {
    expect(restSignalPattern(1.5).filter((n) => n.at < 1.5).map((n) => n.at)).toEqual([0.5]);
    expect(restSignalPattern(0).filter((n) => n.at < 0)).toHaveLength(0);
    expect(restSignalPattern(0)).toHaveLength(2);
  });

  const file = readFileSync(new URL('../ding.wav', import.meta.url));
  const rate = file.readUInt32LE(24);
  const samples = Float64Array.from({ length: (file.length - 44) / 2 }, (_, i) => file.readInt16LE(44 + i * 2) / 32768);

  it('the sound has the form it is read in, and is long enough to ring out', () => {
    expect(file.toString('latin1', 0, 4)).toBe('RIFF');
    expect(file.readUInt16LE(20)).toBe(1); // plain samples
    expect(file.readUInt16LE(22)).toBe(1); // mono
    expect(file.readUInt16LE(34)).toBe(16);
    expect(file.toString('latin1', 36, 40)).toBe('data');
    expect(file.readUInt32LE(40)).toBe(file.length - 44);
    for (const n of restSignalPattern(60)) expect(n.duration * n.rate).toBeLessThanOrEqual(samples.length / rate);
  });

  it('both notes together never overdrive the speaker', () => {
    const [first, second] = restSignalPattern(0);
    let peak = 0;
    for (let i = 0; i < rate; i += 1) {
      const t = i / rate;
      const of = (n: typeof first) => (samples[Math.round((t - n.at) * n.rate * rate)] ?? 0) * n.level;
      peak = Math.max(peak, Math.abs(of(first) + of(second)));
    }
    expect(peak).toBeGreaterThan(0.6);
    expect(peak).toBeLessThan(1);
  });
});
