/**
 * Rest-timer signal via Web Audio – no audio files.
 *
 * Built to be heard over music in the gym (Spotify etc. play in parallel; a web page cannot
 * lower other apps):
 * - Struck, not switched: a tone with two overtones that rings out, like a small bar of steel. Its energy
 *   lies between 1.7 and 5.3 kHz, where hearing is most sensitive and music is thin, and nothing above
 *   that hisses. As loud as the square wave it replaced (measured, docs/TECHNIK.md).
 * - A rhythm the ear knows from a start signal: three short ticks in the last 3 seconds, then
 *   twice "low, low, high". A pattern is recognised even when single tones get masked.
 * - A compressor in front of the speaker allows a high level without clipping.
 * - Sounds are scheduled on the audio clock in advance, so they come on time even when the
 *   browser slows down JavaScript timers (screen dimmed, app in the background).
 */
let sharedAudioCtx: AudioContext | null = null;
let masterInput: AudioNode | null = null;

export function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

/** Compressor → output, created once. Everything plays through it. */
function getMaster(ctx: AudioContext): AudioNode {
  if (masterInput) return masterInput;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.setValueAtTime(-14, ctx.currentTime);
  comp.knee.setValueAtTime(6, ctx.currentTime);
  comp.ratio.setValueAtTime(12, ctx.currentTime);
  comp.attack.setValueAtTime(0.002, ctx.currentTime);
  comp.release.setValueAtTime(0.12, ctx.currentTime);
  const makeup = ctx.createGain();
  makeup.gain.setValueAtTime(1.4, ctx.currentTime); // peaks just under 0 dBFS
  comp.connect(makeup);
  makeup.connect(ctx.destination);
  masterInput = comp;
  return comp;
}

/**
 * Call inside a user gesture (e.g., logging a set) to unlock AudioContext on iOS Safari.
 */
export function unlockAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  // Also „interrupted“, as some phones call it after a call
  if (ctx.state !== 'running' && ctx.state !== 'closed') {
    ctx.resume().catch(() => {
      // Ignore if browser blocks resume outside gesture
    });
  }
}

export interface Beep {
  /** Offset in seconds from the reference time. */
  at: number;
  freq: number;
  duration: number;
  /** Peak level before the compressor (0–1). */
  level: number;
}

/** Fundamental, octave and a little of the fifth above: clear, with nothing harsh on top. */
const OVERTONES = [1, 0.5, 0.1];

export const COUNTDOWN_TICKS = 3;

/**
 * The signal as data (testable): ticks at −3/−2/−1 s (only if the rest is that long),
 * then two bursts of three loud tones starting at 0. The last one of a burst is a fifth higher and rings out.
 */
export function restSignalPattern(secondsUntilEnd: number): Beep[] {
  const beeps: Beep[] = [];
  for (let i = COUNTDOWN_TICKS; i >= 1; i--) {
    const at = secondsUntilEnd - i;
    if (at >= 0.05) beeps.push({ at, freq: 1318.5, duration: 0.09, level: 0.6 });
  }
  for (let burst = 0; burst < 2; burst++) {
    for (let k = 0; k < 3; k++) {
      beeps.push({
        at: Math.max(0, secondsUntilEnd) + burst * 0.75 + k * 0.17,
        freq: k < 2 ? 1760 : 2637,
        duration: k < 2 ? 0.16 : 0.4,
        level: 0.9,
      });
    }
  }
  return beeps;
}

export interface ScheduledSignal {
  /** Audio-clock time of the end of the rest. */
  endsAt: number;
  cancel: () => void;
}

function scheduleBeeps(ctx: AudioContext, beeps: Beep[], t0: number): () => void {
  const out = getMaster(ctx);
  const nodes: OscillatorNode[] = [];
  const timbre = ctx.createPeriodicWave(new Float32Array(OVERTONES.length + 1), Float32Array.from([0, ...OVERTONES]));
  for (const b of beeps) {
    const start = t0 + b.at;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.setPeriodicWave(timbre);
    osc.frequency.setValueAtTime(b.freq, start);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(b.level, start + 0.004);
    gain.gain.setValueAtTime(b.level, start + b.duration * 0.45);
    gain.gain.exponentialRampToValueAtTime(0.001, start + b.duration);
    osc.connect(gain);
    gain.connect(out);
    osc.start(start);
    osc.stop(start + b.duration + 0.02);
    nodes.push(osc);
  }
  return () => {
    for (const n of nodes) {
      try {
        n.stop();
        n.disconnect();
      } catch {
        // already stopped
      }
    }
  };
}

/**
 * Schedules countdown + end signal `secondsUntilEnd` from now. Returns null if audio is not
 * available (then the caller plays the end signal when the timer fires).
 */
export function scheduleRestSignal(secondsUntilEnd: number): ScheduledSignal | null {
  const ctx = getAudioContext();
  // 'suspended' right after unlockAudio() is fine: resume() is on its way. Should it never
  // resume, the timer's fallback cancels this plan and beeps at the end.
  if (!ctx || ctx.state === 'closed' || secondsUntilEnd <= 0) return null;
  try {
    const t0 = ctx.currentTime + 0.02;
    return { endsAt: t0 + secondsUntilEnd, cancel: scheduleBeeps(ctx, restSignalPattern(secondsUntilEnd), t0) };
  } catch {
    return null;
  }
}

/** Whether a scheduled signal has (just) sounded on the audio clock. */
export function hasSounded(signal: ScheduledSignal): boolean {
  const ctx = getAudioContext();
  return !!ctx && ctx.state === 'running' && ctx.currentTime >= signal.endsAt - 0.25;
}

/** The phone has taken the sound away or not yet allowed it: what is planned waits on a clock that stands still. */
export function isAudioAsleep(): boolean {
  const ctx = getAudioContext();
  return !!ctx && ctx.state !== 'running';
}

/**
 * The end signal right now (fallback when nothing could be scheduled ahead). While the sound is asleep the tones
 * wait and would ring whenever it wakes up, so whoever plays them has to be able to take them back.
 */
export function playRestEndPing(): ScheduledSignal | null {
  const ctx = getAudioContext();
  if (!ctx) return null;
  try {
    unlockAudio();
    const endsAt = ctx.currentTime + 0.02;
    return { endsAt, cancel: scheduleBeeps(ctx, restSignalPattern(0), endsAt) };
  } catch {
    // Graceful no-op on restricted audio environments
    return null;
  }
}
