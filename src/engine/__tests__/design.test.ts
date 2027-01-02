import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { SetLog, WorkoutSession } from '../../types/domain';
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

const SURFACES = ['ground', 'surface', 'tile', 'raised'];

describe('Gestaltung: Kontraste', () => {
  it('text is at least 4.5:1 on every surface it is used on', () => {
    for (const text of ['ink', 'ink-2', 'kg', 'reps', 'gold']) {
      for (const bg of SURFACES) expect(contrast(token(text), token(bg)), `${text} auf ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('outlines and small signs are at least 3:1', () => {
    for (const bg of SURFACES) expect(contrast(token('steel'), token(bg)), bg).toBeGreaterThanOrEqual(3);
  });
  it('the plates: a rim can be seen on the ground, and white can be read on a full one', () => {
    expect(contrast(token('wine'), token('ground'))).toBeGreaterThanOrEqual(3);
    expect(contrast('#ffffff', token('wine'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('kg-open'), token('kg-disc'))).toBeGreaterThanOrEqual(3);
  });
  it('the week: the date can be read on every kind of day, and a planned day differs by more than its tint', () => {
    for (const bg of ['wine-dim', 'raised-2']) expect(contrast(token('ink'), token(bg)), bg).toBeGreaterThanOrEqual(7);
    expect(contrast(token('ink-2'), token('tile'))).toBeGreaterThanOrEqual(4.5);
    // The tint alone is too weak to say it (WCAG 1.4.11): a free day is also grey and thin, a planned one white and bold
    expect(css).toMatch(/\.day-mark\[data-day='free'\] \{ color: var\(--color-ink-2\); font-weight: 400; \}/);
  });
  it('the coloured surfaces: their own text and white can be read, and what is chosen stands out', () => {
    expect(contrast(token('kg'), token('kg-tile'))).toBeGreaterThanOrEqual(7);
    expect(contrast(token('reps'), token('reps-tile'))).toBeGreaterThanOrEqual(7);
    expect(contrast('#ffffff', token('reps-fill'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('wine'), token('kg-tile'))).toBeGreaterThanOrEqual(2.4);
    expect(contrast(token('reps-fill'), token('reps-tile'))).toBeGreaterThanOrEqual(2.4);
  });
  it('the rest: the clock can be read on both levels, and the button on its green', () => {
    for (const bg of ['rest-tile', 'rest-level']) {
      expect(contrast(token('ink'), token(bg)), bg).toBeGreaterThanOrEqual(7);
      expect(contrast(token('rest'), token(bg)), bg).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast('#ffffff', token('rest-fill'))).toBeGreaterThanOrEqual(4.5);
  });
});

describe('Wochen im Rückblick', () => {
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
      [set('1', 'a'), set('2', 'a'), set('3', 'a', 'warmup'), { ...set('4', 'a'), reps: 0 }],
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
