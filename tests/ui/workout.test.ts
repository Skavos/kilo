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

test('the phone was needed for something else: the rest goes on, and the next set is in view', async ({ kilo }) => {
  await kilo.open({ minutes: '75' });
  await kilo.start();
  const all = (await kilo.rows()).length;
  for (let i = 0; i < all - 4; i++) await kilo.tick();
  const next = (await kilo.rows()).find((r) => !r.done)!;
  const timer = kilo.page.getByRole('timer');
  const left = async () => {
    const [min, sec] = (await timer.innerText()).split(':').map(Number);
    return 60 * min + sec;
  };
  const before = await left();
  expect(before).toBeGreaterThan(45);

  // Android closed Kilo in the meantime: 40 seconds later it starts anew
  await kilo.page.clock.setSystemTime((await kilo.now()) + 40_000);
  await kilo.page.goto('about:blank'); // a mere reload would remember how far the page was scrolled
  await kilo.page.goto('./');
  await expect(timer).toBeVisible();
  expect(Math.abs((await left()) - (before - 40))).toBeLessThanOrEqual(5);
  await expect(kilo.exercise(next.exercise).getByRole('button', { name: `${next.label}: Wiederholungen mehr` })).toBeInViewport();
  await expect(kilo.exercise(next.exercise).getByRole('heading', { name: next.exercise })).toBeInViewport();

  // Long over: it neither rings nor counts any more
  await kilo.page.clock.setSystemTime((await kilo.now()) + 1_800_000);
  await kilo.reload();
  await expect(kilo.button('Pause starten')).toBeVisible();
  await expect(timer).toBeHidden();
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

test('a number Kilo doubts counts only after a clear yes, never by tapping again', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  const { row, card, field, tick } = await heavySet(kilo);
  const slip = String(row.kg * 10);
  await field.fill(slip);
  await tick.click();
  const question = card.getByRole('alert').filter({ hasText: 'Letztes Mal waren es' });
  await expect(question).toBeVisible();
  // Impatient taps are no answer, wherever and however far apart they are
  await tick.dblclick({ delay: 5 });
  for (const pause of [300, 450, 700]) {
    await kilo.page.waitForTimeout(pause);
    await tick.click();
  }
  await expect(field).toBeFocused();
  expect(await kilo.stored()).toEqual([]);
  // The yes is not where the finger has just been
  const [no, yes] = await Promise.all([tick.boundingBox(), question.getByRole('button').boundingBox()]);
  expect(yes!.y > no!.y + no!.height || yes!.x + yes!.width < no!.x).toBe(true);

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
  await question.getByRole('button', { name: `Ja, ${slip} kg` }).click();
  await expect.poll(async () => (await kilo.stored()).map((l) => l.weightKg)).toEqual([row.kg * 10]);

  // Meant once, it is meant for the whole exercise
  await card.getByLabel('Satz 2: Gewicht in kg', { exact: true }).fill(slip);
  await kilo.page.waitForTimeout(450);
  await card.getByRole('button', { name: 'Satz 2 abhaken', exact: true }).click();
  await expect.poll(async () => (await kilo.stored()).map((l) => l.weightKg)).toEqual([row.kg * 10, row.kg * 10]);
});

test('the big button leads to a doubtful number instead of confirming it', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  while ((await kilo.big.innerText()).startsWith('Aufwärmsatz')) await kilo.tick();
  const before = (await kilo.stored()).length;
  const open = (await kilo.rows()).find((r) => !r.done)!;
  const field = kilo.exercise(open.exercise).getByLabel(`${open.label}: Gewicht in kg`, { exact: true });
  await field.fill(String(open.kg * 10));
  await field.blur();
  for (let i = 0; i < 3; i++) {
    await kilo.big.click();
    await kilo.page.waitForTimeout(600);
  }
  await expect(kilo.big).toContainText('Gewicht prüfen');
  await expect(field).toBeFocused();
  expect(await kilo.stored()).toHaveLength(before);
  await kilo.button(`Ja, ${open.kg * 10} kg`).click();
  await expect.poll(async () => (await kilo.stored()).length).toBe(before + 1);
});

