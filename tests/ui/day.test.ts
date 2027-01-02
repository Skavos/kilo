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
  const done = page.getByRole('list', { name: 'Geschafft' }).getByRole('button');
  await expect(done).toHaveCount(1);
  await expect(done).toHaveAccessibleName(/, 3 Sätze, bester Satz [\d,]+ kg × \d+, Rekord$/);

  await kilo.button('Ändern').click();
  const rows = kilo.sheet.getByRole('button', { name: /^(Aufwärmen|Satz \d)/ });
  const texts = () => rows.evaluateAll((list) => list.map((b) => b.getAttribute('aria-label')));
  await expect(rows).toHaveCount(5);
  const before = await texts();
  await rows.nth(3).click(); // Satz 2
  await kilo.rare('Löschen');
  // Satz 3 moves up, it was not left out
  await expect(rows).toHaveCount(4);
  await expect(rows.last()).toHaveAccessibleName(/^Satz 2, /);
  expect(await left()).toBe(4);
  await kilo.button('Rückgängig').click();
  await expect(rows).toHaveCount(5);
  expect(await texts()).toEqual(before);
  expect(await left()).toBe(5);

  // Down to the last one: without any set there is no workout either, and the message says so
  for (let n = 5; n > 0; n -= 1) {
    await rows.first().click();
    await kilo.rare('Löschen');
    if (n > 1) await expect(rows).toHaveCount(n - 1);
  }
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Letzter Satz gelöscht, das Training damit auch')).toBeVisible();
  expect(await isThere()).toBe(false);
  await expect(kilo.button('Training starten')).toBeVisible();
  await kilo.button('Rückgängig').click();
  await expect(done).toHaveAccessibleName(/, 1 Satz, /);
  expect([await isThere(), await left()]).toEqual([true, 1]);

  await kilo.button('Ändern').click();
  await kilo.sheet.getByRole('button', { name: 'Training löschen' }).click();
  await expect(kilo.button('Training starten')).toBeVisible();
  expect([await isThere(), await left()]).toEqual([false, 0]);
  await kilo.button('Rückgängig').click();
  await expect(done).toHaveAccessibleName(/, 1 Satz, /);
  expect([await isThere(), await left()]).toEqual([true, 1]);

  // Days later: the day is open again and can be entered anew
  await kilo.later(1);
  await kilo.button(/^Mo/).first().click();
  await kilo.button('Ändern').click();
  await kilo.sheet.getByRole('button', { name: 'Training löschen' }).click();
  await expect(kilo.button('Für Montag nachtragen')).toBeVisible();
});

