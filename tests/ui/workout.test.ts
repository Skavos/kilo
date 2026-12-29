import { expect, table, test, type Kilo } from './kilo';

/** What is shown is what is saved, and what Kilo says about next time is what stands there next time. */

const number = (text: string) => parseFloat(text.replace(',', '.'));

/** Ticks every set with the big button. Returns what each exercise promised for next time. */
async function trainAll(kilo: Kilo) {
  const names = await kilo.exerciseNames();
  const lifted: { exercise: string; kg: number; reps: number }[] = [];
  for (let i = 0; i < 80; i++) {
    const text = (await kilo.big.innerText()).trim();
    if (text === 'Training abschließen') break;
    const open = (await kilo.rows()).find((r) => !r.done)!;
    expect(open).toBeDefined();
    await kilo.tick();
    await expect(kilo.big).not.toHaveText(text, { timeout: 500 }).catch(() => undefined);
    // Shown on the button, shown in the row, stored: three times the same
    const [, kg, reps] = /(?:([\d,]+) kg × )?(\d+)(?: Wdh\.)?$/.exec(text)!;
    expect([number(kg ?? '0'), Number(reps)]).toEqual([open.kg, open.reps]);
    await expect.poll(async () => (await kilo.stored()).length).toBe(i + 1);
    const log = (await kilo.stored()).filter(
      (l) => names.get(l.exerciseId) === open.exercise && l.weightKg === open.kg && l.reps === open.reps
    );
    expect(log.length).toBeGreaterThan(0);
    if (open.label.startsWith('Satz')) lifted.push(open);
  }
  const promises = new Map<string, string>();
  for (const name of await kilo.names()) {
    promises.set(name, await kilo.page.getByRole('region', { name: `${name}, erledigt` }).innerText());
  }
  return { lifted, promises };
}

test('a workout from start to end, and the same day a week later', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  const planned = await kilo.rows();
  expect(planned.some((r) => /\+[\d,]+ kg/.test(r.previous))).toBe(true);
  const { lifted, promises } = await trainAll(kilo);
  expect(lifted).toHaveLength(planned.filter((r) => r.label.startsWith('Satz')).length);

  await kilo.page.waitForTimeout(800); // a double tap on the last set must not finish the workout
  await kilo.big.click();
  await expect(kilo.page.getByText('Geschafft')).toBeVisible();
  await kilo.button('Fertig').click();
  await expect(kilo.page.getByRole('region', { name: 'Erledigtes Training' })).toBeVisible();

  await kilo.restOfTheWeek();
  await kilo.later(7);
  await kilo.start();
  const next = (await kilo.rows()).filter((r) => r.label.startsWith('Satz'));
  expect(next.map((r) => r.exercise)).toEqual(lifted.map((r) => r.exercise));
  next.forEach((r, i) => {
    // „Vorher“ is what was lifted
    expect(r.previous).toContain(lifted[i].kg > 0 ? `${String(lifted[i].kg).replace('.', ',')} × ${lifted[i].reps}` : `${lifted[i].reps}`);
  });
  for (const [name, text] of promises) {
    const promise = /Nächstes Mal (.+)$/m.exec(text)![1];
    const sets = next.filter((r) => r.exercise === name);
    const before = lifted.filter((r) => r.exercise === name);
    const only = /^([\d,]+) kg$/.exec(promise);
    if (only) for (const s of sets) expect(s.kg, name).toBe(number(only[1]));
    else if (promise === 'mehr Wiederholungen') expect(sets.some((s, i) => s.reps > before[i].reps), name).toBe(true);
    else if (promise === 'genauso') expect(sets.map((s) => [s.kg, s.reps])).toEqual(before.map((s) => [s.kg, s.reps]));
    else expect(promise).toMatch(/^Satz|mehr Gewicht|etwas leichter/);
  }
});

test('closed in the middle: everything is still there', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  for (let i = 0; i < 4; i++) await kilo.tick();
  await expect.poll(async () => (await kilo.stored()).length).toBe(4);
  const [rows, names] = [await kilo.rows(), await kilo.names()];
  await kilo.reload();
  await expect(kilo.button('Menü des Trainings')).toBeVisible();
  expect(await kilo.rows()).toEqual(rows);
  expect(await kilo.names()).toEqual(names);
  expect(await kilo.stored()).toHaveLength(4);
});

