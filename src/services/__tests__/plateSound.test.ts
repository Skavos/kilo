import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SLIDE_MS, stacking } from '../../design/rim';
import { plateHits } from '../plateSound';

const file = readFileSync(new URL('../plate.wav', import.meta.url));
const rate = file.readUInt32LE(24);
const wave = Array.from({ length: (file.length - 44) / 2 }, (_, i) => file.readInt16LE(44 + 2 * i) / 32768);
const loudest = (from: number, to: number) =>
  wave.slice(Math.round(from * rate), Math.round(to * rate)).reduce((m, v) => Math.max(m, Math.abs(v)), 0);

describe('the recording', () => {
  it('holds the set and the full plate, each at once, soft at the end and never clipped', () => {
    const [set, full] = plateHits([100], 200);
    expect(wave.length / rate).toBeCloseTo(set.length + full.length, 3);
    for (const hit of [set, full]) {
      expect(loudest(hit.from, hit.from + 0.02)).toBeGreaterThan(0.6);
      expect(loudest(hit.from + hit.length - 0.005, hit.from + hit.length)).toBeLessThan(0.01);
    }
    expect(loudest(0, wave.length / rate)).toBeLessThan(0.9);
  });
});

describe('plateHits', () => {
  it('one click for every set, in the order they land, and the full plate last and loudest', () => {
    const { land, full } = stacking([3, 2, 1]);
    const hits = plateHits(land, full);
    expect(hits).toHaveLength(7);
    expect(hits.slice(0, 6).map((h) => h.at * 1000)).toEqual([...land].sort((a, b) => a - b));
    for (let i = 1; i < hits.length; i += 1) {
      expect(hits[i].at).toBeGreaterThan(hits[i - 1].at);
      expect(hits[i].level).toBeGreaterThan(hits[i - 1].level);
    }
    // Lower with every set, no two the same
    expect(new Set(hits.slice(0, 6).map((h) => h.rate)).size).toBe(6);
    expect(hits[5].rate).toBeLessThan(hits[0].rate);
  });

  it('a single set and none at all', () => {
    expect(plateHits([500], 610).every((h) => Number.isFinite(h.rate) && Number.isFinite(h.level))).toBe(true);
    expect(plateHits([], 300)).toHaveLength(1);
  });

  it('the plate of the week touches the bar when it is said to', () => {
    const css = readFileSync('src/index.css', 'utf8');
    const ms = Number(css.match(/load-plate (\d+)ms/)?.[1]);
    const share = Number(css.match(/(\d+)% \{[^}]*\} \/\* touches \*\//)?.[1]);
    expect((share / 100) * ms).toBeCloseTo(SLIDE_MS, 5);
  });
});

describe('playPlateHits', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });
  const setUp = async (state: string, fetching = 0) => {
    const started: number[] = [];
    const stopped = vi.fn();
    const param = () => ({ value: 0 });
    let wake = () => {};
    class Ctx {
      state = state;
      currentTime = 5;
      destination = {};
      resume = () => new Promise<void>((r) => (wake = r));
      decodeAudioData = () => Promise.resolve({});
      createGain = () => ({ gain: param(), connect() {} });
      createBufferSource = () => ({ playbackRate: param(), connect() {}, start: (at: number) => started.push(at), stop: stopped });
    }
    let now = 1000;
    vi.stubGlobal('window', { AudioContext: Ctx });
    vi.stubGlobal('performance', { now: () => now });
    vi.stubGlobal('fetch', () => {
      now += fetching;
      return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) });
    });
    const { playPlateHits } = await import('../plateSound');
    return { started, stopped, playPlateHits, wake: () => wake(), later: (ms: number) => (now += ms) };
  };
  const settle = () => new Promise((r) => setTimeout(r, 5));

  it('reading the file does not shift it, and what is over by then is left out', async () => {
    const { started, playPlateHits } = await setUp('running', 150);
    playPlateHits(plateHits([100, 400], 600));
    await settle();
    expect(started).toHaveLength(2);
    expect(started[0]).toBeCloseTo(5.25);
    expect(started[1]).toBeCloseTo(5.45);
  });

  it('called off before the sound is awake: nothing rings afterwards', async () => {
    const { started, playPlateHits, wake } = await setUp('suspended');
    const off = playPlateHits(plateHits([100], 300));
    await settle();
    expect(started).toEqual([]);
    off();
    wake();
    await settle();
    expect(started).toEqual([]);
  });

  it('called off on the way: everything stops', async () => {
    const { stopped, playPlateHits } = await setUp('running');
    const off = playPlateHits(plateHits([100, 200], 300));
    await settle();
    off();
    expect(stopped).toHaveBeenCalledTimes(3);
  });
});
