import { expect, test as base, type Locator, type Page } from '@playwright/test';

/** Monday evening, an ordinary week. All data below is invented. */
export const START = '2026-03-02T18:00:00+01:00';

export interface Log {
  id: string;
  sessionId: string;
  exerciseId: string;
  setIndex: number;
  setType: 'work' | 'warmup';
  weightKg: number;
  reps: number;
  rir?: number;
  isDeleted: boolean;
}

/** The running workout as it is stored */
export interface Draft {
  sessionId: string;
  gymProfileId: string;
  place?: { exerciseId?: string };
  exercises: {
    planDayExerciseId: string;
    exerciseId: string;
    sets: {
      id: string;
      setIndex: number;
      setType: 'work' | 'warmup';
      weightKg: string;
      reps: string;
      targetWeightKg: number;
      targetReps: number;
      previousWeightKg?: number;
      previousReps?: number;
      completed: boolean;
      skipped?: boolean;
    }[];
  }[];
}

export interface Row {
  id: string;
  exercise: string;
  /** „Satz 2“, „Aufwärmen 1“ */
  label: string;
  kg: number;
  reps: number;
  done: boolean;
  skipped: boolean;
  /** The same set last time */
  before?: { kg: number; reps: number };
}

const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const de = (n: number) => String(n).replace('.', ',');
/** „130 kg × 8“, without any weight „8 Wdh.“ */
export const value = ({ kg, reps }: { kg: number; reps: number }) => (kg > 0 ? `${de(kg)} kg × ${reps}` : `${reps} Wdh.`);

/** What is stored in one table, read past the app */
export function table<T>(page: Page, name: string, database = 'kilo-strength-db'): Promise<T[]> {
  return page.evaluate(
    ([dbName, store]) =>
      new Promise<never[]>((resolve, reject) => {
        const open = indexedDB.open(dbName);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const all = open.result.transaction(store).objectStore(store).getAll();
          all.onsuccess = () => {
            open.result.close();
            resolve(all.result as never[]);
          };
          all.onerror = () => reject(all.error);
        };
      }),
    [database, name] as const
  );
}

/**
 * Weeks in which every day of the plan was trained, with a repetition more each week. 1 is the week
 * before START, 0 the week of START itself, without its first day: the test trains that one.
 */
async function writeHistory(page: Page, weeks: number[]) {
  await page.evaluate(async ([now, weekList]) => {
    const open = indexedDB.open('kilo-strength-db');
    const db = await new Promise<IDBDatabase>((r) => (open.onsuccess = () => r(open.result)));
    const all = <T,>(t: string) =>
      new Promise<T[]>((r) => {
        const q = db.transaction(t).objectStore(t).getAll();
        q.onsuccess = () => r(q.result as T[]);
      });
    type Pde = { id: string; exerciseId: string; targetSets: number; repMin: number; repMax: number; orderIndex: number; initialWeightKg?: number };
    type Day = { id: string; name: string; orderIndex: number; defaultWeekday: number; exercises: Pde[] };
    const days = (await all<Day & { isDeleted: boolean }>('planDays')).filter((d) => !d.isDeleted);
    const gym = (await all<{ id: string }>('gymProfiles'))[0].id;
    const tx = db.transaction(['workoutSessions', 'setLogs'], 'readwrite');
    const monday = new Date(now);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    monday.setHours(18, 0, 0, 0);
    for (const week of weekList) {
      for (const day of week === 0 ? days.filter((d) => d.defaultWeekday !== 1) : days) {
        const date = new Date(monday);
        date.setDate(date.getDate() - 7 * week + ((day.defaultWeekday + 6) % 7));
        const id = `w${week}-${day.id}`;
        const end = new Date(date.getTime() + 60 * 60_000).toISOString();
        tx.objectStore('workoutSessions').put({
          id, dateUtc: date.toISOString(), type: 'gym', planDayId: day.id, planDayName: day.name, gymProfileId: gym,
          isDeload: false, completedAt: end, updatedAt: end, isDeleted: false,
        });
        for (const pe of day.exercises) {
          for (let i = 1; i <= pe.targetSets; i++) {
            // Every third exercise has reached its top last week and is due for more weight
            const top = pe.orderIndex % 3 === 0 && week === 1;
            const reps = top ? pe.repMax : Math.min(pe.repMax - 1, pe.repMin + 3 - week);
            const kg = 3 * (pe.initialWeightKg ?? 0); // the first weights of the plan are for the very first day
            tx.objectStore('setLogs').put({
              id: `${id}-${pe.id}-${i}`, sessionId: id, exerciseId: pe.exerciseId, plannedExerciseId: pe.exerciseId,
              setIndex: i, setType: 'work', weightKg: kg, reps, e1rmEst: kg * (1 + reps / 30), updatedAt: end, isDeleted: false,
            });
          }
        }
      }
    }
    await new Promise((r) => (tx.oncomplete = r));
    db.close();
  }, [new Date(START).getTime(), weeks] as const);
}

