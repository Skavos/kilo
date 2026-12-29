import { de, expect, table, test, value, type Kilo, type Log, type Row } from './kilo';

/** What is shown is what is saved, and what Kilo says about next time is what stands there next time. */

const number = (text: string) => parseFloat(text.replace(',', '.'));
const isWork = (r: { label: string }) => r.label.startsWith('Satz');
const kilos = async (kilo: Kilo) => (await kilo.stored()).map((l) => l.weightKg);

/** Heaviest weight ever moved in each exercise, and how often it was trained: counted here from the stored sets */
async function past(kilo: Kilo) {
  const names = await kilo.exerciseNames();
  const all = (await table<Log>(kilo.page, 'setLogs')).filter((l) => l.setType === 'work' && l.reps > 0 && !l.isDeleted);
  return new Map(
    [...new Set(all.map((l) => l.exerciseId))].map((id) => {
      const own = all.filter((l) => l.exerciseId === id);
      return [names.get(id)!, { kg: Math.max(...own.map((l) => l.weightKg)), workouts: new Set(own.map((l) => l.sessionId)).size }];
    })
  );
}

/** Enters every set with the big button. Returns what each exercise promised for next time. */
async function trainAll(kilo: Kilo) {
  const { page } = kilo;
  const names = await kilo.exerciseNames();
  const before = await past(kilo);
  const records = new Set<string>();
  const lifted: Row[] = [];
  for (let i = 0; i < 80; i++) {
    await kilo.endRest();
    if ((await kilo.big.innerText()) === 'Training abschließen') break;
    const open = (await kilo.rows()).find((r) => !r.done)!;
    // Said in large letters, on the button and in the stored workout: three times the same set
    await expect(kilo.big).toHaveText(`${open.label} eintragen`);
    await expect(page.getByRole('region', { name: open.exercise, exact: true })).toBeVisible();
    const words = `${open.kg > 0 ? `${de(open.kg)} kg, ` : ''}${open.reps} Wiederholungen. Ändern`;
    await expect(kilo.button(words)).toBeVisible();
    await kilo.tick();
    await expect.poll(async () => (await kilo.stored()).length).toBe(i + 1);
    const log = (await kilo.stored()).filter(
      (l) => names.get(l.exerciseId) === open.exercise && l.weightKg === open.kg && l.reps === open.reps && l.setType === (isWork(open) ? 'work' : 'warmup')
    );
    expect(log.length).toBeGreaterThan(0);
    if (!isWork(open)) continue;
    lifted.push(open);
    // What was better about it, counted again here. Gold only for the heaviest weight ever, once for each exercise
    if (!(await kilo.rest.isVisible())) continue;
    const line = (await page.getByRole('region', { name: 'Zuletzt eingetragen' }).getByRole('button', { name: /Ändern$/ }).getAttribute('aria-label'))!.replaceAll('\u00a0', ' ');
    const kg = open.kg - (open.before?.kg ?? open.kg);
    const reps = open.reps - (open.before?.reps ?? open.reps);
    const gain = kg > 0 ? `+${de(kg)} kg` : kg === 0 && reps > 0 ? `+${reps} Wdh.` : '';
    const was = before.get(open.exercise);
    const isRecord = was !== undefined && was.workouts >= 3 && open.kg > was.kg && !records.has(open.exercise);
    if (isRecord) records.add(open.exercise);
    expect(line).toContain(`eingetragen${isRecord ? `, Rekord ${gain}` : gain && `, ${gain}`}. Ändern`);
  }
  const promises = new Map<string, string>();
  for (const name of await kilo.names()) promises.set(name, await (await kilo.list(name)).innerText());
  await kilo.close();
  return { lifted, promises, records };
}

