import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { plateHeight } from '../../design/bar';
import type { SetLog, WorkoutSession } from '../../types/domain';
import { calculateRirAdjustedE1rm, type ExerciseSessionPoint } from '../plateau';
import { buildStrengthMap, normalisedReps, weightForReps } from '../strengthMap';
import { buildWeekHistory } from '../weekHistory';

const lum = (hex: string) => {
  const c = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const css = readFileSync(new URL('../../index.css', import.meta.url), 'utf8');
const token = (name: string) => {
  const m = css.match(new RegExp(`--color-${name}: (#[0-9a-f]{6})`));
  if (!m) throw new Error(`Token ${name} fehlt`);
  return m[1];
};

describe('Gestaltung: Kontraste', () => {
  it('text is at least 4.5:1 on every surface it is used on', () => {
    for (const text of ['ink', 'ink-2', 'ink-3']) {
      for (const bg of ['ground', 'surface', 'raised']) {
        expect(contrast(token(text), token(bg)), `${text} auf ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
  it('outlines of controls are at least 3:1', () => {
    expect(contrast(token('line-strong'), token('ground'))).toBeGreaterThanOrEqual(3);
    expect(contrast(token('line-strong'), token('surface'))).toBeGreaterThanOrEqual(3);
  });
  it('burgundy: a thin rim can be seen on the iron, and text on it can be read', () => {
    for (const bg of ['ground', 'surface']) expect(contrast(token('wine'), token(bg)), bg).toBeGreaterThanOrEqual(bg === 'ground' ? 3 : 2.7);
    expect(contrast('#ffffff', token('wine'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('ink'), token('wine'))).toBeGreaterThanOrEqual(4.5);
  });
  it('the rest: text and plates stand out while it runs and once it is over', () => {
    const lighter = (share: number) =>
      '#' + [1, 3, 5].map((i) => Math.round(parseInt(token('wine-deep').slice(i, i + 2), 16) * share + 255 * (1 - share)).toString(16).padStart(2, '0')).join('');
    for (const bg of ['wine-deep', 'wine-dark']) {
      expect(contrast(token('ink'), token(bg)), bg).toBeGreaterThanOrEqual(7);
      expect(contrast(token('gold'), token(bg)), `Gold auf ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
    // As in workout.css: --iron 55 %, --rod 75 %
    expect(contrast(lighter(0.55), token('wine-deep'))).toBeGreaterThanOrEqual(3);
  });
  it('gold, only for records: readable, and not to be mixed up with the rest', () => {
    for (const bg of ['ground', 'surface', 'raised']) expect(contrast(token('gold'), token(bg)), bg).toBeGreaterThanOrEqual(4.5);
  });
  it('more sets make a taller plate', () => {
    expect(plateHeight(23)).toBeGreaterThan(plateHeight(10));
    expect(plateHeight(99)).toBe(1);
  });
});

const point = (n: number, weightKg: number, reps: number, rir?: number): ExerciseSessionPoint => ({
  sessionId: `s${n}`,
  dateUtc: `2026-11-${String(n).padStart(2, '0')}T17:00:00.000Z`,
  bestE1rm: calculateRirAdjustedE1rm(weightKg, reps, rir),
  bestWeightKg: weightKg,
  bestReps: reps,
  isCalibrated: true,
  topWeightKg: weightKg,
  avgWeightKg: weightKg,
  avgReps: reps,
});

describe('Kraftlinien', () => {
  it('a point lies exactly on the line of its own estimated maximum', () => {
    const p = point(1, 80, 10, 2);
    expect(normalisedReps(p)).toBeCloseTo(10, 1);
    expect(weightForReps(p.bestE1rm, 10)).toBeCloseTo(80, 1);
    // Stopped with 3 in reserve instead of 2 counts like one more repetition
    expect(normalisedReps(point(2, 80, 10, 3))).toBeCloseTo(11, 1);
  });
  it('more repetitions or more weight both lead to a higher line', () => {
    expect(point(1, 80, 11).bestE1rm).toBeGreaterThan(point(1, 80, 10).bestE1rm);
    expect(point(1, 82.5, 10).bestE1rm).toBeGreaterThan(point(1, 80, 10).bestE1rm);
  });
  it('keeps every point and the next target inside the map', () => {
    const map = buildStrengthMap([point(1, 70, 8), point(3, 70, 12), point(9, 75, 9)], {
      target: { weightKg: 80, reps: 8 },
    })!;
    for (const p of [...map.points, { reps: 8, weightKg: 80 }]) {
      expect(p.reps).toBeGreaterThan(map.repsDomain[0]);
      expect(p.reps).toBeLessThan(map.repsDomain[1]);
      expect(p.weightKg).toBeGreaterThan(map.weightDomain[0]);
      expect(p.weightKg).toBeLessThan(map.weightDomain[1]);
    }
    expect(map.levels.length).toBeGreaterThanOrEqual(4);
    expect(map.levels.length).toBeLessThanOrEqual(10);
    expect(map.latest.sessionId).toBe('s9');
  });
  it('works with one session and refuses bodyweight only', () => {
    expect(buildStrengthMap([point(1, 40, 8)])?.points).toHaveLength(1);
    expect(buildStrengthMap([{ ...point(1, 40, 8), bestWeightKg: 0, bestE1rm: 0 }])).toBeNull();
  });
});

describe('Wochen auf der Stange', () => {
  const gym = (id: string, date: Date, extra: Partial<WorkoutSession> = {}): WorkoutSession => ({
    id,
    dateUtc: date.toISOString(),
    type: 'gym',
    isDeload: false,
    completedAt: date.toISOString(),
    updatedAt: '',
    isDeleted: false,
    ...extra,
  });
  const set = (id: string, sessionId: string, setType: SetLog['setType'] = 'work'): SetLog => ({
    id,
    sessionId,
    exerciseId: 'e',
    plannedExerciseId: 'e',
    setIndex: 1,
    setType,
    weightKg: 50,
    reps: 8,
    e1rmEst: 60,
    updatedAt: '',
    isDeleted: false,
  });
  it('counts completed sessions per Mon–Sun week, keeps empty weeks as an empty bar', () => {
    const now = new Date(2026, 11, 18, 12);
    const rows = buildWeekHistory(
      [
        gym('a', new Date(2026, 11, 14, 18)), // Mo dieser Woche
        gym('b', new Date(2026, 10, 29, 18)), // So, drei Wochen davor
        gym('open', new Date(2026, 11, 15, 18), { completedAt: undefined }),
        gym('gone', new Date(2026, 11, 16, 18), { isDeleted: true }),
        gym('bjj', new Date(2026, 11, 17, 18), { type: 'external_load', externalIntensity: 'light_tech', completedAt: undefined }),
        gym('skip', new Date(2026, 11, 13, 12), { type: 'external_load', externalIntensity: 'skipped', completedAt: undefined }),
      ],
      [set('1', 'a'), set('2', 'a'), set('3', 'a', 'warmup')],
      now
    );
    expect(rows.map((r) => [r.weekStartKey, r.gymCount])).toEqual([
      ['2026-12-14', 1],
      ['2026-12-07', 0],
      ['2026-11-30', 0],
      ['2026-11-23', 1],
    ]);
    expect(rows[0].isCurrent).toBe(true);
    expect(rows[0].entries.map((e) => [e.session.id, e.column, e.workSets])).toEqual([
      ['a', 0, 2],
      ['bjj', 3, 0],
    ]);
    expect(rows[3].entries[0].column).toBe(6);
  });
  it('is empty before the first workout', () => {
    expect(buildWeekHistory([], [])).toEqual([]);
  });
});
