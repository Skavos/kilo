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
        {/* Calm Monochrome Header */}
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
            <CheckCircle2 className="w-4 h-4 text-[#F4F4F5]" />
            <span>{isDeload ? 'Deload gespeichert' : 'Einheit gespeichert'}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#F4F4F5]">
            {planDayName}
          </h1>
          <div className="flex items-center gap-3 text-sm text-[#A1A1AA] tabular-nums">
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
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
            Positives Signal
          </h2>
          <div className="space-y-2.5">
            {highlights.map((item, idx) => (
              <div
                key={`${item.headline}-${idx}`}
                className="rounded-lg bg-[#18181B] border border-[#27272A] border-l-[3px] border-l-[#F4F4F5] p-4 space-y-1"
              >
                <div className="text-sm font-semibold text-[#F4F4F5]">
                  {item.headline}
                </div>
                <p className="text-xs leading-relaxed text-[#A1A1AA]">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 3-Consecutive-Swaps Plan Update Prompt */}
        {permanentSwapSuggestions.length > 0 && (
          <section aria-label="Plan-Anpassung" className="space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
              Plan dauerhaft aktualisieren?
            </h2>
            {permanentSwapSuggestions.map((sug) => {
              const orig = exercisesById.get(sug.plannedExerciseId);
              const repl = exercisesById.get(sug.replacementExerciseId);
              if (!orig || !repl) return null;
              return (
                <div
                  key={sug.plannedExerciseId}
                  className="rounded-lg bg-[#18181B] border border-[#27272A] p-4 space-y-3"
                >
                  <div className="flex items-start gap-2.5">
                    <ArrowLeftRight className="w-4 h-4 text-[#F4F4F5] shrink-0 mt-0.5" />
                    <p className="text-xs leading-relaxed text-[#F4F4F5]">
                      Du hast <strong>{orig.name}</strong> {sug.consecutiveCount}× in Folge durch{' '}
                      <strong>{repl.name}</strong> ersetzt. Soll diese Übung dauerhaft im Plan stehen?
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onDismissPermanentSwap(sug.plannedExerciseId)}
                      className="min-h-[44px] rounded-md bg-[#111113] border border-[#27272A] text-xs font-medium text-[#A1A1AA]"
                    >
                      So belassen
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAcceptPermanentSwap(sug.plannedExerciseId, sug.replacementExerciseId)
                      }
                      className="min-h-[44px] rounded-md bg-[#F4F4F5] hover:bg-[#E4E4E7] text-xs font-semibold text-[#111113] transition-colors"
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
        className="w-full min-h-[56px] px-4 rounded-md bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#111113] text-base font-bold text-left active:scale-[0.99] transition-all"
      >
        Zurück zu Heute
      </button>
    </div>
  );
}
