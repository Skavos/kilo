import { Disc, type DayState } from '../../design/Disc';
import type { WeekDaySlot } from '../../engine/weekSchedule';

interface WeekDaysProps {
  slots: WeekDaySlot[];
  selectedDateKey: string | null;
  externalLabel: string;
  /** Session that was finished a moment ago: its plate lands in the week once */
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

/** The training week: one plate for every day something lies on, a dot for a free one. Tapping a day shows it below. */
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

        const inner = (
          <>
            <span
              className={`mx-auto min-w-[34px] h-[26px] px-1 inline-flex items-center justify-center rounded-full text-[min(0.9375rem,4.4vw)] ${
                selected
                  ? 'bg-ink text-ground font-bold'
                  : slot.isToday
                    ? 'shadow-[inset_0_0_0_1.5px_var(--color-ink)] font-bold'
                    : 'text-ink-2'
              }`}
            >
              {slot.weekdayLabel}
            </span>
            <Disc
              state={state}
              sport={isSport}
              size={38}
              className={`mx-auto mt-2 max-w-full ${session && session.id === freshSessionId ? 'animate-load-plate' : ''}`}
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
            className="plain flex flex-col min-w-0 pb-1 text-center"
          >
            {inner}
          </button>
        ) : (
          <span key={slot.dateKey} className="flex flex-col min-w-0 text-center">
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
