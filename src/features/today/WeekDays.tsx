import { DayMark, type DayState } from '../../design/DayMark';
import { dateFromKey } from '../../engine/externalLoad';
import type { WeekDaySlot } from '../../engine/weekSchedule';

interface WeekDaysProps {
  slots: WeekDaySlot[];
  selectedDateKey: string | null;
  externalLabel: string;
  /** Session that was finished a moment ago: it lands in the week once */
  freshSessionId?: string;
  onSelect?: (slot: WeekDaySlot) => void;
}

function describe(slot: WeekDaySlot, externalLabel: string): string {
  if (slot.completedGymSession) {
    return `${slot.completedGymSession.planDayName ?? 'Training'}, erledigt`;
  }
  if (slot.planDay) {
    return `${slot.planDay.name}, ${slot.isPast ? 'offen' : 'geplant'}`;
  }
  if (slot.isExternalCompleted) return `${externalLabel}, erledigt`;
  if (slot.externalSlot) return `${externalLabel}, ${slot.isPast ? 'ausgefallen' : 'geplant'}`;
  return 'frei';
}

/** The training week as a calendar shows it. The day one looks at lies on a surface, today has a light name. */
export function WeekDays({ slots, selectedDateKey, externalLabel, freshSessionId, onSelect }: WeekDaysProps) {
  return (
    <div className="grid grid-cols-7" role="group" aria-label="Wochenplan Montag bis Sonntag">
      {slots.map((slot) => {
        const session = slot.completedGymSession;
        const isGym = Boolean(session || slot.planDay);
        const isSport = !isGym && Boolean(slot.externalSlot || slot.isExternalCompleted);
        const state: DayState =
          !isGym && !isSport ? 'free' : session || (isSport && slot.isExternalCompleted) ? 'done' : slot.isPast ? 'open' : 'planned';
        const selected = onSelect ? slot.dateKey === selectedDateKey : slot.isToday;
        const text = `${slot.weekdayLabel}, ${describe(slot, externalLabel)}`;

        const column = `flex flex-col items-center min-w-0 pt-1.5 pb-2 gap-1.5 rounded-lg text-center ${selected ? 'bg-tile' : ''}`;
        const inner = (
          <>
            <span className={`text-[min(0.9375rem,4.4vw)] leading-tight ${selected || slot.isToday ? 'font-bold' : 'text-ink-2'}`}>{slot.weekdayLabel}</span>
            <DayMark
              state={state}
              sport={isSport}
              date={dateFromKey(slot.dateKey).getDate()}
              className={session && session.id === freshSessionId ? 'animate-land' : ''}
            />
          </>
        );

        return onSelect ? (
          <button
            key={slot.dateKey}
            type="button"
            onClick={() => onSelect(slot)}
            aria-current={slot.isToday ? 'date' : undefined}
            aria-pressed={selected}
            aria-label={text}
            className={`plain ${column}`}
          >
            {inner}
          </button>
        ) : (
          <span key={slot.dateKey} className={column}>
            <span className="sr-only">{text}</span>
            <span aria-hidden="true" className="contents">
              {inner}
            </span>
          </span>
        );
      })}
    </div>
  );
}