test('what stands on „Heute“ is what the workout asks for, and afterwards what was done', async ({ kilo }) => {
  const { page } = kilo;
  await kilo.open();
  const planned = page.getByRole('list', { name: 'Übungen' }).getByRole('button');
  const labels = (rows: typeof planned) => rows.evaluateAll((list) => list.map((b) => b.getAttribute('aria-label')!.replace(/\u00a0/g, ' ')));
  const said = await labels(planned);
  expect(said).toHaveLength(5);
  expect(said[0]).toMatch(/^Beinpresse, 3 Sätze, 130 kg, mehr als letztes Mal$/);

  // A tap shows its sets, warm-ups too, and another one puts them away
  await planned.first().click();
  await expect(page.getByRole('list', { name: 'Übungen' }).getByText('Satz 3')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Übungen' }).getByText('Aufwärmen 1')).toBeVisible();
  await planned.first().click();
  await expect(page.getByText('Satz 3')).toHaveCount(0);

  await kilo.start();
  const works = (await kilo.rows()).filter((r) => r.label.startsWith('Satz'));
  for (const label of said) {
    const [, name, sets, kg] = /^(.+), (\d+) S[aä]tze?, ([\d,]+) kg/.exec(label)!;
    const asked = works.filter((r) => r.exercise === name);
    expect([asked.length, ...new Set(asked.map((r) => r.kg))], name).toEqual([Number(sets), Number(kg.replace(',', '.'))]);
  }

  // A finished day: the same exercises in the order in which they can be put right
  await kilo.close();
  for (let i = 0; i < 9; i += 1) await kilo.tick();
  await kilo.finish();
  await kilo.button('Fertig').click();
  const done = await labels(page.getByRole('list', { name: 'Geschafft' }).getByRole('button'));
  expect(done.length).toBeGreaterThan(1);
  expect(done[0]).toBe('Beinpresse, 3 Sätze, bester Satz 130 kg × 8, Rekord');
  await page.getByRole('list', { name: 'Geschafft' }).getByRole('button').first().click();
  const listed = (await kilo.sheet.getByRole('heading', { level: 3 }).allInnerTexts()).map((t) => t.replace(/\u00ad/g, ''));
  listed.forEach((name, i) => expect(done[i].replace(/[()]/g, '').startsWith(`${name}, `)).toBe(true));
  expect(listed).toHaveLength(done.length);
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

test('a day of the other sport shows the sport, not the workout of another day', async ({ kilo }) => {
  const { page } = kilo;
  await kilo.open();
  await page.evaluate(async () => {
    const open = indexedDB.open('kilo-strength-db');
    const db = await new Promise<IDBDatabase>((r) => (open.onsuccess = () => r(open.result)));
    const store = db.transaction('settings', 'readwrite').objectStore('settings');
    await new Promise<void>((r) => {
      const all = store.getAll();
      all.onsuccess = () => {
        const put = store.put({ ...all.result[0], enableExternalLoad: true, externalLoadLabel: 'BJJ', plannedExternalSchedule: [{ dayOfWeek: 4, timeLabel: '17:00–19:00' }] });
        put.onsuccess = () => r();
      };
    });
    db.close();
  });
  await kilo.reload();
  const sport = page.getByRole('group', { name: 'Wochenplan Montag bis Sonntag' }).getByRole('button', { name: /^Do, BJJ/ });
  const exercises = page.locator('main').getByRole('list');

  // Seen from Monday, on which a workout is due
  await kilo.button(/^Do/).first().click();
  await expect(page.getByRole('heading', { name: 'BJJ' })).toBeVisible();
  await expect(sport).toHaveAccessibleName('Do, BJJ, geplant');
  await expect(page.getByText('17:00 bis 19:00')).toBeVisible();
  await expect(exercises).toHaveCount(0);
  await expect(kilo.button(/^(Training starten|Heute schon machen)$/)).toHaveCount(0);
  await kilo.button(/^Fr/).first().click(); // a day of rest
  await expect(page.getByRole('heading', { name: 'Ruhetag' })).toBeVisible();
  await expect(exercises).toHaveCount(0);
  await kilo.button(/^Mo/).first().click();
  await expect(kilo.button('Training starten')).toBeVisible();

  // On the day itself the workout that is still open stays within reach, and the sport is filled once it counts
  await kilo.later(3);
  await expect(page.getByRole('heading', { name: 'BJJ' })).toBeVisible();
  await expect(exercises).toHaveCount(0);
  await expect(kilo.button(/^(Heute nachholen|Heute schon machen)$/)).toBeVisible();
  await kilo.button('Technik').click();
  await expect(sport).toHaveAccessibleName('Do, BJJ, erledigt');
});

test('the week is a calendar: every day has its date, and what was trained a tick', async ({ kilo }) => {
  const { page } = kilo;
  await kilo.open();
  const marks = page.getByRole('group', { name: 'Wochenplan Montag bis Sonntag' }).locator('.day-mark');
  const read = () => marks.evaluateAll((l) => l.map((m) => [m.getAttribute('data-day'), m.textContent]));
  const before = await read();
  expect(before).toHaveLength(7);
  const first = Number(before[0][1]);
  const last = await page.evaluate(() => new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate());
  before.forEach(([, date], i) => expect(Number(date)).toBe(((first + i - 1) % last) + 1));
  expect(before.map(([state]) => state)).toEqual(['planned', 'free', 'planned', 'free', 'free', 'free', 'free']);
  await kilo.start();
  for (let i = 0; i < 3; i += 1) await kilo.tick();
  await kilo.finish();
  await kilo.button('Fertig').click();
  await expect(marks.first()).toHaveAttribute('data-day', 'done');
  await expect(marks.first()).toHaveText('');
});