test('a workout from start to end, and the same day a week later', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  const planned = await kilo.rows();
  expect(planned.some((r) => isWork(r) && r.kg > r.before!.kg)).toBe(true);
  const { lifted, promises, records } = await trainAll(kilo);
  expect(lifted).toHaveLength(planned.filter(isWork).length);
  expect(records.size).toBeGreaterThan(0);

  await expect(kilo.page.getByRole('heading', { name: 'Alles eingetragen' })).toBeVisible();
  await kilo.big.click();
  await expect(kilo.page.getByRole('heading', { name: 'Geschafft' })).toBeVisible();
  const better = kilo.page.getByRole('list', { name: 'Besser als letztes Mal' });
  await expect(better.getByText('Rekord')).toHaveCount(records.size);
  await kilo.button('Fertig').click();
  await expect(kilo.page.getByRole('region', { name: 'Erledigtes Training' })).toBeVisible();

  await kilo.restOfTheWeek();
  await kilo.later(7);
  await kilo.start();
  const next = (await kilo.rows()).filter(isWork);
  expect(next.map((r) => r.exercise)).toEqual(lifted.map((r) => r.exercise));
  // „Letztes Mal“ is what was lifted
  expect(next.map((r) => r.before)).toEqual(lifted.map((r) => ({ kg: r.kg, reps: r.reps })));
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

test('more than planned: nothing is taken over by itself, each addition on its own, and next time it is there', async ({ kilo }) => {
  const { page } = kilo;
  await kilo.open();
  await kilo.start();
  const [first] = await kilo.names();
  const planned = (await kilo.rows()).filter((r) => r.exercise === first && isWork(r)).length;
  type Day = { id: string; name: string; isDeleted?: boolean; exercises: { exerciseId: string; targetSets: number }[] };
  const plan = async () => {
    const names = await kilo.exerciseNames();
    const day = (await table<Day>(page, 'planDays')).find((d) => !d.isDeleted && d.name === 'Ganzkörper A')!;
    return day.exercises.map((pe) => `${names.get(pe.exerciseId)} ${pe.targetSets}`);
  };
  const before = await plan();
  expect(before[0]).toBe(`${first} ${planned}`);

  await kilo.menu(first, 'Noch ein Satz');
  await kilo.close();
  while ((await kilo.rows()).some((r) => r.exercise === first && !r.done)) await kilo.tick();
  await (await kilo.list()).getByRole('button', { name: 'Hinzufügen' }).click();
  await page.getByRole('searchbox').fill('Wadenheben');
  const choice = kilo.sheet.getByRole('button', { name: /^Wadenheben/ }).first();
  await choice.click();
  await expect.poll(async () => (await kilo.names()).at(-1)).toContain('Wadenheben');
  const extra = (await kilo.names()).at(-1)!;
  await kilo.menu(extra, /Jetzt machen/);
  await kilo.settle();
  await kilo.tick();
  await kilo.tick();
  const lifted = (await kilo.rows()).filter((r) => r.exercise === extra && r.done);
  expect(lifted).toHaveLength(2);
  await kilo.finish();

  const offers = page.getByRole('region', { name: 'In den Plan übernehmen' }).getByRole('checkbox');
  const more = offers.filter({ hasText: `${first}, ${planned + 1} statt ${planned} Sätze` });
  const another = offers.filter({ hasText: `${extra}, 2 Sätze` });
  await expect(offers).toHaveCount(2);
  await expect(offers.and(page.locator('[aria-checked=false]'))).toHaveCount(2);
  expect(await plan()).toEqual(before);

  // Tapped twice in a hurry it is there once
  await another.evaluate((b: HTMLElement) => (b.click(), b.click()));
  await expect.poll(plan).toEqual([...before, `${extra} 2`]);
  await expect(another).toBeChecked();
  await more.click();
  await expect.poll(plan).toEqual([`${first} ${planned + 1}`, ...before.slice(1), `${extra} 2`]);
  await expect(more).toBeChecked();
  await more.click();
  await expect.poll(plan).toEqual([...before, `${extra} 2`]);
  await expect(more).not.toBeChecked();
  await kilo.fits();
  await kilo.button('Fertig').click();

  await kilo.restOfTheWeek();
  await kilo.later(7);
  await kilo.start();
  const next = (await kilo.rows()).filter(isWork);
  expect(next.filter((r) => r.exercise === first)).toHaveLength(planned);
  // Its numbers come from what was lifted, not from a guess
  expect(next.filter((r) => r.exercise === extra).map((r) => r.before)).toEqual(lifted.map((r) => ({ kg: r.kg, reps: r.reps })));
});

test('the same exercise put into the plan in another window meanwhile: it stays as it was entered there', async ({ kilo }) => {
  const { page } = kilo;
  await kilo.open();
  await kilo.start();
  await (await kilo.list()).getByRole('button', { name: 'Hinzufügen' }).click();
  await page.getByRole('searchbox').fill('Wadenheben');
  await kilo.sheet.getByRole('button', { name: /^Wadenheben/ }).first().click();
  await expect.poll(async () => (await kilo.names()).at(-1)).toContain('Wadenheben');
  const extra = (await kilo.names()).at(-1)!;
  await kilo.menu(extra, /Jetzt machen/);
  await kilo.settle();
  await kilo.tick();
  await kilo.finish();
  const offer = page.getByRole('checkbox').filter({ hasText: extra });
  await expect(offer).toBeVisible();

  // The other window has the same store and its own app
  const other = await page.context().newPage();
  await other.goto(page.url());
  const id = [...(await kilo.exerciseNames())].find(([, name]) => name === extra)![0];
  type Row = { id: string; exerciseId: string; targetSets: number };
  const rows = async () =>
    (await table<{ name: string; isDeleted: boolean; exercises: Row[] }>(page, 'planDays')).find((d) => !d.isDeleted && d.name === 'Ganzkörper A')!.exercises.filter((pe) => pe.exerciseId === id);
  const byHand = () =>
    other.evaluate(async (exerciseId) => {
      const open = indexedDB.open('kilo-strength-db');
      const db = await new Promise<IDBDatabase>((r) => (open.onsuccess = () => r(open.result)));
      const store = db.transaction('planDays', 'readwrite').objectStore('planDays');
      const all = store.getAll();
      await new Promise((r) => (all.onsuccess = r));
      const day = all.result.find((d) => !d.isDeleted && d.name === 'Ganzkörper A');
      day.exercises.push({ ...day.exercises[0], id: 'by-hand', exerciseId, targetSets: 5 });
      await new Promise((r) => (store.put(day).onsuccess = r));
      db.close();
    }, id);

  await offer.click();
  await expect.poll(async () => (await rows()).length).toBe(1);
  await byHand();
  // Taking back one's own tick leaves the other row alone, and then there is nothing more to offer
  await offer.click();
  await expect.poll(rows).toEqual([expect.objectContaining({ id: 'by-hand', targetSets: 5 })]);
  await other.close();
});

test('the very first weight says that it is only a guess, already before the first warm-up', async ({ kilo }) => {
  await kilo.open({ history: false });
  await kilo.start();
  expect((await kilo.rows())[0].label).toMatch(/^Aufwärmen/);
  const guess = kilo.page.getByText('Nur geschätzt.');
  await expect(guess).toBeVisible();
  await kilo.fits();
  await kilo.tick();
  await expect(guess).toHaveCount(0);
  while (!(await kilo.rows()).some((r) => isWork(r) && r.done)) await kilo.tick();
  await kilo.finish();
  await kilo.restOfTheWeek();
  await kilo.later(7);
  await kilo.start();
  await expect(guess).toHaveCount(0);
});

test('one repetition less than planned: that is what is stored', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  while (!isWork((await kilo.rows()).find((r) => !r.done)!)) await kilo.tick();
  const open = (await kilo.rows()).find((r) => !r.done)!;
  const enter = async (reps: number, how: () => Promise<void>) => {
    const before = (await kilo.stored()).length;
    await kilo.endRest();
    const at = (await kilo.rows()).find((r) => !r.done)!;
    await how();
    await expect(kilo.button(`${de(at.kg)} kg, ${reps} Wiederholungen. Ändern`)).toBeVisible();
    // Choosing alone stores nothing
    expect(await kilo.stored()).toHaveLength(before);
    await kilo.tick();
    await expect.poll(async () => (await kilo.stored()).map((l) => [l.weightKg, l.reps])).toContainEqual([at.kg, reps]);
    expect(await kilo.stored()).toHaveLength(before + 1);
  };
  await enter(open.reps - 1, () => kilo.button(`${open.reps - 1} Wiederholungen`).click());
  // Far more than planned
  await enter(open.reps + 9, async () => {
    await kilo.button('Andere Zahl').click();
    await kilo.sheet.getByRole('button', { name: String(open.reps + 9), exact: true }).click();
  });
});

