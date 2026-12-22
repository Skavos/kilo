import { BarPlate, BarSteel } from '../../design/BarPlate';
import { plateHeight } from '../../design/bar';
import { tagStyle } from '../../design/tags';
import type { WeekDaySlot } from '../../engine/weekSchedule';

interface WeekBarProps {
  slots: WeekDaySlot[];
  selectedDateKey: string | null;
  dayOrder: Map<string, number>;
  /** Working sets really done, per session */
  setsBySession: Map<string, number>;
  externalLabel: string;
  weekGymDone: number;
  weeklyTarget: number;
  /** Session that was finished a moment ago: its plate slides onto the bar once */
  freshSessionId?: string;
  onSelect?: (slot: WeekDaySlot) => void;
}

const FULL = 72;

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
 * The training week as a loaded barbell. Every workout pushes one plate onto the bar:
 * planned = coloured rim, done = full colour. Its height grows with the number of sets.
 * Calendar, weekly goal and history of the week in one picture.
 */
export function WeekBar({
  slots,
  selectedDateKey,
  dayOrder,
  setsBySession,
  externalLabel,
  weekGymDone,
  weeklyTarget,
  freshSessionId,
  onSelect,
}: WeekBarProps) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-[0.9375rem]">
        <span className="text-ink-2">Diese Woche</span>
        <span className="tabular-nums">
          <strong className="font-bold">{weekGymDone}</strong>
          <span className="text-ink-2"> von {weeklyTarget} Trainings</span>
        </span>
      </div>

      <div className="relative mt-2" role="group" aria-label="Wochenplan Montag bis Sonntag">
        <div className="absolute inset-x-0" style={{ top: 34, height: FULL }}>
          <BarSteel />
        </div>

        <div className="relative grid grid-cols-7">
          {slots.map((slot) => {
            const session = slot.completedGymSession;
            const planDayId = session ? session.planDayId : slot.planDay?.id;
            const isGym = Boolean(session || slot.planDay);
            const isExternal = !isGym && Boolean(slot.externalSlot || slot.isExternalCompleted);
            const sets = session ? setsBySession.get(session.id) ?? 0 : plannedSets(slot);
            const selected = slot.dateKey === selectedDateKey;
            const label = isGym || isExternal ? slot.shortLabel : '';
            const text = `${slot.weekdayLabel}${label ? ` ${label}` : ''}, ${describe(slot, externalLabel)}`;

            const inner = (
              <>
                <span
                  className={`mx-auto min-w-[26px] h-[22px] px-1 inline-flex items-center justify-center rounded-[3px] text-[min(0.875rem,4.4vw)] ${
                    slot.isToday ? 'bg-ink text-ground font-bold' : 'text-ink-2 font-medium'
                  }`}
                >
                  {slot.weekdayLabel}
                </span>
                <span
                  className="mt-3 flex items-center justify-center"
                  style={{ height: FULL, ...tagStyle(planDayId ? dayOrder.get(planDayId) : undefined) }}
                >
                  {isGym && (
                    <BarPlate
                      width={27}
                      height={Math.round(FULL * plateHeight(sets))}
                      state={session ? 'done' : slot.isPast ? 'open' : 'planned'}
                      className={session && session.id === freshSessionId ? 'animate-load-plate' : ''}
                    />
                  )}
                  {isExternal && (
                    <span style={{ '--tag': 'var(--color-ink)' } as React.CSSProperties}>
                      <BarPlate
                        width={12}
                        height={30}
                        state={slot.isExternalCompleted ? 'done' : slot.isPast ? 'open' : 'planned'}
                      />
                    </span>
                  )}
                </span>
                <span
                  className={`mt-1 h-[26px] flex items-center justify-center text-[min(0.8125rem,4.1vw)] tabular-nums whitespace-nowrap border-b-[3px] ${
                    selected ? 'border-ink text-ink font-bold' : 'border-transparent text-ink-2 font-medium'
                  }`}
                >
                  {label}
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
                className="flex flex-col min-w-0 text-center"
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
    </div>
  );
}
