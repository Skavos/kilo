import { BarPlate, BarSteel } from '../../design/BarPlate';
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
  return (
    <div className="relative -mx-4 px-4" role="group" aria-label="Trainingstage">
      <div className="absolute inset-x-0 bottom-0 h-[62px]">
        <BarSteel />
      </div>
      <div className="relative grid grid-cols-7 gap-1">
        {WEEKDAYS_MON_TO_SUN.map((wd) => {
          const on = value.includes(wd);
          return (
            <button
              key={wd}
              type="button"
              aria-pressed={on}
              aria-label={NAMES[wd]}
              onClick={() => onChange(on ? value.filter((d) => d !== wd) : [...value, wd])}
              className="plain min-w-0"
            >
              <span
                className={`h-11 flex items-center justify-center rounded-md text-[min(1rem,4.6vw)] ${on ? 'seg-on' : 'seg-off bg-track'}`}
              >
                {DAY_OF_WEEK_LABELS[wd]}
              </span>
              <span className="mt-2 h-[62px] flex items-center justify-center">
                {on && <BarPlate width={26} height={48} state="planned" className="animate-load-plate" />}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
