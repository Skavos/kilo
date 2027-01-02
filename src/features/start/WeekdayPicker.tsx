import { WEEKDAYS_MON_TO_SUN } from '../../engine/weekSchedule';
import { DAY_OF_WEEK_LABELS } from '../../types/domain';

const NAMES = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

interface WeekdayPickerProps {
  /** Chosen weekdays, 0 = Sunday */
  value: number[];
  onChange: (weekdays: number[]) => void;
}

/** The week from Monday to Sunday, any number of days. What is chosen is light, as in every other choice */
export function WeekdayPicker({ value, onChange }: WeekdayPickerProps) {
  return (
    <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Trainingstage">
      {WEEKDAYS_MON_TO_SUN.map((wd) => {
        const on = value.includes(wd);
        return (
          <button
            key={wd}
            type="button"
            aria-pressed={on}
            aria-label={NAMES[wd]}
            onClick={() => onChange(on ? value.filter((d) => d !== wd) : [...value, wd])}
            className={`min-w-0 min-h-[56px] rounded-lg text-[min(1.0625rem,4.8vw)] font-bold ${on ? 'seg-on' : 'bg-tile'}`}
          >
            {DAY_OF_WEEK_LABELS[wd]}
          </button>
        );
      })}
    </div>
  );
}