test('closed in the middle: everything is still there', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  for (let i = 0; i < 4; i++) await kilo.tick();
  await expect.poll(async () => (await kilo.stored()).length).toBe(4);
  const rows = await kilo.rows();
  await expect(kilo.rest).toBeVisible();
  await kilo.reload();
  await expect(kilo.rest).toBeVisible();
  expect(await kilo.rows()).toEqual(rows);
  expect(await kilo.stored()).toHaveLength(4);
});

test('the phone was needed for something else: the rest goes on, and what comes next is in view', async ({ kilo }) => {
  await kilo.open({ minutes: '75' });
  await kilo.start();
  const all = (await kilo.rows()).length;
  for (let i = 0; i < all - 4; i++) await kilo.tick();
  const next = (await kilo.rows()).find((r) => !r.done)!;
  const left = async () => {
    const [min, sec] = (await kilo.rest.innerText()).split(':').map(Number);
    return 60 * min + sec;
  };
  const before = await left();
  expect(before).toBeGreaterThan(45);

  // Android closed Kilo in the meantime: 40 seconds later it starts anew
  await kilo.page.clock.setSystemTime((await kilo.now()) + 40_000);
  await kilo.page.goto('about:blank');
  await kilo.page.goto('./');
  await expect(kilo.rest).toBeVisible();
  expect(Math.abs((await left()) - (before - 40))).toBeLessThanOrEqual(5);
  const then = kilo.page.getByRole('region', { name: 'Danach' });
  await expect(then.getByRole('button', { name: `${next.exercise}, ${next.label}, ${value(next)}, offen. Ändern` })).toBeInViewport({ ratio: 1 });

  // Long over: it neither rings nor counts any more
  await kilo.page.clock.setSystemTime((await kilo.now()) + 1_800_000);
  await kilo.reload();
  await expect(kilo.big).toHaveText(`${next.label} eintragen`);
  await expect(kilo.rest).toBeHidden();
});

test('replaced, taken back, in another order, taken back', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  const { page } = kilo;
  const before = { names: await kilo.names(), rows: await kilo.rows() };
  const [first, second, third] = before.names;
  const inHand = (name: string) => expect(page.getByRole('region', { name, exact: true })).toBeVisible();

  await kilo.menu(second, 'Ersetzen');
  const other = kilo.sheet.getByRole('listitem').first().getByRole('button');
  const name = (await other.locator('span').first().innerText()).trim();
  await other.click();
  await expect.poll(() => kilo.names()).toEqual([first, name, ...before.names.slice(2)]);
  await kilo.undo.click();
  await expect.poll(() => kilo.names()).toEqual(before.names);
  expect(await kilo.rows()).toEqual(before.rows);

  await inHand(first);
  await kilo.menu(third, /Jetzt machen/);
  await inHand(third);
  expect((await kilo.names()).indexOf(third)).toBe(0);
  await kilo.undo.click();
  await expect.poll(() => kilo.names()).toEqual(before.names);
  await inHand(first);

  await kilo.menu(first, 'Später machen');
  await inHand(second);
  await expect.poll(async () => (await kilo.names()).indexOf(first)).toBe(1);
  // And back again, that one further down is simply up
  await kilo.menu(first, /Jetzt machen/);
  await inHand(first);
  expect((await kilo.names()).sort()).toEqual([...before.names].sort());
});

test('the order in the list: dragged, and with the arrow keys for those who cannot drag', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  const names = await kilo.names();
  const list = await kilo.list();
  await list.getByRole('button', { name: `${names[0]}, dran` }).click(); // folded: short rows
  const grip = (name: string) => list.getByRole('button', { name: new RegExp(`^${name.replace(/[()]/g, '\\$&')} verschieben`) });
  /** With the finger from the place of one to the place of another */
  const drag = async (name: string, target: string) => {
    const [from, to] = [(await grip(name).boundingBox())!, (await grip(target).boundingBox())!];
    const down = to.y > from.y ? 1 : -1;
    const { mouse } = kilo.page;
    await mouse.move(from.x + 20, from.y + 20);
    await mouse.down();
    await mouse.move(from.x + 20, from.y + 20 + 40 * down, { steps: 5 });
    await mouse.move(to.x + 20, to.y + 20 + 10 * down, { steps: 10 });
    await mouse.up();
  };
  await drag(names[1], names[3]);
  await expect.poll(() => kilo.names()).toEqual([names[0], names[2], names[3], names[1], ...names.slice(4)]);
  await kilo.page.waitForTimeout(300);
  await drag(names[1], names[2]);
  await expect.poll(() => kilo.names()).toEqual(names);

  await grip(names[1]).focus();
  await kilo.page.keyboard.press('ArrowDown');
  await expect.poll(() => kilo.names()).toEqual([names[0], names[2], names[1], ...names.slice(3)]);
  expect(await kilo.stored()).toEqual([]);
});

