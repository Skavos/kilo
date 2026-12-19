import { useState } from 'react';
import { CheckCircle2, MoreVertical, Sun, Trash2 } from 'lucide-react';
import { ExerciseCard } from './ExerciseCard';
import { RestTimerBar } from './RestTimerBar';
import type { RestTimerState } from '../../hooks/useRestTimer';
import type {
  ActiveWorkoutState,
  Exercise,
  GymProfile,
  JointFlag,
} from '../../types/domain';

interface ActiveWorkoutViewProps {
  workout: ActiveWorkoutState;
  exercises: Exercise[];
  exercisesById: Map<string, Exercise>;
  gymProfile?: GymProfile;
  historicalExerciseIds: Set<string>;
  preferLowGrip: boolean;
  wakeLockEnabled: boolean;
  timer: RestTimerState;
  defaultRestSec: number;
  onStartTimer: (sec: number, label?: string) => void;
  onAdjustTimer: (deltaSec: number) => void;
  onSkipTimer: () => void;
  onToggleWakeLock: () => void;
  onUpdateSetField: (
    planDayExerciseId: string,
    setId: string,
    field: 'weightKg' | 'reps' | 'rir' | 'jointFlag' | 'sessionNote',
    value: string | number | JointFlag | undefined
  ) => void;
  onToggleSetComplete: (planDayExerciseId: string, setId: string) => void;
  onAddSet: (planDayExerciseId: string, setType: 'work' | 'warmup') => void;
  onSwapExercise: (planDayExerciseId: string, replacementExerciseId: string) => void;
  onPullForward: (targetPlanDayExerciseId: string, beforePlanDayExerciseId: string) => void;
  onSavePinnedNote: (exerciseId: string, note: string) => void;
  onFinishWorkout: () => void;
  onDiscardWorkout: () => void;
  onShowInfo: (title: string, body: string) => void;
}

