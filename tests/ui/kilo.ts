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

  /** The one big button at the bottom */
  get big(): Locator {
    return this.page.locator('[data-bottom-bar] .btn-primary');
  }

  /** Ticks the next set. A second tap right after it is a double tap to Kilo and does not count */
  async tick() {
    await this.big.click();
    await this.page.waitForTimeout(450);
  }

  /** What the phone holds of the running workout, so it can be closed now */
  async saved(): Promise<{ gymProfileId: string } | undefined> {
    return (await table<{ workout: { gymProfileId: string } }>(this.page, 'current', 'kilo-active-workout'))[0]?.workout;
  }

  get undo() {
    return this.button('Rückgängig');
  }

  async start() {
    await this.button('Training starten').click();
    await expect(this.button('Menü des Trainings')).toBeVisible();
  }

  exercise(name: string) {
    return this.page.getByRole('region', { name, exact: true });
  }

  async menu(exercise: string, entry: string | RegExp) {
    await this.exercise(exercise).getByRole('button', { name: `Optionen für ${exercise}` }).click();
    await this.exercise(exercise).getByRole('button', { name: entry }).click();
  }

  /** Names of all exercises of the running workout, from top to bottom, finished ones too */
  async names(): Promise<string[]> {
    const labels = await this.page
      .locator('main section[aria-label]')
      .evaluateAll((list) => list.map((el) => el.getAttribute('aria-label')!));
    return labels.map((l) => l.replace(/, erledigt$/, ''));
  }

  /** What the open exercises show, row by row */
  rows(): Promise<{ exercise: string; label: string; kg: number; reps: number; done: boolean; previous: string }[]> {
    return this.page.locator('[data-set-id]').evaluateAll((list) =>
      list.map((row) => {
        // An empty field shows in grey what will count
        const field = (what: string) => {
          const input = row.querySelector<HTMLInputElement>(`input[aria-label$="${what}"]`);
          return input?.value || input?.placeholder;
        };
        const check = row.querySelector('button[aria-pressed]')!;
        return {
          exercise: row.closest('section')!.getAttribute('aria-label')!,
          label: check.getAttribute('aria-label')!.replace(/ (abhaken|wieder öffnen)$/, ''),
          kg: parseFloat((field('Gewicht in kg') ?? '0').replace(',', '.')) || 0,
          reps: parseInt(field('Wiederholungen') ?? '0', 10) || 0,
          done: check.getAttribute('aria-pressed') === 'true',
          previous: row.querySelector('.truncate')?.textContent ?? '',
        };
      })
    );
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
