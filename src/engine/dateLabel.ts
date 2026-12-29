/**
 * A day in the past: „8. Dezember“, and as soon as it is not from this year with it, „30. Dezember 2025“.
 * Without the year a day from last winter reads like one of this month.
 */
export function pastDayDe(date: Date, month: 'long' | 'short' = 'long', now: Date = new Date()): string {
  const year = date.getFullYear() === now.getFullYear() ? {} : ({ year: 'numeric' } as const);
  return new Intl.DateTimeFormat('de-DE', { day: 'numeric', month, ...year }).format(date);
}
