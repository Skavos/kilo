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
    <div className="px-4 pt-safe py-8 flex flex-col flex-1 justify-between gap-6 bg-[#0D0D0F]">
      <div className="space-y-6">
        {/* Calm Header */}
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-[14px] font-medium text-[#8E8E93]">
            <CheckCircle2 className="w-4 h-4 text-[#34C759]" />
            <span>{isDeload ? 'Deload gespeichert' : 'Einheit gespeichert'}</span>
          </div>
          <h1 className="text-[26px] font-bold tracking-[-0.02em] text-[#F5F5F7]">
            {planDayName}
          </h1>
          <div className="flex items-center gap-2.5 text-[15px] text-[#8E8E93] tabular-nums">
            <span>{completedWorkSets} Sätze</span>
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
              <p className="text-[14px] leading-relaxed text-[#8E8E93]">
                {item.detail}
              </p>
            </div>
          ))}
        </section>

        {/* 3-Consecutive-Swaps Plan Update Prompt */}
        {permanentSwapSuggestions.length > 0 && (
          <section aria-label="Plan-Anpassung" className="space-y-2.5">
            <h2 className="text-[14px] font-medium text-[#8E8E93]">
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
                      className="min-h-[44px] rounded-lg bg-[#242429] text-[14px] font-medium text-[#8E8E93]"
                    >
                      So belassen
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAcceptPermanentSwap(sug.plannedExerciseId, sug.replacementExerciseId)
                      }
                      className="min-h-[44px] rounded-lg bg-[#F5F5F7] hover:bg-[#E5E5EA] text-[14px] font-semibold text-[#0D0D0F] transition-colors"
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
        className="w-full min-h-[54px] px-4 rounded-xl bg-[#F5F5F7] hover:bg-[#E5E5EA] text-[#0D0D0F] text-[16px] font-semibold text-left active:scale-[0.99] transition-all"
      >
        Zurück zu Heute
      </button>
    </div>
  );
}
