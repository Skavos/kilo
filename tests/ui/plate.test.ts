import type { Page } from '@playwright/test';
import { expect, test, type Kilo } from './kilo';

/** The plate of the day: its red pieces are the sets, next to them stand their exercises. */

const plate = (page: Page) => page.locator('.plate');
const count = (page: Page) => page.locator('.p-count');
const names = (page: Page) =>
  plate(page).locator('li').evaluateAll((list) => (list as HTMLElement[]).filter((li) => getComputedStyle(li).visibility === 'visible').map((li) => li.innerText));
const lies = (page: Page) => expect(page.locator('[data-rolling]')).toHaveCount(0);

/** Every click of the plate that is really started. The signal of the rest (longer than a second) is not meant */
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
  await expect(kilo.page.getByText('Geschafft')).toBeVisible();
};

test('one red piece for every set, and next to them the exercises in the order of the plan', async ({ kilo }) => {
  const { page } = kilo;
  await listen(page);
  await kilo.open();
  await lies(page);
  await expect(plate(page).locator('.p-set path')).toHaveCount(13);
  await expect(count(page)).toHaveText('13');
  await kilo.button('Übungen').click();
  const listed = await kilo.sheet.getByRole('listitem').allInnerTexts();
  await kilo.close();
  const shown = await names(page);
  expect(shown).toHaveLength(5);
  shown.forEach((name, i) => expect(listed[i].replace(/\u00ad/g, '')).toContain(name));
  // All the same distance apart, whatever the number of sets
  const middles = await plate(page).locator('li').evaluateAll((list) => list.map((li) => li.getBoundingClientRect()).map((b) => (b.top + b.bottom) / 2));
  const steps = middles.slice(1).map((m, i) => m - middles[i]);
  expect(Math.max(...steps) - Math.min(...steps)).toBeLessThan(1.5);
  // Opening is silent, on purpose: whoever opens Kilo by accident is not surprised
  expect(await heard(page)).toBe(0);

  // Names never lie on the plate or on each other, also on the smallest phone with large type
  for (const [width, height, font] of [[360, 640, 100], [320, 568, 100], [412, 830, 100], [360, 640, 200]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate((f) => (document.documentElement.style.fontSize = `${f}%`), font);
    await page.waitForTimeout(150);
    const clash = await plate(page).evaluate((el) => {
      const svg = el.querySelector('svg')!.getBoundingClientRect();
      const unit = svg.height / 200;
      const boxes = [...el.querySelectorAll('li')].filter((li) => getComputedStyle(li).visibility === 'visible').map((li) => {
        const range = document.createRange();
        range.selectNodeContents(li);
        return range.getBoundingClientRect();
      });
      const [cx, cy] = [svg.right + 6 * unit, svg.top + 100 * unit];
      return boxes.flatMap((b, i) => {
        const dy = Math.max(b.top - cy, cy - b.bottom, 0);
        const onPlate = Math.hypot(cx - b.right, dy) < 100 * unit - 0.5;
        const onNext = boxes[i + 1] && b.bottom > boxes[i + 1].top + 3;
        return onPlate || onNext ? [`${i} ${onPlate} ${onNext}`] : [];
      });
    });
    expect(clash, `${width}x${height} ${font} %`).toEqual([]);
  }
});

test('the sets roll in on every day that is picked, but not on the way back from another page', async ({ kilo }) => {
  const { page } = kilo;
  await kilo.open();
  await lies(page);
  // What rolled at any time, however short
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    new MutationObserver(() => {
      const el = document.querySelector('[data-rolling]');
      if (el) seen.push(document.querySelector('h1')!.textContent!);
    }).observe(document.body, { subtree: true, childList: true, attributes: true });
  });
  const rolled = () => page.evaluate(() => [...new Set((window as unknown as { seen: string[] }).seen.splice(0))]);
  await kilo.button(/^Plan$/).click();
  await kilo.button(/^Heute$/).click();
  await expect(count(page)).toHaveText('13');
  expect(await rolled()).toEqual([]);
  await kilo.button(/^Mi/).first().click();
  await expect.poll(rolled).toHaveLength(1);
  await lies(page);
  await kilo.button(/^Mo/).first().click();
  await expect.poll(rolled).toHaveLength(1);
  await lies(page);
  await expect(count(page)).toHaveText('13');
});

test('after a workout the sets pile up, each is heard once, and the full plate at the end', async ({ kilo, browserName }) => {
  const { page } = kilo;
  await listen(page);
  await kilo.open();
  await finish(kilo, 5); // two of them to warm up
  await expect(plate(page)).toHaveAttribute('data-rolling', 'slow');
  await lies(page);
  await expect(plate(page)).toHaveAttribute('data-done', 'true');
  await expect(count(page)).toHaveText('3');
  expect(await names(page)).toHaveLength(1);
  await expect(page.getByRole('img', { name: '3 Sätze, 1 Übung' })).toBeVisible();
  // Firefox has no sound card in the test
  if (browserName === 'chromium') expect(await heard(page)).toBe(4);
  await kilo.button('Fertig').click();
  // Back on the first page it simply lies there
  await expect(plate(page)).toHaveAttribute('data-done', 'true');
  await expect(count(page)).toHaveText('3');
});

test('the sets of a finished day stand in the order of the plate', async ({ kilo }) => {
  const { page } = kilo;
  await kilo.open();
  await kilo.later(-5); // the Wednesday before
  await kilo.button(/^Mi/).first().click();
  await expect(plate(page)).toHaveAttribute('data-done', 'true');
  const shown = await names(page);
  expect(shown.length).toBeGreaterThan(3);
  await kilo.button('Übungen').click();
  const listed = await kilo.sheet.getByRole('heading', { level: 3 }).allInnerTexts();
  expect(listed).toHaveLength(shown.length);
  shown.forEach((name, i) => expect(listed[i].replace(/\u00ad/g, '')).toContain(name));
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
  await expect(page.locator('[data-rolling]')).toHaveCount(0);
  await expect(count(page)).toHaveText('13');
});
