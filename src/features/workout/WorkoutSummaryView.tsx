import { useEffect, useMemo, useRef, type CSSProperties } from 'react';
import { Gain } from '../../components/Gain';
import { PageHead } from '../../components/PageHead';
import { Tick } from '../../components/Tick';
import { Glyph } from '../../design/Glyph';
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
import { WeekDays } from '../today/WeekDays';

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

  // The sets pile up. With the last hit the plate is full, and at the same moment it lies in the week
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

      {/* Today's plate lands in the week */}
      <section
        aria-label="Deine Woche"
        className="px-4 pt-3"
        style={full && ({ '--load-after': `${Math.round(full.full - SLIDE_MS)}ms` } as CSSProperties)}
      >
        <WeekDays
          slots={week.slots}
          selectedDateKey={null}
          externalLabel={settings.externalLoadLabel}
          freshSessionId={sessionId}
        />
      </section>

      <div className="flex-1 flex flex-col px-4 pt-4 pb-4">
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
          <ul aria-label="Besser als letztes Mal" className="rows mt-2.5">
            {gains.map((g) => (
              <li key={g.headline} aria-label={`${g.headline}: ${g.detail}`} className="row min-h-[50px] flex-wrap justify-between gap-x-4 gap-y-0">
                <span className="min-w-0">{g.headline}</span>
                <Gain text={g.gain} isRecord={g.isRecord} className="ml-auto text-[1.15rem]" />
              </li>
            ))}
          </ul>
        )}
        {notes.length > 0 && (
          <section aria-label="Das war gut" className="tile mt-2.5 px-4 py-3.5 space-y-3">
            {notes.map((item, idx) => (
              <div key={`${item.headline}-${idx}`}>
                <p className="text-[1.0625rem] font-bold leading-snug">{item.headline}</p>
                <p className="mt-0.5 leading-snug text-ink-2">{item.detail}</p>
              </div>
            ))}
          </section>
        )}

        {(nextUp || nextIncrease) && (
          <section aria-label="Nächstes Mal" className="rows mt-2.5 [--row-inset:49px]">
            {nextUp && (
              <p className="row">
                <Glyph name="calendar" size={21} className="text-ink-2" />
                <span>
                  Weiter geht es{nextDayLabel(nextUp.weekday)} mit <strong>{nextUp.planDayName}</strong>.
                </span>
              </p>
            )}
            {nextIncrease && (
              <p className="row">
                <Glyph name="up" size={21} weight={2.8} className="text-kg" />
                <span>
                  Beim nächsten Mal {nextIncrease.exerciseName} mit{' '}
                  <strong className="text-kg whitespace-nowrap">{formatKgDe(nextIncrease.weightKg)}&nbsp;kg</strong> statt{' '}
                  {formatKgDe(nextIncrease.previousKg)}.
                </span>
              </p>
            )}
          </section>
        )}

        {offers.length > 0 && (
          <section aria-label="In den Plan übernehmen" className="tile mt-2.5 px-4 pt-3.5 pb-1.5">
            <h2 className="font-bold">In den Plan übernehmen</h2>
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
            <section key={sug.plannedExerciseId} aria-label="Plan anpassen" className="tile mt-2.5 p-4">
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
        <button type="button" onClick={onDone} className="btn-primary w-full min-h-[64px]">
          Fertig
        </button>
      </div>
    </div>
  );
}
