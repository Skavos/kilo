import { expect, Kilo, table, test } from './kilo';
import type { Page } from '@playwright/test';

/**
 * The running workout between two visits, and between two open windows. Where the phone refuses,
 * nothing may be taken for „there is none“.
 */

type Refusal = { database: string; store: string; method: 'get' | 'put' | 'delete'; times: number };

/** The phone refuses one kind of access. Kept over a reload, so it also meets the start of the app */
async function refuse(page: Page, what: Refusal) {
  await page.addInitScript(() => {
    for (const method of ['get', 'put', 'delete'] as const) {
      const real = IDBObjectStore.prototype[method] as (...a: unknown[]) => IDBRequest;
      (IDBObjectStore.prototype as unknown as Record<string, unknown>)[method] = function (this: IDBObjectStore, ...args: unknown[]) {
        const key = `refuse-${method}`;
        const now = JSON.parse(localStorage.getItem(key) ?? 'null') as Refusal | null;
        if (now && now.times > 0 && now.store === this.name && now.database === this.transaction.db.name) {
          localStorage.setItem(key, JSON.stringify({ ...now, times: now.times - 1 }));
          throw new DOMException('refused', 'UnknownError');
        }
        return real.apply(this, args);
      };
    }
  });
  await page.evaluate((w) => localStorage.setItem(`refuse-${w.method}`, JSON.stringify(w)), what);
}
const allow = (page: Page) =>
  page.evaluate(() => ['get', 'put', 'delete'].forEach((m) => localStorage.removeItem(`refuse-${m}`)));

const drafts = (page: Page) => table<{ workout: { exercises: { sets: { completed: boolean }[] }[] } }>(page, 'current', 'kilo-active-workout');

for (const [database, store] of [
  ['kilo-active-workout', 'current'],
  ['kilo-strength-db', 'workoutSessions'],
] as const) {
  test(`one failed look at ${store} does not cost the workout`, async ({ kilo }) => {
    await kilo.open();
    await kilo.start();
    await kilo.tick();
    await expect.poll(async () => (await kilo.stored()).length).toBe(1);
    const rows = await kilo.rows();
    await refuse(kilo.page, { database, store, method: 'get', times: 1 });
    await kilo.page.reload();
    await expect(kilo.button('Menü des Trainings')).toBeVisible();
    expect(await kilo.rows()).toEqual(rows);
    await expect(kilo.page.getByRole('timer')).toBeVisible();
    expect(await drafts(kilo.page)).toHaveLength(1);
  });
}

test('the workout cannot be read at all: Kilo says so, touches nothing and goes on once it can', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  await kilo.tick();
  await expect.poll(async () => (await kilo.stored()).length).toBe(1);
  const rows = await kilo.rows();
  await refuse(kilo.page, { database: 'kilo-active-workout', store: 'current', method: 'get', times: 1000 });
  await kilo.page.reload();
  await expect(kilo.page.getByText('Kilo kann gerade nicht auf deine Daten zugreifen.')).toBeVisible();
  await kilo.button('Nochmal versuchen').click();
  await expect(kilo.page.getByText('Kilo kann gerade nicht auf deine Daten zugreifen.')).toBeVisible();
  await allow(kilo.page);
  expect(await drafts(kilo.page)).toHaveLength(1);
  await kilo.button('Nochmal versuchen').click();
  await expect(kilo.button('Menü des Trainings')).toBeVisible();
  expect(await kilo.rows()).toEqual(rows);
});

test('what is typed but cannot be stored: it says so and stores it later', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  await refuse(kilo.page, { database: 'kilo-active-workout', store: 'current', method: 'put', times: 1000 });
  await kilo.reload();
  const field = kilo.page.locator('input[aria-label$="Wiederholungen"]').first();
  await field.fill('13');
  await expect(kilo.page.getByText(/Noch nicht gespeichert/)).toBeVisible();
  await allow(kilo.page);
  await kilo.button('Nochmal versuchen').click();
  await expect(kilo.page.getByText(/Noch nicht gespeichert/)).toBeHidden();
  await kilo.reload();
  await expect(field).toHaveValue('13');
});

test('a finished workout stays finished, even if its draft could not be cleared', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  await kilo.tick();
  await expect.poll(async () => (await kilo.stored()).length).toBe(1);
  await refuse(kilo.page, { database: 'kilo-active-workout', store: 'current', method: 'delete', times: 1000 });
  await kilo.reload();
  await kilo.button('Menü des Trainings').click();
  await kilo.button('Training abschließen').first().click();
  await expect(kilo.page.getByText('Geschafft')).toBeVisible();
  await kilo.page.reload();
  await expect(kilo.page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible();
  await expect(kilo.button('Menü des Trainings')).toHaveCount(0);
});

/** A second window of the same phone: a forgotten tab next to the installed app */
async function second(kilo: Kilo): Promise<Kilo> {
  const page = await kilo.page.context().newPage();
  await page.clock.install({ time: new Date(await kilo.now()) });
  await page.goto('./');
  const other = new Kilo(page);
  await expect(other.button('Menü des Trainings')).toBeVisible();
  return other;
}

test('two windows: the same set is one set, and both show the same', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  const other = await second(kilo);
  const first = (await kilo.rows())[0];
  const row = (k: Kilo) => k.exercise(first.exercise).getByRole('button', { name: `${first.label} abhaken` });
  // Both at the very same moment, before either can hear of the other
  await Promise.all([row(kilo).click(), row(other).click()]);
  await expect.poll(async () => (await kilo.stored()).length).toBe(1);
  await kilo.page.waitForTimeout(500);
  expect(await kilo.stored()).toHaveLength(1);
  await expect.poll(() => other.rows()).toEqual(await kilo.rows());

  // Typed in one, ticked in the other: nobody writes over it with an older state
  const field = other.page.locator('[data-set-id] input[aria-label$="Wiederholungen"]').last();
  await field.fill('11');
  await expect(kilo.page.locator('[data-set-id] input[aria-label$="Wiederholungen"]').last()).toHaveValue('11');
  await kilo.tick();
  await expect.poll(async () => (await kilo.stored()).length).toBe(2);
  await kilo.reload();
  expect((await kilo.rows()).at(-1)!.reps).toBe(11);
  expect((await kilo.rows()).filter((r) => r.done)).toHaveLength(2);
});

test('two windows: finished in one is finished in the other', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  await kilo.tick();
  const other = await second(kilo);
  await kilo.button('Menü des Trainings').click();
  await kilo.button('Training abschließen').first().click();
  await expect(kilo.page.getByText('Geschafft')).toBeVisible();
  await expect(other.page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible();
  await expect(other.button('Menü des Trainings')).toHaveCount(0);
  expect(await drafts(kilo.page)).toHaveLength(0);
  await other.reload();
  await expect(other.button('Menü des Trainings')).toHaveCount(0);
});
