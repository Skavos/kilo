import { ArrowLeftRight, CheckCircle2 } from 'lucide-react';
import type { SilverLiningHighlight } from '../../engine/plateau';
import type { PermanentSwapSuggestion } from '../../engine/swap';
import type { Exercise } from '../../types/domain';

interface WorkoutSummaryViewProps {
  planDayName: string;
  isDeload: boolean;
  completedWorkSets: number;
  exercisesCount: number;
  durationMinutes: number;
  highlights: SilverLiningHighlight[];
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
  permanentSwapSuggestions,
  exercisesById,
  onAcceptPermanentSwap,
  onDismissPermanentSwap,
  onDone,
}: WorkoutSummaryViewProps) {
  return (
    <div className="px-4 pt-safe py-8 flex flex-col flex-1 justify-between gap-6">
      <div className="space-y-6">
        {/* Calm Header */}
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#22C55E]">
            <CheckCircle2 className="w-4 h-4" />
            <span>{isDeload ? 'Deload gespeichert' : 'Einheit gespeichert'}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">
            {planDayName}
          </h1>
          <div className="flex items-center gap-3 text-sm text-[#94A3B8] tabular-nums">
            <span>{completedWorkSets} Arbeitssätze</span>
            <span aria-hidden="true">·</span>
            <span>{exercisesCount} Übungen</span>
            {durationMinutes > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{durationMinutes} Min</span>
              </>
            )}
          </div>
        </div>

        {/* Peak-End Rule: Silver Lining Highlights */}
        <section aria-label="Highlights dieser Einheit" className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
            Positives Signal
          </h2>
          <div className="space-y-2.5">
            {highlights.map((item, idx) => (
              <div
                key={`${item.headline}-${idx}`}
                className="rounded-lg bg-[#1E293B] border border-[#334155] border-l-[3px] border-l-[#22C55E] p-4 space-y-1"
              >
                <div className="text-sm font-semibold text-[#F8FAFC]">
                  {item.headline}
                </div>
                <p className="text-xs leading-relaxed text-[#94A3B8]">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 3-Consecutive-Swaps Plan Update Prompt */}
        {permanentSwapSuggestions.length > 0 && (
          <section aria-label="Plan-Anpassung" className="space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#38BDF8]">
              Plan dauerhaft aktualisieren?
            </h2>
            {permanentSwapSuggestions.map((sug) => {
              const orig = exercisesById.get(sug.plannedExerciseId);
              const repl = exercisesById.get(sug.replacementExerciseId);
              if (!orig || !repl) return null;
              return (
                <div
                  key={sug.plannedExerciseId}
                  className="rounded-lg bg-[#1E293B] border border-[#38BDF8]/40 p-4 space-y-3"
                >
                  <div className="flex items-start gap-2.5">
                    <ArrowLeftRight className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
                    <p className="text-xs leading-relaxed text-[#F8FAFC]">
                      Du hast <strong>{orig.name}</strong> {sug.consecutiveCount}× in Folge durch{' '}
                      <strong>{repl.name}</strong> ersetzt. Soll diese Übung dauerhaft im Plan stehen?
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onDismissPermanentSwap(sug.plannedExerciseId)}
                      className="min-h-[44px] rounded-md bg-[#0F172A] border border-[#334155] text-xs font-medium text-[#94A3B8]"
                    >
                      So belassen
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAcceptPermanentSwap(sug.plannedExerciseId, sug.replacementExerciseId)
                      }
                      className="min-h-[44px] rounded-md bg-[#38BDF8] text-xs font-semibold text-[#0F172A]"
                    >
                      Im Plan übernehmen
                    </button>
                  </div>
                </div>
              );
            })}
          </section>
        )}
      </div>

      {/* Done CTA (strict left-aligned) */}
      <button
        type="button"
        onClick={onDone}
        className="w-full min-h-[56px] px-4 rounded-md bg-[#38BDF8] text-[#0F172A] text-base font-bold text-left active:scale-[0.99] transition-transform"
      >
        Zurück zu Heute
      </button>
    </div>
  );
}