/** The first exercise with some weight, done up to its first working set */
async function heavySet(kilo: Kilo) {
  while (!isWork((await kilo.rows()).find((r) => !r.done)!)) await kilo.tick();
  await kilo.endRest();
  const row = (await kilo.rows()).find((r) => !r.done)!;
  expect(row.kg).toBeGreaterThan(20);
  return { row, before: await kilos(kilo) };
}

test('a number Kilo doubts counts only after a clear yes', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  const { row, before } = await heavySet(kilo);
  const slip = row.kg * 10;
  const sheet = await kilo.edit(row.exercise, row.label);
  await kilo.type('Gewicht', String(slip));
  const question = sheet.getByRole('alert').filter({ hasText: 'Letztes Mal waren es' });
  await expect(question).toBeVisible();
  // Nothing else can be tapped to store it
  await expect(sheet.getByRole('button', { name: /ändern$|auch für/ })).toHaveCount(0);

  // Closed instead of answered: the old number stands
  await kilo.close();
  await expect.poll(() => kilo.rows()).toContainEqual(row);
  expect(await kilos(kilo)).toEqual(before);

  // Meant after all, with every step seen
  await kilo.edit(row.exercise, row.label);
  await kilo.type('Gewicht', String(slip));
  await kilo.button(`Ja, ${slip} kg`).click();
  await expect(question).toHaveCount(0);
  expect((await kilo.rows()).find((r) => r.id === row.id)!.kg).toBe(row.kg);
  await sheet.getByRole('button', { name: `${row.label} ändern` }).click();
  await kilo.close();
  await kilo.tick();
  await expect.poll(() => kilos(kilo)).toEqual(expect.arrayContaining([...before, slip]));
  // Meant once, it is meant for the whole exercise
  await kilo.endRest();
  await kilo.edit(row.exercise, 'Satz 2');
  await kilo.type('Gewicht', String(slip));
  await expect(question).toHaveCount(0);
});

test('a doubtful number from an older Kilo: the big button leads to it instead of storing it', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  const { row, before } = await heavySet(kilo);
  // Typed in a field, as it was possible until now, and closed there
  const type = (kg: string) =>
    kilo.page.evaluate(
      ([id, text]) =>
        new Promise<void>((done) => {
          indexedDB.open('kilo-active-workout').onsuccess = (e) => {
            const store = (e.target as IDBOpenDBRequest).result.transaction('current', 'readwrite').objectStore('current');
            store.get('current').onsuccess = (r) => {
              const entry = (r.target as IDBRequest<{ workout: { exercises: { sets: { id: string; weightKg: string }[] }[] } }>).result;
              for (const ex of entry.workout.exercises) for (const s of ex.sets) if (s.id === id) s.weightKg = text;
              store.put(entry).onsuccess = () => done();
            };
          };
        }),
      [row.id, kg] as const
    );
  for (const [text, says] of [[String(row.kg * 10), 'Letztes Mal waren es'], ['62,5,5', 'klare Zahl']]) {
    await type(text);
    await kilo.reload();
    await kilo.settle();
    for (let i = 0; i < 3; i++) {
      await kilo.big.click();
      await expect(kilo.sheet).toHaveAccessibleName(row.label);
      if (says.startsWith('Letztes')) await expect(kilo.sheet.getByRole('alert').filter({ hasText: says })).toBeVisible();
      await kilo.close();
      await kilo.settle();
    }
    expect(await kilos(kilo)).toEqual(before);
  }
});

test('correcting a finished set: nothing half typed is ever stored', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  const { row } = await heavySet(kilo);
  await kilo.tick();
  const stored = async () => (await kilo.stored()).filter((l) => l.setType === 'work').map((l) => [l.weightKg, l.reps]);
  await expect.poll(stored).toEqual([[row.kg, row.reps]]);

  // Digit by digit, on the way to numbers nobody can mean
  const sheet = await kilo.edit(row.exercise, row.label);
  await kilo.type('Wiederholungen', '100');
  expect(await stored()).toEqual([[row.kg, row.reps]]);
  await kilo.type('Gewicht', '6,5,5'); // a second comma is not taken
  await expect(sheet.getByRole('button', { name: 'Gewicht: 6,55' })).toBeVisible();
  expect(await stored()).toEqual([[row.kg, row.reps]]);
  // Closed in the middle of it: the last number that was finished counts
  await kilo.reload();
  expect((await kilo.rows()).find((r) => r.id === row.id)).toMatchObject({ kg: row.kg, reps: row.reps, done: true });
  expect(await stored()).toEqual([[row.kg, row.reps]]);

  // A real correction, from the rest with two taps and one to confirm
  await kilo.page.getByRole('region', { name: 'Zuletzt eingetragen' }).getByRole('button', { name: /Ändern$/ }).click();
  await sheet.getByRole('group', { name: 'Wiederholungen' }).getByRole('button', { name: String(row.reps - 1), exact: true }).click();
  expect(await stored()).toEqual([[row.kg, row.reps]]);
  await sheet.getByRole('button', { name: 'Satz 1 ändern' }).click();
  await expect.poll(stored).toEqual([[row.kg, row.reps - 1]]);
  await expect(kilo.rest).toBeVisible();
  // Nothing was entered by it
  expect((await kilo.rows()).filter((r) => r.done && isWork(r))).toHaveLength(1);
});