test('swapped, taken back, in another order, taken back', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  const before = { names: await kilo.names(), rows: await kilo.rows() };
  const [first, second, third] = before.names;

  await kilo.menu(second, 'Übung tauschen');
  const other = kilo.exercise(second).locator('li button').first();
  const name = (await other.locator('span').first().innerText()).trim();
  await other.click();
  await expect(kilo.exercise(name)).toBeVisible();
  await expect(kilo.exercise(second)).toHaveCount(0);
  await kilo.undo.click();
  await expect(kilo.exercise(second)).toBeVisible();
  expect(await kilo.names()).toEqual(before.names);
  expect(await kilo.rows()).toEqual(before.rows);

  await kilo.menu(third, /Jetzt machen/);
  // Right before the one that was swapped a moment ago, and with the focus on it
  await expect.poll(async () => (await kilo.names()).indexOf(third)).toBe(1);
  await expect(kilo.exercise(third).getByRole('button', { name: /Wiederholungen mehr/ })).toBeInViewport();
  await kilo.undo.click();
  await expect.poll(() => kilo.names()).toEqual(before.names);
  await expect(kilo.exercise(second).getByRole('button', { name: /Wiederholungen mehr/ })).toBeVisible();

  // One further up can be done now just as well
  await kilo.menu(first, 'Jetzt machen');
  await expect(kilo.exercise(first).getByRole('button', { name: /Wiederholungen mehr/ })).toBeInViewport();
  await kilo.menu(first, 'Später machen');
  await expect.poll(async () => (await kilo.names()).indexOf(first)).toBeGreaterThan(0);
  expect((await kilo.names()).sort()).toEqual([...before.names].sort());
});

/** The first working set with some weight, and how to reach it */
async function heavySet(kilo: Kilo) {
  const row = (await kilo.rows()).find((r) => r.label === 'Satz 1' && r.kg > 20)!;
  const card = kilo.exercise(row.exercise);
  return {
    row,
    card,
    field: card.getByLabel('Satz 1: Gewicht in kg', { exact: true }),
    reps: card.getByLabel('Satz 1: Wiederholungen', { exact: true }),
    tick: card.getByRole('button', { name: 'Satz 1 abhaken', exact: true }),
  };
}

test('a zero too many is asked about once, and never stored by mistake', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  const { row, card, field, tick } = await heavySet(kilo);
  const slip = String(row.kg * 10);
  await field.fill(slip);
  await tick.click();
  const question = card.getByRole('alert').filter({ hasText: 'Letztes Mal waren es' });
  await expect(question).toBeVisible();
  await tick.dblclick({ delay: 5 }).catch(() => undefined); // impatient taps are no answer
  await kilo.page.waitForTimeout(100);
  // Corrected: nobody asks any more, the right number is stored
  await field.fill(String(row.kg));
  await expect(question).toHaveCount(0);
  await kilo.page.waitForTimeout(450);
  await tick.click();
  await expect.poll(async () => (await kilo.stored()).map((l) => l.weightKg)).toEqual([row.kg]);

  // Changed afterwards: the stored number stays until somebody says yes. It is asked as well when
  // the keyboard is put away without leaving the field
  await field.fill(slip);
  await expect(question).toContainText('Noch nicht geändert.');
  await field.fill('6,5,5');
  await expect(card.getByRole('alert').filter({ hasText: 'klare Zahl' })).toBeVisible();
  await field.fill(slip);
  await field.blur();
  await expect(question).toBeVisible();
  expect((await kilo.rows()).find((r) => r.done)!.kg).toBe(row.kg);
  expect((await kilo.stored()).map((l) => l.weightKg)).toEqual([row.kg]);
  await question.getByRole('button', { name: 'Stimmt so' }).click();
  await expect.poll(async () => (await kilo.stored()).map((l) => l.weightKg)).toEqual([row.kg * 10]);

  // Meant once, it is meant for the whole exercise
  await card.getByLabel('Satz 2: Gewicht in kg', { exact: true }).fill(slip);
  await kilo.page.waitForTimeout(450);
  await card.getByRole('button', { name: 'Satz 2 abhaken', exact: true }).click();
  await expect.poll(async () => (await kilo.stored()).map((l) => l.weightKg)).toEqual([row.kg * 10, row.kg * 10]);
});

