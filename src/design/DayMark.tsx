import type { CSSProperties } from 'react';
import { Glyph } from './Glyph';

export type DayState = 'planned' | 'done' | 'open' | 'free';

/**
 * One day as in any calendar: its date. Tinted is planned, full with a tick is done, a thin rim was planned and is
 * still open, a bare number is a free day. Another sport is light instead of wine. Looks in index.css (`.day-mark`).
 */
export function DayMark({ state, sport = false, date, className = '', style }: { state: DayState; sport?: boolean; date: number; className?: string; style?: CSSProperties }) {
  return (
    <span aria-hidden="true" data-day={state} data-sport={sport || undefined} className={`day-mark ${className}`} style={style}>
      {state === 'done' ? <Glyph name="check" size="58%" weight={3.2} /> : date}
    </span>
  );
}
