import { getAudioContext } from './audio';

/**
 * The plate of the day hits the one already on the bar. Calculated, not recorded: no file, no licence, works offline.
 *
 * A cast-iron disc (45 cm across, 3 cm thick) rings in fixed ratios (free circular plate, thin-plate theory):
 * f = λ² · h / (2π·a²) · √(E / 12ρ(1−ν²)) ≈ 110 Hz · λ². These ratios are not a chord, so it sounds like iron and not
 * like a bell. On the bar it is held in the middle, and grey iron swallows vibration: short, and the high part first.
 * Two hits, because the plate on screen bounces once (`load-plate` in index.css).
 */
const MODES = [5.36, 9.0, 12.44, 20.5, 21.8, 33.5, 35.3, 38.4, 47.4, 53.0].map((l) => l * 110);
const LENGTH_S = 0.75;
/** Seconds between the hit and the bounce, same as in `load-plate`. */
export const BOUNCE_S = 0.125;

export function plateClank(rate: number): Float32Array<ArrayBuffer> {
  const hit = new Float32Array(Math.round(LENGTH_S * rate));
  // Every mode swings and dies down on its own (a two-step recursion, a hundred times cheaper than Math.sin).
  const swing = (freq: number, level: number, decay: number) => {
    const w = (2 * Math.PI * freq) / rate;
    const r = Math.exp(-1 / (decay * rate));
    const turn = 2 * r * Math.cos(w);
    let before = 0;
    let now = level * r * Math.sin(w);
    for (let i = 1; i < hit.length; i += 1) {
      hit[i] += now;
      [before, now] = [now, turn * now - r * r * before];
    }
  };
  MODES.forEach((f, k) => {
    const level = 1 / Math.sqrt(k + 1.5);
    const decay = 0.17 / (1 + f / 2200);
    // Two edges of the plate ring slightly apart, which gives the rough beating of real iron.
    swing(f, level, decay);
    swing(f * 1.013, 0.6 * level, decay);
  });
  swing(128, 1.6, 0.045); // the bar itself: a dull knock

  // Contact: a few milliseconds of grit. Fixed noise, so the same plate always sounds the same.
  let seed = 7;
  let grit = 0;
  for (let i = 0; i < 0.03 * rate; i += 1) {
    seed = (seed * 16807) % 2147483647;
    grit += 0.5 * ((seed / 2147483647) * 2 - 1 - grit);
    hit[i] += 2.4 * grit * Math.exp(-i / (0.004 * rate));
  }

  const back = Math.round(BOUNCE_S * rate);
  const out = hit.map((v, i) => v + (i < back ? 0 : 0.34 * hit[i - back]));
  const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const fade = 0.05 * rate;
  return out.map((v, i) => (v / peak) * 0.7 * Math.min(1, (out.length - i) / fade));
}

/** Plays it `inSeconds` from now on the audio clock. Returns a function that calls it off. */
export function playPlateClank(inSeconds = 0): () => void {
  const ctx = getAudioContext();
  if (!ctx || ctx.state === 'closed') return () => {};
  try {
    if (ctx.state === 'suspended') void ctx.resume();
    const at = ctx.currentTime + inSeconds;
    const buffer = ctx.createBuffer(1, Math.round(LENGTH_S * ctx.sampleRate), ctx.sampleRate);
    buffer.copyToChannel(plateClank(ctx.sampleRate), 0);
    const node = ctx.createBufferSource();
    node.buffer = buffer;
    node.connect(ctx.destination);
    node.start(at);
    return () => {
      try {
        node.stop();
      } catch {
        // already over
      }
    };
  } catch {
    return () => {};
  }
}