test('the big button says what is stored, also with empty and unclear fields', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  const [first] = await kilo.rows();
  const card = kilo.exercise(first.exercise);
  const kg = card.getByLabel(`${first.label}: Gewicht in kg`, { exact: true });
  const reps = card.getByLabel(`${first.label}: Wiederholungen`, { exact: true });
  await kg.fill('62,5,5');
  await expect(kilo.big).toContainText('Gewicht fehlt');
  await kilo.big.click();
  await expect(kg).toBeFocused();
  expect(await kilo.stored()).toHaveLength(0);

  await kg.fill('');
  await reps.fill('');
  const suggested = `${String(first.kg).replace('.', ',')} kg × ${first.reps}`;
  await expect(kilo.big).toContainText(suggested);
  await kilo.page.waitForTimeout(450);
  // Two quick taps: one set, not two
  await kilo.big.click();
  await kilo.big.click();
  await expect.poll(async () => (await kilo.stored()).map((l) => [l.weightKg, l.reps])).toEqual([[first.kg, first.reps]]);
  await kilo.page.waitForTimeout(450);
  expect(await kilo.stored()).toHaveLength(1);
  const rows = await kilo.rows();
  await kilo.reload();
  expect(await kilo.rows()).toEqual(rows);
});

test('the phone refuses to store: it says so, keeps everything and stores it later', async ({ kilo }) => {
  const { page } = kilo;
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args: Parameters<typeof put>) {
      if ((window as { full?: boolean }).full && ['setLogs', 'workoutSessions'].includes(this.name)) {
        throw new DOMException('no space left', 'QuotaExceededError');
      }
      return put.apply(this, args);
    };
  });
  const full = (is: boolean) => page.evaluate((v) => void ((window as { full?: boolean }).full = v), is);
  await kilo.open();
  await kilo.start();
  await kilo.tick();
  await expect.poll(async () => (await kilo.stored()).length).toBe(1);

  await full(true);
  const said = page.getByRole('status').filter({ hasText: 'Noch nicht gespeichert' });
  await kilo.tick();
  await expect(said).toBeVisible();
  await kilo.button('Nochmal versuchen').click();
  await expect(said).toBeVisible();
  // Not finished either as long as it is not stored
  await kilo.button(/^Training abschließen/).click();
  await expect(kilo.button('Menü des Trainings')).toBeVisible();
  expect((await kilo.rows()).filter((r) => r.done)).toHaveLength(2);
  expect(await kilo.stored()).toHaveLength(1);

  await full(false);
  await kilo.button('Nochmal versuchen').click();
  await expect(said).toHaveCount(0);
  expect(await kilo.stored()).toHaveLength(2);

  // Closed while it could not be stored: opened again, the set is there and is stored now
  await full(true);
  await kilo.tick();
  await expect(said).toBeVisible();
  const rows = await kilo.rows();
  await kilo.reload();
  expect(await kilo.rows()).toEqual(rows);
  await expect.poll(async () => (await kilo.stored()).length).toBe(3);
  await kilo.button(/^Training abschließen/).click();
  await expect(page.getByText('Geschafft')).toBeVisible();
  expect(await kilo.stored()).toHaveLength(3);
});

test('a slip of the finger is noticed and quickly taken back', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  const { row, field, tick } = await heavySet(kilo);
  await field.fill(String(row.kg * 2 + 10));
  await tick.click();
  await expect(kilo.page.getByRole('status').filter({ hasText: 'gespeichert, letztes Mal' })).toBeVisible();
  await expect.poll(async () => (await kilo.stored()).map((l) => l.weightKg)).toEqual([row.kg * 2 + 10]);
  await kilo.undo.click();
  await expect(tick).toBeVisible();
  await expect.poll(async () => (await kilo.stored()).length).toBe(0);
  // Corrected and ticked again: counts once, with the right number, and nobody asks
  await field.fill(String(row.kg));
  await tick.click();
  await expect.poll(async () => (await kilo.stored()).map((l) => l.weightKg)).toEqual([row.kg]);
  await expect(kilo.undo).toHaveCount(0);
});

