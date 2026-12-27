import { useEffect, useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import { Plate } from '../../design/Plate';
import { tagStyle } from '../../design/tags';
import { toLocalDateKey } from '../../engine/externalLoad';
import type { SilverLiningHighlight } from '../../engine/plateau';
import { formatKgDe, minutesLabel } from '../../engine/progression';
import type { PermanentSwapSuggestion } from '../../engine/swap';
import { buildWeekSchedule } from '../../engine/weekSchedule';
import { playPlateClank } from '../../services/plateSound';
import type { AppSettings, Exercise, PlanDay, WorkoutSession } from '../../types/domain';
import { WeekBar } from '../today/WeekBar';

/** When the plate touches the bar: 180 ms delay + 60 % of 520 ms (`load-plate` in index.css). */
const PLATE_HITS_S = 0.49;

const WEEKDAY_NAMES = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

function nextDayLabel(weekday: number | undefined): string {
  if (weekday === undefined) return '';
  return weekday === (new Date().getDay() + 1) % 7 ? ' morgen' : ` am ${WEEKDAY_NAMES[weekday]}`;
}

interface WorkoutSummaryViewProps {
  sessionId: string;
  planDayId: string;
  planDays: PlanDay[];
  sessions: WorkoutSession[];
  settings: AppSettings;
  dayOrder: Map<string, number>;
  setsBySession: Map<string, number>;
  planDayName: string;
  isDeload: boolean;
  completedWorkSets: number;
  exercisesCount: number;
  durationMinutes: number;
  highlights: SilverLiningHighlight[];
  nextUp?: { planDayName: string; weekday?: number };
  nextIncrease?: { exerciseName: string; weightKg: number; previousKg: number };
  permanentSwapSuggestions: PermanentSwapSuggestion[];
  exercisesById: Map<string, Exercise>;
  onAcceptPermanentSwap: (plannedExerciseId: string, replacementExerciseId: string) => void;
  onDismissPermanentSwap: (plannedExerciseId: string) => void;
  onDone: () => void;
}

export function WorkoutSummaryView({
  sessionId,
  planDayId,
  planDays,
  sessions,
  settings,
  dayOrder,
  setsBySession,
  planDayName,
  isDeload,
  completedWorkSets,
  exercisesCount,
  durationMinutes,
  highlights,
  nextUp,
  nextIncrease,
  permanentSwapSuggestions,
  exercisesById,
  onAcceptPermanentSwap,
  onDismissPermanentSwap,
  onDone,
}: WorkoutSummaryViewProps) {
  const week = useMemo(
    () => buildWeekSchedule({ planDays, sessions, settings, exercisesById }),
    [planDays, sessions, settings, exercisesById]
  );
  const weekKeys = new Set(week.slots.map((s) => s.dateKey));
  const weekGymDone = sessions.filter(
    (s) => s.type === 'gym' && s.completedAt && weekKeys.has(toLocalDateKey(new Date(s.dateUtc)))
  ).length;

  // The plate slides onto the bar and is heard when it hits. A workout added to an earlier week has no plate here.
  const onBar = week.slots.some((s) => s.completedGymSession?.id === sessionId);
  const sound = settings.finishSoundEnabled ?? settings.soundEnabled;
  useEffect(() => {
    if (!onBar || !sound) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return playPlateClank(still ? 0.05 : PLATE_HITS_S);
  }, [onBar, sound]);

  return (
    <div className="flex flex-col flex-1" style={tagStyle(dayOrder.get(planDayId))}>
      <div className="px-4 pt-safe flex-1 pb-28">
        <div className="mt-2 flex items-end justify-between gap-3 border-b-[3px] border-line">
          <div className="pb-4 min-w-0">
            <p className="font-bold text-[1.0625rem]">{isDeload ? 'Geschafft, mit Entlastung' : 'Geschafft'}</p>
            <p className="mt-1 text-ink-2">
              <span className="sr-only">
                {completedWorkSets} {completedWorkSets === 1 ? 'Satz' : 'Sätze'},{' '}
              </span>
              {exercisesCount} {exercisesCount === 1 ? 'Übung' : 'Übungen'}
            </p>
            <p className="mt-1 text-ink-2 tabular-nums">{minutesLabel(durationMinutes)}</p>
          </div>
          <Plate
            size={150}
            sets={completedWorkSets}
            done
            labelled
            className="shrink-0 max-w-[48%] h-auto"
          />
        </div>
        <h1 className="cast mt-4 text-[min(1.875rem,8.6vw)] leading-[1.1] break-words hyphens-auto">{planDayName}</h1>

        {/* What stood out today. Always true, never invented */}
        {highlights.length > 0 && (
          <section aria-label="Das war gut" className="mt-4 divide-y divide-line border-y border-line">
            {highlights.map((item, idx) => (
              <div key={`${item.headline}-${idx}`} className="py-3">
                <p className="text-[1.0625rem] font-bold leading-snug">{item.headline}</p>
                <p className="mt-0.5 text-[0.9375rem] leading-snug text-ink-2">{item.detail}</p>
              </div>
            ))}
          </section>
        )}

        {/* Today's plate slides onto the bar of the week */}
        <section aria-label="Deine Woche" className="mt-6">
          <WeekBar
            slots={week.slots}
            selectedDateKey={null}
            dayOrder={dayOrder}
            setsBySession={setsBySession}
            externalLabel={settings.externalLoadLabel}
            weekGymDone={weekGymDone}
            weeklyTarget={settings.weeklyGymTarget}
            freshSessionId={sessionId}
          />
        </section>

        {(nextUp || nextIncrease) && (
          <section aria-label="Nächstes Mal" className="mt-5 pt-4 border-t border-line space-y-2 leading-snug">
            {nextUp && (
              <p>
                <span className="text-ink-2">Weiter geht es{nextDayLabel(nextUp.weekday)} mit </span>
                <strong className="font-bold">{nextUp.planDayName}</strong>.
              </p>
            )}
            {nextIncrease && (
              <p>
                <span className="text-ink-2">Beim nächsten Mal {nextIncrease.exerciseName} mit </span>
                <strong className="font-bold tabular-nums">{formatKgDe(nextIncrease.weightKg)} kg</strong>
                <span className="text-ink-2 tabular-nums"> statt {formatKgDe(nextIncrease.previousKg)}.</span>
              </p>
            )}
          </section>
        )}

        {permanentSwapSuggestions.map((sug) => {
          const orig = exercisesById.get(sug.plannedExerciseId);
          const repl = exercisesById.get(sug.replacementExerciseId);
          if (!orig || !repl) return null;
          return (
            <section
              key={sug.plannedExerciseId}
              aria-label="Plan anpassen"
              className="mt-5 pt-4 border-t border-line"
            >
              <p className="leading-snug">
                Du hast {orig.name} jetzt {sug.consecutiveCount} Mal hintereinander gegen {repl.name}{' '}
                getauscht. Soll {repl.name} fest in den Plan?
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onAcceptPermanentSwap(sug.plannedExerciseId, sug.replacementExerciseId)}
                  className="min-h-[52px] rounded-[3px] btn-secondary font-semibold"
                >
                  Ja, ändern
                </button>
                <button
                  type="button"
                  onClick={() => onDismissPermanentSwap(sug.plannedExerciseId)}
                  className="min-h-[52px] rounded-[3px] btn-secondary font-semibold"
                >
                  Nein, so lassen
                </button>
              </div>
            </section>
          );
        })}
      </div>

      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] bg-ground border-t border-line px-4 pt-3 pb-safe z-20">
        <button
          type="button"
          onClick={onDone}
          className="w-full min-h-[60px] px-4 rounded-[3px] btn-primary text-[1.1875rem] text-left flex items-center justify-between"
        >
          Fertig
          <ArrowRight aria-hidden="true" className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
}