test('impatient thumbs: two quick taps are one set, and the rest is not over', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  const { before } = await heavySet(kilo);
  // As a thumb does it: whatever lies there now is hit, no waiting for a button that is ready
  const at = (await kilo.big.boundingBox())!;
  const [x, y] = [at.x + at.width * 0.75, at.y + at.height / 2];
  const { mouse } = kilo.page;
  await mouse.dblclick(x, y);
  await expect(kilo.rest).toBeVisible();
  for (let i = 0; i < 3; i++) {
    await kilo.page.waitForTimeout(250);
    await mouse.click(x, y);
  }
  await expect(kilo.rest).toBeVisible();
  await expect.poll(async () => (await kilo.stored()).length).toBe(before.length + 1);
  expect(await kilo.stored()).toHaveLength(before.length + 1);

  // Meant: the rest is over with one tap, and that tap enters nothing. Nobody is locked out for good either
  await kilo.page.waitForTimeout(1300);
  await mouse.click(x, y);
  await expect(kilo.rest).toBeHidden();
  await mouse.click(x, y);
  await kilo.page.waitForTimeout(300);
  expect(await kilo.stored()).toHaveLength(before.length + 1);
  await expect(kilo.big).toHaveText('Satz 2 eintragen');
  await expect(kilo.big).toBeEnabled();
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
  await kilo.finish();
  await expect(kilo.bar).toBeVisible();
  await expect(said).toBeVisible();
  expect((await kilo.rows()).filter((r) => r.done)).toHaveLength(2);
  expect(await kilo.stored()).toHaveLength(1);

  await full(false);
  await kilo.button('Nochmal versuchen').click();
  await expect(said).toHaveCount(0);
  expect(await kilo.stored()).toHaveLength(2);

  // Closed while it could not be stored: opened again, the set is there and is stored now
  await kilo.button('Weiter trainieren').click();
  await kilo.settle();
  await full(true);
  await kilo.tick();
  await expect(said).toBeVisible();
  const rows = await kilo.rows();
  await kilo.reload();
  expect(await kilo.rows()).toEqual(rows);
  await expect.poll(async () => (await kilo.stored()).length).toBe(3);
  await kilo.finish();
  await expect(page.getByText('Geschafft')).toBeVisible();
  expect(await kilo.stored()).toHaveLength(3);
});

test('a slip of the finger is noticed and quickly taken back', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  const { row, before } = await heavySet(kilo);
  const slip = row.kg * 2 + 10;
  await kilo.change(row.exercise, row.label, { kg: String(slip) });
  await kilo.big.click();
  await expect(kilo.page.getByRole('status').filter({ hasText: 'gespeichert, letztes Mal' })).toBeVisible();
  await expect.poll(async () => (await kilos(kilo)).sort()).toEqual([...before, slip].sort());
  await kilo.undo.click();
  // Up again right away, there is nothing to rest from
  await expect(kilo.big).toHaveText(`${row.label} eintragen`);
  await expect.poll(() => kilos(kilo)).toEqual(before);
  // Corrected and entered again: counts once, with the right number, and nobody asks
  await kilo.change(row.exercise, row.label, { kg: de(row.kg) });
  await kilo.tick();
  await expect.poll(async () => (await kilos(kilo)).sort()).toEqual([...before, row.kg].sort());
  await expect(kilo.undo).toHaveCount(0);
});

test('every set keeps its own number: one corrected, one prepared, one left alone', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  const { row } = await heavySet(kilo);
  const of = async () => (await kilo.rows()).filter((r) => r.exercise === row.exercise && isWork(r)).map((r) => [r.kg, r.reps, r.done]);
  await kilo.tick();
  const [, second, third] = await of();
  await expect(kilo.rest).toBeVisible();

  // In the rest: the set before was heavier than entered, the next one gets lighter
  await kilo.page.getByRole('region', { name: 'Zuletzt eingetragen' }).getByRole('button', { name: /Ändern$/ }).click();
  await kilo.type('Gewicht', String(row.kg + 10));
  await kilo.sheet.getByRole('button', { name: 'Nur Satz 1 ändern' }).click();
  await kilo.page.getByRole('region', { name: 'Danach' }).getByRole('button', { name: /Ändern$/ }).click();
  await kilo.type('Gewicht', String(row.kg - 10));
  await kilo.sheet.getByRole('button', { name: 'Nur Satz 2 ändern' }).click();
  await expect(kilo.rest).toBeVisible();
  expect(await of()).toEqual([[row.kg + 10, row.reps, true], [row.kg - 10, second[1], false], third]);

  await kilo.tick();
  await expect.poll(async () => (await kilo.stored()).filter((l) => l.setType === 'work').map((l) => l.weightKg)).toEqual(
    expect.arrayContaining([row.kg + 10, row.kg - 10])
  );
  expect((await of())[2]).toEqual(third);
});

