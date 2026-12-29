import type { Page } from '@playwright/test';
import { expect, test, type Kilo } from './kilo';

/**
 * When the signal at the end of a rest is heard, and when not. The sound itself is replaced by a stand-in that
 * writes down every tone and what became of it. Its clock can stand still, as it does when the phone takes the sound
 * away. Whether a real phone keeps a locked page alive cannot be seen here, only what Kilo does before and after.
 */

interface Sound {
  /** Nobody may start the sound: a call, another app, no touch yet */
  block: () => void;
  allow: () => void;
  heard: () => number;
}
declare global {
  interface Window {
    sound: Sound;
  }
}

async function standIn(page: Page, blocked = false) {
  await page.addInitScript((startBlocked) => {
    type Tone = { start: number; freq: number; cut?: number };
    const tones: Tone[] = [];
    let mayRun = !startBlocked;
    let state: AudioContextState = 'suspended';
    let passed = 0;
    let since = 0;
    const time = () => passed + (state === 'running' ? (Date.now() - since) / 1000 : 0);
    const setState = (to: AudioContextState) => {
      passed = time();
      since = Date.now();
      state = to;
    };
    const param = () => ({ setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
    const node = () => ({ connect() {}, disconnect() {} });
    class StandIn {
      destination = node();
      sampleRate = 48_000;
      get currentTime() {
        return time();
      }
      get state() {
        return state;
      }
      resume() {
        if (mayRun && state !== 'running') setState('running');
        return mayRun ? Promise.resolve() : new Promise(() => {});
      }
      createDynamicsCompressor = () => ({ ...node(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() });
      createGain = () => ({ ...node(), gain: param() });
      createBiquadFilter = () => ({ ...node(), frequency: param(), Q: param(), gain: param(), type: '' });
      createPeriodicWave = () => ({});
      createBuffer = (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) });
      createBufferSource = () => ({ ...node(), start() {}, stop() {}, buffer: null, playbackRate: param() });
      createOscillator() {
        const tone: Tone = { start: Infinity, freq: 0 };
        return {
          ...node(), type: '', detune: param(), setPeriodicWave() {},
          frequency: { ...param(), setValueAtTime: (hz: number) => (tone.freq = hz) },
          start(at = 0) {
            tone.start = at;
            tones.push(tone);
          },
          stop(at?: number) {
            if (at === undefined) tone.cut ??= time();
          },
        };
      }
    }
    Object.assign(window, {
      AudioContext: StandIn,
      sound: {
        block: () => {
          mayRun = false;
          setState('suspended');
        },
        allow: () => (mayRun = true),
        // The six tones of the end, not the three ticks before it
        heard: () => tones.filter((t) => t.freq > 1700 && t.start <= time() && (t.cut === undefined || t.cut > t.start)).length,
      } satisfies Sound,
    });
  }, blocked);
}

const heard = (page: Page) => page.evaluate(() => window.sound.heard());

/** Up to a rest that just began. How long it lasts stands on the clock */
async function resting(kilo: Kilo): Promise<number> {
  await kilo.open();
  await kilo.start();
  await kilo.tick();
  await expect(kilo.rest).toBeVisible();
  const [min, sec] = (await kilo.rest.innerText()).match(/(\d+):(\d\d)/)!.slice(1).map(Number);
  return min * 60 + sec;
}

/** The page is looked at or not, without a change of the window */
const look = (page: Page, state: 'visible' | 'hidden') =>
  page.evaluate((s) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => s === 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);

test('the end of a rest is heard once', async ({ kilo }) => {
  const { page } = kilo;
  await standIn(page);
  const seconds = await resting(kilo);
  await page.clock.runFor((seconds - 5) * 1000);
  expect(await heard(page)).toBe(0);
  await page.clock.runFor(10_000);
  expect(await heard(page)).toBe(6);
  await page.clock.runFor(120_000);
  expect(await heard(page)).toBe(6);
});

test('ended by hand nothing is heard any more, longer moves it, and both leave one signal', async ({ kilo }) => {
  const { page } = kilo;
  await standIn(page);
  const seconds = await resting(kilo);
  await kilo.button('15 Sekunden mehr').click();
  await page.clock.runFor((seconds + 10) * 1000);
  expect(await heard(page)).toBe(0);
  await page.clock.runFor(60_000);
  expect(await heard(page)).toBe(6);

  await kilo.tick();
  await kilo.button('Pause beenden').click();
  await page.clock.runFor(300_000);
  expect(await heard(page)).toBe(6);
});

test('slowed down in the background the planned sound comes on time, and not again when the page wakes up', async ({ kilo }) => {
  const { page } = kilo;
  await standIn(page);
  const seconds = await resting(kilo);
  await look(page, 'hidden');
  await page.clock.fastForward((seconds + 40) * 1000);
  await look(page, 'visible');
  await page.clock.runFor(5000);
  expect(await heard(page)).toBe(6);
});

test('the phone takes the sound away: nothing rings later in the middle of the next set', async ({ kilo }) => {
  const { page } = kilo;
  await standIn(page);
  const seconds = await resting(kilo);
  await page.evaluate(() => window.sound.block());
  await page.clock.runFor((seconds + 60) * 1000);
  expect(await heard(page)).toBe(0);
  // The sound may run again, and the next set is entered long after the rest is over
  await page.evaluate(() => window.sound.allow());
  await kilo.big.click();
  await page.clock.runFor(20_000);
  expect(await heard(page)).toBe(0);
  await page.clock.runFor(300_000);
  expect(await heard(page)).toBe(6);
});

test('asleep with the phone and back long after the end: whoever looks at it needs no signal', async ({ kilo }) => {
  const { page } = kilo;
  await standIn(page);
  const seconds = await resting(kilo);
  await look(page, 'hidden');
  await page.evaluate(() => {
    window.sound.block();
    window.sound.allow();
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  });
  await page.clock.fastForward((seconds + 180) * 1000);
  await look(page, 'visible');
  await page.clock.runFor(10_000);
  await expect(kilo.rest).toBeHidden();
  expect(await heard(page)).toBe(0);
});

test('closed and opened again during a rest: after one touch anywhere the sound is planned again', async ({ kilo }) => {
  const { page } = kilo;
  await standIn(page, true);
  await kilo.open();
  await page.evaluate(() => window.sound.allow());
  await kilo.start();
  await kilo.tick();
  await expect(kilo.rest).toBeVisible();
  await page.clock.runFor(10_000);
  await kilo.reload();
  await expect(kilo.rest).toBeVisible();
  await page.clock.runFor(5000);
  // Nobody has touched the new page: the phone keeps it silent
  await page.evaluate(() => window.sound.allow());
  await kilo.bar.click();
  // Locked right after: no timer of the page runs, the clock of the sound does
  await page.clock.fastForward(400_000);
  await page.clock.runFor(2000);
  expect(await heard(page)).toBe(6);
});
