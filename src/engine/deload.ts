import { toLocalDateKey } from './externalLoad';

/** A lighter week the user switched on: every workout in it is planned as a deload. */
export interface DeloadWeek {
  /** First and last day, YYYY-MM-DD, both included */
  start: string;
  end: string;
}

export const DELOAD_WEEK_DAYS = 7;

export function startDeloadWeek(now: Date = new Date()): DeloadWeek {
  const last = new Date(now.getFullYear(), now.getMonth(), now.getDate() + DELOAD_WEEK_DAYS - 1);
  return { start: toLocalDateKey(now), end: toLocalDateKey(last) };
}

export function isDeloadDay(week: DeloadWeek | undefined, dateKey: string): boolean {
  return week !== undefined && dateKey >= week.start && dateKey <= week.end;
}

/** Half the sets, never more than two and at least one. */
export function deloadSetCount(sets: number): number {
  return sets <= 0 ? 0 : Math.max(1, Math.min(2, Math.round(sets * 0.5)));
}