test('another gym in the middle of a workout, with its own machine', async ({ kilo }) => {
  await kilo.open();
  await kilo.button('Einstellungen').click();
  await kilo.button(/^Studio /).click();
  await kilo.button('Neues Studio').click();
  await kilo.page.getByLabel('Name des Studios').fill('Zweites Studio');
  await kilo.button('Speichern').click();
  await expect(kilo.button('Hier trainiere ich')).toBeVisible();
  await kilo.button('Zurück').click();
  await kilo.start();
  const before = await kilo.rows();
  await kilo.big.click();
  await expect.poll(async () => (await kilo.stored()).length).toBe(1);
  const begun = await kilo.rows();

  await kilo.button('Menü des Trainings').click();
  await kilo.page.getByRole('combobox', { name: /^Studio/ }).selectOption({ label: 'Zweites Studio' });
  await expect(kilo.page.getByText('Dieses Training ist in Zweites Studio')).toBeVisible();
  const there = await kilo.rows();
  // The exercise that was begun stays as it is, machines start lighter, nothing appears or is lost
  expect(there.filter((r) => r.exercise === before[0].exercise)).toEqual(begun.filter((r) => r.exercise === before[0].exercise));
  expect(there.map((r) => [r.exercise, r.label])).toEqual(before.map((r) => [r.exercise, r.label]));
  there.forEach((r, i) => expect(r.kg).toBeLessThanOrEqual(before[i].kg));
  expect(there.some((r, i) => r.kg < before[i].kg)).toBe(true);
  await kilo.undo.click();
  await expect.poll(() => kilo.rows()).toEqual(begun);

  // The steps of one machine, told right at the machine
  const machine = before.find((r) => r.exercise !== before[0].exercise && r.kg > 30)!;
  await kilo.menu(machine.exercise, 'Gewichtsstufen ändern');
  await kilo.page.getByLabel('Feste Stufen in kg').fill('11; 22; 33; 44; 55; 66; 77; 88; 99; 110; 121; 132; 143');
  await kilo.button('Speichern').click();
  await expect(kilo.page.getByText(`Gewichtsstufen für ${machine.exercise} gespeichert`)).toBeVisible();
  const steps = (await kilo.rows()).filter((r) => r.exercise === machine.exercise);
  expect(steps.filter((r) => r.kg % 11 !== 0)).toEqual([]);
});

test('standing in a gym Kilo does not know yet', async ({ kilo }) => {
  const { page } = kilo;
  await kilo.open();
  await kilo.start();
  const before = await kilo.rows();
  const create = async (name: string) => {
    await kilo.button('Menü des Trainings').click();
    await page.getByRole('combobox', { name: /^Studio/ }).selectOption('Neues Studio');
    await page.getByLabel('Name des Studios').fill(name);
    await kilo.button('Speichern').click();
    await expect(page.getByText(`Dieses Training ist in ${name}`)).toBeVisible();
  };
  await create('Urlaub');
  const there = await kilo.rows();
  expect(there.map((r) => [r.exercise, r.label])).toEqual(before.map((r) => [r.exercise, r.label]));
  there.forEach((r, i) => expect(r.kg).toBeLessThanOrEqual(before[i].kg));
  // Taken back: the old numbers, and no gym is left behind
  await kilo.undo.click();
  await expect.poll(() => kilo.rows()).toEqual(before);
  const gyms = async () => (await table<{ name: string; isDeleted: boolean }>(page, 'gymProfiles')).filter((g) => !g.isDeleted);
  await expect.poll(async () => (await gyms()).length).toBe(1);

  await create('Urlaub');
  const holiday = (await table<{ id: string; name: string; isDeleted: boolean }>(page, 'gymProfiles')).find(
    (g) => g.name === 'Urlaub' && !g.isDeleted
  )!;
  await expect.poll(async () => (await kilo.saved())?.gymProfileId).toBe(holiday.id);
  await kilo.reload();
  await kilo.button('Menü des Trainings').click();
  await expect(page.getByRole('combobox', { name: /^Studio/ }).locator('option:checked')).toHaveText('Urlaub');
});

