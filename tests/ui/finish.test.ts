import type { Page } from '@playwright/test';
import { expect, test, type Kilo } from './kilo';

/** The end of a workout: the list of today, ticked off one after the other, and the day in the week above. */

const done = (page: Page) => page.getByRole('list', { name: 'Geschafft' });
const rows = (page: Page) => done(page).getByRole('listitem');
/** Everything lies still */
const lies = (page: Page) => page.waitForFunction(() => document.getAnimations().every((a) => a.playState === 'finished' || a.playState === 'idle'));

/** Every click that is really started. The signal of the rest (longer than a second) is not meant */
const listen = (page: Page) =>
  page.addInitScript(() => {
    const heard: number[] = [];
    Object.assign(window, { heard });
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (this: AudioBufferSourceNode, ...args) {
      if (this.buffer!.duration < 1) heard.push(args[0] ?? 0);
      return start.apply(this, args);
    };
  });
const heard = (page: Page) => page.evaluate(() => (window as unknown as { heard: number[] }).heard.length);

const finish = async (kilo: Kilo, sets: number) => {
  await kilo.start();
  for (let i = 0; i < sets; i += 1) await kilo.tick();
  await kilo.finish();
  await expect(kilo.page.getByRole('heading', { name: 'Geschafft' })).toBeVisible();
};

/** A whole workout, every set as it stands there */
const finishAll = async (kilo: Kilo) => {
  await kilo.start();
  const sets = (await kilo.rows()).length;
  for (let i = 0; i < sets; i += 1) await kilo.tick();
  await kilo.finish();
  await expect(kilo.page.getByRole('heading', { name: 'Geschafft' })).toBeVisible();
};

test('every exercise stands there once, in the order of the plan, with its best set and what got better', async ({ kilo }) => {
  const { page } = kilo;
  await listen(page);
  await kilo.open();
  const planned = await page.getByRole('list', { name: 'Übungen' }).getByRole('button').evaluateAll((l) => l.map((b) => b.getAttribute('aria-label')!.split(',')[0]));
  // Opening is silent, on purpose: whoever opens Kilo by accident is not surprised
  expect(await heard(page)).toBe(0);
  await finishAll(kilo);
  await lies(page);
  await expect(rows(page)).toHaveCount(planned.length);
  const texts = await rows(page).evaluateAll((l) => l.map((li) => li.querySelector('.sr-only')!.textContent!));
  texts.forEach((t, i) => expect(t.startsWith(`${planned[i]}, `)).toBe(true));
  expect(texts[0]).toMatch(/^Beinpresse, 3 Sätze, bester Satz 130 kg × 8, (Rekord|\+10 kg seit dem letzten Mal)$/);
  await expect(page.locator('header')).toContainText('13 Sätze');
  for (const [width, height, font] of [[360, 640, 100], [320, 568, 100], [412, 830, 100], [360, 640, 200]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate((f) => (document.documentElement.style.fontSize = `${f}%`), font);
    await kilo.fits();
    // An ordinary day stands there at a glance, on a small phone too
    if (height >= 640 && font === 100) expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), `${width}x${height}`).toBe(0);
  }
});

test('the exercises are ticked off, each is heard once, and the day at the end', async ({ kilo, browserName }) => {
  const { page } = kilo;
  await listen(page);
  await kilo.open();
  await finish(kilo, 5); // two of them to warm up
  await lies(page);
  await expect(rows(page)).toHaveCount(1);
  await expect(page.locator('header')).toContainText('3 Sätze');
  const week = page.getByRole('region', { name: 'Deine Woche' });
  await expect(week.locator('[data-day=done]')).toHaveCount(1);
  await expect(week.locator('[data-day=done]')).toBeVisible();
  // Firefox has no sound card in the test
  if (browserName === 'chromium') expect(await heard(page)).toBe(2);
  await kilo.button('Fertig').click();
  // Back on the first page the same list stands there, and a tap leads to all sets
  await done(page).getByRole('button', { name: /^Beinpresse, 3 Sätze, bester Satz / }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('switched off, the end of a workout is silent', async ({ kilo }) => {
  const { page } = kilo;
  await listen(page);
  await kilo.open();
  await kilo.button('Einstellungen').click();
  await kilo.button(/^Pausen und Töne/).click();
  const before = await heard(page);
  await page.getByRole('switch', { name: 'Ton am Ende des Trainings' }).click();
  await kilo.button('Zurück').click();
  await kilo.button('Zurück').click();
  await finish(kilo, 3);
  await lies(page);
  expect(await heard(page)).toBe(before);
});

test('with reduced motion everything stands there at once', async ({ kilo }) => {
  const { page } = kilo;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await kilo.open();
  await finish(kilo, 3);
  await page.waitForTimeout(60);
  for (const tick of await page.locator('.tick-in, .animate-land').all()) await expect(tick).toHaveCSS('opacity', '1');
});
