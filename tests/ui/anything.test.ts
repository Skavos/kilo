import type { Log } from './kilo';
import { expect, table, test, type Kilo } from './kilo';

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
        if (!(await kilo.button('Menü des Trainings').isVisible())) return 'same'; // no workout is running
        const [saved] = await table<{ workout: { sessionId: string } }>(page, 'current', 'kilo-active-workout');
        if (!saved) return 'no workout stored';
        const names = await kilo.exerciseNames();
        const logs = (await table<Log>(page, 'setLogs')).filter((l) => l.sessionId === saved.workout.sessionId && !l.isDeleted);
        const rows = await kilo.rows();
        const key = (l: { kg: number; reps: number }) => `${l.kg}x${l.reps}`;
        const wrong = rows.filter((r) => {
          if (!r.done) return false;
          const type = r.label.startsWith('Satz') ? 'work' : 'warmup';
          const index = Number(r.label.split(' ').at(-1));
          return !logs.some(
            (l) =>
              l.setType === type && l.setIndex === index && names.get(l.exerciseId) === r.exercise &&
              key({ kg: l.weightKg, reps: l.reps }) === key(r)
          );
        });
        const head = await page.locator('header [role=status]').innerText({ timeout: 500 }).catch(() => '');
        if (!head) return 'just closing'; // finished between two looks
        const all = /(\d+) Sätze geschafft|(\d+) von \d+ Sätzen/.exec(head);
        const count = logs.filter((l) => l.setType === 'work').length;
        const shown = all ? Number(all[1] ?? all[2]) : count;
        return wrong.length === 0 && shown === count ? 'same' : `${head}, stored ${count}, wrong ${JSON.stringify(wrong)}`;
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
      const fields = page.locator('input[aria-label*="Satz"]:visible');
      if (roll(5) === 0 && (await fields.count()) > 0) {
        const field = fields.nth(roll(await fields.count()));
        const value = ['', '0', '62,5', '7', '12', '100', 'abc', '-5', '8.5'][roll(9)];
        done.push(`„${value}“ in ${await field.getAttribute('aria-label')}`);
        await field.fill(value);
        await field.blur(); // as every tap outside does. Half typed numbers: workout.test.ts
      } else {
        const step = await page.evaluate(
          ([n, not]) => {
            const top = document.querySelector('[role=dialog]') ?? document;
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
