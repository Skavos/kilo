import { ExerciseName } from '../../components/ExerciseName';
import { Sheet } from '../../components/Sheet';
import { findSwapCandidates } from '../../engine/swap';
import type { Exercise } from '../../types/domain';

interface SwapSheetProps {
  exercise: Exercise;
  candidates: ReturnType<typeof findSwapCandidates>;
  onSwap: (exerciseId: string) => void;
  onClose: () => void;
}

/** The machine is taken or missing: another exercise for the same muscle */
export function SwapSheet({ exercise, candidates, onSwap, onClose }: SwapSheetProps) {
  return (
    <Sheet title={`${exercise.name} ersetzen`} subtitle="Nur für heute. Dein Plan bleibt, wie er ist." onClose={onClose}>
      {candidates.length === 0 ? (
        <p className="px-4 pt-2 pb-6 text-ink-2">
          Für {exercise.primaryMuscle} gibt es in deinem Studio keine andere Übung.
        </p>
      ) : (
        <ul className="rows mx-4 mt-1 mb-4">
          {candidates.map(({ exercise: other, reasonTag }) => (
            <li key={other.id}>
              <button type="button" onClick={() => onSwap(other.id)} className="row min-h-[58px] flex-col items-start justify-center gap-0">
                <span>
                  <ExerciseName name={other.name} />
                </span>
                {reasonTag && <span className="text-[max(13px,0.9375rem)] text-ink-2 tabular-nums">{reasonTag}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
