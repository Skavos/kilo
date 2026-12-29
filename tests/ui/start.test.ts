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
  await expect(page.getByText('von 3 Trainings')).toBeVisible();
  await expect(page.getByText('offen')).toHaveCount(0);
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
  await kilo.button('Umbenennen: Training A').click();
  await page.getByLabel('Name des Trainingstags').fill('Beine');
  await kilo.button('Speichern').click();
  await add('beinp', 'Beinpresse');
  await add('latz', 'Latzug');

  await kilo.button(/^Heute$/).click();
  await expect(page.getByRole('heading', { name: 'Beine' })).toBeVisible();
  await kilo.start();
  expect(await kilo.names()).toEqual(['Beinpresse', 'Latzug']);
  for (let i = 0; i < 6; i++) await kilo.tick();
  await page.waitForTimeout(500); // right after the last set it would be a double tap
  await kilo.button('Training abschließen').click();
  await kilo.button('Fertig').click();
  // The step back that „Fertig“ takes in the browser history is over; a reload in the middle of it is aborted
  await expect.poll(() => page.evaluate(() => (history.state as { kilo?: boolean } | null)?.kilo ?? false)).toBe(false);

  // The other day still waits for its exercises: it cannot be started empty
  await kilo.later(3);
  await kilo.button('Übungen eintragen').click();
  await expect(kilo.button('Umbenennen: Training B')).toBeVisible();
  await expect(kilo.button('Umbenennen: Beine')).toHaveCount(0);
});

test('days of a plan can be added and deleted, and both can be taken back', async ({ kilo }) => {
  const { page } = kilo;
  await kilo.open({ history: false });
  await kilo.button(/^Plan$/).click();
  const names = () => page.locator('main section h3').allInnerTexts();

  await kilo.button('Trainingstag hinzufügen').click();
  await expect(page.getByText('Training A hinzugefügt, Wochenziel 3')).toBeVisible();
  expect(await names()).toEqual(['Ganzkörper A', 'Ganzkörper B', 'Training A']);
  await kilo.undo.click();
  await expect.poll(names).toEqual(['Ganzkörper A', 'Ganzkörper B']);

  await kilo.button(/^Ganzkörper B/).click();
  await kilo.button('Löschen: Ganzkörper B').click();
  await expect(page.getByText('Ganzkörper B gelöscht, Wochenziel 1')).toBeVisible();
  // The last one stays: a plan has at least one day
  await kilo.button(/^Ganzkörper A/).click();
  await expect(kilo.button('Löschen: Ganzkörper A')).toHaveCount(0);
  await kilo.undo.click();
  await expect.poll(names).toEqual(['Ganzkörper A', 'Ganzkörper B']);
  await kilo.button(/^Heute$/).click();
  await expect(page.getByText('von 2 Trainings')).toBeVisible();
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
