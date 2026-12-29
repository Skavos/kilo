import { expect, table, test, type Kilo, type Log } from './kilo';

/**
 * Somebody taps on anything, in any order. After every single tap: what is ticked on the screen is
 * what is stored, nothing is wider than the screen, no half words, no crash. The same taps every
 * time, so a mistake can be found again. Others: `SEED=7 npm run test:ui -- anything`.
 */

const STEPS = 90;
const SEEDS = (process.env.SEED ?? '1 2 3 4').split(' ').map(Number);
/** Leaves the app or asks the phone for something */
const NOT = /Nextcloud|Sicherung|FitNotes|CSV|Datei|Benachrichtigung|laden/;

function dice(seed: number) {
  let s = seed;
  return (n: number) => {
    s = (s * 48271) % 2147483647;
    return s % n;
  };
}

async function check(kilo: Kilo, what: string) {
  const { page } = kilo;
  const text = await page.locator('main').innerText();
  expect(text, what).not.toMatch(/NaN|undefined|null|\[object|Infinity/);
  await kilo.fits();
  await expect
    .poll(
      async () => {
        if (!(await kilo.bar.isVisible())) return 'same'; // no workout is running
        const saved = await kilo.saved();
        if (!saved) return 'no workout stored';
        const names = await kilo.exerciseNames();
        const logs = (await table<Log>(page, 'setLogs')).filter((l) => l.sessionId === saved.sessionId && !l.isDeleted);
        // Whatever set is on the screen says the same as the stored workout, or this throws
        const rows = await kilo.rows();
        const key = (type: string, exercise: string, index: number, kg: number, reps: number) => `${type} ${index} ${exercise} ${kg}x${reps}`;
        const done = rows
          .filter((r) => r.done)
          .map((r) => key(r.label.startsWith('Satz') ? 'work' : 'warmup', r.exercise, Number(/ (\d+)$/.exec(r.label)?.[1] ?? 1), r.kg, r.reps));
        const stored = logs.map((l) => key(l.setType, names.get(l.exerciseId)!, l.setType === 'warmup' && rows.filter((r) => r.exercise === names.get(l.exerciseId) && r.label.startsWith('Aufwärmen')).length === 1 ? 1 : l.setIndex, l.weightKg, l.reps));
        const said = (await kilo.bar.getAttribute('aria-label', { timeout: 500 }).catch(() => null)) ?? '';
        if (!said) return 'just closing'; // finished between two looks
        const shown = Number(/^(\d+) von/.exec(said)![1]);
        const count = logs.filter((l) => l.setType === 'work').length;
        const same = JSON.stringify(done.sort()) === JSON.stringify(stored.sort());
        return same && shown === count ? 'same' : `${said}, stored ${stored.join(', ')}, shown ${done.join(', ')}`;
      },
      { message: what, timeout: 3000 }
    )
    .toBe('same');
}

for (const seed of SEEDS) {
  test(`any taps in any order (${seed})`, async ({ kilo }) => {
    const { page } = kilo;
    await kilo.open();
    const roll = dice(seed * 7919);
    const done: string[] = [];
    for (let i = 0; i < STEPS; i++) {
      // Mostly in a workout: that is where something can get lost
      const start = kilo.button(/^(Training starten|Heute schon machen)$/);
      if (i % 12 === 0 && (await start.isVisible())) await start.click();
      // A set is entered now and then, otherwise there is little that can get lost
      if (roll(6) === 0 && (await kilo.big.isVisible()) && (await page.getByRole('dialog').count()) === 0) {
        done.push(await kilo.big.innerText());
        await page.clock.fastForward(2100);
        if (!/verwerfen|abschließen/.test(done.at(-1)!)) await kilo.big.click();
      } else {
        const step = await page.evaluate(
          ([n, not]) => {
            const top = [...document.querySelectorAll('[role=dialog]')].at(-1) ?? document;
            const list = [...top.querySelectorAll<HTMLButtonElement>('button:not([disabled])')].filter(
              (b) => b.offsetParent !== null && !new RegExp(not).test(b.innerText + b.ariaLabel)
            );
            const b = list[n % list.length];
            const name = b?.ariaLabel ?? b?.innerText.split('\n')[0];
            b?.click();
            return name;
          },
          [roll(100_000), NOT.source] as const
        );
        done.push(step);
      }
      if (roll(25) === 0) {
        done.push('closed and opened');
        // A sheet that was closed in this very moment goes back in the history, and Chromium drops the reload for it
        await kilo.reload().catch((e: Error) => {
          if (!e.message.includes('ERR_ABORTED')) throw e;
          return kilo.reload();
        });
      }
      await check(kilo, done.slice(-6).join(', '));
    }
    // Whatever happened: there is a way back to a page that works
    await kilo.reload();
    await check(kilo, 'at the end');
  });
}
