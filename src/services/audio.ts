import bell from './bell.wav?inline';

/**
 * Rest-timer signal via Web Audio: the bell of a boxing round, struck three times.
 *
 * Built to be heard over music in the gym (Spotify etc. play in parallel; a web page cannot
 * lower other apps) without hurting:
 * - A recording of a real gong, tuned a little lower: „gong_01“ from „100 CC0 SFX“ (CC0 1.0, npm package
 *   media-cut-workbench-sounds-sfx 0.1.0). It rings around 700 to 900 Hz. Between 2 and 5 kHz, where sounds are
 *   felt as unpleasant, there is little left (measured, docs/TECHNIK.md).
 * - A rhythm everybody knows: three muffled taps in the last 3 seconds, then three strikes, the last one rings out.
 * - A compressor in front of the speaker allows a high level without clipping.
 * - Sounds are scheduled on the audio clock in advance, so they come on time even when the
 *   browser slows down JavaScript timers (screen dimmed, app in the background).
 * - The recording is part of the code, not a file to be fetched: planning a rest never waits for it.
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
  comp.attack.setValueAtTime(0.001, ctx.currentTime);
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

export interface Strike {
  /** Offset in seconds from the reference time. */
  at: number;
  /** How fast the recording runs: lower is deeper. */
  rate: number;
  /** Heard for this long, then muffled. */
  duration: number;
  /** Peak level before the compressor (0–1). */
  level: number;
}

export const COUNTDOWN_TICKS = 3;
const STRIKES = 3;
const STRIKE_GAP_S = 0.36;
const RING_S = 1.6;

/**
 * The signal as data (testable): muffled taps at −3/−2/−1 s (only if the rest is that long),
 * then three strikes starting at 0. The hammer stops the bell as it hits again, so each strike stands alone; the last rings out.
 */
export function restSignalPattern(secondsUntilEnd: number): Strike[] {
  const strikes: Strike[] = [];
  for (let i = COUNTDOWN_TICKS; i >= 1; i--) {
    const at = secondsUntilEnd - i;
    if (at >= 0.05) strikes.push({ at, rate: 0.8, duration: 0.12, level: 0.4 });
  }
  for (let k = 0; k < STRIKES; k++) {
    strikes.push({ at: Math.max(0, secondsUntilEnd) + k * STRIKE_GAP_S, rate: 1, duration: k < STRIKES - 1 ? STRIKE_GAP_S : RING_S, level: 0.9 });
  }
  return strikes;
}

let bellBuffer: AudioBuffer | null = null;

/** Mono, 16 bit, 44 bytes of header: read at once, so that the signal is planned in the same moment as the rest */
function getBell(ctx: AudioContext): AudioBuffer {
  if (bellBuffer) return bellBuffer;
  const bytes = Uint8Array.from(atob(bell.slice(bell.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  const buffer = ctx.createBuffer(1, (bytes.length - 44) / 2, view.getUint32(24, true));
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(44 + i * 2, true) / 32768;
  bellBuffer = buffer;
  return buffer;
}

export interface ScheduledSignal {
  /** Audio-clock time of the end of the rest. */
  endsAt: number;
  cancel: () => void;
}

function scheduleStrikes(ctx: AudioContext, strikes: Strike[], t0: number): () => void {
  const out = getMaster(ctx);
  const buffer = getBell(ctx);
  const planned = strikes.map((s) => {
    const start = t0 + s.at;
    const node = ctx.createBufferSource();
    const gain = ctx.createGain();
    node.buffer = buffer;
    node.playbackRate.setValueAtTime(s.rate, start);
    gain.gain.setValueAtTime(s.level, start);
    gain.gain.setValueAtTime(s.level, start + s.duration * 0.5);
    gain.gain.linearRampToValueAtTime(0, start + s.duration);
    node.connect(gain);
    gain.connect(out);
    node.start(start, 0, s.duration * s.rate);
    return node;
  });
  return () => {
    for (const node of planned) {
      try {
        node.stop();
        node.disconnect();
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
  // resume, the timer's fallback cancels this plan and rings at the end.
  if (!ctx || ctx.state === 'closed' || secondsUntilEnd <= 0) return null;
  try {
    const t0 = ctx.currentTime + 0.02;
    return { endsAt: t0 + secondsUntilEnd, cancel: scheduleStrikes(ctx, restSignalPattern(secondsUntilEnd), t0) };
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
 * The end signal right now (fallback when nothing could be scheduled ahead). While the sound is asleep the strikes
 * wait and would ring whenever it wakes up, so whoever plays them has to be able to take them back.
 */
export function playRestEndPing(): ScheduledSignal | null {
  const ctx = getAudioContext();
  if (!ctx) return null;
  try {
    unlockAudio();
    const endsAt = ctx.currentTime + 0.02;
    return { endsAt, cancel: scheduleStrikes(ctx, restSignalPattern(0), endsAt) };
  } catch {
    // Graceful no-op on restricted audio environments
    return null;
  }
}
