import { getAudioContext } from './audio';
import file from './plate.wav?url';

/**
 * A finished workout is heard: one soft click for every set that lands on the rim, a deeper one for the full plate.
 * Recordings, softened: „click-rocker-soft“ and „impact-light-firm“ from the SFX Kit by Wyzowl (CC0 1.0, npm package
 * @fastmotion/sfx 0.7.0). In the file lie one behind the other the set and the full plate.
 */
const SET_S = 0.15;
const FULL_S = 0.45;

export interface Hit {
  /** Seconds after the start */
  at: number;
  rate: number;
  level: number;
  from: number;
  length: number;
}

/** Each set a little lower and fuller than the one before: a pile grows, and no two clicks are the same */
export function plateHits(landings: readonly number[], fullAt: number): Hit[] {
  const inOrder = [...landings].sort((a, b) => a - b);
  const last = Math.max(1, inOrder.length - 1);
  return [
    ...inOrder.map((ms, i) => ({ at: ms / 1000, rate: 1.07 - 0.14 * (i / last), level: 0.42 + 0.2 * (i / last), from: 0, length: SET_S })),
    { at: fullAt / 1000, rate: 1, level: 0.9, from: SET_S, length: FULL_S },
  ];
}

let recording: Promise<AudioBuffer> | undefined;
function load(ctx: AudioContext): Promise<AudioBuffer> {
  recording ??= fetch(file)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((bytes) => ctx.decodeAudioData(bytes));
  recording.catch(() => (recording = undefined)); // next time once more
  return recording;
}

/**
 * Plays along with a picture that starts right now. What takes a moment (reading the file, waking the sound) does not
 * shift it: a hit that is over by then is left out. Returns a function that calls it off.
 */
export function playPlateHits(hits: readonly Hit[]): () => void {
  const ctx = getAudioContext();
  if (!ctx || ctx.state === 'closed') return () => {};
  const start = performance.now();
  const nodes: AudioBufferSourceNode[] = [];
  let isOff = false;
  const awake = ctx.state === 'running' ? undefined : ctx.resume();
  Promise.all([load(ctx), awake]).then(
    ([buffer]) => {
      if (isOff) return;
      // Wireless headphones are late, and the browser knows by how much
      const now = (performance.now() - start) / 1000 + Math.min(0.3, ctx.outputLatency || 0);
      for (const hit of hits) {
        if (hit.at < now) continue;
        const node = ctx.createBufferSource();
        const gain = ctx.createGain();
        node.buffer = buffer;
        node.playbackRate.value = hit.rate;
        gain.gain.value = hit.level;
        node.connect(gain);
        gain.connect(ctx.destination);
        node.start(ctx.currentTime + hit.at - now, hit.from, hit.length);
        nodes.push(node);
      }
    },
    () => undefined // no sound is no reason to disturb
  );
  return () => {
    isOff = true;
    for (const node of nodes) node.stop();
  };
}
