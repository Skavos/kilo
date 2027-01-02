import type { Page } from '@playwright/test';
import { expect, table, test, value, type Kilo, type Log } from './kilo';

/** What was wrong once and must not come back: numbers put right afterwards, a day of warm-ups only, other exercises. */

type Stored = Log & { e1rmEst: number; sessionNote?: string; updatedAt: string };
interface Session {
  id: string;
  dateUtc: string;
  completedAt?: string;
  gymProfileId?: string;
  isDeload: boolean;
  isDeleted: boolean;
}

/** The workout of START, everything as suggested */
async function trained(kilo: Kilo, sets: number) {
  await kilo.start();
  for (let i = 0; i < sets; i += 1) await kilo.tick();
  await kilo.finish();
  await kilo.button('Fertig').click();
}
const lastSession = async (page: Page) =>
  (await table<Session>(page, 'workoutSessions')).sort((a, b) => b.dateUtc.localeCompare(a.dateUtc))[0];
const setsOf = async (page: Page, sessionId: string) =>
  (await table<Stored>(page, 'setLogs')).filter((l) => l.sessionId === sessionId && !l.isDeleted);
/** Without what changes with every write */
const plain = ({ updatedAt: _, ...rest }: Stored) => rest;

test('a set of a finished workout: tap, other numbers, and everything goes by them', async ({ kilo }) => {
  const { page } = kilo;
  await kilo.open();
  await trained(kilo, 5); // two of them to warm up
  const session = await lastSession(page);
  const before = (await setsOf(page, session.id)).map(plain);
  const one = before.find((l) => l.setType === 'work' && l.setIndex === 1)!;
  const now = async () => (await setsOf(page, session.id)).map(plain).find((l) => l.id === one.id)!;

  await kilo.button('Ändern').click();
  const row = kilo.sheet.getByRole('button', { name: /^Satz 1/ }).first();
  // One tap, one sheet. In the list itself nothing is added and nothing moves
  await expect(kilo.sheet.getByRole('button', { name: /^(Ändern|Löschen)$/ })).toHaveCount(0);
  await row.click();
  await expect(kilo.sheet).toHaveAccessibleName('Satz 1');
  await kilo.sheet.getByRole('button', { name: 'Mehr zu diesem Satz' }).click();
  await expect(kilo.sheet.getByRole('button', { name: 'Löschen', exact: true })).toBeVisible();
  for (const other of ['Wieder öffnen', 'Überspringen', 'Jetzt machen']) await expect(kilo.sheet.getByRole('button', { name: other })).toHaveCount(0);
  const save = kilo.sheet.getByRole('button', { name: 'Satz 1 ändern' });
  await expect(save).toBeDisabled();

  // Closed without the button: nothing happened
  await kilo.type('Wiederholungen', '3');
  await kilo.sheet.getByRole('button', { name: 'Schließen' }).click();
  await expect(row).toBeVisible();
  expect((await setsOf(page, session.id)).map(plain)).toEqual(before);

  await row.click();
  await kilo.type('Gewicht', String(one.weightKg + 10));
  await kilo.type('Wiederholungen', '9');
  await save.click();
  await expect(row).toContainText('× 9');
  // No reserve was entered, so none is stored. The estimate goes by two, as everywhere
  const e1rmEst = (one.weightKg + 10) * (1 + 11 / 30);
  expect(await now()).toEqual({ ...one, weightKg: one.weightKg + 10, reps: 9, e1rmEst: expect.closeTo(e1rmEst, 1) });
  expect((await now()).rir).toBeUndefined();
  expect((await setsOf(page, session.id)).map(plain).filter((l) => l.id !== one.id)).toEqual(before.filter((l) => l.id !== one.id));
  expect(await lastSession(page)).toEqual(session);

  await kilo.undo.click();
  await expect(row).toContainText(`× ${one.reps}`);
  expect((await setsOf(page, session.id)).map(plain)).toEqual(before);

  // The reserve can be put right as well, and taken away again
  await row.click();
  await kilo.sheet.getByRole('button', { name: /^1/ }).last().click();
  await save.click();
  await expect(row).toContainText('1 in Reserve');
  expect((await now()).rir).toBe(1);

  // Still there tomorrow, and the next suggestion of the first set goes by it
  await kilo.reload();
  await kilo.button('Ändern').click();
  await expect(row).toContainText('1 in Reserve');
  await kilo.fits();
});

