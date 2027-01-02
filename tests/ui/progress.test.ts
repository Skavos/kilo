import type { Page } from '@playwright/test';
import { expect, test, table, type Kilo } from './kilo';

/**
 * What „Fortschritt“ says and draws against what is stored. All workouts are invented: one exercise, three sets,
 * looked at on 29 December 2026. The estimates are worked out by hand: kg × (1 + (repetitions + reserve) / 30).
 */

const PRESS = 'Beinpresse';
type SetOf = [kg: number, reps: number, rir?: number];
interface Workout {
  /** Day of December 2026, or a whole date */
  on: number | string;
  sets: SetOf[];
  gym?: string;
  exercise?: string;
}
const three = (...set: SetOf): SetOf[] => [set, set, set];

async function write(page: Page, workouts: Workout[]) {
  const exercises = await table<{ id: string; name: string }>(page, 'exercises');
  const [{ id: home }] = await table<{ id: string }>(page, 'gymProfiles');
  const rows = workouts.map((w, i) => ({
    id: `past-${i}`,
    date: new Date(typeof w.on === 'string' ? w.on : `2026-12-${String(w.on).padStart(2, '0')}T18:00:00+01:00`).toISOString(),
    gym: w.gym ?? home,
    exerciseId: exercises.find((e) => e.name === (w.exercise ?? PRESS))!.id,
    sets: w.sets,
  }));
  await page.evaluate(async (list) => {
    const open = indexedDB.open('kilo-strength-db');
    const db = await new Promise<IDBDatabase>((r) => (open.onsuccess = () => r(open.result)));
    const tx = db.transaction(['workoutSessions', 'setLogs', 'gymProfiles'], 'readwrite');
    for (const w of list) {
      const base = { updatedAt: w.date, isDeleted: false };
      if (w.gym === 'sued') tx.objectStore('gymProfiles').put({ ...base, id: 'sued', name: 'Süd', exerciseOverrides: {} });
      tx.objectStore('workoutSessions').put({
        ...base, id: w.id, dateUtc: w.date, type: 'gym', planDayName: 'Beine', gymProfileId: w.gym, isDeload: false, completedAt: w.date,
      });
      w.sets.forEach(([weightKg, reps, rir], k) =>
        tx.objectStore('setLogs').put({
          ...base, id: `${w.id}-${k}`, sessionId: w.id, exerciseId: w.exerciseId, plannedExerciseId: w.exerciseId,
          setIndex: k + 1, setType: 'work', weightKg, reps, ...(rir === undefined ? {} : { rir }),
          e1rmEst: weightKg * (1 + (reps + (rir ?? 2)) / 30),
        })
      );
    }
    await new Promise((r) => (tx.oncomplete = r));
    db.close();
  }, rows);
}