test('correcting a finished set: nothing half typed is ever stored', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  const { row, card, field, tick } = await heavySet(kilo);
  await tick.click();
  const stored = async () => (await kilo.stored()).map((l) => [l.weightKg, l.reps]);
  await expect.poll(stored).toEqual([[row.kg, row.reps]]);
  const reps = card.getByLabel('Satz 1: Wiederholungen', { exact: true });

  // Digit by digit, on the way to numbers nobody can mean
  const type = async (into: typeof reps, text: string) => {
    await into.fill('');
    for (const key of text) {
      await into.press(key);
      await kilo.page.waitForTimeout(60);
      expect(await stored()).toEqual([[row.kg, row.reps]]);
    }
  };
  await type(reps, '1000');
  await reps.blur();
  await expect(card.getByRole('alert')).toContainText('Noch nicht geändert.');
  await type(field, '62,5,5');
  await field.blur();
  await expect(card.getByRole('alert')).toContainText('Noch nicht geändert.');
  // Closed in the middle of it: the last number that was finished counts
  await type(reps, '1000');
  await kilo.reload();
  expect((await kilo.rows()).find((r) => r.done)).toMatchObject({ kg: row.kg, reps: row.reps });
  expect(await stored()).toEqual([[row.kg, row.reps]]);

  // A real correction counts once the field is left, or „Fertig“ is tapped on the keyboard
  await type(reps, '9');
  await reps.press('Enter');
  await expect.poll(stored).toEqual([[row.kg, 9]]);
  await reps.fill('7');
  await kilo.big.click();
  await expect.poll(async () => (await stored()).map(([, r]) => r)).toContain(7);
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
  const { page } = kilo;
  await kilo.open();
  await kilo.button('Einstellungen').click();
  await kilo.button(/^Studio /).click();
  await kilo.button('Neues Studio').click();
  await page.getByLabel('Name des Studios').fill('Zweites Studio');
  await kilo.button('Speichern').click();
  await expect(kilo.button('Hier trainiere ich')).toBeVisible();
  await kilo.button('Zurück').click();
  await kilo.start();
  const before = await kilo.rows();
  const first = before[0].exercise;
  const go = async (name: string) => {
    await kilo.button('Menü des Trainings').click();
    await page.getByRole('combobox', { name: /^Studio/ }).selectOption({ label: name });
  };
  const gymOfWorkout = async () => {
    const id = (await kilo.saved())?.gymProfileId;
    const stored = (await table<{ id: string; gymProfileId: string; completedAt?: string }>(page, 'workoutSessions')).find((x) => !x.completedAt);
    expect(stored?.gymProfileId).toBe(id);
    return (await table<{ id: string; name: string }>(page, 'gymProfiles')).find((g) => g.id === id)?.name;
  };

  // Only warmed up: that set stays, all others are for the new gym
  expect(before[0].label).toMatch(/^Aufwärm/);
  await kilo.big.click();
  await expect.poll(async () => (await kilo.stored()).length).toBe(1);
  const warm = await kilo.rows();
  await go('Zweites Studio');
  await expect(page.getByText('Dieses Training ist in Zweites Studio. Offene Gewichte neu berechnet')).toBeVisible();
  const there = await kilo.rows();
  expect(there.map((r) => [r.exercise, r.label, r.done])).toEqual(warm.map((r) => [r.exercise, r.label, r.done]));
  expect(there[0]).toEqual(warm[0]);
  there.forEach((r, i) => expect(r.kg).toBeLessThanOrEqual(warm[i].kg));
  const firstWork = (rows: typeof there) => rows.find((r) => r.exercise === first && r.label === 'Satz 1')!;
  expect(firstWork(there).kg).toBeLessThan(firstWork(warm).kg);
  // Numbers of the other machine are not „last time“
  expect(firstWork(warm).previous).toMatch(/kg/);
  expect(firstWork(there).previous).not.toMatch(/kg/);
  await expect(kilo.exercise(first).getByText(/An diesem Gerät zum ersten Mal: .* zum Ausprobieren/)).toBeVisible();
  await expect.poll(gymOfWorkout).toBe('Zweites Studio');
  await kilo.undo.click();
  await expect.poll(() => kilo.rows()).toEqual(warm);
  await expect.poll(gymOfWorkout).toBe('Mein Studio');
  await kilo.reload();
  await expect.poll(() => kilo.rows()).toEqual(warm);
  await expect.poll(gymOfWorkout).toBe('Mein Studio');

  // A working set is done: its exercise stays as it is, and the banner says that the set moves along
  while (!(await kilo.stored()).some((l) => l.setType === 'work')) await kilo.tick();
  const begun = await kilo.rows();
  await go('Zweites Studio');
  await expect(page.getByText('Dieses Training ist in Zweites Studio, auch der fertige Satz.')).toBeVisible();
  const own = (rows: typeof there) => rows.filter((r) => r.exercise === first);
  expect(own(await kilo.rows())).toEqual(own(begun));
  await kilo.undo.click();
  await expect.poll(() => kilo.rows()).toEqual(begun);

  // The steps of one machine, told right at the machine
  const machine = before.find((r) => r.exercise !== before[0].exercise && r.kg > 30)!;
  await kilo.menu(machine.exercise, 'Gewichtsstufen ändern');
  const steps = kilo.page.getByLabel('Feste Stufen in kg');
  await steps.fill('11,22,33'); // three steps or 11,22 kg? Kilo asks instead of guessing
  await kilo.button('Speichern').click();
  await expect(kilo.page.getByRole('alert').filter({ hasText: 'Mit Leerzeichen trennen' })).toBeVisible();
  await steps.fill('11 22 33 44 55 66 77 88 99 110 121 132 143');
  await kilo.button('Speichern').click();
  await expect(kilo.page.getByText(`Gewichtsstufen für ${machine.exercise} gespeichert`)).toBeVisible();
  const own11 = (await kilo.rows()).filter((r) => r.exercise === machine.exercise);
  expect(own11.filter((r) => r.kg % 11 !== 0)).toEqual([]);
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

test('two gyms: every machine keeps its own note, and a wrong gym can be put right later', async ({ kilo }) => {
  const { page } = kilo;
  await kilo.open();
  await kilo.start();
  const machine = (await kilo.rows())[0].exercise;
  const write = async (entry: string | RegExp, text: string) => {
    await kilo.menu(machine, entry);
    await kilo.exercise(machine).getByLabel('Notiz, steht ab jetzt immer hier').fill(text);
    await kilo.exercise(machine).getByRole('button', { name: 'Fertig' }).click();
  };
  const note = (text: string) => kilo.exercise(machine).getByRole('button', { name: `Notiz ändern: ${text}` });
  const go = async (name: string) => {
    await kilo.button('Menü des Trainings').click();
    await page.getByRole('combobox', { name: /^Studio/ }).selectOption({ label: name });
    await expect(page.getByText(`Dieses Training ist in ${name}`)).toBeVisible();
  };
  await write('Notiz schreiben', 'Sitz 4');
  await expect(note('Sitz 4')).toBeVisible();
  await kilo.button('Menü des Trainings').click();
  await page.getByRole('combobox', { name: /^Studio/ }).selectOption('Neues Studio');
  await page.getByLabel('Name des Studios').fill('Urlaub');
  await kilo.button('Speichern').click();
  await expect(page.getByText('Dieses Training ist in Urlaub')).toBeVisible();
  await write(/^Notiz ändern$/, 'Sitz 7');
  await expect(note('Sitz 7')).toBeVisible();
  await go('Mein Studio');
  await expect(note('Sitz 4')).toBeVisible();
  await go('Urlaub');
  await expect(note('Sitz 7')).toBeVisible();

  // Trained at home after all, noticed only later
  while (!(await kilo.stored()).some((l) => l.setType === 'work')) await kilo.tick();
  await kilo.button('Training abschließen').click();
  await kilo.button('Fertig').click();
  await kilo.button('Fortschritt').click();
  await kilo.button('Wochen').click();
  const weeks = page.getByRole('region', { name: 'Wochen' });
  await weeks.getByRole('button').first().click();
  await weeks.locator('li li button').first().click();
  const gym = page.getByRole('dialog').getByRole('combobox', { name: 'Studio' });
  await expect(gym.locator('option:checked')).toHaveText('Urlaub');
  await gym.selectOption({ label: 'Mein Studio' });
  await expect(gym.locator('option:checked')).toHaveText('Mein Studio');
  await expect
    .poll(async () => {
      const own = (await table<{ dateUtc: string; gymProfileId: string }>(page, 'workoutSessions')).sort((a, b) => b.dateUtc.localeCompare(a.dateUtc))[0];
      return own.gymProfileId;
    })
    .toBe('gym-default');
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
  await expect(kilo.page.getByText('Geschafft')).toBeVisible();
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

test('another weight has to be entered only once', async ({ kilo }) => {
  await kilo.open({ history: false });
  await kilo.start();
  const first = (await kilo.rows())[0].exercise;
  const kg = async () => (await kilo.rows()).filter((r) => r.exercise === first).map((r) => r.kg);
  const planned = await kg();
  expect(planned).toHaveLength(5); // two warm-ups, three sets

  // Known already: typed at set 1 before anything was lifted
  const field = kilo.exercise(first).getByLabel('Satz 1: Gewicht in kg', { exact: true });
  await field.fill('60');
  const offer = kilo.button('60 kg auch für Satz 2 und 3, Aufwärmen mit 30 und 50 kg');
  await offer.click();
  expect(await kg()).toEqual([30, 50, 60, 60, 60]);
  await expect(offer).toBeHidden();
  await kilo.undo.click();
  expect(await kg()).toEqual([planned[0], planned[1], 60, planned[3], planned[4]]);
  await offer.click();

  // Too light after all: offered once more, now under the set that was lifted
  await kilo.tick();
  await kilo.tick();
  await field.fill('70');
  await kilo.tick();
  await kilo.fits();
  expect(await kg()).toEqual([30, 50, 70, 60, 60]);
  await kilo.button('70 kg auch für Satz 2 und 3').click();
  expect(await kg()).toEqual([30, 50, 70, 70, 70]);
  expect((await kilo.stored()).map((l) => l.weightKg).sort()).toEqual([30, 50, 70]);
});

test('little time today: shorter once, and next time the whole day is back', async ({ kilo }) => {
  await kilo.open();
  const head = kilo.page.getByRole('region', { name: 'Geplantes Training' });
  const whole = await head.innerText();
  expect(whole).toMatch(/5 Übungen, 13 Sätze/);
  await kilo.button('Anpassen').click();
  const short = kilo.page.getByRole('group', { name: 'Wenig Zeit' });
  await short.getByRole('button', { name: 'Nur jetzt' }).click();
  await expect(head).toContainText('3 Übungen, 7 Sätze');
  await kilo.fits();

  // One or the other, and „Aus“ of one never switches the other one off
  const lighter = kilo.page.getByRole('group', { name: 'Entlastung' });
  await lighter.getByRole('button', { name: 'Aus' }).click();
  await expect(head).toContainText('3 Übungen, 7 Sätze');
  await lighter.getByRole('button', { name: 'Nur jetzt' }).click();
  await expect(short.getByRole('button', { name: 'Aus' })).toHaveAttribute('aria-pressed', 'true');
  await short.getByRole('button', { name: 'Nur jetzt' }).click();
  await expect(lighter.getByRole('button', { name: 'Aus' })).toHaveAttribute('aria-pressed', 'true');
  const promised = /etwa (\d+) Minuten/.exec(await head.innerText())![1];

  await kilo.start();
  const planned = (await kilo.rows()).filter((r) => r.label.startsWith('Satz'));
  expect(planned).toHaveLength(7);
  const { promises } = await trainAll(kilo);
  expect(promises.size).toBe(3);
  await kilo.page.waitForTimeout(800);
  await kilo.big.click();
  await kilo.button('Fertig').click();

  await kilo.restOfTheWeek();
  await kilo.later(7);
  const again = await head.innerText();
  expect(again).toMatch(/5 Übungen, 13 Sätze/);
  expect(again).not.toContain(`etwa ${promised} Minuten`); // half a day says nothing about a whole one
  await kilo.start();
  const next = (await kilo.rows()).filter((r) => r.label.startsWith('Satz'));
  expect(next).toHaveLength(13);
  for (const [name, text] of promises) {
    const only = /Nächstes Mal ([\d,]+) kg$/m.exec(text);
    if (only) for (const s of next.filter((r) => r.exercise === name)) expect(s.kg, name).toBe(number(only[1]));
  }
});

test('the offer to take over a weight never hides behind the rest', async ({ kilo }) => {
  await kilo.open({ history: false });
  await kilo.start();
  await kilo.tick();
  await kilo.tick();
  await kilo.page.waitForTimeout(600);
  const more = kilo.button('Satz 1: Gewicht mehr');
  const before = (await more.boundingBox())!;
  await kilo.page.mouse.click(before.x + 20, before.y + 20);
  const offer = kilo.page.getByRole('button', { name: /auch für Satz 2 und 3/ });
  await expect(offer).toBeVisible();
  await kilo.page.waitForTimeout(600);
  const bar = (await kilo.page.locator('[data-bottom-bar]').boundingBox())!;
  const place = (await offer.boundingBox())!;
  expect(place.y + place.height).toBeLessThanOrEqual(bar.y);
  // Nothing moves away under the finger when it appears
  expect((await more.boundingBox())!.y).toBe(before.y);
});

test('little time belongs to one workout: another day, moving and undo never pass it on', async ({ kilo }) => {
  await kilo.open();
  const { page } = kilo;
  const head = page.getByRole('region', { name: 'Geplantes Training' });
  const day = (name: string) => page.getByRole('group', { name: 'Wochenplan Montag bis Sonntag' }).getByRole('button', { name: new RegExp(`^${name}`) });
  const short = page.getByRole('group', { name: 'Wenig Zeit' });
  const size = async () => /(\d+) Übungen, (\d+) Sätze/.exec(await head.innerText())!.slice(1).map(Number);
  const shorten = async () => {
    await kilo.button('Anpassen').click();
    await short.getByRole('button', { name: 'Nur jetzt' }).click();
  };
  const a = await size();
  await day('Mi').click();
  await expect(head).toContainText('Ganzkörper B');
  const b = await size();

  // Shortened A, looked at B, back to A: both whole again, and the switch says so
  await day('Mo').click();
  await shorten();
  expect((await size())[1]).toBeLessThan(a[1]);
  await day('Mi').click();
  expect(await size()).toEqual(b);
  await day('Mo').click();
  expect(await size()).toEqual(a);
  await kilo.button('Anpassen').click();
  await expect(short.getByRole('button', { name: 'Aus' })).toHaveAttribute('aria-pressed', 'true');

  // Shortened A changes places with B, and is taken back: B lies on the chosen day again, whole
  await short.getByRole('button', { name: 'Nur jetzt' }).click();
  await page.getByRole('button', { name: /^Mi\s*GK B$/ }).click();
  await expect(head).toContainText('Ganzkörper A');
  await kilo.undo.click();
  await expect(head).toContainText('Ganzkörper B');
  expect(await size()).toEqual(b);

  // What is shown is what starts
  await page.getByRole('button', { name: 'Heute schon machen' }).or(kilo.button('Training starten')).first().click();
  await expect(kilo.button('Menü des Trainings')).toBeVisible();
  const works = (await kilo.rows()).filter((r) => r.label.startsWith('Satz'));
  expect([new Set(works.map((r) => r.exercise)).size, works.length]).toEqual(b);
});
