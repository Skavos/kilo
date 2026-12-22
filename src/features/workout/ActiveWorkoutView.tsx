import { useEffect, useRef, useState } from 'react';
import { MoreVertical } from 'lucide-react';
import { ExercisePickerSheet } from '../../components/ExercisePickerSheet';
import { BarSteel } from '../../design/BarPlate';
import { tagStyle } from '../../design/tags';
import { formatDayLabelDe } from '../../engine/externalLoad';
import { formatKgDe } from '../../engine/progression';
import { evaluatePullForwardOptions } from '../../engine/swap';
import { nextOpenSet } from '../../engine/workoutDraft';
import { ExerciseCard } from './ExerciseCard';
import { RestTimerBar, type FocusSetInfo, type ReservePromptInfo } from './RestTimerBar';
import type { RestTimerState } from '../../hooks/useRestTimer';
import type {
  ActiveWorkoutState,
  Exercise,
  GymProfile,
} from '../../types/domain';

interface ActiveWorkoutViewProps {
  workout: ActiveWorkoutState;
  /** Position of the training day in its plan: decides the plate colour */
  dayOrder?: number;
  exercises: Exercise[];
  exercisesById: Map<string, Exercise>;
  gymProfile?: GymProfile;
  historicalExerciseIds: Set<string>;
  lastPerformanceByExerciseId: Map<string, string>;
  preferLowGrip: boolean;
  timer: RestTimerState;
  onStartTimer: (sec: number, label?: string) => void;
  onAdjustTimer: (deltaSec: number) => void;
  onSkipTimer: () => void;
  onUpdateSetField: (
    planDayExerciseId: string,
    setId: string,
    field: 'weightKg' | 'reps' | 'rir',
    value: string | number | undefined
  ) => void;
  onToggleSetComplete: (planDayExerciseId: string, setId: string) => void;
  onAddSet: (planDayExerciseId: string, setType: 'work' | 'warmup') => void;
  onRemoveSet: (planDayExerciseId: string, setId: string) => void;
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
  dayOrder,
  exercises,
  exercisesById,
  gymProfile,
  historicalExerciseIds,
  lastPerformanceByExerciseId,
  preferLowGrip,
  timer,
  onStartTimer,
  onAdjustTimer,
  onSkipTimer,
  onUpdateSetField,
  onToggleSetComplete,
  onAddSet,
  onRemoveSet,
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
  // The working set completed last: its reserve can be added during the rest with one tap
  const [lastDoneSet, setLastDoneSet] = useState<{ exerciseId: string; setId: string } | null>(null);
  const toggleSetComplete = (planDayExerciseId: string, setId: string) => {
    const set = workout.exercises
      .find((e) => e.planDayExerciseId === planDayExerciseId)
      ?.sets.find((s) => s.id === setId);
    if (set && !set.completed && set.setType === 'work') {
      setLastDoneSet({ exerciseId: planDayExerciseId, setId });
    }
    onToggleSetComplete(planDayExerciseId, setId);
  };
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

  // SEEV focus: determine the single active exercise so its next open working set gets high salience.
  // Once all working sets are done the exercise is finished (and collapsed): a forgotten warm-up
  // must not hold the focus in a hidden row. Which set is next: nextOpenSet.
  const hasOpenWork = (ex: ActiveWorkoutState['exercises'][number]) => {
    const work = ex.sets.filter((s) => s.setType === 'work');
    if (work.length > 0 && work.every((s) => s.completed)) return false;
    return ex.sets.some((s) => !s.completed);
  };

  const interactedOpen = lastInteractedId
    ? workout.exercises.find(
        (ex) => ex.planDayExerciseId === lastInteractedId && hasOpenWork(ex)
      )
    : undefined;
  const firstOpen = workout.exercises.find(hasOpenWork);
  const activeExerciseId =
    interactedOpen?.planDayExerciseId ?? firstOpen?.planDayExerciseId ?? null;

  // The one set the big bottom button completes (same as the highlighted row)
  const activeDraft = workout.exercises.find((e) => e.planDayExerciseId === activeExerciseId);
  const activeMeta = activeDraft ? exercisesById.get(activeDraft.exerciseId) : undefined;
  const focusSetDraft = activeDraft ? nextOpenSet(activeDraft.sets) : undefined;
  let focusSet: FocusSetInfo | null = null;
  if (activeDraft && activeMeta && focusSetDraft) {
    const kg = parseFloat(focusSetDraft.weightKg.replace(',', '.')) || 0;
    const reps = parseInt(focusSetDraft.reps, 10) || 0;
    focusSet = {
      label:
        focusSetDraft.setType === 'warmup' ? 'Aufwärmsatz' : `Satz ${focusSetDraft.setIndex}`,
      valueLabel:
        activeMeta.isBodyweight && kg === 0
          ? `${reps} Wdh.`
          : `${formatKgDe(kg)} kg × ${reps}`,
      exerciseName: activeMeta.name,
    };
  }

