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

async function progress(kilo: Kilo, workouts: Workout[]) {
  await kilo.firstPage('2026-12-29T12:00:00+01:00');
  await kilo.button('Plan vorschlagen').click();
  await kilo.button('Plan nutzen').click();
  await expect(kilo.page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible();
  await write(kilo.page, workouts);
  await kilo.reload();
  await kilo.button('Fortschritt').click();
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
    await progress(kilo, [8, 15, 22].slice(0, times).map((on) => ({ on, sets, exercise })));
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
  const caption = page.locator('figcaption');
  await expect(caption).toContainText('120 kg × 9, 1 in Reserve');
  await expect(caption).toContainText('geschätzt 160 kg');

  await kilo.button('Kraftlinien').click();
  await expect(caption).toContainText('120 kg × 9, 1 in Reserve');
  await expect(caption).not.toContainText('× 8');
  await expect(page.locator('figure svg')).toContainText('Wdh. bei 2 in Reserve');
  // A point of the past answers with its own set, and an effort nobody entered is not invented
  const points = page.locator('figure svg circle[r="20"]');
  await points.nth(0).dispatchEvent('click');
  await expect(caption).toContainText('120 kg × 8, 0 in Reserve');
  await expect(caption).toContainText('8. Dez.');
  await points.nth(1).dispatchEvent('click');
  await expect(caption).toContainText('15. Dez.');
  await expect(caption).toContainText('120 kg × 8');
  await expect(caption).not.toContainText('in Reserve');
  await kilo.fits();
});

test('up and down again is not „gleich“, and nobody is told to do more sets for it', async ({ kilo }) => {
  await progress(kilo, [8, 10, 12, 8].map((reps, i) => ({ on: 1 + 7 * i, sets: three(120, reps, 2) })));
  await expect(kilo.button(/^Beinpresse/)).toBeVisible();
  await expect(kilo.page.getByText(/gleich|Zwei Sätze mehr/)).toHaveCount(0);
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
  await expect(kilo.page.locator('figcaption')).toContainText('90 kg');
  await expect(same).toHaveCount(0);
});

test('over the turn of the year the year is named', async ({ kilo }) => {
  await progress(kilo, [
    { on: '2025-12-30T18:00:00+01:00', sets: three(100, 8, 2) },
    { on: 22, sets: three(120, 8, 2) },
  ]);
  await expect(kilo.page.getByText('seit 30. Dezember 2025')).toBeVisible();
  const { labels } = await drawn(kilo.page);
  expect(labels).toContain('30. Dez. 2025');
  expect(labels).toContain('22. Dez.');
});