test('six weeks away: lighter, and it says why', async ({ kilo }) => {
  await kilo.open();
  await kilo.later(42);
  await expect(kilo.page.getByText(/Letztes Training vor/)).toBeVisible();
  await kilo.start();
  const sets = await table<{ sessionId: string; weightKg: number }>(kilo.page, 'setLogs');
  const names = await kilo.exerciseNames();
  const heaviest = new Map<string, number>();
  for (const l of sets as (typeof sets[number] & { exerciseId: string })[]) {
    const n = names.get(l.exerciseId)!;
    heaviest.set(n, Math.max(heaviest.get(n) ?? 0, l.weightKg));
  }
  const rows = await kilo.rows();
  for (const r of rows) expect(r.kg).toBeLessThanOrEqual(heaviest.get(r.exercise)!);
  expect(rows.some((r) => r.label === 'Satz 1' && r.kg < heaviest.get(r.exercise)!)).toBe(true);
  await expect(kilo.page.locator('main').getByText(/Pause/).first()).toBeVisible();
});

for (const height of [640, 780]) {
  test(`the next exercise comes up, the finished one is never cut in half (${height})`, async ({ kilo }) => {
    const { page } = kilo;
    await page.setViewportSize({ width: 360, height });
    await kilo.open();
    await kilo.start();
    const [first, second] = await kilo.names();
    const sets = (await kilo.rows()).filter((r) => r.exercise === first).length;
    for (let i = 0; i < sets; i++) {
      await kilo.big.click();
      await expect.poll(async () => (await kilo.stored()).length).toBe(i + 1);
      await page.waitForTimeout(750); // a double tap is ignored for so long
    }
    const at = async (text: string) => (await page.locator('main').getByText(text).first().boundingBox())!;
    const header = (await page.locator('header').boundingBox())!;
    const edge = header.y + header.height;
    const line = await at('Nächstes Mal');
    // Room for it: it says what comes next time. No room: gone completely
    if (height > 700) expect(line.y).toBeGreaterThanOrEqual(edge);
    else expect(line.y + line.height).toBeLessThanOrEqual(edge + 1);
    expect((await at(second)).y).toBeGreaterThanOrEqual(edge);
  });
}

test('added later for a day that was missed', async ({ kilo }) => {
  await kilo.open();
  await kilo.later(1); // Tuesday, Monday is still open
  await kilo.button(/^Mo/).click();
  await kilo.button('Für Montag nachtragen').click();
  await expect(kilo.page.getByText(/nachgetragen für/)).toBeVisible();
  await kilo.big.click();
  await expect.poll(async () => (await kilo.stored()).length).toBe(1);
  await kilo.button('Training abschließen').click();
  const sessions = await table<{ dateUtc: string; completedAt?: string }>(kilo.page, 'workoutSessions');
  const last = sessions.sort((a, b) => b.dateUtc.localeCompare(a.dateUtc))[0];
  expect(last.dateUtc.slice(0, 10)).toBe('2026-03-02');
  expect(last.completedAt).toBeTruthy();
});

test('a weight that did not move once does not come back the next time', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  const { row, card, reps, tick } = await heavySet(kilo);
  expect(row.previous).toMatch(/\+/); // heavier than last time: too heavy
  const last = number(row.previous);
  expect(last).toBeLessThan(row.kg);
  await reps.fill('0');
  await tick.click();
  await expect.poll(async () => (await kilo.stored()).map((l) => [l.weightKg, l.reps])).toEqual([[row.kg, 0]]);
  await expect(card.getByText(/Nächstes Mal/)).toHaveCount(0);
  await kilo.button('Training abschließen').click();
  await expect(kilo.page.getByText('Geschafft')).toBeVisible();
  await kilo.button('Fertig').click();

  await kilo.restOfTheWeek();
  await kilo.later(7);
  await kilo.start();
  const again = (await kilo.rows()).filter((r) => r.exercise === row.exercise && r.label.startsWith('Satz'));
  expect(again.map((r) => r.kg)).toEqual(again.map(() => last));
  await expect(card.getByText(`weil ${String(row.kg).replace('.', ',')} kg zuletzt nicht geklappt haben`)).toBeVisible();
});