  const lastDoneDraft = lastDoneSet
    ? workout.exercises.find((e) => e.planDayExerciseId === lastDoneSet.exerciseId)
    : undefined;
  const lastDone = lastDoneDraft?.sets.find((s) => s.id === lastDoneSet?.setId);
  const reservePrompt: ReservePromptInfo | null =
    lastDoneDraft && lastDone && lastDone.completed && lastDone.setType === 'work'
      ? {
          setLabel: `Satz ${lastDone.setIndex}`,
          exerciseName: exercisesById.get(lastDoneDraft.exerciseId)?.name ?? '',
          value: lastDone.rir,
        }
      : null;

  // After a set is done, bring the next focus set into view if it hides behind the bars
  const focusSetId = focusSetDraft?.id ?? null;
  const prevFocusSetIdRef = useRef<string | null>(focusSetId);
  useEffect(() => {
    if (prevFocusSetIdRef.current === focusSetId) return;
    prevFocusSetIdRef.current = focusSetId;
    if (!focusSetId) return;
    const active = document.activeElement;
    if (active instanceof HTMLInputElement) return; // never yank the page while typing
    const frame = window.requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-set-id="${focusSetId}"]`);
      if (!el) return;
      const rect = el.getBoundingClientRect();
      // Scroll only as far as needed: just above the real bottom bar (its height changes with
      // the timer and the reserve row), never past the workout header + sticky exercise header.
      const bar = document.querySelector<HTMLElement>('[data-bottom-bar]');
      const bottomLimit = (bar ? bar.getBoundingClientRect().top : window.innerHeight - 170) - 12;
      const topLimit = headerHeight + 90;
      let delta = 0;
      if (rect.bottom > bottomLimit) delta = rect.bottom - bottomLimit;
      if (rect.top - delta < topLimit) delta = rect.top - topLimit;
      if (Math.abs(delta) < 4) return;
      window.scrollTo({ top: Math.max(0, window.scrollY + delta), behavior: 'smooth' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusSetId, headerHeight]);

  const progressText =
    totalWorkSets === 0
      ? 'Nur Aufwärmen'
      : allWorkSetsDone
        ? `Alle ${totalWorkSets} Sätze geschafft`
        : remainingWorkSets === 1
          ? 'Noch ein Satz'
          : `${doneWorkSets} von ${totalWorkSets} Sätzen`;
  const maxSets = Math.max(
    1,
    ...workout.exercises.map((e) => e.sets.filter((x) => x.setType === 'work').length)
  );

  // At 100 % the rest timer is pointless: stop it so "Training abschließen" is the only CTA
  const timerActive = timer.isRunning || timer.justFinished;
  useEffect(() => {
    if (allWorkSetsDone && timerActive) onSkipTimer();
  }, [allWorkSetsDone, timerActive, onSkipTimer]);

  return (
    <div
      className="flex flex-col flex-1"
      style={
        { ...tagStyle(dayOrder), '--workout-header-h': `${headerHeight}px` } as React.CSSProperties
      }
    >
      <header ref={headerRef} className="sticky top-0 z-30 bg-ground border-b border-line pl-4 pr-2 pt-safe pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 pt-1">
            <h1 className="cast text-[min(1.25rem,8.6vw)] leading-tight break-words">{workout.planDayName}</h1>
            <p role="status" className="mt-0.5 text-[0.9375rem] tabular-nums text-ink-2">
              {progressText}
              {workout.isDeload && ', Entlastung'}
              {workout.sessionDateUtc &&
                `, nachgetragen für ${formatDayLabelDe(new Date(workout.sessionDateUtc))}`}
            </p>
          </div>

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setOverflowOpen((prev) => !prev);
                setConfirmDiscard(false);
              }}
              aria-label="Menü des Trainings"
              aria-expanded={overflowOpen}
              className="w-12 h-12 flex items-center justify-center text-ink-2"
            >
              <MoreVertical className="w-6 h-6" />
            </button>

            {overflowOpen && (
              <div className="absolute right-0 top-12 w-64 bg-raised border-t-[3px] border-steel px-4 py-1 z-40">
                {!confirmDiscard ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDiscard(true)}
                    className="w-full min-h-[52px] text-left font-medium"
                  >
                    Training verwerfen
                  </button>
                ) : (
                  <div className="py-3">
                    <p className="leading-snug">
                      {doneWorkSets > 0
                        ? `Wirklich verwerfen? ${doneWorkSets === 1 ? 'Ein Satz geht' : `${doneWorkSets} Sätze gehen`} verloren.`
                        : 'Wirklich verwerfen?'}
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDiscard(false);
                          setOverflowOpen(false);
                        }}
                        className="min-h-[48px] rounded-[3px] btn-secondary font-semibold"
                      >
                        Behalten
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOverflowOpen(false);
                          onDiscardWorkout();
                        }}
                        className="min-h-[48px] rounded-[3px] btn-secondary font-semibold"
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

        {/* The bar of this workout: one group per exercise, one thin plate per working set */}
        {totalWorkSets > 0 && (
          <div aria-hidden="true" className="relative mt-2.5 mr-2 h-[26px] flex items-center">
            <BarSteel thickness={5} />
            <div className="relative w-full flex items-center justify-between px-1.5 gap-1.5">
              {workout.exercises.map((e) => {
                const work = e.sets.filter((x) => x.setType === 'work');
                if (work.length === 0) return null;
                const plate = Math.max(3, Math.min(7, 190 / totalWorkSets));
                return (
                  <span key={e.planDayExerciseId} className="flex items-center gap-[2px] bg-ground px-[2px]">
                    {work.map((x) => (
                      <span
                        key={x.id}
                        className="block rounded-[1px]"
                        style={{
                          width: plate,
                          height: Math.round(16 + (work.length / maxSets) * 10),
                          backgroundColor: x.completed ? 'var(--tag)' : 'var(--color-ground)',
                          boxShadow: x.completed
                            ? undefined
                            : `inset 0 0 0 1.5px ${
                                e.planDayExerciseId === activeExerciseId
                                  ? 'var(--color-ink)'
                                  : 'var(--color-steel)'
                              }`,
                        }}
                      />
                    ))}
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {/* Middle Zone: Flat full-width exercises separated by 1px dividers */}
      <div className="divide-y divide-line flex-1">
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
              onToggleSetComplete={toggleSetComplete}
              onAddSet={onAddSet}
              onRemoveSet={onRemoveSet}
              onRemoveExercise={onRemoveWorkoutExercise}
              onSwapExercise={onSwapExercise}
              onSavePinnedNote={onSavePinnedNote}
            />
          );
        })}

        <div className="px-4 py-6 space-y-3">
          <button
            type="button"
            onClick={() => setShowAddExercise(true)}
            className="btn-text min-h-[48px] text-[0.9375rem]"
          >
            Übung für heute hinzufügen
          </button>

          <button
            type="button"
            onClick={onFinishWorkout}
            className={`w-full min-h-[60px] px-4 py-2 rounded-[3px] text-left flex flex-wrap items-center justify-between gap-x-4 ${
              allWorkSetsDone ? 'btn-primary text-[1.1875rem]' : 'btn-secondary font-semibold'
            }`}
          >
            <span>{doneWorkSets > 0 ? 'Training abschließen' : 'Ohne Sätze beenden'}</span>
            {/* Say what finishing now means instead of asking again afterwards */}
            {!allWorkSetsDone && doneWorkSets > 0 && (
              <span className="text-[0.9375rem] font-medium text-ink-2 tabular-nums">
                {remainingWorkSets === 1 ? '1 Satz offen' : `${remainingWorkSets} Sätze offen`}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Sticky Thumb-Zone Rest Timer */}
      {!allWorkSetsDone && (
        <RestTimerBar
          timer={timer}
          restSec={activeDraft?.restSec ?? 90}
          focusSet={focusSet}
          onCompleteFocusSet={() => {
            if (activeDraft && focusSetDraft) {
              setLastInteractedId(activeDraft.planDayExerciseId);
              toggleSetComplete(activeDraft.planDayExerciseId, focusSetDraft.id);
            }
          }}
          onStart={onStartTimer}
          onAdjust={onAdjustTimer}
          onSkip={onSkipTimer}
          reservePrompt={reservePrompt}
          onSetReserve={(value) => {
            if (lastDoneDraft && lastDone) {
              onUpdateSetField(lastDoneDraft.planDayExerciseId, lastDone.id, 'rir', value);
            }
          }}
        />
      )}

      {showAddExercise && (
        <ExercisePickerSheet
          title="Übung hinzufügen"
          subtitle="Nur für heute. Dein Plan bleibt, wie er ist."
          exercises={exercises}
          onSelectExercise={onAddAdHocExercise}
          onClose={() => setShowAddExercise(false)}
        />
      )}
    </div>
  );
}