test('left out, deleted and brought back: tapping and wiping do the same, and a wipe never enters a set', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  const before = await kilo.rows();
  const { exercise } = before[0];
  const own = async () => (await kilo.rows()).filter((r) => r.exercise === exercise);
  const count = (await own()).length;

  await kilo.edit(exercise, 'Satz 3');
  await kilo.sheet.getByRole('button', { name: 'Löschen' }).click();
  await expect.poll(async () => (await own()).length).toBe(count - 1);
  await kilo.undo.click();
  await expect.poll(() => kilo.rows()).toEqual(before);

  const row = async (label: string) => (await kilo.list(exercise)).getByRole('button', { name: new RegExp(`^${exercise}, ${label}, `) });
  const wipe = async (label: string, dx: number) => {
    // As a thumb would: scrolled to where it can be seen, not under the head of the sheet
    const line = await row(label);
    await line.scrollIntoViewIfNeeded();
    const at = (await line.boundingBox())!;
    const { mouse } = kilo.page;
    const [x, y] = [at.x + at.width * 0.7, at.y + at.height / 2];
    await mouse.move(x, y);
    await mouse.down();
    await mouse.move(x + dx, y + 2, { steps: 8 });
    await mouse.up();
  };
  await wipe('Satz 3', -40); // too short to be meant
  await wipe('Satz 3', 60); // the other way there is nothing
  await kilo.page.waitForTimeout(300);
  await expect(kilo.page.getByRole('dialog')).toHaveCount(1);
  expect(await kilo.rows()).toEqual(before);
  await wipe('Satz 3', -170);
  await expect.poll(async () => (await own()).length).toBe(count - 1);
  await kilo.undo.click();
  await expect.poll(() => kilo.rows()).toEqual(before);
  expect(await kilo.stored()).toEqual([]);

  // Left out: it stands there, does not come up any more and can still be done
  await kilo.edit(exercise, 'Satz 3');
  await kilo.sheet.getByRole('button', { name: 'Überspringen' }).click();
  await expect.poll(async () => (await own()).at(-1)!.skipped).toBe(true);
  await kilo.edit(exercise, 'Satz 3');
  await kilo.sheet.getByRole('button', { name: 'Doch machen' }).click();
  await expect(kilo.big).toHaveText('Satz 3 eintragen');
  expect((await own()).at(-1)!.skipped).toBe(false);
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
    await (await kilo.list()).getByRole('combobox', { name: 'Studio' }).selectOption({ label: name });
  };
  const gymOfWorkout = async () => {
    const id = (await kilo.saved())?.gymProfileId;
    const stored = (await table<{ id: string; gymProfileId: string; completedAt?: string }>(page, 'workoutSessions')).find((x) => !x.completedAt);
    expect(stored?.gymProfileId).toBe(id);
    return (await table<{ id: string; name: string }>(page, 'gymProfiles')).find((g) => g.id === id)?.name;
  };

  // Only warmed up: that set stays, all others are for the new gym
  expect(before[0].label).toMatch(/^Aufwärm/);
  await kilo.tick();
  await expect.poll(async () => (await kilo.stored()).length).toBe(1);
  const warm = await kilo.rows();
  await go('Zweites Studio');
  await expect(page.getByText('Dieses Training ist in Zweites Studio. Offene Gewichte neu berechnet')).toBeVisible();
  const there = await kilo.rows();
  expect(there.map((r) => [r.exercise, r.label, r.done])).toEqual(warm.map((r) => [r.exercise, r.label, r.done]));
  expect(there[0]).toEqual(warm[0]);
  there.forEach((r, i) => expect(r.kg).toBeLessThanOrEqual(warm[i].kg));
  const firstWork = (rows: Row[]) => rows.find((r) => r.exercise === first && r.label === 'Satz 1')!;
  expect(firstWork(there).kg).toBeLessThan(firstWork(warm).kg);
  // Numbers of the other machine are not „last time“
  expect(firstWork(warm).before).toBeDefined();
  expect(firstWork(there).before).toBeUndefined();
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
  const own = (rows: Row[]) => rows.filter((r) => r.exercise === first);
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

test('standing in a gym Kilo does not know yet: its own numbers and its own notes', async ({ kilo }) => {
  const { page } = kilo;
  await kilo.open();
  await kilo.start();
  const before = await kilo.rows();
  const machine = before[0].exercise;
  const write = async (entry: string, text: string) => {
    await kilo.menu(machine, entry);
    await page.getByRole('textbox', { name: 'Notiz' }).fill(text);
    await kilo.button('Speichern').click();
    await kilo.close();
    await expect(page.getByRole('region', { name: machine, exact: true }).getByText(text)).toBeVisible();
  };
  const create = async (name: string) => {
    await (await kilo.list()).getByRole('combobox', { name: 'Studio' }).selectOption('Neues Studio');
    await page.getByLabel('Name des Studios').fill(name);
    await kilo.button('Speichern').click();
    await expect(page.getByText(`Dieses Training ist in ${name}`)).toBeVisible();
  };
  await write('Notiz schreiben', 'Sitz 4');
  await create('Urlaub');
  const there = await kilo.rows();
  expect(there.map((r) => [r.exercise, r.label])).toEqual(before.map((r) => [r.exercise, r.label]));
  there.forEach((r, i) => expect(r.kg).toBeLessThanOrEqual(before[i].kg));
  // Taken back: the old numbers, and no gym is left behind
  await kilo.undo.click();
  await expect.poll(() => kilo.rows()).toEqual(before);
  const gyms = async () => (await table<{ id: string; name: string; isDeleted: boolean }>(page, 'gymProfiles')).filter((g) => !g.isDeleted);
  await expect.poll(async () => (await gyms()).length).toBe(1);

  await create('Urlaub');
  const holiday = (await gyms()).find((g) => g.name === 'Urlaub')!;
  await expect.poll(async () => (await kilo.saved())?.gymProfileId).toBe(holiday.id);
  await kilo.close();
  await write('Notiz ändern', 'Sitz 7');
  await kilo.reload();
  const choice = (await kilo.list()).getByRole('combobox', { name: 'Studio' });
  await expect(choice.locator('option:checked')).toHaveText('Urlaub');
  await choice.selectOption({ label: 'Mein Studio' });
  await kilo.close();
  await expect(page.getByRole('region', { name: machine, exact: true }).getByText('Sitz 4')).toBeVisible();
});

test('six weeks away: lighter, and it says why', async ({ kilo }) => {
  await kilo.open();
  await kilo.later(42);
  await expect(kilo.page.getByText(/Letztes Training vor/)).toBeVisible();
  await kilo.start();
  const heaviest = await past(kilo);
  const rows = await kilo.rows();
  for (const r of rows) expect(r.kg).toBeLessThanOrEqual(heaviest.get(r.exercise)!.kg);
  expect(rows.some((r) => r.label === 'Satz 1' && r.kg < heaviest.get(r.exercise)!.kg)).toBe(true);
  while (!isWork((await kilo.rows()).find((r) => !r.done)!)) await kilo.tick();
  await kilo.endRest();
  await expect(kilo.page.getByRole('region', { name: rows[0].exercise, exact: true }).getByText(/Pause/)).toBeVisible();
});

