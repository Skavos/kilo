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

const drafts = (page: Page) => table<{ workout: { place?: { exerciseId?: string }; exercises: { sets: { completed: boolean }[] }[] } }>(page, 'current', 'kilo-active-workout');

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
  // The forgotten tab has not heard of the tick when it is ticked there too. Left to chance, it had
  // heard sometimes: then the same button says „wieder öffnen“ and rightly opens the set again
  const looked = (state: string) =>
    other.page.evaluate((s) => {
      Object.defineProperty(document, 'visibilityState', { get: () => s, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, state);
  await looked('hidden');
  await row(kilo).click();
  await expect.poll(async () => (await kilo.stored()).length).toBe(1);
  await row(other).click();
  await looked('visible');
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

test('two windows: told again while still reading, the last word counts', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  const other = await second(kilo);
  const last = (k: Kilo) => k.page.locator('[data-set-id] input[aria-label$="Wiederholungen"]').last();
  // Reading takes a while here, so the second number arrives in the middle of it
  await kilo.page.evaluate(() => {
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (this: IDBObjectStore, key: IDBValidKey) {
      if (this.name === 'current') {
        const until = performance.now() + 150;
        while (performance.now() < until);
      }
      return get.call(this, key);
    };
  });
  await last(other).fill('11');
  await other.page.waitForTimeout(60);
  await last(other).fill('12');
  await expect(last(kilo)).toHaveValue('12');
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

test('back after an interruption: the same exercise, the same set, the same reserve', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  // The first exercise is left alone, the second one begins without its warm-up
  const [first, second] = await kilo.names();
  await kilo.exercise(second).getByRole('button', { name: 'Satz 1 abhaken', exact: true }).click();
  const reserve = kilo.page.getByRole('group', { name: `${second}, Satz 1: Wie viele Wiederholungen` });
  await expect(kilo.big).toContainText('Satz 2 fertig');
  await expect(reserve).toBeVisible();
  await expect.poll(async () => (await kilo.stored()).length).toBe(1);
  const before = await kilo.big.textContent();

  await kilo.page.reload();
  await expect(kilo.button('Menü des Trainings')).toBeVisible();
  expect(await kilo.big.textContent()).toBe(before);
  await reserve.getByRole('button').nth(1).click();
  await expect.poll(async () => (await kilo.stored())[0].rir).toBeDefined();
  const done = async () => (await kilo.rows()).filter((r) => r.done).map((r) => `${r.exercise}, ${r.label}`);
  await kilo.tick();
  expect(await done()).toEqual([`${second}, Satz 1`, `${second}, Satz 2`]);

  // Taken back: there is no reserve to a set that was not done, and it is up again
  await kilo.exercise(second).getByRole('button', { name: 'Satz 2 wieder öffnen' }).click();
  await expect(kilo.page.locator('[data-bottom-bar]').getByText('In Reserve')).toHaveCount(0);
  await expect.poll(async () => (await kilo.stored()).length).toBe(1);
  await kilo.page.reload();
  await expect(kilo.big).toContainText('Satz 2 fertig');
  await expect(kilo.page.locator('[data-bottom-bar]').getByText('In Reserve')).toHaveCount(0);

  // Another one first: this too is still so after closing Kilo
  const place = async () => (await drafts(kilo.page))[0].workout.place?.exerciseId;
  const inHand = await place();
  await kilo.menu(first, 'Jetzt machen');
  await expect(kilo.big).toContainText('Aufwärmsatz fertig');
  // Stored a few milliseconds after it is on the screen, a reload in between would be faster
  await expect.poll(place).not.toBe(inHand);
  await kilo.page.reload();
  await expect(kilo.big).toContainText('Aufwärmsatz fertig');
});

test('the rest is over in the background: the message names who is up now, not who was', async ({ kilo }) => {
  await kilo.page.addInitScript(() => {
    const said: string[] = [];
    Object.assign(window, { said });
    class Quiet {
      static permission = 'granted';
      static requestPermission = async () => 'granted';
      constructor(_: string, o: { body: string }) {
        said.push(o.body);
      }
    }
    Object.assign(window, { Notification: Quiet });
    ServiceWorkerRegistration.prototype.showNotification = async (_, o) => void said.push(o!.body!);
  });
  await kilo.open();
  await kilo.page.evaluate(
    () =>
      new Promise<void>((done) => {
        indexedDB.open('kilo-strength-db').onsuccess = (e) => {
          const store = (e.target as IDBOpenDBRequest).result.transaction('settings', 'readwrite').objectStore('settings');
          store.getAll().onsuccess = (r) => {
            const [row] = (r.target as IDBRequest<object[]>).result;
            store.put({ ...row, notificationsEnabled: true }).onsuccess = () => done();
          };
        };
      })
  );
  await kilo.reload();
  await kilo.start();
  const [first, second] = await kilo.names();
  const finished = kilo.exercise(`${first}, erledigt`);
  while ((await finished.count()) === 0) await kilo.tick();
  await kilo.page.evaluate(() => Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true }));
  await kilo.page.clock.runFor(400_000);
  expect(await kilo.page.evaluate(() => (window as unknown as { said: string[] }).said)).toEqual([`Weiter mit ${second}`]);
});
