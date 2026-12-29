import { useEffect, useMemo, useRef, type CSSProperties } from 'react';
import { PageHead } from '../../components/PageHead';
import { Tick } from '../../components/Tick';
import { Plate, type PlateRow } from '../../design/Plate';
import { SLIDE_MS, stacking } from '../../design/rim';
import { canStillAdd, hasAddition, type PlanAddition } from '../../engine/planEdit';
import type { SilverLiningHighlight } from '../../engine/plateau';
import { formatKgDe, minutesLabel } from '../../engine/progression';
import type { PermanentSwapSuggestion } from '../../engine/swap';
import { buildWeekSchedule } from '../../engine/weekSchedule';
import { useBottomBar } from '../../hooks/useBottomBar';
import { plateHits, playPlateHits } from '../../services/plateSound';
import type { AppSettings, Exercise, PlanDay, PlanDayExercise, WorkoutSession } from '../../types/domain';
import { WeekBar } from '../today/WeekBar';

const WEEKDAY_NAMES = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

function nextDayLabel(weekday: number | undefined): string {
  if (weekday === undefined) return '';
  return weekday === (new Date().getDay() + 1) % 7 ? ' morgen' : ` am ${WEEKDAY_NAMES[weekday]}`;
}

interface WorkoutSummaryViewProps {
  sessionId: string;
  planDays: PlanDay[];
  sessions: WorkoutSession[];
  settings: AppSettings;
  setsBySession: Map<string, number>;
  planDayName: string;
  isDeload: boolean;
  /** What was done, by exercise */
  rows: PlateRow[];
  durationMinutes: number;
  highlights: SilverLiningHighlight[];
  nextUp?: { planDayName: string; weekday?: number };
  nextIncrease?: { exerciseName: string; weightKg: number; previousKg: number };
  permanentSwapSuggestions: PermanentSwapSuggestion[];
  exercisesById: Map<string, Exercise>;
  onAcceptPermanentSwap: (plannedExerciseId: string, replacementExerciseId: string) => void;
  onDismissPermanentSwap: (plannedExerciseId: string) => void;
  /** What was done beyond the plan, and the exercises of the day as they are planned right now */
  additions: PlanAddition[];
  planned: PlanDayExercise[];
  onChangePlan: (addition: PlanAddition, taken: boolean) => void;
  onDone: () => void;
}

