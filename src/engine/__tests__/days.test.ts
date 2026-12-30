import { describe, expect, it, vi } from 'vitest';
import { db } from '../../db/database';
import { calendarDays } from '../days';
import { exportSetLogsAsCsv } from '../fitnotesImport';
import { trainingBreakDays } from '../lastSession';
import { daysSinceLastGym } from '../volume';
import type { Exercise, SetLog, WorkoutSession } from '../../types/domain';

/** Local times without a zone: the tests run on the clock of whoever starts them, just like Kilo */
const session = (id: string, at: Date): WorkoutSession => ({
  id, dateUtc: at.toISOString(), type: 'gym', isDeload: false, completedAt: at.toISOString(), updatedAt: at.toISOString(), isDeleted: false,
});
const log = (sessionId: string): SetLog => ({
  id: `${sessionId}-1`, sessionId, exerciseId: 'x', plannedExerciseId: 'x', setIndex: 1, setType: 'work',
  weightKg: 60, reps: 8, e1rmEst: 76, updatedAt: '', isDeleted: false,
});

describe('days are days of the calendar', () => {
  it.each([
    ['same time of day', new Date(2026, 2, 2, 18), new Date(2026, 2, 16, 18), 14],
    ['two hours earlier', new Date(2026, 2, 2, 19), new Date(2026, 2, 16, 17), 14],
    ['over the change of the clocks', new Date(2026, 2, 22, 18), new Date(2026, 3, 5, 18), 14],
    ['evening to early morning', new Date(2026, 2, 2, 23, 50), new Date(2026, 2, 3, 0, 10), 1],
    ['same day', new Date(2026, 2, 2, 0, 10), new Date(2026, 2, 2, 23, 50), 0],
    ['over the year', new Date(2025, 11, 31, 20), new Date(2026, 0, 1, 8), 1],
  ])('%s', (_, from, to, days) => {
    expect(calendarDays(from, to)).toBe(days);
    // „Heute steigt noch kein Gewicht“ and the weight itself must count the same
    const s = session('a', from);
    expect(trainingBreakDays([log('a')], new Map([['a', s]]), to)).toBe(days);
    expect(daysSinceLastGym([s], to)).toBe(days);
  });

  it('a workout shortly after midnight is exported on its own day', async () => {
    const s = session('a', new Date(2026, 6, 10, 0, 20));
    vi.spyOn(db.workoutSessions, 'toArray').mockResolvedValue([s]);
    vi.spyOn(db.setLogs, 'toArray').mockResolvedValue([log('a')]);
    vi.spyOn(db.exercises, 'toArray').mockResolvedValue([{ id: 'x', name: 'Beinpresse' } as Exercise]);
    const csv = await exportSetLogsAsCsv();
    expect(csv.split('\n')[1]).toMatch(/^"?2026-07-10/);
  });
});
