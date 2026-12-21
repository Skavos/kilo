import { ArrowLeftRight, CheckCircle2 } from 'lucide-react';
import type { SilverLiningHighlight } from '../../engine/plateau';
import type { PermanentSwapSuggestion } from '../../engine/swap';
import { formatKgDe } from '../../engine/progression';
import type { Exercise } from '../../types/domain';

const WEEKDAY_NAMES = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

function formatNextDay(weekday: number | undefined): string {
  if (weekday === undefined) return '';
  const tomorrow = (new Date().getDay() + 1) % 7;
  return weekday === tomorrow ? 'morgen' : WEEKDAY_NAMES[weekday] ?? '';
}

interface WorkoutSummaryViewProps {
  planDayName: string;
  isDeload: boolean;
  completedWorkSets: number;
  exercisesCount: number;
  durationMinutes: number;
  highlights: SilverLiningHighlight[];
  nextUp?: { planDayName: string; weekday?: number };
  nextIncrease?: { planDayName: string; exerciseName: string; weightKg: number };
  permanentSwapSuggestions: PermanentSwapSuggestion[];
  exercisesById: Map<string, Exercise>;
  onAcceptPermanentSwap: (plannedExerciseId: string, replacementExerciseId: string) => void;
  onDismissPermanentSwap: (plannedExerciseId: string) => void;
  onDone: () => void;
}

export function WorkoutSummaryView({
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
  return (
    <div className="px-4 pt-safe py-8 flex flex-col flex-1 justify-between gap-6 bg-[#0D0D0F]">
      <div className="space-y-6">
        {/* Calm Header */}
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-[14px] font-medium text-[#A1A1AA]">
            <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />
            <span>{isDeload ? 'Entlastung gespeichert' : 'Einheit gespeichert'}</span>
          </div>
          <h1 className="text-[26px] font-bold tracking-[-0.02em] text-[#F5F5F7]">
            {planDayName}
          </h1>
          <div className="flex items-center gap-2.5 text-[15px] text-[#A1A1AA] tabular-nums">
            <span>{completedWorkSets} Sätze</span>
            <span aria-hidden="true">·</span>
            <span>{exercisesCount === 1 ? '1 Übung' : `${exercisesCount} Übungen`}</span>
            {durationMinutes > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{durationMinutes} Min</span>
              </>
            )}
          </div>
        </div>

        {/* Highlights */}
        <section aria-label="Highlights dieser Einheit" className="space-y-2.5">
          {highlights.map((item, idx) => (
            <div
              key={`${item.headline}-${idx}`}
              className="rounded-xl bg-[#1A1A1E] p-4 space-y-1"
            >
              <div className="text-[16px] font-semibold text-[#F5F5F7]">
                {item.headline}
              </div>
              <p className="text-[14px] leading-relaxed text-[#A1A1AA]">
                {item.detail}
              </p>
            </div>
          ))}
        </section>

        {/* Next time: a concrete if-then plan instead of an open end */}
        {(nextUp || nextIncrease) && (
          <section aria-label="Nächstes Mal" className="space-y-2">
            <h2 className="text-[14px] font-medium text-[#A1A1AA]">Nächstes Mal</h2>
            <div className="rounded-xl border border-[#26262B] divide-y divide-[#26262B]">
              {nextUp && (
                <div className="px-4 py-3 flex items-baseline justify-between gap-3">
                  <span className="text-[15px] font-medium text-[#F5F5F7] truncate">
                    {nextUp.planDayName}
                  </span>
                  <span className="text-[14px] text-[#A1A1AA] shrink-0">
                    {formatNextDay(nextUp.weekday)}
                  </span>
                </div>
              )}
              {nextIncrease && (
                <div className="px-4 py-3 space-y-0.5">
                  <div className="text-[15px] font-medium text-[#F5F5F7]">
                    {nextIncrease.exerciseName}: {formatKgDe(nextIncrease.weightKg)} kg
                  </div>
                  <div className="text-[13px] text-[#A1A1AA]">
                    Steigerung für {nextIncrease.planDayName} eingeplant
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* 3-Consecutive-Swaps Plan Update Prompt */}
        {permanentSwapSuggestions.length > 0 && (
          <section aria-label="Plan-Anpassung" className="space-y-2.5">
            <h2 className="text-[14px] font-medium text-[#A1A1AA]">
              Plan dauerhaft aktualisieren?
            </h2>
            {permanentSwapSuggestions.map((sug) => {
              const orig = exercisesById.get(sug.plannedExerciseId);
              const repl = exercisesById.get(sug.replacementExerciseId);
              if (!orig || !repl) return null;
              return (
                <div
                  key={sug.plannedExerciseId}
                  className="rounded-xl bg-[#1A1A1E] p-4 space-y-3"
                >
                  <div className="flex items-start gap-2.5">
                    <ArrowLeftRight className="w-4 h-4 text-[#F5F5F7] shrink-0 mt-0.5" />
                    <p className="text-[14px] leading-relaxed text-[#F5F5F7]">
                      Du hast <strong>{orig.name}</strong> {sug.consecutiveCount}× in Folge durch{' '}
                      <strong>{repl.name}</strong> ersetzt. Soll diese Übung dauerhaft im Plan stehen?
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onDismissPermanentSwap(sug.plannedExerciseId)}
                      className="min-h-[44px] rounded-lg bg-[#18181B] text-[14px] font-medium text-[#F5F5F7]"
                    >
                      So belassen
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAcceptPermanentSwap(sug.plannedExerciseId, sug.replacementExerciseId)
                      }
                      className="min-h-[44px] rounded-lg btn-secondary text-[14px] font-semibold transition-colors"
                    >
                      Übernehmen
                    </button>
                  </div>
                </div>
              );
            })}
          </section>
        )}
      </div>

      <button
        type="button"
        onClick={onDone}
        className="w-full min-h-[54px] px-4 rounded-xl btn-primary text-[16px] text-left active:scale-[0.99] transition-all"
      >
        Zurück zu Heute
      </button>
    </div>
  );
}
