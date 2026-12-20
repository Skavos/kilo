import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, MoreVertical, Plus, Sun, Trash2 } from 'lucide-react';
import { ExercisePickerSheet } from '../../components/ExercisePickerSheet';
import { isWakeLockSupported } from '../../services/wakeLock';
import { formatDayLabelDe } from '../../engine/externalLoad';
import { evaluatePullForwardOptions } from '../../engine/swap';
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
}: ActiveWorkoutViewProps) {
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [showAddExercise, setShowAddExercise] = useState(false);
  const [lastInteractedId, setLastInteractedId] = useState<string | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const [headerHeight, setHeaderHeight] = useState<number>(68);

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

  const allWorkSets = workout.exercises.flatMap((ex) =>
    ex.sets.filter((s) => s.setType === 'work')
  );
  const totalWorkSets = allWorkSets.length;
  const doneWorkSets = allWorkSets.filter((s) => s.completed).length;
  const remainingWorkSets = Math.max(0, totalWorkSets - doneWorkSets);
  const allWorkSetsDone = totalWorkSets > 0 && remainingWorkSets === 0;
  const isEndSpurt = totalWorkSets > 0 && remainingWorkSets > 0 && remainingWorkSets <= 2;

  // SEEV focus: determine the single active exercise so its next open working set gets high salience
  // Any open set counts (open warm-ups are never skipped)
  const hasOpenWork = (ex: ActiveWorkoutState['exercises'][number]) =>
    ex.sets.some((s) => !s.completed);

  const interactedOpen = lastInteractedId
    ? workout.exercises.find(
        (ex) => ex.planDayExerciseId === lastInteractedId && hasOpenWork(ex)
      )
    : undefined;
  const firstOpen = workout.exercises.find(hasOpenWork);
  const activeExerciseId =
    interactedOpen?.planDayExerciseId ?? firstOpen?.planDayExerciseId ?? null;

  const progressText =
    totalWorkSets === 0
      ? 'Aufwärmeinheit'
      : allWorkSetsDone
        ? `Alle ${totalWorkSets} Sätze geschafft`
        : isEndSpurt
          ? remainingWorkSets === 1
            ? 'Noch 1 Satz bis zum Abschluss'
            : `Noch ${remainingWorkSets} Sätze bis zum Abschluss`
          : `${doneWorkSets} / ${totalWorkSets} Sätze`;

  // At 100 % the rest timer is pointless: stop it so "Einheit abschließen" is the only CTA
  const timerActive = timer.isRunning || timer.justFinished;
  useEffect(() => {
    if (allWorkSetsDone && timerActive) onSkipTimer();
  }, [allWorkSetsDone, timerActive, onSkipTimer]);

  return (
    <div
      className="flex flex-col flex-1 bg-[#0D0D0F]"
      style={{ '--workout-header-h': `${headerHeight}px` } as React.CSSProperties}
    >
      {/* Top Zone: Clean native header without progress bar */}
      <header
        ref={headerRef}
        className="sticky top-0 z-30 bg-[#0D0D0F] border-b border-[#26262B] px-4 pt-safe pb-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[#F5F5F7] truncate">
                {workout.planDayName}
              </h1>
              {workout.isDeload && (
                <span className="px-2 py-0.5 rounded-md bg-[#22C55E]/[0.14] text-[13px] font-medium text-[#22C55E]">
                  Entlastung
                </span>
              )}
              {workout.sessionDateUtc && (
                <span className="px-2 py-0.5 rounded-md bg-[#242429] text-[13px] font-medium text-[#F5F5F7] whitespace-nowrap">
                  Nachtrag · {formatDayLabelDe(new Date(workout.sessionDateUtc))}
                </span>
              )}
            </div>
            <p
              className={`text-[14px] tabular-nums mt-0.5 ${
                allWorkSetsDone || isEndSpurt
                  ? 'text-[#22C55E] font-medium'
                  : 'text-[#A1A1AA]'
              }`}
            >
              {progressText}
            </p>
          </div>

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setOverflowOpen((prev) => !prev);
                setConfirmDiscard(false);
              }}
              aria-label="Trainingsmenü"
              aria-expanded={overflowOpen}
              className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-lg text-[#A1A1AA] hover:text-[#F5F5F7]"
            >
              <MoreVertical className="w-5 h-5" />
            </button>

            {overflowOpen && (
              <div className="absolute right-0 top-12 w-64 rounded-xl bg-[#18181B] border border-[#26262B] p-2 space-y-1.5 z-40">
                {isWakeLockSupported() && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onToggleWakeLock();
                        setOverflowOpen(false);
                      }}
                      className="w-full min-h-[44px] px-3 rounded-lg text-left text-[15px] text-[#F5F5F7] hover:bg-[#242429] flex items-center justify-between gap-2"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Sun className="w-4 h-4 text-[#A1A1AA]" />
                        Display anlassen
                      </span>
                      <span className="text-[14px] text-[#A1A1AA]">
                        {wakeLockEnabled ? 'Ein' : 'Aus'}
                      </span>
                    </button>
                    <div className="border-t border-[#26262B]" />
                  </>
                )}

                {!confirmDiscard ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDiscard(true)}
                    className="w-full min-h-[44px] px-3 rounded-lg text-left text-[15px] text-[#A1A1AA] hover:text-[#F5F5F7] hover:bg-[#242429] flex items-center gap-2"
                  >
                    <Trash2 className="w-4 h-4" />
                    Training verwerfen
                  </button>
                ) : (
                  <div className="p-2.5 rounded-lg bg-[#0D0D0F] border border-[#26262B] space-y-2.5">
                    <p className="text-[14px] text-[#F5F5F7]">
                      Aktive Einheit wirklich verwerfen?
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDiscard(false);
                          setOverflowOpen(false);
                        }}
                        className="min-h-[44px] rounded-lg bg-[#18181B] text-[14px] text-[#F5F5F7]"
                      >
                        Abbrechen
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOverflowOpen(false);
                          onDiscardWorkout();
                        }}
                        className="min-h-[44px] rounded-lg bg-[#3A1C1C] hover:bg-[#4A2222] text-[14px] font-semibold text-[#FCA5A5]"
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
      </header>

      {/* Middle Zone: Flat full-width exercises separated by 1px dividers */}
      <div className="divide-y divide-[#26262B] flex-1">
        {workout.exercises.map((draft, idx) => {
          const ex = exercisesById.get(draft.exerciseId);
          if (!ex) return null;

          // Reorder on the exercise you mean: open later exercise → "Jetzt machen",
          // current exercise (machine busy) → "Später machen" (swaps with the next open one).
          const currentIdx = workout.exercises.findIndex(
            (e) => e.planDayExerciseId === activeExerciseId
          );
          const current = currentIdx >= 0 ? workout.exercises[currentIdx] : undefined;
          const currentEx = current ? exercisesById.get(current.exerciseId) : undefined;
          const nextOpenAfterCurrent = workout.exercises
            .slice(currentIdx + 1)
            .find(hasOpenWork);
          let moveAction: { label: string; warning?: string; onMove: () => void } | undefined;
          if (current && draft.planDayExerciseId === current.planDayExerciseId && nextOpenAfterCurrent) {
            moveAction = {
              label: 'Später machen',
              onMove: () => {
                onPullForward(nextOpenAfterCurrent.planDayExerciseId, current.planDayExerciseId);
                setLastInteractedId(nextOpenAfterCurrent.planDayExerciseId);
              },
            };
          } else if (current && currentEx && idx > currentIdx && hasOpenWork(draft)) {
            moveAction = {
              label: 'Jetzt machen',
              warning: evaluatePullForwardOptions({
                skippedExercise: currentEx,
                laterExercises: [{ planDayExerciseId: draft.planDayExerciseId, exercise: ex }],
              })[0]?.preFatigueWarning,
              onMove: () => {
                onPullForward(draft.planDayExerciseId, current.planDayExerciseId);
                setLastInteractedId(draft.planDayExerciseId);
              },
            };
          }

          return (
            <ExerciseCard
              key={draft.planDayExerciseId}
              draft={draft}
              exercise={ex}
              isCurrentExercise={activeExerciseId === draft.planDayExerciseId}
              allExercises={exercises}
              moveAction={moveAction}
              gymProfile={gymProfile}
              historicalExerciseIds={historicalExerciseIds}
              lastPerformanceByExerciseId={lastPerformanceByExerciseId}
              preferLowGrip={preferLowGrip}
              onInteract={() => setLastInteractedId(draft.planDayExerciseId)}
              onUpdateSetField={onUpdateSetField}
              onToggleSetComplete={onToggleSetComplete}
              onAddSet={onAddSet}
              onRemoveSet={onRemoveSet}
              onToggleSetType={onToggleSetType}
              onRemoveExercise={onRemoveWorkoutExercise}
              onSwapExercise={onSwapExercise}
              onSavePinnedNote={onSavePinnedNote}
            />
          );
        })}

        {/* Spontaneous Exercise Add + Primary Finish Button */}
        <div className="px-4 py-6 space-y-3">
          <button
            type="button"
            onClick={() => setShowAddExercise(true)}
            className="w-full min-h-[48px] px-4 rounded-xl bg-[#18181B] hover:bg-[#242429] text-[15px] font-medium text-[#F5F5F7] flex items-center justify-between transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#A1A1AA]" />
              <span>Übung hinzufügen</span>
            </span>
            <span className="text-[13px] text-[#A1A1AA]">nur heute</span>
          </button>

          <button
            type="button"
            onClick={onFinishWorkout}
            className={`w-full min-h-[54px] px-4 rounded-xl font-semibold text-[16px] flex items-center justify-between active:scale-[0.99] transition-all ${
              allWorkSetsDone
                ? 'btn-primary'
                : 'bg-[#18181B] hover:bg-[#242429] text-[#F5F5F7]'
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

      {/* Sticky Thumb-Zone Rest Timer */}
      {!allWorkSetsDone && (
        <RestTimerBar
          timer={timer}
          defaultRestSec={defaultRestSec}
          onStart={onStartTimer}
          onAdjust={onAdjustTimer}
          onSkip={onSkipTimer}
        />
      )}

      {showAddExercise && (
        <ExercisePickerSheet
          title="Übung hinzufügen"
          subtitle="Gilt nur für heute – dein Plan bleibt unverändert."
          exercises={exercises}
          onSelectExercise={onAddAdHocExercise}
          onClose={() => setShowAddExercise(false)}
        />
      )}
    </div>
  );
}
