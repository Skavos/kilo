import { describe, expect, it } from 'vitest';
import {
  getRecentScheduledExternalBanner,
  latestExternalForDate,
  planExternalWrite,
  resolveEffectiveExternalEvents,
  toLocalDateKey,
} from '../externalLoad';
import type { AppSettings, ExternalIntensity, WorkoutSession } from '../../types/domain';

const settings: AppSettings = {
  id: 'default',
  weeklyGymTarget: 4,
  enableExternalLoad: true,
  externalLoadLabel: 'BJJ',
  weeklyExternalTarget: 2,
  defaultExternalIntensity: 'hard_sparring',
  plannedExternalSchedule: [{ dayOfWeek: 0, timeLabel: '18:00–20:00' }], // Sunday
  pauseRanges: [],
  wakeLockEnabled: true,
  soundEnabled: true,
  hapticsEnabled: true,
  notificationsEnabled: false,
  defaultWarmupRestSec: 45,
  defaultIsolationRestSec: 75,
  defaultCompoundRestSec: 150,
  updatedAt: '',
  isDeleted: false,
};

const sunday = new Date(2026, 11, 20, 18, 0, 0);
const sundayKey = toLocalDateKey(sunday);
const mondayMorning = new Date(2026, 11, 21, 10, 0, 0);

function entry(id: string, intensity: ExternalIntensity, updatedAt: string, extra: Partial<WorkoutSession> = {}): WorkoutSession {
  return {
    id,
    dateUtc: sunday.toISOString(),
    type: 'external_load',
    externalIntensity: intensity,
    isDeload: false,
    completedAt: sunday.toISOString(),
    updatedAt,
    isDeleted: false,
    ...extra,
  };
}

describe('BJJ: Frage auf „Heute“', () => {
  it('asks the day after – with the default counting until then', () => {
    const banner = getRecentScheduledExternalBanner([], settings, mondayMorning);
    expect(banner).toMatchObject({ dateKey: sundayKey, isToday: false, defaultIntensity: 'hard_sparring' });
    expect(resolveEffectiveExternalEvents([], settings, mondayMorning, 7)[0]?.intensity).toBe('hard_sparring');
  });

  it('never asks again once answered – whatever the answer (also the default)', () => {
    for (const intensity of ['hard_sparring', 'light_tech', 'skipped'] as const) {
      const answered = [entry('a', intensity, '2026-12-21T09:00:00Z')];
      expect(getRecentScheduledExternalBanner(answered, settings, mondayMorning)).toBeNull();
    }
  });

  it('asks again after the answer was removed (deleted entry)', () => {
    const removed = [entry('a', 'light_tech', '2026-12-21T09:00:00Z', { isDeleted: true })];
    expect(getRecentScheduledExternalBanner(removed, settings, mondayMorning)).not.toBeNull();
  });
});

describe('BJJ: ein Eintrag pro Tag', () => {
  const dupes = [
    entry('old', 'skipped', '2026-12-21T08:00:00Z'),
    entry('new', 'light_tech', '2026-12-21T08:00:05Z'),
  ];

  it('reads the latest entry everywhere the same way', () => {
    expect(latestExternalForDate(dupes, sundayKey)?.id).toBe('new');
    const ev = resolveEffectiveExternalEvents(dupes, settings, mondayMorning, 7);
    expect(ev.find((e) => e.dateKey === sundayKey)?.intensity).toBe('light_tech');
  });

  it('writing keeps exactly one entry and cleans up duplicates', () => {
    expect(planExternalWrite(dupes, sundayKey, 'hard_sparring')).toEqual({ kind: 'update', id: 'new', deleteIds: ['old'] });
    expect(planExternalWrite(dupes, sundayKey, null)).toEqual({ kind: 'delete', deleteIds: ['new', 'old'] });
    expect(planExternalWrite([], sundayKey, 'light_tech')).toEqual({ kind: 'create', deleteIds: [] });
    expect(planExternalWrite([], sundayKey, null)).toEqual({ kind: 'none' });
  });
});
