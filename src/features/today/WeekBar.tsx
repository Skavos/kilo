import { BarPlate, BarSteel } from '../../design/BarPlate';
import { plateHeight } from '../../design/bar';
import type { WeekDaySlot } from '../../engine/weekSchedule';

interface WeekBarProps {
  slots: WeekDaySlot[];
  selectedDateKey: string | null;
  /** Working sets really done, per session */
  setsBySession: Map<string, number>;
  externalLabel: string;
  /** Session that was finished a moment ago: its plate slides onto the bar once */
  freshSessionId?: string;
  onSelect?: (slot: WeekDaySlot) => void;
}

const FULL = 62;

function plannedSets(slot: WeekDaySlot): number {
  return slot.planDay?.exercises.reduce((n, pe) => n + pe.targetSets, 0) ?? 0;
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

/**
 * The training week as a loaded bar, from one edge of the screen to the other like the one of a workout. Every
 * workout is one plate: planned = coloured rim, done = full colour. Its height grows with the number of sets.
 * Tapping a day shows it below.
 */
export function WeekBar({ slots, selectedDateKey, setsBySession, externalLabel, freshSessionId, onSelect }: WeekBarProps) {
  return (
    <div className="relative -mx-4 px-2" role="group" aria-label="Wochenplan Montag bis Sonntag">
      <div className="absolute inset-x-0 bottom-0" style={{ height: FULL }}>
        <BarSteel />
      </div>
      <div className="relative grid grid-cols-7">
        {slots.map((slot) => {
          const session = slot.completedGymSession;
          const isGym = Boolean(session || slot.planDay);
          const isExternal = !isGym && Boolean(slot.externalSlot || slot.isExternalCompleted);
          const sets = session ? setsBySession.get(session.id) ?? 0 : plannedSets(slot);
          const selected = slot.dateKey === selectedDateKey;
          const text = `${slot.weekdayLabel}, ${describe(slot, externalLabel)}`;

          const inner = (
            <>
              <span
                className={`mx-auto min-w-[32px] h-[24px] px-1 inline-flex items-center justify-center rounded-full text-[min(0.875rem,4.4vw)] ${
                  selected || (!onSelect && slot.isToday)
                    ? 'bg-ink text-ground font-bold'
                    : slot.isToday
                      ? 'shadow-[inset_0_0_0_1.5px_var(--color-steel)] font-bold'
                      : 'text-ink-2 font-medium'
                }`}
              >
                {slot.weekdayLabel}
              </span>
              <span
                className="mt-1.5 flex items-center justify-center"
                style={{ height: FULL }}
              >
                {isGym && (
                  <BarPlate
                    width={26}
                    height={Math.round(FULL * plateHeight(sets))}
                    state={session ? 'done' : slot.isPast ? 'open' : 'planned'}
                    className={session && session.id === freshSessionId ? 'animate-load-plate' : ''}
                  />
                )}
                {isExternal && (
                  <BarPlate quiet width={12} height={28} state={slot.isExternalCompleted ? 'done' : slot.isPast ? 'open' : 'planned'} />
                )}
              </span>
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
              className="plain flex flex-col min-w-0 text-center"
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
    </div>
  );
}