test('a slip is asked about there too, and a full phone keeps the sheet open', async ({ kilo }) => {
  const { page } = kilo;
  await kilo.open();
  await trained(kilo, 5);
  const session = await lastSession(page);
  const before = (await setsOf(page, session.id)).map(plain);
  await kilo.button('Ändern').click();
  const row = kilo.sheet.getByRole('button', { name: /^Satz 1/ }).first();
  await row.click();
  await kilo.type('Gewicht', '9000');
  await expect(kilo.sheet.getByRole('alert')).toBeVisible();
  await expect(kilo.sheet.getByRole('button', { name: 'Satz 1 ändern' })).toHaveCount(0);
  await kilo.sheet.getByRole('button', { name: 'Schließen' }).click();

  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args: Parameters<typeof put>) {
      if (this.name === 'setLogs') throw new DOMException('full', 'QuotaExceededError');
      return put.apply(this, args);
    };
  });
  await row.click();
  await kilo.type('Wiederholungen', '7');
  await kilo.sheet.getByRole('button', { name: 'Satz 1 ändern' }).click();
  await expect(kilo.sheet.getByRole('alert')).toContainText('Noch nicht gespeichert');
  // The numbers just typed are still there for the next try
  await expect(kilo.sheet.getByRole('status')).toHaveText('7Wdh.');
  await expect(kilo.undo).toHaveCount(0);
  expect((await setsOf(page, session.id)).map(plain)).toEqual(before);
});

test('the last working set deleted: the warm-ups stay, can be reached, and the day looks like a day', async ({ kilo }) => {
  const { page } = kilo;
  await kilo.open();
  await trained(kilo, 3); // two to warm up and one that counts
  const session = await lastSession(page);
  await kilo.button('Ändern').click();
  await kilo.sheet.getByRole('button', { name: /^Satz 1/ }).click();
  await kilo.rare('Löschen');
  await expect(kilo.sheet.getByRole('button', { name: /^Aufwärmen/ })).toHaveCount(2);
  await kilo.close();
  await kilo.reload();

  await expect(page.locator('main')).toContainText('Nur aufgewärmt');
  expect((await setsOf(page, session.id)).map((l) => l.setType)).toEqual(['warmup', 'warmup']);
  await kilo.fits();
  await kilo.button('Ändern').click();
  const rows = kilo.sheet.getByRole('button', { name: /^Aufwärmen/ });
  await expect(rows).toHaveCount(2);

  // Only when the last of them goes as well the day is open again
  for (const left of [1, 0]) {
    await rows.first().click();
    await kilo.rare('Löschen');
    if (left) await expect(rows).toHaveCount(left);
  }
  await expect(kilo.button('Training starten')).toBeVisible();
  await kilo.undo.click();
  await expect(kilo.button('Ändern')).toBeVisible();
  expect(await setsOf(page, session.id)).toHaveLength(1);
});

test('a lighter week: „Fortschritt“ promises the numbers the workout then asks for', async ({ kilo }) => {
  const { page } = kilo;
  await kilo.open();
  const days = await table<{ defaultWeekday?: number; exercises: { exerciseId: string; targetSets: number; orderIndex: number }[] }>(page, 'planDays');
  const names = new Map((await table<{ id: string; name: string }>(page, 'exercises')).map((e) => [e.id, e.name]));
  const today = days.find((d) => d.defaultWeekday === 1)!.exercises.filter((e) => e.targetSets > 0).map((e) => names.get(e.exerciseId)!);

  const strength = page.getByRole('region', { name: 'Kraft' });
  /** What stands at „Nächstes Mal“, for every exercise of today */
  const promised = async (label: string) => {
    await kilo.button('Fortschritt').click();
    const said: Record<string, string> = {};
    for (const name of today) {
      await kilo.button(new RegExp(`^${name.replace(/[()]/g, '\\$&')}, `)).click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
      const next = strength.locator('dl > div').first();
      await expect(next.getByRole('term')).toHaveText(label);
      said[name] = (await next.getByRole('definition').innerText()).replace(/\s+/g, ' ');
      await kilo.button('Zurück').click();
    }
    await kilo.button('Heute').click();
    return said;
  };
  const usual = await promised('Nächstes Mal');
  await kilo.button('Anpassen').click();
  await page.getByRole('group', { name: 'Entlastung' }).getByRole('button', { name: '7 Tage' }).click();
  await kilo.close();
  const lighter = await promised('Nächstes Mal, mit Entlastung');
  expect(lighter).not.toEqual(usual);

  await kilo.start();
  const rows = await kilo.rows();
  const asked = Object.fromEntries(today.map((name) => [name, value(rows.find((r) => r.exercise === name && r.label === 'Satz 1')!)]));
  expect(lighter).toEqual(asked);
});

