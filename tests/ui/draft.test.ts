import { expect, Kilo, table, test, type Draft } from './kilo';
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

const drafts = (page: Page) => table<{ workout: Draft }>(page, 'current', 'kilo-active-workout');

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
    await expect(kilo.bar).toBeVisible();
    expect(await kilo.rows()).toEqual(rows);
    await expect(kilo.rest).toBeVisible();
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
  await expect(kilo.bar).toBeVisible();
  expect(await kilo.rows()).toEqual(rows);
});

test('what is changed but cannot be stored: it says so and stores it later', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  await refuse(kilo.page, { database: 'kilo-active-workout', store: 'current', method: 'put', times: 1000 });
  await kilo.reload();
  const { exercise, label } = (await kilo.rows())[0];
  await kilo.change(exercise, label, { reps: '13' });
  await expect(kilo.page.getByText(/Noch nicht gespeichert/)).toBeVisible();
  await allow(kilo.page);
  await kilo.button('Nochmal versuchen').click();
  await expect(kilo.page.getByText(/Noch nicht gespeichert/)).toBeHidden();
  await kilo.reload();
  expect((await kilo.rows())[0].reps).toBe(13);
});

test('a finished workout stays finished, even if its draft could not be cleared', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  await kilo.tick();
  await expect.poll(async () => (await kilo.stored()).length).toBe(1);
  await refuse(kilo.page, { database: 'kilo-active-workout', store: 'current', method: 'delete', times: 1000 });
  await kilo.reload();
  await kilo.finish();
  await expect(kilo.page.getByText('Geschafft')).toBeVisible();
  await kilo.page.reload();
  await expect(kilo.page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible();
  await expect(kilo.bar).toHaveCount(0);
});

/** A second window of the same phone: a forgotten tab next to the installed app */
async function second(kilo: Kilo): Promise<Kilo> {
  const page = await kilo.page.context().newPage();
  await page.clock.install({ time: new Date(await kilo.now()) });
  await page.goto('./');
  const other = new Kilo(page);
  await expect(other.bar).toBeVisible();
  return other;
}

/** Reads on the screen of this window, not in the storage both share */
const shown = (k: Kilo) => k.page.getByRole('region').getByRole('button', { name: /Ändern$/ }).evaluateAll((l) => l.map((b) => b.getAttribute('aria-label')));

test('two windows: the same set is one set, and both show the same', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  const other = await second(kilo);
  const first = (await kilo.rows())[0];
  // The forgotten tab has not heard of the set when it is entered there too. Left to chance, it had
  // heard sometimes: then it already rests
  const looked = (state: string) =>
    other.page.evaluate((s) => {
      Object.defineProperty(document, 'visibilityState', { get: () => s, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, state);
  await other.settle();
  await looked('hidden');
  await kilo.big.click();
  await expect.poll(async () => (await kilo.stored()).length).toBe(1);
  await expect(other.big).toHaveText(`${first.label} eintragen`);
  await other.big.click();
  await looked('visible');
  await kilo.page.waitForTimeout(500);
  expect(await kilo.stored()).toHaveLength(1);
  await expect.poll(() => shown(other)).toEqual(await shown(kilo));

  // Changed in one, entered in the other: nobody writes over it with an older state
  const next = (await kilo.rows()).find((r) => !r.done)!;
  await other.change(next.exercise, next.label, { reps: '11' });
  await expect.poll(async () => (await shown(kilo)).join()).toContain('11');
  await kilo.settle();
  await kilo.tick();
  await expect.poll(async () => (await kilo.stored()).map((l) => l.reps)).toContain(11);
  expect(await kilo.stored()).toHaveLength(2);
  await kilo.reload();
  expect((await kilo.rows()).filter((r) => r.done)).toHaveLength(2);
});

test('two windows: told again while still reading, the last word counts', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  const other = await second(kilo);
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
  const { reps } = (await kilo.rows())[0];
  const says = (n: number) => new RegExp(`${n} Wiederholungen\\. Ändern$`);
  await other.button(`${reps - 2} Wiederholungen`).click();
  await other.page.waitForTimeout(60);
  await other.button(`${reps - 1} Wiederholungen`).click();
  await expect(other.button(says(reps - 1))).toBeVisible();
  await expect(kilo.button(says(reps - 1))).toBeVisible();
});

test('two windows: finished in one is finished in the other', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  await kilo.tick();
  const other = await second(kilo);
  await kilo.finish();
  await expect(kilo.page.getByText('Geschafft')).toBeVisible();
  await expect(other.page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible();
  await expect(other.bar).toHaveCount(0);
  expect(await drafts(kilo.page)).toHaveLength(0);
  await other.reload();
  await expect(other.bar).toHaveCount(0);
});

test('back after an interruption: the same exercise, the same set, the same reserve', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  // The first exercise is left alone, the second one begins without its warm-up
  const [first, second] = await kilo.names();
  await kilo.edit(second, 'Satz 1');
  await kilo.sheet.getByRole('button', { name: 'Jetzt machen' }).click();
  await kilo.settle();
  await kilo.tick();
  const reserve = kilo.page.getByRole('group', { name: `${second}, Satz 1: Wie viele Wiederholungen` });
  const then = kilo.page.getByRole('region', { name: 'Danach' });
  await expect(then).toContainText('Satz 2');
  await expect(reserve).toBeVisible();
  await expect.poll(async () => (await kilo.stored()).length).toBe(1);
  const before = await then.innerText();

  await kilo.page.reload();
  await expect(kilo.rest).toBeVisible();
  expect(await then.innerText()).toBe(before);
  await reserve.getByRole('button').nth(1).click();
  await expect.poll(async () => (await kilo.stored())[0].rir).toBe(1);
  const done = async () => (await kilo.rows()).filter((r) => r.done).map((r) => `${r.exercise}, ${r.label}`);
  await kilo.settle();
  await kilo.tick();
  await expect.poll(done).toEqual([`${second}, Satz 1`, `${second}, Satz 2`]);
  // The reserve belongs to exactly one set: the new one has none
  expect((await kilo.stored()).map((l) => l.rir).sort()).toEqual([1, undefined]);

  // Taken back: there is no reserve to a set that was not done, and it is up again
  await kilo.edit(second, 'Satz 2');
  await kilo.sheet.getByRole('button', { name: 'Wieder öffnen' }).click();
  await expect(kilo.big).toHaveText('Satz 2 eintragen');
  await expect(kilo.page.getByText('In Reserve')).toHaveCount(0);
  await expect.poll(async () => (await kilo.stored()).length).toBe(1);
  await kilo.page.reload();
  await expect(kilo.big).toHaveText('Satz 2 eintragen');
  await expect(kilo.page.getByRole('region', { name: second, exact: true })).toBeVisible();

  // Another one first: this too is still so after closing Kilo
  const place = async () => (await drafts(kilo.page))[0].workout.place?.exerciseId;
  const inHand = await place();
  await kilo.menu(first, /Jetzt machen/);
  await expect(kilo.big).toHaveText('Aufwärmen 1 eintragen');
  // Stored a few milliseconds after it is on the screen, a reload in between would be faster
  await expect.poll(place).not.toBe(inHand);
  await kilo.page.reload();
  await expect(kilo.big).toHaveText('Aufwärmen 1 eintragen');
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
  while ((await kilo.rows()).some((r) => r.exercise === first && !r.done)) await kilo.tick();
  await kilo.page.evaluate(() => Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true }));
  await kilo.page.clock.runFor(400_000);
  expect(await kilo.page.evaluate(() => (window as unknown as { said: string[] }).said)).toEqual([`Weiter mit ${second}`]);
});
