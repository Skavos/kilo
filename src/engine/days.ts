/**
 * Calendar days between two moments, on the clock of the phone. Not blocks of 24 hours: somebody who trains on
 * Monday evening and two weeks later on Monday afternoon was away for 14 days, also when the clocks change.
 */
export function calendarDays(from: Date, to: Date): number {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((day(to) - day(from)) / 86_400_000);
}
