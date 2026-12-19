/**
 * Synthesizes a short, clean double-sine ping via Web Audio API.
 * No external audio files required; plays cleanly over music apps (e.g. Spotify).
 * Gracefully degrades if Web Audio API is unavailable or suspended.
 */
let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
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
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {
      // Ignore if browser blocks resume outside gesture
    });
  }
}

export function playRestEndPing(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const tones = [
      { freq: 880, start: now + 0.01, duration: 0.14 },
      { freq: 1174.66, start: now + 0.19, duration: 0.18 },
    ];

    for (const tone of tones) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(tone.freq, tone.start);

      gain.gain.setValueAtTime(0.0001, tone.start);
      gain.gain.exponentialRampToValueAtTime(0.22, tone.start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, tone.start + tone.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(tone.start);
      osc.stop(tone.start + tone.duration + 0.02);
    }
  } catch {
    // Graceful no-op on restricted audio environments
  }
}
