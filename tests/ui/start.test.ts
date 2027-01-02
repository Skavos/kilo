import { expect, table, test } from './kilo';

/** From an empty phone to the first set, by both ways. And what the first page must never do. */

interface Stored {
  id: string;
  name: string;
  planId?: string;
  isActive?: boolean;
  isDeleted: boolean;
  defaultWeekday?: number;
}
const TUESDAY = '2026-03-03T18:00:00+01:00';

test('a suggested plan: the days are the chosen ones, and nothing was missed before it', async ({ kilo }) => {
  const { page } = kilo;
  await kilo.firstPage(TUESDAY);
  await kilo.button('Samstag').click();
  await expect(page.getByText('3 Trainings pro Woche')).toBeVisible();
  await kilo.button('Plan vorschlagen').click();
  await kilo.button('60').click();
  const plan = await page.locator('main section').evaluateAll((l) => l.map((s) => s.innerText.split('\n')[1]));
  expect(plan.map((t) => t!.slice(0, 2))).toEqual(['Mo', 'Do', 'Sa']);

  // The way back keeps everything
  await page.goBack();
  await expect(kilo.button('Samstag')).toHaveAttribute('aria-pressed', 'true');
  await kilo.button('Plan vorschlagen').click();
  await expect(kilo.button('60')).toHaveAttribute('aria-pressed', 'true');

  // Two quick taps are one plan
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => x.innerText.includes('Plan nutzen'))!;
    b.click();
    b.click();
  });
  const week = page.getByRole('group', { name: 'Wochenplan Montag bis Sonntag' }).getByRole('button');
  await expect(week.filter({ visible: true })).toHaveCount(7);
  const said = await week.evaluateAll((l) => l.map((b) => b.getAttribute('aria-label')!));
  expect(said.map((t) => t.split(', ').at(-1))).toEqual(['frei', 'frei', 'frei', 'geplant', 'frei', 'geplant', 'frei']);
  await expect(page.getByText('Als Nächstes am Donnerstag')).toBeVisible();
  const plans = (await table<Stored>(page, 'plans')).filter((p) => !p.isDeleted);
  expect(plans).toHaveLength(1);
  const days = (await table<Stored>(page, 'planDays')).filter((d) => !d.isDeleted);
  expect(days.map((d) => d.planId)).toEqual([plans[0].id, plans[0].id, plans[0].id]);

  // Never asked again
  await kilo.reload();
  await expect(kilo.button('Heute schon machen')).toBeVisible();
});