test('the lat pulldown is taken: pull-ups do not warm up with its weights, and back again', async ({ kilo }) => {
  await kilo.open({ minutes: '60' });
  await kilo.start();
  const rows = await kilo.rows();
  const lat = 'Latzug';
  expect(await kilo.names()).toContain(lat);
  const of = (all: typeof rows, name: string) => all.filter((r) => r.exercise === name).map((r) => [r.label, r.kg, r.reps]);
  const before = of(rows, lat);
  expect(before[0][0]).toMatch(/^Aufwärmen/);
  expect(before[0][1]).toBeGreaterThan(0);

  /** Takes it for the pulldown, looks at what is asked for now, and back again */
  const instead = async (name: string) => {
    await kilo.menu(lat, 'Ersetzen');
    // In the lists the device stands small behind the name, without brackets
    await kilo.sheet.getByRole('button', { name: name.replace(/[()]/g, ''), exact: true }).click();
    const sets = of(await kilo.rows(), name);
    expect(sets.length).toBeGreaterThan(0);
    await kilo.undo.click();
    expect(of(await kilo.rows(), lat)).toEqual(before);
    return sets;
  };
  // Nobody hangs the weights of a machine on a belt, neither to warm up nor afterwards
  expect((await instead('Klimmzug weit')).filter(([, kg]) => kg !== 0)).toEqual([]);
  // More help than in the working sets is no warm-up either
  expect((await instead('Klimmzug unterstützt (Maschine)')).filter(([label]) => String(label).startsWith('Aufwärmen'))).toEqual([]);
});

test('replacing twice returns to the start weight and warm-up of a restored plan', async ({ kilo, page }) => {
  await kilo.open({ minutes: '60', history: false });
  // An older plan can have its own starting weight, even before the first workout.
  const tables = ['exercises', 'gymProfiles', 'plans', 'planDays', 'workoutSessions', 'setLogs', 'settings'];
  const backup = Object.fromEntries(await Promise.all(tables.map(async (name) => [name, await table(page, name)])));
  const days = backup.planDays as { defaultWeekday: number; isDeleted: boolean; exercises: { exerciseId: string }[] }[];
  const monday = days.find((d) => !d.isDeleted && d.defaultWeekday === 1)!;
  Object.assign(monday.exercises.find((e) => e.exerciseId === 'ex-lat-pulldown')!, {
    initialWeightKg: 60, startIsGuess: false, warmupSets: [{ weightKg: 40, reps: 5 }],
  });
  await kilo.button('Einstellungen').click();
  await kilo.button(/^Sicherung/).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'kilo.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)),
  });
  await kilo.button('Alles ersetzen').click();
  await expect(page.getByText(/Sicherung geladen/)).toBeVisible();
  await kilo.reload();
  await kilo.start();
  const weights = async () => (await kilo.rows()).filter((r) => r.exercise === 'Latzug').map((r) => r.kg);
  expect(await weights()).toEqual([40, 60, 60, 60]);
  for (const [from, to] of [['Latzug', 'Klimmzug'], ['Klimmzug', 'Latzug']]) {
    await kilo.menu(from, 'Ersetzen');
    await kilo.sheet.getByRole('button', { name: to, exact: true }).click();
    await expect.poll(() => kilo.names()).toContain(to);
  }
  await kilo.reload();
  expect(await weights()).toEqual([40, 60, 60, 60]);
});