export class Kilo {
  constructor(readonly page: Page) {}

  /** The very first page on a new phone */
  async firstPage(time = START) {
    await this.page.clock.install({ time: new Date(time) });
    await this.page.goto('./');
    await expect(this.button('Plan vorschlagen')).toBeVisible();
  }

  /** Two days, Monday and Wednesday */
  async open({ history = true, minutes = '45' } = {}) {
    await this.firstPage();
    await this.button('Donnerstag').click();
    await this.button('Mittwoch').click();
    await this.button('Plan vorschlagen').click();
    if (minutes !== '45') await this.page.getByRole('radio', { name: minutes }).or(this.button(minutes)).first().click();
    await this.button('Plan nutzen').click();
    await expect(this.page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible();
    if (history) {
      await writeHistory(this.page, [3, 2, 1]);
      await this.reload();
    }
  }

  /** The other days of this week are trained as well */
  restOfTheWeek() {
    return writeHistory(this.page, [0]);
  }

  async reload() {
    // A sheet just closed may still be taking its step in the history back (useBack.ts), a reload in between is aborted
    await this.page.evaluate(
      () =>
        new Promise<void>((done) => {
          window.addEventListener('popstate', () => done(), { once: true });
          setTimeout(done, 200);
        })
    );
    await this.page.reload();
    await expect(this.page.locator('header').first()).toBeVisible();
  }

  /** Days later, the app is opened again */
  async later(days: number) {
    await this.page.clock.setSystemTime(new Date(new Date(await this.now()).getTime() + days * 86_400_000));
    await this.reload();
  }

  now() {
    return this.page.evaluate(() => Date.now());
  }

  button(name: string | RegExp) {
    return this.page.getByRole('button', { name });
  }

  /** The one big button of the workout: enters a set, or finishes at the end. While it takes nothing it is disabled */
  get big(): Locator {
    return this.page.locator('footer').getByRole('button', { name: /eintragen$|^Training (abschließen|verwerfen)$/ });
  }

  /** The bar on top: how far it is, and the way to all exercises. There during the whole workout */
  get bar(): Locator {
    return this.button(/geschafft.*Alle Übungen ansehen$/);
  }

  /** The clock of the rest */
  get rest(): Locator {
    return this.page.getByRole('timer');
  }

  /** The sheet on top */
  get sheet(): Locator {
    return this.page.getByRole('dialog').last();
  }

  /** What the big button waits for after a new picture, without waiting for it */
  async settle() {
    await this.page.clock.fastForward(750);
  }

  async endRest() {
    if (await this.rest.isVisible()) {
      await this.button('Pause beenden').click();
      await expect(this.rest).toBeHidden();
      await this.settle();
    }
  }

  /** What one reads of the set that is up: its weight, or the repetitions alone, and how many of them are chosen */
  async shows(r: { kg: number; reps: number }) {
    if (r.kg > 0) await expect(this.button(new RegExp(`^${literal(de(r.kg))} kg.*, (Aufwärmen|Satz).* von \\d\\. Ändern$`))).toBeVisible();
    await expect(this.page.getByRole('group', { name: 'Geschaffte Wiederholungen' }).locator('[aria-pressed=true]')).toHaveAccessibleName(
      new RegExp(`^${r.reps} Wiederholung`)
    );
  }

  /** What comes after the rest */
  get next(): Locator {
    return this.button(/^Danach .*Ändern$/);
  }

  /** The next set exactly as it stands there. A rest that is still running is ended first */
  async tick() {
    await this.endRest();
    // A browser may hand over a click late. Whoever looks before that sees the old set and taps once more
    await this.page.evaluate(() => {
      document.documentElement.dataset.tapped = 'no';
      window.addEventListener('click', () => delete document.documentElement.dataset.tapped, { once: true });
    });
    await this.big.click();
    await expect(this.page.locator('html')).not.toHaveAttribute('data-tapped');
    await this.settle();
  }

  async start() {
    await this.button('Training starten').click();
    await expect(this.bar).toBeVisible();
    await this.settle();
  }

  /** All exercises, with one of them unfolded */
  async list(exercise?: string): Promise<Locator> {
    const list = this.page.getByRole('dialog', { name: 'Übungen', exact: true });
    if (!(await list.isVisible())) await this.bar.click();
    await expect(list).toBeVisible();
    if (!exercise) return list;
    const item = list.getByRole('listitem', { name: exercise, exact: true });
    const head = item.getByRole('button', { name: new RegExp(`^${literal(exercise)}, `) }).first();
    if ((await head.getAttribute('aria-expanded')) === 'false') await head.click();
    await expect(head).toHaveAttribute('aria-expanded', 'true');
    return item;
  }

  /** Something in the list, rare things are behind „Mehr“ */
  async menu(exercise: string, entry: string | RegExp) {
    const item = await this.list(exercise);
    const button = item.getByRole('button', { name: entry });
    if (!(await button.isVisible())) await item.getByRole('button', { name: 'Mehr', exact: true }).click();
    await button.click();
  }

  /** Closes everything that lies on top */
  async close() {
    const all = this.page.getByRole('dialog');
    for (let n = await all.count(); n > 0; n--) {
      await this.sheet.getByRole('button', { name: 'Schließen', exact: true }).click();
      await expect(all).toHaveCount(n - 1);
    }
  }

  /** The numbers of one set, opened from the list */
  async edit(exercise: string, label: string): Promise<Locator> {
    const item = await this.list(exercise);
    await item.getByRole('button', { name: new RegExp(`^${literal(exercise)}, ${label}, .*Ändern$`) }).click();
    await expect(this.sheet).toHaveAccessibleName(label);
    return this.sheet;
  }

  /** Digit by digit, with the keys of the open sheet */
  async type(field: 'Gewicht' | 'Wiederholungen', digits: string) {
    const both = this.sheet.getByRole('button', { name: 'Beide Zahlen' });
    if (await both.isVisible()) await both.click();
    await this.sheet.getByRole('button', { name: field === 'Gewicht' ? /Anderes Gewicht$/ : /Andere Wiederholungen$/ }).click();
    for (const d of digits) await this.sheet.getByRole('button', { name: d === ',' ? 'Komma' : d, exact: true }).click();
  }

  /** What one rarely wants with a set stands behind the three points of its sheet */
  async rare(entry: string) {
    await this.sheet.getByRole('button', { name: 'Mehr zu diesem Satz' }).click();
    await this.sheet.getByRole('button', { name: entry, exact: true }).click();
  }

  /** Other numbers for one set only, and back to the workout */
  async change(exercise: string, label: string, to: { kg?: string; reps?: string }) {
    await this.edit(exercise, label);
    if (to.kg !== undefined) await this.type('Gewicht', to.kg);
    if (to.reps !== undefined) await this.type('Wiederholungen', to.reps);
    await this.sheet.getByRole('button', { name: `${label} ändern` }).click();
    await this.close();
  }

  /** To the look at everything, and from there to the end */
  async finish() {
    if (!(await this.page.getByRole('region', { name: 'Überblick' }).isVisible())) {
      await (await this.list()).getByRole('button', { name: 'Training abschließen' }).click();
    }
    await this.settle();
    await this.big.click();
  }

  /** What the phone holds of the running workout, so it can be closed now */
  async saved(): Promise<Draft | undefined> {
    return (await table<{ workout: Draft }>(this.page, 'current', 'kilo-active-workout'))[0]?.workout;
  }

  get undo() {
    return this.button('Rückgängig');
  }

  /** Names of all exercises of the running workout in their order, finished ones too */
  async names(): Promise<string[]> {
    return [...new Set((await this.rows()).map((r) => r.exercise))];
  }

  /**
   * All sets of the running workout as they are stored. Whatever set is on the screen right now has to say the same:
   * a few milliseconds may lie between the two, never more.
   */
  async rows(): Promise<Row[]> {
    let rows: Row[] = [];
    const wrong = async () => {
      const names = await this.exerciseNames();
      rows = ((await this.saved())?.exercises ?? []).flatMap((e) =>
        e.sets.map((s) => ({
          id: s.id,
          exercise: names.get(e.exerciseId)!,
          label: s.setType === 'work' ? `Satz ${s.setIndex}` : e.sets.filter((x) => x.setType === 'warmup').length > 1 ? `Aufwärmen ${s.setIndex}` : 'Aufwärmen',
          kg: s.weightKg.trim() === '' ? s.targetWeightKg : parseFloat(s.weightKg.replace(',', '.')),
          reps: s.reps.trim() === '' ? s.targetReps : parseInt(s.reps, 10),
          done: s.completed,
          skipped: Boolean(s.skipped),
          before: s.previousReps === undefined ? undefined : { kg: s.previousWeightKg ?? 0, reps: s.previousReps },
        }))
      );
      const shown = await this.page.locator('[data-set-id]').evaluateAll((list) =>
        list.map((el) => ({
          id: el.getAttribute('data-set-id')!,
          says: (el.matches('button') ? el : el.querySelector('button[aria-label$="Ändern"]'))?.getAttribute('aria-label') ?? '',
        }))
      );
      return shown.filter(({ id, says }) => {
        const row = rows.find((r) => r.id === id);
        return !row || !says.replaceAll('\u00a0', ' ').includes(`${row.label}, ${value(row)}, ${row.done ? 'eingetragen' : row.skipped ? 'übersprungen' : ''}`);
      });
    };
    await expect.poll(wrong, { message: 'shown and stored are the same', timeout: 3000 }).toEqual([]);
    return rows;
  }

  /** Everything stored for the workout that is running, or was finished last */
  async stored(): Promise<Log[]> {
    const sessions = await table<{ id: string; dateUtc: string; type: string }>(this.page, 'workoutSessions');
    const last = sessions.filter((s) => s.type === 'gym').sort((a, b) => b.dateUtc.localeCompare(a.dateUtc))[0];
    return (await table<Log>(this.page, 'setLogs')).filter((l) => l.sessionId === last?.id && !l.isDeleted);
  }

  async exerciseNames(): Promise<Map<string, string>> {
    return new Map((await table<{ id: string; name: string }>(this.page, 'exercises')).map((e) => [e.id, e.name]));
  }

  /** Nothing is wider than the screen */
  async fits() {
    const { wide, screen } = await this.page.evaluate(() => ({
      wide: document.documentElement.scrollWidth,
      screen: document.documentElement.clientWidth,
    }));
    expect(wide, 'wider than the screen').toBeLessThanOrEqual(screen);
  }
}

export const test = base.extend<{ kilo: Kilo }>({
  kilo: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => {
      // Firefox says this when a page is closed while it still waits for the browser: nobody is there any more
      if (m.type() === 'error' && !m.text().includes('Navigated away from page')) errors.push(m.text());
    });
    await use(new Kilo(page));
    expect(errors).toEqual([]);
  },
});

export { expect };
