import type { SetLog, WorkoutSession } from '../types/domain';
import { toLocalDateKey } from './externalLoad';
import { wasLifted } from './lastSession';
import { getMondayOfWeek } from './weekSchedule';

export interface WeekHistoryEntry {
  session: WorkoutSession;
  /** 0 = Monday … 6 = Sunday */
  column: number;
  workSets: number;
}

export interface WeekHistoryRow {
  weekStartKey: string;
  monday: Date;
  isCurrent: boolean;
  entries: WeekHistoryEntry[];
  gymCount: number;
}

/** Failed attempts stay in the log, but never make a plate taller. */
export function countWorkSets(setLogs: readonly SetLog[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const l of setLogs) {
    if (l.isDeleted || l.setType !== 'work' || !wasLifted(l)) continue;
    counts.set(l.sessionId, (counts.get(l.sessionId) ?? 0) + 1);
  }
  return counts;
}

/**
 * All training weeks (Mon–Sun), newest first, without gaps: a week without training is an
 * empty bar, nothing more. Starts at the first logged session.
 */
export function buildWeekHistory(
  sessions: WorkoutSession[],
  setLogs: SetLog[],
  now: Date = new Date()
): WeekHistoryRow[] {
  const setsBySession = countWorkSets(setLogs);

  const byWeek = new Map<string, WeekHistoryEntry[]>();
  let oldest: Date | undefined;
  for (const session of sessions) {
    if (session.isDeleted) continue;
    const counts =
      session.type === 'gym'
        ? Boolean(session.completedAt)
        : session.externalIntensity !== undefined && session.externalIntensity !== 'skipped';
    if (!counts) continue;
    const date = new Date(session.dateUtc);
    const monday = getMondayOfWeek(date);
    if (!oldest || monday < oldest) oldest = monday;
    const key = toLocalDateKey(monday);
    const list = byWeek.get(key) ?? [];
    list.push({
      session,
      column: (date.getDay() + 6) % 7,
      workSets: setsBySession.get(session.id) ?? 0,
    });
    byWeek.set(key, list);
  }
  if (!oldest) return [];

  const rows: WeekHistoryRow[] = [];
  const current = getMondayOfWeek(now);
  const cursor = new Date(current);
  while (cursor >= oldest) {
    const weekStartKey = toLocalDateKey(cursor);
    const entries = (byWeek.get(weekStartKey) ?? []).sort((a, b) =>
      a.session.dateUtc.localeCompare(b.session.dateUtc)
    );
    rows.push({
      weekStartKey,
      monday: new Date(cursor),
      isCurrent: cursor.getTime() === current.getTime(),
      entries,
      gymCount: entries.filter((e) => e.session.type === 'gym').length,
    });
    cursor.setDate(cursor.getDate() - 7);
  }
  return rows;
}
