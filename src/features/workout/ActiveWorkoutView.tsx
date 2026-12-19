import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, MoreVertical, Plus, Sun, Trash2 } from 'lucide-react';
import { ExercisePickerSheet } from '../../components/ExercisePickerSheet';
import { isWakeLockSupported } from '../../services/wakeLock';
import { ExerciseCard } from './ExerciseCard';
import { RestTimerBar } from './RestTimerBar';
import type { RestTimerState } from '../../hooks/useRestTimer';
import type {
  ActiveWorkoutState,
  Exercise,
  GymProfile,
} from '../../types/domain';

interface ActiveWorkoutViewProps {
  workout: ActiveWorkoutState;
  exercises: Exercise[];
  exercisesById: Map<string, Exercise>;
  gymProfile?: GymProfile;
  historicalExerciseIds: Set<string>;
  lastPerformanceByExerciseId: Map<string, string>;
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
    field: 'weightKg' | 'reps' | 'rir' | 'sessionNote',
    value: string | number | undefined
  ) => void;
  onToggleSetComplete: (planDayExerciseId: string, setId: string) => void;
  onAddSet: (planDayExerciseId: string, setType: 'work' | 'warmup') => void;
  onRemoveSet: (planDayExerciseId: string, setId: string) => void;
  onToggleSetType: (planDayExerciseId: string, setId: string) => void;
  onAddAdHocExercise: (exercise: Exercise) => void;
  onRemoveWorkoutExercise: (planDayExerciseId: string) => void;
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
  lastPerformanceByExerciseId,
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
  onRemoveSet,
  onToggleSetType,
  onAddAdHocExercise,
  onRemoveWorkoutExercise,
  onSwapExercise,
  onPullForward,
  onSavePinnedNote,
  onFinishWorkout,
  onDiscardWorkout,
  onShowInfo,
}: ActiveWorkoutViewProps) {
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [showAddExercise, setShowAddExercise] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);
  const [headerHeight, setHeaderHeight] = useState<number>(76);

  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const updateHeight = () => {
      const h = Math.round(el.getBoundingClientRect().height);
      if (h > 0) setHeaderHeight(h);
    };
    updateHeight();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateHeight);
      ro.observe(el);
      return () => ro.disconnect();
    }
    return undefined;
  }, []);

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
    smallAreaLabel = `${doneWorkSets} von ${totalWorkSets} Sätzen geschafft`;
  } else {
    smallAreaLabel =
      remainingWorkSets === 1
        ? 'Noch 1 Satz bis zum Abschluss'
        : `Noch ${remainingWorkSets} Sätze bis zum Abschluss`;
  }

  return (
    <div
      className="flex flex-col flex-1"
      style={{ '--workout-header-h': `${headerHeight}px` } as React.CSSProperties}
    >
      {/* Top Zone: Calm Monochrome Context, Small-Area Bar & Overflow Menu */}
      <header
        ref={headerRef}
        className="sticky top-0 z-20 bg-[#111113]/95 backdrop-blur-sm border-b border-[#27272A] px-4 pt-safe pb-3 space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-[#F4F4F5] truncate">
                {workout.planDayName}
              </h1>
              {workout.isDeload && (
                <span className="px-2 py-0.5 rounded bg-[#18181B] border border-[#27272A] text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                  Deload
                </span>
              )}
            </div>
            <p className="text-xs text-[#A1A1AA] tabular-nums mt-0.5">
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
              className="min-w-[44px] min-h-[44px] -mr-1.5 flex items-center justify-center rounded-md text-[#A1A1AA] hover:text-[#F4F4F5]"
            >
              <MoreVertical className="w-5 h-5" />
            </button>

            {overflowOpen && (
              <div className="absolute right-0 top-12 w-64 rounded-lg bg-[#18181B] border border-[#27272A] p-2 space-y-1.5 z-40">
                {isWakeLockSupported() && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onToggleWakeLock();
                        setOverflowOpen(false);
                      }}
                      className="w-full min-h-[44px] px-3 rounded-md text-left text-xs font-medium text-[#F4F4F5] hover:bg-[#202024] flex items-center justify-between gap-2"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Sun className="w-4 h-4 text-[#A1A1AA]" />
                        Display anlassen
                      </span>
                      <span className="text-[#A1A1AA]">
                        {wakeLockEnabled ? 'Ein' : 'Aus'}
                      </span>
                    </button>
                    <div className="border-t border-[#27272A]" />
                  </>
                )}

                {!confirmDiscard ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDiscard(true)}
                    className="w-full min-h-[44px] px-3 rounded-md text-left text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#202024] flex items-center gap-2"
                  >
                    <Trash2 className="w-4 h-4" />
                    Workout verwerfen
                  </button>
                ) : (
                  <div className="p-2 rounded-md bg-[#111113] border border-[#27272A] space-y-2">
                    <p className="text-xs text-[#F4F4F5]">
                      Aktive Einheit wirklich verwerfen?
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDiscard(false);
                          setOverflowOpen(false);
                        }}
                        className="min-h-[38px] rounded bg-[#18181B] border border-[#27272A] text-xs text-[#A1A1AA]"
                      >
                        Abbrechen
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOverflowOpen(false);
                          onDiscardWorkout();
                        }}
                        className="min-h-[38px] rounded bg-[#F4F4F5] text-xs font-semibold text-[#111113]"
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

        {/* Small-Area Progress Rail (monochrome #F4F4F5) */}
        <div
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={smallAreaLabel}
          className="h-1 w-full rounded-full bg-[#27272A] overflow-hidden"
        >
          <div
            className="h-full bg-[#F4F4F5] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* Middle Zone: Precision Inline Set Matrices */}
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
              lastPerformanceByExerciseId={lastPerformanceByExerciseId}
              preferLowGrip={preferLowGrip}
              onUpdateSetField={onUpdateSetField}
              onToggleSetComplete={onToggleSetComplete}
              onAddSet={onAddSet}
              onRemoveSet={onRemoveSet}
              onToggleSetType={onToggleSetType}
              onRemoveExercise={onRemoveWorkoutExercise}
              onSwapExercise={onSwapExercise}
              onPullForward={onPullForward}
              onSavePinnedNote={onSavePinnedNote}
              onShowInfo={onShowInfo}
            />
          );
        })}

        {/* Spontaneous Exercise Add + Primary Finish Button */}
        <div className="pt-1 pb-4 space-y-3">
          <button
            type="button"
            onClick={() => setShowAddExercise(true)}
            className="w-full min-h-[48px] px-4 rounded-md bg-[#18181B] border border-[#27272A] hover:border-[#3F3F46] text-sm font-medium text-[#F4F4F5] flex items-center justify-between transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#A1A1AA]" />
              <span>Übung hinzufügen</span>
            </span>
            <span className="text-xs text-[#71717A]">nur heute</span>
          </button>

          <button
            type="button"
            onClick={onFinishWorkout}
            className="w-full min-h-[56px] px-4 rounded-md bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#111113] font-bold text-base flex items-center justify-between active:scale-[0.99] transition-all"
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

      {/* Sticky Thumb-Zone Rest Timer */}
      <RestTimerBar
        timer={timer}
        defaultRestSec={defaultRestSec}
        onStart={onStartTimer}
        onAdjust={onAdjustTimer}
        onSkip={onSkipTimer}
      />

      {showAddExercise && (
        <ExercisePickerSheet
          title="Übung hinzufügen"
          subtitle="Wird nur dieser laufenden Einheit hinzugefügt (Stammplan bleibt unverändert)."
          exercises={exercises}
          onSelectExercise={onAddAdHocExercise}
          onClose={() => setShowAddExercise(false)}
        />
      )}
    </div>
  );
}