export function ActiveWorkoutView({
  workout,
  exercises,
  exercisesById,
  gymProfile,
  historicalExerciseIds,
  preferLowGrip,
  wakeLockEnabled,
  timer,
  defaultRestSec,
  onStartTimer,
  onAdjustTimer,
  onSkipTimer,
  onToggleWakeLock,
  onUpdateSetField,
  onToggleSetComplete,
  onAddSet,
  onSwapExercise,
  onPullForward,
  onSavePinnedNote,
  onFinishWorkout,
  onDiscardWorkout,
  onShowInfo,
}: ActiveWorkoutViewProps) {
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  // Small-Area Hypothesis (Koo & Fishbach): count ONLY working sets
  const allWorkSets = workout.exercises.flatMap((ex) =>
    ex.sets.filter((s) => s.setType === 'work')
  );
  const totalWorkSets = allWorkSets.length;
  const doneWorkSets = allWorkSets.filter((s) => s.completed).length;
  const remainingWorkSets = Math.max(0, totalWorkSets - doneWorkSets);
  const progressRatio = totalWorkSets > 0 ? doneWorkSets / totalWorkSets : 0;
  const progressPct = Math.round(progressRatio * 100);

  let smallAreaLabel: string;
  if (totalWorkSets === 0) {
    smallAreaLabel = 'Aufwärmeinheit';
  } else if (remainingWorkSets === 0) {
    smallAreaLabel = `Alle ${totalWorkSets} Arbeitssätze geschafft`;
  } else if (progressRatio < 0.5) {
    // < 50%: frame via achieved progress
    smallAreaLabel = `${doneWorkSets} von ${totalWorkSets} Sätzen geschafft`;
  } else {
    // >= 50%: switch to smaller remaining distance
    smallAreaLabel =
      remainingWorkSets === 1
        ? 'Noch 1 Satz bis zum Abschluss'
        : `Noch ${remainingWorkSets} Sätze bis zum Abschluss`;
  }

  return (
    <div className="flex flex-col flex-1">
      {/* Top Zone: Calm Context, Small-Area Bar & Rare/Destructive Overflow ONLY here */}
      <header className="sticky top-0 z-20 bg-[#0F172A]/95 backdrop-blur-sm border-b border-[#334155] px-4 pt-safe pb-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-[#F8FAFC] truncate">
                {workout.planDayName}
              </h1>
              {workout.isDeload && (
                <span className="px-2 py-0.5 rounded bg-[#38BDF8]/15 border border-[#38BDF8]/50 text-[10px] font-bold uppercase tracking-wider text-[#38BDF8]">
                  Deload
                </span>
              )}
            </div>
            <p className="text-xs text-[#94A3B8] tabular-nums mt-0.5">
              {smallAreaLabel}
            </p>
          </div>

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setOverflowOpen((prev) => !prev);
                setConfirmDiscard(false);
              }}
              aria-label="Workout-Menü"
              aria-expanded={overflowOpen}
              className="min-w-[44px] min-h-[44px] -mr-1.5 flex items-center justify-center rounded-md text-[#94A3B8] hover:text-[#F8FAFC]"
            >
              <MoreVertical className="w-5 h-5" />
            </button>

            {overflowOpen && (
              <div className="absolute right-0 top-12 w-64 rounded-lg bg-[#1E293B] border border-[#334155] p-2 space-y-1.5 z-40">
                <button
                  type="button"
                  onClick={() => {
                    onToggleWakeLock();
                    setOverflowOpen(false);
                  }}
                  className="w-full min-h-[44px] px-3 rounded-md text-left text-xs font-medium text-[#F8FAFC] hover:bg-[#0F172A] flex items-center justify-between gap-2"
                >
                  <span className="inline-flex items-center gap-2">
                    <Sun className="w-4 h-4 text-[#38BDF8]" />
                    Display anlassen
                  </span>
                  <span className="text-[#94A3B8]">
                    {wakeLockEnabled ? 'Ein' : 'Aus'}
                  </span>
                </button>

                <div className="border-t border-[#334155]" />

                {!confirmDiscard ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDiscard(true)}
                    className="w-full min-h-[44px] px-3 rounded-md text-left text-xs font-medium text-[#F59E0B] hover:bg-[#0F172A] flex items-center gap-2"
                  >
                    <Trash2 className="w-4 h-4" />
                    Workout verwerfen
                  </button>
                ) : (
                  <div className="p-2 rounded-md bg-[#0F172A] border border-[#F59E0B]/50 space-y-2">
                    <p className="text-xs text-[#F8FAFC]">
                      Aktive Einheit wirklich verwerfen? Alle Sätze dieser Einheit werden entfernt.
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDiscard(false);
                          setOverflowOpen(false);
                        }}
                        className="min-h-[40px] rounded bg-[#1E293B] border border-[#334155] text-xs text-[#F8FAFC]"
                      >
                        Abbrechen
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOverflowOpen(false);
                          onDiscardWorkout();
                        }}
                        className="min-h-[40px] rounded bg-[#F59E0B] text-xs font-semibold text-[#0F172A]"
                      >
                        Verwerfen
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Small-Area Progress Rail */}
        <div
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={smallAreaLabel}
          className="h-1.5 w-full rounded-full bg-[#1E293B] overflow-hidden"
        >
          <div
            className={`h-full transition-all duration-300 ${
              remainingWorkSets === 0 && totalWorkSets > 0
                ? 'bg-[#22C55E]'
                : 'bg-[#38BDF8]'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* Middle Zone: Precision Inline Set Matrices (generous whitespace, zero analytics) */}
      <div className="px-4 py-5 space-y-5 flex-1">
        {workout.exercises.map((draft, idx) => {
          const ex = exercisesById.get(draft.exerciseId);
          if (!ex) return null;

          const laterExercises = workout.exercises
            .slice(idx + 1)
            .filter((later) => later.sets.some((s) => s.setType === 'work' && !s.completed))
            .map((later) => ({
              planDayExerciseId: later.planDayExerciseId,
              exercise: exercisesById.get(later.exerciseId),
            }))
            .filter(
              (item): item is { planDayExerciseId: string; exercise: Exercise } =>
                Boolean(item.exercise)
            );

          return (
            <ExerciseCard
              key={draft.planDayExerciseId}
              draft={draft}
              exercise={ex}
              allExercises={exercises}
              laterExercises={laterExercises}
              gymProfile={gymProfile}
              historicalExerciseIds={historicalExerciseIds}
              preferLowGrip={preferLowGrip}
              onUpdateSetField={onUpdateSetField}
              onToggleSetComplete={onToggleSetComplete}
              onAddSet={onAddSet}
              onSwapExercise={onSwapExercise}
              onPullForward={onPullForward}
              onSavePinnedNote={onSavePinnedNote}
              onShowInfo={onShowInfo}
            />
          );
        })}

        {/* Primary Finish Button at bottom of workout flow (left-aligned C.R.A.P.) */}
        <div className="pt-2 pb-4">
          <button
            type="button"
            onClick={onFinishWorkout}
            className={`w-full min-h-[56px] px-4 rounded-md font-bold text-base flex items-center justify-between active:scale-[0.99] transition-transform ${
              remainingWorkSets === 0 && totalWorkSets > 0
                ? 'bg-[#22C55E] text-[#0F172A]'
                : 'bg-[#38BDF8] text-[#0F172A]'
            }`}
          >
            <span>
              {doneWorkSets > 0
                ? 'Einheit abschließen'
                : 'Ohne Arbeitssätze beenden'}
            </span>
            <CheckCircle2 className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Sticky Thumb-Zone Rest Timer (replaces Bottom Navigation) */}
      <RestTimerBar
        timer={timer}
        defaultRestSec={defaultRestSec}
        onStart={onStartTimer}
        onAdjust={onAdjustTimer}
        onSkip={onSkipTimer}
      />
    </div>
  );
}