for (const [width, height] of [[360, 640], [390, 844], [412, 915]]) {
  test(`everything of a set and of a rest is in view, no scrolling (${width} × ${height})`, async ({ kilo }) => {
    const { page } = kilo;
    await page.setViewportSize({ width, height });
    await kilo.open();
    await kilo.start();
    const whole = async (...parts: ReturnType<Kilo['button']>[]) => {
      for (const p of parts) await expect(p).toBeInViewport({ ratio: 1 });
      const hidden = await page.evaluate(() => [...document.querySelectorAll('.wo-main')].map((el) => el.scrollHeight - el.clientHeight));
      expect(Math.max(...hidden)).toBeLessThanOrEqual(1);
      await kilo.fits();
    };
    const { row } = await heavySet(kilo);
    await whole(kilo.bar, kilo.button(/Wiederholungen\. Ändern$/), page.getByRole('group', { name: 'Geschaffte Wiederholungen' }), kilo.big);

    // A message at the same time: it may cover neither the numbers nor the buttons
    await kilo.change(row.exercise, row.label, { kg: String(row.kg * 2 + 10) });
    await kilo.big.click();
    const said = page.getByRole('status').filter({ hasText: 'gespeichert, letztes Mal' });
    await expect(said).toBeVisible();
    await page.waitForTimeout(400);
    const last = page.getByRole('region', { name: 'Zuletzt eingetragen' });
    const parts = [last.getByRole('button', { name: /Ändern$/ }), last.getByRole('group'), page.getByRole('region', { name: 'Danach' }), kilo.button('Pause beenden')];
    await whole(kilo.bar, kilo.rest, ...parts);
    const m = (await said.boundingBox())!;
    for (const p of [...parts, ...(height > 700 ? [kilo.rest] : [])]) {
      const b = (await p.boundingBox())!;
      expect(b.y >= m.y + m.height || b.y + b.height <= m.y, await p.innerText()).toBe(true);
    }
  });
}

test('after the last set of an exercise: what it leads to and what comes next', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  const [first, second] = await kilo.names();
  const sets = (await kilo.rows()).filter((r) => r.exercise === first).length;
  for (let i = 0; i < sets; i++) await kilo.tick();
  await expect(kilo.page.getByRole('region', { name: 'Danach' }).getByRole('button', { name: `${second}. Alle Übungen ansehen` })).toBeVisible();
  await expect(await kilo.list(first)).toContainText(/Nächstes Mal/);
  await kilo.close();
  await kilo.endRest();
  await expect(kilo.page.getByRole('region', { name: second, exact: true })).toBeVisible();
});

test('added later for a day that was missed', async ({ kilo }) => {
  await kilo.open();
  await kilo.later(1); // Tuesday, Monday is still open
  await kilo.button(/^Mo,/).click();
  await kilo.button('Für Montag nachtragen').click();
  await expect(await kilo.list()).toContainText('nachgetragen für');
  await kilo.close();
  await kilo.settle();
  await kilo.big.click();
  await expect.poll(async () => (await kilo.stored()).length).toBe(1);
  await kilo.finish();
  await expect(kilo.page.getByText('Geschafft')).toBeVisible();
  const sessions = await table<{ dateUtc: string; completedAt?: string }>(kilo.page, 'workoutSessions');
  const last = sessions.sort((a, b) => b.dateUtc.localeCompare(a.dateUtc))[0];
  expect(last.dateUtc.slice(0, 10)).toBe('2026-03-02');
  expect(last.completedAt).toBeTruthy();
});

test('a weight that did not move once does not come back the next time', async ({ kilo }) => {
  await kilo.open();
  await kilo.start();
  const { row } = await heavySet(kilo);
  const last = row.before!.kg;
  expect(last).toBeLessThan(row.kg); // heavier than last time: too heavy
  await kilo.button('Andere Zahl').click();
  await kilo.sheet.getByRole('button', { name: '0', exact: true }).click();
  await kilo.tick();
  await expect.poll(async () => (await kilo.stored()).filter((l) => l.setType === 'work').map((l) => [l.weightKg, l.reps])).toEqual([[row.kg, 0]]);
  // Nothing was lifted, so nothing was better
  await expect(kilo.page.getByRole('region', { name: 'Zuletzt eingetragen' }).getByText(/Rekord|\+/)).toHaveCount(1); // „3+“ of the reserve
  await expect(await kilo.list(row.exercise)).not.toContainText('Nächstes Mal');
  await kilo.finish();
  await expect(kilo.page.getByText('Geschafft')).toBeVisible();
  await kilo.button('Fertig').click();

  await kilo.restOfTheWeek();
  await kilo.later(7);
  await kilo.start();
  const again = (await kilo.rows()).filter((r) => r.exercise === row.exercise && isWork(r));
  expect(again.map((r) => r.kg)).toEqual(again.map(() => last));
  const item = await kilo.list(row.exercise);
  await item.getByRole('button', { name: 'Mehr', exact: true }).click();
  await expect(item.getByText(`weil ${de(row.kg)} kg zuletzt nicht geklappt haben`)).toBeVisible();
});

