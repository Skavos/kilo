/** From setting off until the tick of today touches the week: 60 % of 520 ms (`land` in index.css) */
export const DAY_MS = 312;
/** The same for the tick of an exercise: half of 240 ms (`tick-in`) */
export const TICK_MS = 120;

export interface Landing {
  /** When the tick of each exercise is there, from top to bottom (ms) */
  ticks: number[];
  /** When the day is ticked off in the week */
  day: number;
}

/** The end of a workout: one exercise after the other is ticked off, and last the day. However many, it does not take long */
export function landing(exercises: number): Landing {
  const beat = Math.min(150, 1100 / Math.max(1, exercises));
  const ticks = Array.from({ length: exercises }, (_, i) => Math.round(300 + i * beat));
  return { ticks, day: (ticks.at(-1) ?? 100) + 260 };
}