test("a plan of one's own: written down, trained, and there again next time", async ({ kilo }) => {
  const { page } = kilo;
  await kilo.firstPage();
  await kilo.button('Eigenen Plan eintragen').click();
  const add = async (search: string, name: string) => {
    await kilo.button('Übung hinzufügen').click();
    await page.getByRole('searchbox').fill(search);
    await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${name}`) }).first().click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  };
  await kilo.button('Tag ändern: Training A').click();
  await page.getByRole('textbox', { name: 'Name' }).fill('Beine');
  await kilo.button('Fertig').click();
  await add('beinp', 'Beinpresse');
  await add('latz', 'Latzug');

  await kilo.button(/^Heute$/).click();
  await expect(page.getByRole('heading', { name: 'Beine' })).toBeVisible();
  await kilo.start();
  expect(await kilo.names()).toEqual(['Beinpresse', 'Latzug']);
  // Warm-ups come by themselves with their weight: half and three quarters of 40 kg, then three quarters of 20 kg
  expect((await kilo.rows()).map((r) => [r.label, r.kg, r.reps])).toEqual([
    ['Aufwärmen 1', 20, 8], ['Aufwärmen 2', 30, 4], ['Satz 1', 40, 8], ['Satz 2', 40, 8], ['Satz 3', 40, 8],
    ['Aufwärmen', 15, 4], ['Satz 1', 20, 8], ['Satz 2', 20, 8], ['Satz 3', 20, 8],
  ]);
  for (let i = 0; i < 9; i++) await kilo.tick();
  await kilo.finish();
  await kilo.button('Fertig').click();
  // The step back that „Fertig“ takes in the browser history is over; a reload in the middle of it is aborted
  await expect.poll(() => page.evaluate(() => (history.state as { kilo?: boolean } | null)?.kilo ?? false)).toBe(false);

  // The other day still waits for its exercises: it cannot be started empty
  await kilo.later(3);
  await kilo.button('Übungen eintragen').click();
  await expect(kilo.button('Tag ändern: Training B')).toBeVisible();
  await expect(kilo.button('Tag ändern: Beine')).toHaveCount(0);
});

test('days of a plan can be added and deleted, and both can be taken back', async ({ kilo }) => {
  const { page } = kilo;
  await kilo.open({ history: false });
  await kilo.button(/^Plan$/).click();
  const names = () => page.locator('main section h2').allInnerTexts();

  await kilo.button('Tag hinzufügen').click();
  await expect(page.getByText('Training A hinzugefügt, Wochenziel 3')).toBeVisible();
  expect(await names()).toEqual(['Ganzkörper A', 'Ganzkörper B', 'Training A']);
  await kilo.undo.click();
  await expect.poll(names).toEqual(['Ganzkörper A', 'Ganzkörper B']);

  await kilo.button(/^(Mo|Mi) Ganzkörper B/).click();
  await kilo.button('Tag ändern: Ganzkörper B').click();
  await kilo.button('Tag löschen').click();
  await expect(page.getByText('Ganzkörper B gelöscht, Wochenziel 1')).toBeVisible();
  // The last one stays: a plan has at least one day
  await kilo.button(/^(Mo|Mi) Ganzkörper A/).click();
  await kilo.button('Tag ändern: Ganzkörper A').click();
  await expect(kilo.button('Fertig')).toBeVisible();
  await expect(kilo.button('Tag löschen')).toHaveCount(0);
  await kilo.button('Fertig').click();
  await kilo.undo.click();
  await expect.poll(names).toEqual(['Ganzkörper A', 'Ganzkörper B']);
  // The goal of the week came back with it
  expect((await table<{ weeklyGymTarget: number }>(page, 'settings'))[0].weeklyGymTarget).toBe(2);
});

test('no day or every day is no plan', async ({ kilo }) => {
  await kilo.firstPage();
  await kilo.button('Montag').click();
  await kilo.button('Donnerstag').click();
  await expect(kilo.button('Plan vorschlagen')).toBeDisabled();
  await expect(kilo.button('Eigenen Plan eintragen')).toBeDisabled();
  for (const d of ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']) await kilo.button(d).click();
  await expect(kilo.button('Plan vorschlagen')).toBeDisabled();
  await kilo.button('Sonntag').click();
  await kilo.button('Plan vorschlagen').click();
  await expect(kilo.page.getByRole('heading', { level: 2 })).toHaveCount(6);
});

test('a backup skips the first page, a wrong file changes nothing', async ({ kilo }) => {
  const { page } = kilo;
  await kilo.firstPage();
  const file = page.locator('input[type=file]');
  await file.setInputFiles({ name: 'foto.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(kilo.button('Plan vorschlagen')).toBeEnabled();

  // As an older Kilo wrote it: no word about the first page, no date in the plan
  const names = ['exercises', 'gymProfiles', 'plans', 'planDays', 'workoutSessions', 'setLogs', 'settings'];
  const backup = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await table<Record<string, unknown>>(page, n)])));
  for (const row of [...backup.settings, ...backup.planDays]) {
    delete row.setupOpen;
    delete row.since;
  }
  await file.setInputFiles({ name: 'kilo.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
  await expect(kilo.button('Training starten')).toBeVisible();
  await kilo.reload();
  await expect(kilo.button('Training starten')).toBeVisible();
});

/** Everything a backup would hold, as it lies in the storage right now */
const TABLES = ['exercises', 'gymProfiles', 'plans', 'planDays', 'workoutSessions', 'setLogs', 'settings'];
const everything = async (page: Parameters<typeof table>[0]) =>
  Object.fromEntries(await Promise.all(TABLES.map(async (n) => [n, await table<Record<string, unknown>>(page, n)])));

test("loading a backup asks first, even without a single workout: there is a plan of one's own to lose", async ({ kilo }) => {
  const { page } = kilo;
  await kilo.open({ history: false });
  const old = JSON.stringify(await everything(page));
  await kilo.button(/^Plan$/).click();
  await kilo.button(/^(Mo|Mi) Ganzkörper A/).click();
  await kilo.button('Tag ändern: Ganzkörper A').click();
  await page.getByRole('textbox', { name: 'Name' }).fill('Selbst geschrieben');
  await kilo.button('Fertig').click();
  await expect(page.getByRole('heading', { name: 'Selbst geschrieben' })).toBeVisible();
  const mine = await everything(page);

  await kilo.button(/^Heute$/).click();
  await kilo.button('Einstellungen').click();
  await kilo.button(/^Sicherung/).click();
  const load = () => page.locator('input[type=file]').setInputFiles({ name: 'kilo.json', mimeType: 'application/json', buffer: Buffer.from(old) });
  const question = page.getByRole('alert').filter({ hasText: 'Sie ersetzt alles auf diesem Handy, auch deinen Plan.' });
  await load();
  await expect(question).toBeVisible();
  expect(await everything(page)).toEqual(mine);
  await kilo.button('Abbrechen').click();
  await expect(question).toHaveCount(0);
  await kilo.reload();
  expect(await everything(page)).toEqual(mine);

  await kilo.button('Einstellungen').click();
  await kilo.button(/^Sicherung/).click();
  await load();
  await kilo.button('Alles ersetzen').click();
  await expect.poll(async () => (await table<Stored>(page, 'planDays')).filter((d) => !d.isDeleted).map((d) => d.name).sort()).toEqual(['Ganzkörper A', 'Ganzkörper B']);
});

test('a range of repetitions that runs backwards is never stored', async ({ kilo }) => {
  const { page } = kilo;
  await kilo.open({ history: false });
  await kilo.button(/^Plan$/).click();
  await kilo.button(/^(Mo|Mi) Ganzkörper A/).click();
  await page.getByRole('region', { name: 'Ganzkörper A' }).getByRole('button', { name: /^Beinpresse, / }).click();
  await kilo.sheet.getByRole('button', { name: 'Mehr' }).click();
  const [from, to] = [page.getByLabel('Wiederholungen von'), page.getByLabel('bis', { exact: true })];
  type Day = Stored & { exercises: { exerciseId: string; repMin: number; repMax: number }[] };
  const stored = async () => {
    const id = [...(await kilo.exerciseNames())].find(([, name]) => name === 'Beinpresse')![0];
    const pe = (await table<Day>(page, 'planDays')).filter((d) => !d.isDeleted).flatMap((d) => d.exercises).find((x) => x.exerciseId === id)!;
    return [pe.repMin, pe.repMax];
  };
  expect(await stored()).toEqual([8, 12]);
  await from.fill('15');
  await from.blur();
  await expect(page.getByRole('alert').filter({ hasText: 'Es gilt weiter 8 bis 12.' })).toBeVisible();
  expect(await stored()).toEqual([8, 12]);
  // On the way to 15 to 20: the second number makes it right
  await to.fill('20');
  await to.blur();
  await expect.poll(stored).toEqual([15, 20]);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('an exercise with only failed sets can be opened under „Fortschritt“ and says why nothing is drawn', async ({ kilo }) => {
  const { page } = kilo;
  await kilo.open({ history: false });
  await kilo.start();
  const [first] = await kilo.names();
  while ((await kilo.rows()).some((x) => x.exercise === first && !x.done)) {
    await kilo.endRest();
    if ((await kilo.big.getAttribute('aria-label'))!.startsWith('Satz')) {
      await kilo.button('Andere Zahl').click();
      await kilo.sheet.getByRole('button', { name: '0', exact: true }).click();
    }
    await kilo.tick();
  }
  await kilo.endRest();
  const second = (await kilo.names())[1];
  while (!(await kilo.rows()).some((x) => x.exercise === second && x.label === 'Satz 1' && x.done)) await kilo.tick();
  await kilo.finish();
  await kilo.button('Fertig').click();

  await kilo.button('Fortschritt').click();
  await expect(kilo.button(new RegExp(`^${second.replace(/[()]/g, '\\$&')}, \\d`))).toBeVisible();
  await kilo.button(`${first}, noch nichts, was zählt`).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(first);
  await expect(page.getByText('Noch kein Satz, der hier zählt.')).toBeVisible();
});

test('one workout a week can be chosen at the start, and chosen again later', async ({ kilo }) => {
  await kilo.firstPage(TUESDAY);
  await kilo.button('Montag').click();
  await kilo.button('Plan vorschlagen').click();
  await kilo.button('Plan nutzen').click();
  await kilo.button('Einstellungen').click();
  const goal = kilo.page.getByRole('group', { name: 'Trainings pro Woche' });
  const one = goal.getByRole('button', { name: '1', exact: true });
  await expect(one).toHaveAttribute('aria-pressed', 'true');
  await goal.getByRole('button', { name: '2', exact: true }).click();
  await expect(one).toHaveAttribute('aria-pressed', 'false');
  await one.click();
  await expect.poll(async () => (await table<{ weeklyGymTarget: number }>(kilo.page, 'settings'))[0].weeklyGymTarget).toBe(1);
  await kilo.fits();
});

test('without warm-up by choice, and one is there with its weight when it is wanted', async ({ kilo }) => {
  const { page } = kilo;
  await kilo.firstPage();
  await kilo.button('Eigenen Plan eintragen').click();
  const add = async (search: string, name: string) => {
    await kilo.button('Übung hinzufügen').click();
    await page.getByRole('searchbox').fill(search);
    await kilo.sheet.getByRole('button', { name: new RegExp(`^${name}`) }).first().click();
  };
  await add('beinp', 'Beinpresse');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // The plan says what comes by itself. None is a choice, and it stays
  await kilo.button(/^Beinpresse/).first().click();
  await kilo.sheet.getByRole('button', { name: 'Mehr' }).click();
  const warmups = kilo.sheet.getByRole('group', { name: 'Aufwärmsätze' });
  await expect(warmups.locator('[aria-pressed=true]')).toHaveText('2');
  await warmups.getByText('0', { exact: true }).click();
  await expect(warmups.locator('[aria-pressed=true]')).toHaveText('0');
  await kilo.button('Fertig').click();

  await kilo.button(/^Heute$/).click();
  await kilo.start();
  const sets = async (name: string) => (await kilo.rows()).filter((r) => r.exercise === name && !r.label.startsWith('Satz')).map((r) => [r.kg, r.reps]);
  expect(await sets('Beinpresse')).toEqual([]);
  await kilo.menu('Beinpresse', 'Aufwärmsatz hinzufügen');
  await expect.poll(() => sets('Beinpresse')).toEqual([[30, 4]]);
  await kilo.menu('Beinpresse', 'Aufwärmsatz hinzufügen');
  await expect.poll(() => sets('Beinpresse')).toEqual([[20, 8], [30, 4]]);

  // Put in while training: the back has done nothing yet, the rowing after it finds it warm
  await kilo.list();
  await add('latz', 'Latzug');
  await expect.poll(() => sets('Latzug')).toEqual([[15, 4]]);
  await kilo.list();
  await add('rudern sitz', 'Rudern sitzend');
  await expect.poll(() => kilo.names()).toHaveLength(3);
  expect(await sets('Rudern sitzend (Kabel)')).toEqual([]);
});

test('the days of a plan stand in the order of the week, whatever was there first', async ({ kilo }) => {
  const { page } = kilo;
  await kilo.open({ history: false });
  await kilo.button(/^Plan$/).click();
  const names = () => page.locator('main section h2').allInnerTexts();
  expect(await names()).toEqual(['Ganzkörper A', 'Ganzkörper B']);
  // A moves behind B, and the list follows
  await kilo.button(/^Mo Ganzkörper A/).click();
  await kilo.button('Tag ändern: Ganzkörper A').click();
  await kilo.sheet.getByRole('button', { name: /^(Fr|Freitag)$/ }).click();
  await kilo.button('Fertig').click();
  await expect.poll(names).toEqual(['Ganzkörper B', 'Ganzkörper A']);
  await expect(kilo.button(/^Fr Ganzkörper A/)).toBeVisible();
});