export function WorkoutSummaryView({
  sessionId,
  planDays,
  sessions,
  settings,
  setsBySession,
  planDayName,
  isDeload,
  rows,
  durationMinutes,
  highlights,
  nextUp,
  nextIncrease,
  permanentSwapSuggestions,
  exercisesById,
  onAcceptPermanentSwap,
  onDismissPermanentSwap,
  additions,
  planned,
  onChangePlan,
  onDone,
}: WorkoutSummaryViewProps) {
  const gains = highlights.filter((h) => h.gain);
  const notes = highlights.filter((h) => !h.gain);
  const offers = additions.filter((a) => canStillAdd(planned, a));
  const footRef = useRef<HTMLDivElement | null>(null);
  useBottomBar(footRef);
  const week = useMemo(
    () => buildWeekSchedule({ planDays, sessions, settings, exercisesById }),
    [planDays, sessions, settings, exercisesById]
  );

  // The sets pile up. With the last hit the plate is full, and at the same moment it lies on the bar of the week
  const sets = rows.reduce((n, r) => n + r.sets, 0);
  const key = rows.map((r) => r.sets).join();
  const full = useMemo(() => (key ? stacking(key.split(',').map(Number)) : undefined), [key]);
  const sound = settings.finishSoundEnabled ?? settings.soundEnabled;
  useEffect(() => {
    if (!full || !sound) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return playPlateHits(still ? plateHits([], 300) : plateHits(full.land, full.full));
  }, [full, sound]);

  return (
    <div className="flex flex-col flex-1">
      <PageHead
        title="Geschafft"
        sub={[planDayName, minutesLabel(durationMinutes), isDeload && 'mit Entlastung'].filter(Boolean).join(', ')}
      />

      {/* Today's plate slides onto the bar of the week */}
      <section
        aria-label="Deine Woche"
        className="px-4 pt-3"
        style={full && ({ '--load-after': `${Math.round(full.full - SLIDE_MS)}ms` } as CSSProperties)}
      >
        <WeekBar
          slots={week.slots}
          selectedDateKey={null}
          setsBySession={setsBySession}
          externalLabel={settings.externalLoadLabel}
          freshSessionId={sessionId}
        />
      </section>

      <div className="flex-1 flex flex-col px-4 pt-5 pb-4">
        {sets > 0 ? (
          <div
            className="stage"
            role="img"
            aria-label={`${sets} ${sets === 1 ? 'Satz' : 'Sätze'}, ${rows.length} ${rows.length === 1 ? 'Übung' : 'Übungen'}`}
          >
            <Plate rows={rows} done play="slow" />
          </div>
        ) : (
          <div className="flex-1" />
        )}

        {/* What stood out today. Always true, never invented */}
        {gains.length > 0 && (
          <ul aria-label="Besser als letztes Mal" className="mt-5 space-y-2">
            {gains.map((g) => (
              <li key={g.headline} aria-label={`${g.headline}: ${g.detail}`} className="flex flex-wrap items-baseline justify-between gap-x-4">
                <span className="leading-snug">{g.headline}</span>
                <strong className={`cast ml-auto whitespace-nowrap text-[1.3rem] leading-tight ${g.isRecord ? 'text-gold' : ''}`}>
                  {g.isRecord && <span className="mr-[0.5em] text-[0.78em]">Rekord</span>}
                  {g.gain}
                </strong>
              </li>
            ))}
          </ul>
        )}
        {notes.length > 0 && (
          <section aria-label="Das war gut" className="mt-5 space-y-3">
            {notes.map((item, idx) => (
              <div key={`${item.headline}-${idx}`}>
                <p className="text-[1.0625rem] font-bold leading-snug">{item.headline}</p>
                <p className="mt-0.5 leading-snug text-ink-2">{item.detail}</p>
              </div>
            ))}
          </section>
        )}

        {(nextUp || nextIncrease) && (
          <section aria-label="Nächstes Mal" className="mt-4 space-y-1 leading-snug text-ink-2">
            {nextUp && (
              <p>
                Weiter geht es{nextDayLabel(nextUp.weekday)} mit <strong className="text-ink">{nextUp.planDayName}</strong>.
              </p>
            )}
            {nextIncrease && (
              <p>
                Beim nächsten Mal {nextIncrease.exerciseName} mit{' '}
                <strong className="text-ink">{formatKgDe(nextIncrease.weightKg)} kg</strong> statt{' '}
                {formatKgDe(nextIncrease.previousKg)}.
              </p>
            )}
          </section>
        )}

        {offers.length > 0 && (
          <section aria-label="In den Plan übernehmen" className="mt-5">
            <h2 className="font-semibold">In den Plan übernehmen</h2>
            <ul>
              {offers.map((a) => {
                const name = exercisesById.get(a.exerciseId)?.name;
                const taken = hasAddition(planned, a);
                return (
                  <li key={a.planned?.id ?? a.exerciseId}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={taken}
                      onClick={() => onChangePlan(a, !taken)}
                      className="plain w-full min-h-[56px] py-1.5 flex items-center gap-3 text-left leading-snug"
                    >
                      <Tick on={taken} />
                      <span className="min-w-0 break-words hyphens-auto">
                        {name},{' '}
                        <span className="text-ink-2">
                          {a.sets} {a.planned && `statt ${a.planned.sets} `}
                          {a.sets === 1 ? 'Satz' : 'Sätze'}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {permanentSwapSuggestions.map((sug) => {
          const orig = exercisesById.get(sug.plannedExerciseId);
          const repl = exercisesById.get(sug.replacementExerciseId);
          if (!orig || !repl) return null;
          return (
            <section key={sug.plannedExerciseId} aria-label="Plan anpassen" className="mt-5">
              <p className="leading-snug">
                Du hast {orig.name} jetzt {sug.consecutiveCount} Mal hintereinander durch {repl.name} ersetzt. Soll{' '}
                {repl.name} fest in den Plan?
              </p>
              <div className="tiles mt-3">
                <button type="button" onClick={() => onAcceptPermanentSwap(sug.plannedExerciseId, sug.replacementExerciseId)}>
                  Ja, ändern
                </button>
                <button type="button" onClick={() => onDismissPermanentSwap(sug.plannedExerciseId)}>
                  Nein, so lassen
                </button>
              </div>
            </section>
          );
        })}
      </div>

      <div
        ref={footRef}
        className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] bg-ground px-4 pt-2 pb-safe z-20"
      >
        <button type="button" onClick={onDone} className="btn-primary w-full min-h-[64px] px-4 text-[1.125rem]">
          Fertig
        </button>
      </div>
    </div>
  );
}