/** „Fortschritt“, and from the overview to one exercise */
async function progress(kilo: Kilo, workouts: Workout[], open: string | null = PRESS) {
  await kilo.firstPage('2026-12-29T12:00:00+01:00');
  await kilo.button('Plan vorschlagen').click();
  await kilo.button('Plan nutzen').click();
  await expect(kilo.page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible();
  await write(kilo.page, workouts);
  await kilo.reload();
  await kilo.button('Fortschritt').click();
  if (open) await kilo.button(new RegExp(`^${open.replace(/[()]/g, '\\$&')}, `)).click();
}

/** Where the points and the line really are, in the units of the picture */
const drawn = (page: Page) =>
  page.locator('figure svg').evaluate((svg: SVGSVGElement) => ({
    height: svg.viewBox.baseVal.height,
    path: svg.querySelector('path[stroke-linejoin]')?.getAttribute('d') ?? '',
    points: [...svg.querySelectorAll('circle')].map((c) => c.cy.baseVal.value),
    labels: [...svg.querySelectorAll('text')].map((t) => t.textContent!.trim()),
  }));

for (const [name, sets, times, exercise] of [
  ['three times the same estimate', three(120, 8, 2), 3, PRESS],
  ['twice the same estimate', three(120, 8, 2), 2, PRESS],
  ['an estimate with decimals', three(62.5, 9, 2), 3, PRESS],
  ['only repetitions', three(0, 9, 2), 3, 'Dips (Brustfokus)'],
] as [string, SetOf[], number, string][]) {
  test(`always the same is a level line in the middle of the picture: ${name}`, async ({ kilo }) => {
    await progress(kilo, [8, 15, 22].slice(0, times).map((on) => ({ on, sets, exercise })), exercise);
    const { path, points, height, labels } = await drawn(kilo.page);
    expect(path).toMatch(/^M[\d.]+ [\d.]+(L[\d.]+ [\d.]+)+$/);
    expect(points).toHaveLength(times);
    expect(new Set(points).size).toBe(1);
    expect(points[0]).toBeGreaterThan(height * 0.25);
    expect(points[0]).toBeLessThan(height * 0.75);
    expect(labels.filter((l) => /^\d+$/.test(l)).length).toBeGreaterThanOrEqual(3);
  });
}

test('what was lifted is said as it was lifted, the estimate as an estimate, and what comes next apart from both', async ({ kilo }) => {
  const { page } = kilo;
  await progress(kilo, [
    { on: 8, sets: three(120, 8, 0) },
    { on: 15, sets: three(120, 8) },
    { on: 22, sets: three(120, 9, 1) },
  ]);
  const strength = page.getByRole('region', { name: 'Kraft' });
  await expect(strength).toContainText(/120\s*kg\s*×\s*9/);
  await expect(strength).toContainText('Bester Satz am 22. Dezember, 1 in Reserve');
  await expect(strength.getByText('Nächstes Mal')).toBeVisible();
  await expect(strength.locator('dl > div').filter({ hasText: 'Am 8. Dezember' }).getByRole('definition')).toHaveText('120 kg × 8');
  await expect(strength).toContainText(/Geschätztes Maximum\s*160\skg, \+8\skg/);
  // One picture, nothing to choose
  await expect(page.getByRole('group', { name: 'Darstellung' })).toHaveCount(0);
  const above = strength.getByText('Geschätztes Maximum');
  const before = await above.boundingBox();
  const curve = (await page.locator('figure svg').boundingBox())!;
  // Said once: another workout answers in the same big number when it is tapped, and nothing moves for it
  await page.locator('figure svg').click({ position: { x: 45, y: curve.height / 2 } });
  await expect(strength).toContainText('Bester Satz am 8. Dezember, 0 in Reserve');
  await expect(strength.locator('.wo-val').first()).toHaveText(/^120\s*kg\s*×\s*8$/);
  await expect(strength).toContainText(/Geschätztes Maximum\s*152\skg/);
  await expect(strength).not.toContainText('+8');
  expect(await above.boundingBox()).toEqual(before);
  // An effort nobody entered is not invented
  await page.locator('figure svg').click({ position: { x: curve.width / 2, y: curve.height / 2 } });
  await expect(strength.getByText('Bester Satz am 15. Dezember', { exact: true })).toBeVisible();
  await kilo.fits();
});

test('after the first workout: what was done and what comes next, the curve from the second on', async ({ kilo }) => {
  const { page } = kilo;
  await progress(kilo, [{ on: 22, sets: three(120, 8, 2) }]);
  const strength = page.getByRole('region', { name: 'Kraft' });
  await expect(strength).toContainText(/120\s*kg\s*×\s*8/);
  await expect(strength.getByText('Nächstes Mal')).toBeVisible();
  await expect(strength.getByText('Ab dem zweiten Training siehst du hier deinen Verlauf.')).toBeVisible();
  await expect(strength.locator('figure')).toHaveCount(0);
  await expect(strength).not.toContainText('Geschätztes Maximum');
  await kilo.fits();
});

test('up and down again is not „gleich“, and nobody is told to do more sets for it', async ({ kilo }) => {
  await progress(kilo, [8, 10, 12, 8].map((reps, i) => ({ on: 1 + 7 * i, sets: three(120, reps, 2) })), null);
  const nothing = () => expect(kilo.page.getByText(/gleich|kein Fortschritt|Zwei Sätze mehr/)).toHaveCount(0);
  const row = kilo.button(/^Beinpresse/);
  await expect(row).toBeVisible();
  await nothing();
  await row.click();
  await expect(kilo.page.getByRole('region', { name: 'Kraft' })).toBeVisible();
  await nothing();
});

test('two gyms: what is said belongs to the curve that is shown', async ({ kilo }) => {
  const { page } = kilo;
  await progress(kilo, [
    ...[1, 8, 15, 22].map((on) => ({ on, sets: three(120, 8, 2) })),
    { on: 26, sets: three(90, 10, 2), gym: 'sued' },
  ]);
  const same = page.getByText('Seit 4 Trainings gleich');
  const gyms = page.getByRole('group', { name: 'Studio wählen' });
  const first = gyms.locator('button').filter({ hasNotText: 'Süd' });
  await expect(gyms).toBeVisible();
  await first.click();
  await expect(same).toBeVisible();
  await gyms.locator('button').filter({ hasText: 'Süd' }).click();
  await expect(kilo.page.getByText('Bester Satz am 26. Dezember, 2 in Reserve')).toBeVisible();
  await expect(kilo.page.getByRole('region', { name: 'Kraft' })).toContainText(/90\s*kg\s*×\s*10/);
  await expect(same).toHaveCount(0);
});

test('over the turn of the year the year is named', async ({ kilo }) => {
  await progress(kilo, [
    { on: '2025-12-30T18:00:00+01:00', sets: three(100, 8, 2) },
    { on: 22, sets: three(120, 8, 2) },
  ]);
  await expect(kilo.page.getByText('Am 30. Dezember 2025')).toBeVisible();
  const { labels } = await drawn(kilo.page);
  expect(labels).toContain('30. Dez. 2025');
  expect(labels).toContain('22. Dez.');
});

test('without weight the repetitions stand there, and a record is about the weight alone', async ({ kilo }) => {
  await progress(kilo, [
    { on: 1, sets: three(0, 8, 2), exercise: 'Dips (Brustfokus)' },
    { on: 22, sets: three(0, 11, 2), exercise: 'Dips (Brustfokus)' },
    ...[2, 9, 16].map((on, i) => ({ on, sets: three(100 + 5 * i, 8, 2) })),
    { on: 23, sets: three(120, 6, 2) },
  ]);
  const strength = kilo.page.getByRole('region', { name: 'Kraft' });
  await expect(strength.locator('dl > div').filter({ hasText: 'Rekord' })).toHaveText(/^Rekord am 23\. Dezember120\skg$/);
  await kilo.button('Zurück').click();
  await kilo.button(/^Dips \(Brustfokus\), 11 Wdh\., \+3 Wdh\. seit dem Anfang$/).click();
  await expect(strength).toContainText(/11\s*Wdh\./);
  await expect(strength.getByRole('definition').last()).toHaveText('8 Wdh.');
  await expect(strength).not.toContainText('Geschätztes Maximum');
  await kilo.fits();
});

test('the exercises stand in the order of the plan, every time', async ({ kilo }) => {
  await kilo.open();
  const names = await kilo.exerciseNames();
  type Day = { isDeleted: boolean; orderIndex: number; exercises: { exerciseId: string; orderIndex: number }[] };
  const days = (await table<Day>(kilo.page, 'planDays')).filter((d) => !d.isDeleted).sort((a, b) => a.orderIndex - b.orderIndex);
  const planned = days.flatMap((d) => [...d.exercises].sort((a, b) => a.orderIndex - b.orderIndex).map((pe) => names.get(pe.exerciseId)!));
  await kilo.button('Fortschritt').click();
  const shown = await kilo.page
    .getByRole('button', { name: /seit dem Anfang|kein Fortschritt/ })
    .evaluateAll((list) => list.map((b) => b.getAttribute('aria-label')!));
  expect(shown.length).toBeGreaterThan(5);
  const order = shown.map((says) => planned.findIndex((name) => says.startsWith(`${name}, `)));
  expect(order).toEqual([...order].sort((a, b) => a - b));
  expect(order).not.toContain(-1);
});