test('another weight has to be entered only once', async ({ kilo }) => {
  await kilo.open({ history: false });
  await kilo.start();
  const first = (await kilo.rows())[0].exercise;
  const kg = async () => (await kilo.rows()).filter((r) => r.exercise === first).map((r) => r.kg);
  const planned = await kg();
  expect(planned).toHaveLength(5); // two warm-ups, three sets

  // Known already: typed at set 1 before anything was lifted
  const sheet = await kilo.edit(first, 'Satz 1');
  const place = async () => (await sheet.getByRole('button', { name: 'Nur Satz 1 ändern' }).boundingBox())!.y;
  await kilo.page.waitForTimeout(400); // it slides in
  const y = await place();
  await kilo.type('Gewicht', '60');
  const offer = kilo.button('60 kg auch für Satz 2 und 3, Aufwärmen mit 30 und 50 kg');
  // The offer has its place before it is there: nothing moves away under the finger
  await expect(offer).toBeInViewport({ ratio: 1 });
  expect(Math.abs((await place()) - y)).toBeLessThanOrEqual(24);
  await offer.click();
  await expect.poll(kg).toEqual([30, 50, 60, 60, 60]);
  await kilo.undo.click();
  await expect.poll(kg).toEqual(planned);
  await kilo.edit(first, 'Satz 1');
  await kilo.type('Gewicht', '60');
  await offer.click();
  await kilo.close();

  // Too light after all: offered once more, now for the set that was lifted
  await kilo.tick();
  await kilo.tick();
  await kilo.change(first, 'Satz 1', { kg: '70' });
  await kilo.tick();
  expect(await kg()).toEqual([30, 50, 70, 60, 60]);
  await kilo.edit(first, 'Satz 1');
  await kilo.sheet.getByRole('button', { name: /^Gewicht: / }).click();
  await kilo.button('70 kg auch für Satz 2 und 3').click();
  await expect.poll(kg).toEqual([30, 50, 70, 70, 70]);
  expect((await kilos(kilo)).sort()).toEqual([30, 50, 70]);

  // Entered in the meantime: taking the offer back leaves alone what was really lifted
  await kilo.close();
  await kilo.tick();
  await kilo.undo.click();
  await expect.poll(kg).toEqual([30, 50, 70, 70, 60]);
  expect((await kilos(kilo)).sort()).toEqual([30, 50, 70, 70]);
});

const size = async (kilo: Kilo) => {
  const text = await kilo.page.getByRole('region', { name: 'Geplantes Training' }).getByRole('img').getAttribute('aria-label');
  return /^(\d+) Übungen, (\d+) Sätze$/.exec(text!)!.slice(1).map(Number);
};
const minutes = async (kilo: Kilo) => /[Ee]twa (\d+) Minuten/.exec(await kilo.page.locator('header').innerText())?.[1];

test('little time today: shorter once, and next time the whole day is back', async ({ kilo }) => {
  await kilo.open();
  expect(await size(kilo)).toEqual([5, 13]);
  const whole = await minutes(kilo);
  await kilo.button('Anpassen').click();
  const short = kilo.page.getByRole('group', { name: 'Wenig Zeit' });
  const less = short.getByRole('button', { name: /Minuten$/ });
  const promised = parseInt(await less.innerText(), 10);
  await less.click();
  await expect.poll(() => size(kilo)).toEqual([3, 7]);
  await kilo.fits();

  // One or the other, and „Aus“ of one never switches the other one off
  const lighter = kilo.page.getByRole('group', { name: 'Entlastung' });
  await lighter.getByRole('button', { name: 'Aus' }).click();
  expect(await size(kilo)).toEqual([3, 7]);
  await lighter.getByRole('button', { name: 'Nur jetzt' }).click();
  await expect(short.getByRole('button', { name: 'Aus' })).toHaveAttribute('aria-pressed', 'true');
  await less.click();
  await expect(lighter.getByRole('button', { name: 'Aus' })).toHaveAttribute('aria-pressed', 'true');
  await kilo.button('Fertig').click();
  expect(await minutes(kilo)).toBe(String(promised));

  await kilo.start();
  expect((await kilo.rows()).filter(isWork)).toHaveLength(7);
  const { promises } = await trainAll(kilo);
  expect(promises.size).toBe(3);
  await kilo.finish();
  await kilo.button('Fertig').click();

  await kilo.restOfTheWeek();
  await kilo.later(7);
  expect(await size(kilo)).toEqual([5, 13]);
  expect(await minutes(kilo)).toBe(whole); // half a day says nothing about a whole one
  await kilo.start();
  const next = (await kilo.rows()).filter(isWork);
  expect(next).toHaveLength(13);
  for (const [name, text] of promises) {
    const only = /Nächstes Mal ([\d,]+) kg$/m.exec(text);
    if (only) for (const s of next.filter((r) => r.exercise === name)) expect(s.kg, name).toBe(number(only[1]));
  }
});

test('little time belongs to one workout: another day, moving and undo never pass it on', async ({ kilo }) => {
  await kilo.open();
  const { page } = kilo;
  const title = (name: string) => expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  const day = (name: string) => page.getByRole('group', { name: 'Wochenplan Montag bis Sonntag' }).getByRole('button', { name: new RegExp(`^${name},`) });
  const short = page.getByRole('group', { name: 'Wenig Zeit' });
  const a = await size(kilo);
  await day('Mi').click();
  await title('Ganzkörper B');
  const b = await size(kilo);

  // Shortened A, looked at B, back to A: both whole again, and the switch says so
  await day('Mo').click();
  await kilo.button('Anpassen').click();
  await short.getByRole('button', { name: /Minuten$/ }).click();
  await kilo.button('Fertig').click();
  expect((await size(kilo))[1]).toBeLessThan(a[1]);
  await day('Mi').click();
  expect(await size(kilo)).toEqual(b);
  await day('Mo').click();
  expect(await size(kilo)).toEqual(a);
  await kilo.button('Anpassen').click();
  await expect(short.getByRole('button', { name: 'Aus' })).toHaveAttribute('aria-pressed', 'true');

  // Shortened A changes places with B, and is taken back: B lies on the chosen day again, whole
  await short.getByRole('button', { name: /Minuten$/ }).click();
  await page.getByRole('group', { name: 'Tag', exact: true }).getByRole('button', { name: /^Mi/ }).click();
  await title('Ganzkörper A');
  await kilo.undo.click();
  await title('Ganzkörper B');
  await kilo.button('Fertig').click();
  expect(await size(kilo)).toEqual(b);

  // What is shown is what starts
  await kilo.button(/^(Heute schon machen|Training starten)$/).click();
  await expect(kilo.bar).toBeVisible();
  const works = (await kilo.rows()).filter(isWork);
  expect([new Set(works.map((r) => r.exercise)).size, works.length]).toEqual(b);
});
