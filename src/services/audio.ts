import ding from './ding.wav?inline';

/**
 * Rest-timer signal via Web Audio: two soft notes, the second one higher. A signal, not an alarm.
 *
 * - One sound, „tone-ding-low“ from the SFX Kit by Wyzowl (CC0 1.0, npm package @fastmotion/sfx 0.7.0), without
 *   its one crooked overtone. What is left lies on the note and its octave: that is what makes it clean. A gong
 *   before it had most of its energy beside them and sounded tinny (measured, docs/TECHNIK.md).
 * - Quiet taps on C in the last 3 seconds, then G and the C above it.
 * - Sounds are scheduled on the audio clock in advance, so they come on time even when the
 *   browser slows down JavaScript timers (screen dimmed, app in the background).
 * - The sound is part of the code, not a file to be fetched: planning a rest never waits for it.
 */
let sharedAudioCtx: AudioContext | null = null;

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

export interface Note {
  /** Offset in seconds from the reference time. */
  at: number;
  /** How fast the sound runs: 1 is G5 (785 Hz), lower is deeper. */
  rate: number;
  /** Fades out within this time. */
  duration: number;
  /** 0–1 */
  level: number;
}

export const COUNTDOWN_TICKS = 3;
const C5 = 2 / 3;
const C6 = 4 / 3;

/**
 * The signal as data (testable): quiet taps at −3/−2/−1 s (only if the rest is that long), then two notes that ring
 * into each other.
 */
export function restSignalPattern(secondsUntilEnd: number): Note[] {
  const notes: Note[] = [];
  for (let i = COUNTDOWN_TICKS; i >= 1; i--) {
    const at = secondsUntilEnd - i;
    if (at >= 0.05) notes.push({ at, rate: C5, duration: 0.2, level: 0.4 });
  }
  const end = Math.max(0, secondsUntilEnd);
  notes.push({ at: end, rate: 1, duration: 1, level: 0.84 });
  notes.push({ at: end + 0.2, rate: C6, duration: 0.8, level: 0.84 });
  return notes;
}

let dingBuffer: AudioBuffer | null = null;

/** Mono, 16 bit, 44 bytes of header: read at once, so that the signal is planned in the same moment as the rest */
function getDing(ctx: AudioContext): AudioBuffer {
  if (dingBuffer) return dingBuffer;
  const bytes = Uint8Array.from(atob(ding.slice(ding.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  const buffer = ctx.createBuffer(1, (bytes.length - 44) / 2, view.getUint32(24, true));
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(44 + i * 2, true) / 32768;
  dingBuffer = buffer;
  return buffer;
}

export interface ScheduledSignal {
  /** Audio-clock time of the end of the rest. */
  endsAt: number;
  cancel: () => void;
}

function scheduleNotes(ctx: AudioContext, notes: Note[], t0: number): () => void {
  const buffer = getDing(ctx);
  const planned = notes.map((s) => {
    const start = t0 + s.at;
    const node = ctx.createBufferSource();
    const gain = ctx.createGain();
    node.buffer = buffer;
    node.playbackRate.setValueAtTime(s.rate, start);
    gain.gain.setValueAtTime(s.level, start);
    gain.gain.setValueAtTime(s.level, start + s.duration * 0.4);
    gain.gain.linearRampToValueAtTime(0, start + s.duration);
    node.connect(gain);
    gain.connect(ctx.destination);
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
    return { endsAt: t0 + secondsUntilEnd, cancel: scheduleNotes(ctx, restSignalPattern(secondsUntilEnd), t0) };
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
 * The end signal right now (fallback when nothing could be scheduled ahead). While the sound is asleep the notes
 * wait and would ring whenever it wakes up, so whoever plays them has to be able to take them back.
 */
export function playRestEndPing(): ScheduledSignal | null {
  const ctx = getAudioContext();
  if (!ctx) return null;
  try {
    unlockAudio();
    const endsAt = ctx.currentTime + 0.02;
    return { endsAt, cancel: scheduleNotes(ctx, restSignalPattern(0), endsAt) };
  } catch {
    // Graceful no-op on restricted audio environments
    return null;
  }
}
