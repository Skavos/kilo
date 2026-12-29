import { BarPlate, BarSteel } from '../../design/BarPlate';
import { tagStyle } from '../../design/tags';
import { WEEKDAYS_MON_TO_SUN } from '../../engine/weekSchedule';
import { DAY_OF_WEEK_LABELS } from '../../types/domain';

const NAMES = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

interface WeekdayPickerProps {
  /** Chosen weekdays, 0 = Sunday */
  value: number[];
  onChange: (weekdays: number[]) => void;
}

/** The same bar as on „Heute“: a tap on a day loads its plate or takes it off again */
export function WeekdayPicker({ value, onChange }: WeekdayPickerProps) {
  const chosen = WEEKDAYS_MON_TO_SUN.filter((wd) => value.includes(wd));
  return (
    <div className="relative" role="group" aria-label="Trainingstage">
      <div className="absolute inset-x-0" style={{ top: 56, height: 72 }}>
        <BarSteel />
      </div>
      <div className="relative grid grid-cols-7 gap-1">
        {WEEKDAYS_MON_TO_SUN.map((wd) => {
          const rank = chosen.indexOf(wd);
          const on = rank >= 0;
          return (
            <button
              key={wd}
              type="button"
              aria-pressed={on}
              aria-label={NAMES[wd]}
              onClick={() => onChange(on ? value.filter((d) => d !== wd) : [...value, wd])}
              className="min-w-0"
            >
              <span
                className={`h-11 flex items-center justify-center rounded-[3px] text-[min(1rem,4.6vw)] font-medium ${on ? 'seg-on' : 'seg-off'}`}
              >
                {DAY_OF_WEEK_LABELS[wd]}
              </span>
              <span className="mt-3 h-[72px] flex items-center justify-center" style={tagStyle(rank)}>
                {on && <BarPlate width={27} height={52} state="planned" className="animate-load-plate" />}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
