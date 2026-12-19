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
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#918E86]">
            <CheckCircle2 className="w-4 h-4 text-[#3FA36C]" />
            <span>{isDeload ? 'Deload gespeichert' : 'Einheit gespeichert'}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-[-0.02em] text-[#EDEAE4]">
            {planDayName}
          </h1>
          <div className="flex items-center gap-3 text-sm text-[#918E86] font-mono tabular-nums">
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

        {/* Highlights without artificial "POSITIVES SIGNAL" heading */}
        <section aria-label="Highlights dieser Einheit" className="space-y-2.5">
          {highlights.map((item, idx) => (
            <div
              key={`${item.headline}-${idx}`}
              className="rounded-lg bg-[#1C1B19] border border-[#2C2B27] p-4 space-y-1"
            >
              <div className="text-sm font-semibold text-[#EDEAE4]">
                {item.headline}
              </div>
              <p className="text-xs leading-relaxed text-[#918E86]">
                {item.detail}
              </p>
            </div>
          ))}
        </section>

        {/* 3-Consecutive-Swaps Plan Update Prompt */}
        {permanentSwapSuggestions.length > 0 && (
          <section aria-label="Plan-Anpassung" className="space-y-2.5">
            <h2 className="text-xs font-medium text-[#918E86]">
              Plan dauerhaft aktualisieren?
            </h2>
            {permanentSwapSuggestions.map((sug) => {
              const orig = exercisesById.get(sug.plannedExerciseId);
              const repl = exercisesById.get(sug.replacementExerciseId);
              if (!orig || !repl) return null;
              return (
                <div
                  key={sug.plannedExerciseId}
                  className="rounded-lg bg-[#1C1B19] border border-[#2C2B27] p-4 space-y-3"
                >
                  <div className="flex items-start gap-2.5">
                    <ArrowLeftRight className="w-4 h-4 text-[#EDEAE4] shrink-0 mt-0.5" />
                    <p className="text-xs leading-relaxed text-[#EDEAE4]">
                      Du hast <strong>{orig.name}</strong> {sug.consecutiveCount}× in Folge durch{' '}
                      <strong>{repl.name}</strong> ersetzt. Soll diese Übung dauerhaft im Plan stehen?
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onDismissPermanentSwap(sug.plannedExerciseId)}
                      className="min-h-[42px] rounded-md bg-[#242320] text-xs font-medium text-[#918E86]"
                    >
                      So belassen
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAcceptPermanentSwap(sug.plannedExerciseId, sug.replacementExerciseId)
                      }
                      className="min-h-[42px] rounded-md bg-[#EDEAE4] hover:bg-[#DDD9D0] text-xs font-semibold text-[#141312] transition-colors"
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
        className="w-full min-h-[54px] px-4 rounded-lg bg-[#EDEAE4] hover:bg-[#DDD9D0] text-[#141312] text-base font-bold text-left active:scale-[0.99] transition-all"
      >
        Zurück zu Heute
      </button>
    </div>
  );
}
