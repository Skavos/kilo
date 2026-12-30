import { expect, table, test, type Log } from './kilo';

/** Putting right what was entered, on the day itself and without a way through „Fortschritt“. */

interface Session {
  id: string;
  type: 'gym' | 'external_load';
  externalIntensity?: string;
  isDeleted: boolean;
}

test('a finished workout: one set or all of it can be deleted from „Heute“, and comes back', async ({ kilo }) => {
  const { page } = kilo;
  await kilo.open();
  await kilo.start();
  for (let i = 0; i < 5; i += 1) await kilo.tick(); // two of them to warm up
  await kilo.finish();
  await kilo.button('Fertig').click();

  const [session] = (await table<Session & { dateUtc: string }>(page, 'workoutSessions')).sort((a, b) => b.dateUtc.localeCompare(a.dateUtc));
  const left = async () => (await table<Log>(page, 'setLogs')).filter((l) => l.sessionId === session.id && !l.isDeleted).length;
  const isThere = async () => (await table<Session>(page, 'workoutSessions')).some((s) => s.id === session.id && !s.isDeleted);
  const count = page.locator('.p-count');
  await expect(count).toHaveText('3');

  await kilo.button('Übungen').click();
  const rows = kilo.sheet.getByRole('button', { name: /^(Aufwärmen|Satz \d)/ });
  const texts = () => rows.allInnerTexts();
  await expect(rows).toHaveCount(5);
  const before = await texts();
  await rows.nth(3).click(); // Satz 2
  await kilo.sheet.getByRole('button', { name: 'Löschen', exact: true }).click();
  // Satz 3 moves up, it was not left out
  await expect(rows).toHaveCount(4);
  await expect(rows.last()).toContainText('Satz 2');
  expect(await left()).toBe(4);
  await kilo.button('Rückgängig').click();
  await expect(rows).toHaveCount(5);
  expect(await texts()).toEqual(before);
  expect(await left()).toBe(5);

  // Down to the last one: without any set there is no workout either, and the message says so
  for (let n = 5; n > 0; n -= 1) {
    await rows.first().click();
    await kilo.sheet.getByRole('button', { name: 'Löschen', exact: true }).click();
    if (n > 1) await expect(rows).toHaveCount(n - 1);
  }
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Letzter Satz gelöscht, das Training damit auch')).toBeVisible();
  expect(await isThere()).toBe(false);
  await expect(kilo.button('Training starten')).toBeVisible();
  await kilo.button('Rückgängig').click();
  await expect(count).toHaveText('1');
  expect([await isThere(), await left()]).toEqual([true, 1]);

  await kilo.button('Übungen').click();
  await kilo.sheet.getByRole('button', { name: 'Training löschen' }).click();
  await expect(kilo.button('Training starten')).toBeVisible();
  expect([await isThere(), await left()]).toEqual([false, 0]);
  await kilo.button('Rückgängig').click();
  await expect(count).toHaveText('1');
  expect([await isThere(), await left()]).toEqual([true, 1]);

  // Days later: the day is open again and can be entered anew
  await kilo.later(1);
  await kilo.button(/^Mo/).first().click();
  await kilo.button('Übungen').click();
  await kilo.sheet.getByRole('button', { name: 'Training löschen' }).click();
  await expect(kilo.button('Für Montag nachtragen')).toBeVisible();
});

test('the other sport: tapping the answer again takes the entry away', async ({ kilo }) => {
  const { page } = kilo;
  await kilo.open();
  await kilo.button('Einstellungen').click();
  await kilo.button(/^Zweite Sportart/).click();
  await page.getByRole('switch').first().click();
  await kilo.button('Zurück').click();
  await kilo.later(1); // Tuesday, a day without a workout

  const entries = async () => (await table<Session>(page, 'workoutSessions')).filter((s) => s.type === 'external_load' && !s.isDeleted).map((s) => s.externalIntensity);
  await kilo.button(/ heute eintragen$/).click();
  await kilo.button('Technik').click();
  await expect(kilo.button('Technik')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(entries).toEqual(['light_tech']);
  await kilo.button('Sparring').click();
  await expect.poll(entries).toEqual(['hard_sparring']);
  await kilo.button('Sparring').click();
  await expect(kilo.button(/ heute eintragen$/)).toBeVisible();
  await expect.poll(entries).toEqual([]);
});
