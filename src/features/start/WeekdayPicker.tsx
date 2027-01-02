import { useState } from 'react';
import { Disc } from '../../design/Disc';
import { WEEKDAYS_MON_TO_SUN } from '../../engine/weekSchedule';
import { DAY_OF_WEEK_LABELS } from '../../types/domain';

const NAMES = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

interface WeekdayPickerProps {
  /** Chosen weekdays, 0 = Sunday */
  value: number[];
  onChange: (weekdays: number[]) => void;
}

/** The same week as on „Heute“: a tap on a day puts its plate there or takes it away again */
export function WeekdayPicker({ value, onChange }: WeekdayPickerProps) {
  /** Only what was just tapped moves */
  const [tapped, setTapped] = useState<number>();
  return (
    <div className="grid grid-cols-7 gap-1.5 -mx-1" role="group" aria-label="Trainingstage">
      {WEEKDAYS_MON_TO_SUN.map((wd) => {
        const on = value.includes(wd);
        return (
          <button
            key={wd}
            type="button"
            aria-pressed={on}
            aria-label={NAMES[wd]}
            onClick={() => {
              setTapped(wd);
              onChange(on ? value.filter((d) => d !== wd) : [...value, wd]);
            }}
            className="tile min-w-0 rounded-lg pt-3 pb-3.5 grid justify-items-center gap-3"
          >
            <span className={`text-[min(1rem,4.6vw)] leading-none ${on ? 'font-bold' : 'text-ink-2'}`}>{DAY_OF_WEEK_LABELS[wd]}</span>
            <Disc key={String(on)} size={38} state={on ? 'planned' : 'free'} className={`max-w-[88%] ${on && tapped === wd ? 'animate-load-plate [--load-after:0ms]' : ''}`} />
          </button>
        );
      })}
    </div>
  );
}
