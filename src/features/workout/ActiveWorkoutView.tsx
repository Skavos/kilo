import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MoreVertical } from 'lucide-react';
import { DeviceSheet } from '../../components/DeviceSheet';
import { NewGymSheet } from '../../components/NewGymSheet';
import { ExercisePickerSheet } from '../../components/ExercisePickerSheet';
import { BarSteel } from '../../design/BarPlate';
import { deltaForExercise, deltaForSet } from '../../design/focusScroll';
import { tagStyle } from '../../design/tags';
import { formatDayLabelDe } from '../../engine/externalLoad';
import { entryIssue, enteredValues, type EntryField } from '../../engine/entry';
import { formatKgDe, resolveDeviceWeightSpec } from '../../engine/progression';
import { evaluatePullForwardOptions } from '../../engine/swap';
import type { CarryOver } from '../../engine/carryOver';
import { nextOpenSet } from '../../engine/workoutDraft';
import { ExerciseCard } from './ExerciseCard';
import { OrderSheet } from './OrderSheet';
import { RestTimerBar, type FocusSetInfo, type ReservePromptInfo } from './RestTimerBar';
import type { RestTimerState } from '../../hooks/useRestTimer';
import type {
  ActiveWorkoutExerciseDraft,
  ActiveWorkoutSetDraft,
  ActiveWorkoutState,
  Exercise,
  GymExerciseOverride,
  GymProfile,
} from '../../types/domain';

/** Height of the offer under a set (`SetRow`) */
const CARRY_OVER_ROW_PX = 48;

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
    field: EntryField | 'rir',
    value: string | number | undefined,
    confirmed?: boolean
  ) => void;
  /** `confirmed`: this surprising number was asked about and is meant */
  onToggleSetComplete: (planDayExerciseId: string, setId: string, confirmed?: EntryField) => void;
  onCarryOver: (planDayExerciseId: string, offer: CarryOver) => void;
  onAddSet: (planDayExerciseId: string, setType: 'work' | 'warmup') => void;
  onRemoveSet: (planDayExerciseId: string, setId: string) => void;
  onAddAdHocExercise: (exercise: Exercise) => void;
  onRemoveWorkoutExercise: (planDayExerciseId: string) => void;
  onSwapExercise: (planDayExerciseId: string, replacementExerciseId: string) => void;
  /** More than one: the gym of this workout can be corrected in the menu */
  gymProfiles: GymProfile[];
  onChangeGym: (gym: GymProfile) => void;
  onNewGym: (name: string) => void;
  onSaveDevice: (exercise: Exercise, override: GymExerciseOverride) => void;
  onPullForward: (targetPlanDayExerciseId: string, beforePlanDayExerciseId: string) => void;
  onReorder: (planDayExerciseIds: string[]) => void;
  onSavePinnedNote: (exerciseId: string, note: string) => void;
  onFinishWorkout: () => void;
  onDiscardWorkout: () => void;
}

/** Screen position of every block in the list (exercises and the buttons below them) */
function readTops(list: HTMLElement | null): Map<Element, number> {
  return new Map(Array.from(list?.children ?? [], (el) => [el, el.getBoundingClientRect().top]));
}

/** One short glide, however tall the finished exercise was */
const GLIDE_MS = 260;
const GLIDE_MAX_PX = 240;

/**
 * Under the thumb the next set appears where the last one was: a second tap this soon is a double
 * tap and must not tick it as well (Android itself counts 300 ms as one).
 */
const DOUBLE_TAP_MS = 400;

/** The question belongs to exactly these numbers: another number is another question */
const askKey = (s: ActiveWorkoutSetDraft) => `${s.id} ${s.weightKg} ${s.reps}`;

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
  onCarryOver,
  onAddSet,
  onRemoveSet,
  onAddAdHocExercise,
  onRemoveWorkoutExercise,
  onSwapExercise,
  gymProfiles,
  onChangeGym,
  onNewGym,
  onSaveDevice,
  onPullForward,
  onReorder,
  onSavePinnedNote,
  onFinishWorkout,
  onDiscardWorkout,
}: ActiveWorkoutViewProps) {
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [showAddExercise, setShowAddExercise] = useState(false);
  const [showOrder, setShowOrder] = useState(false);
  const [deviceFor, setDeviceFor] = useState<Exercise | null>(null);
  const [showNewGym, setShowNewGym] = useState(false);
  const [lastInteractedId, setLastInteractedId] = useState<string | null>(null);
  // „Rückgängig“ after another order also gives the exercise back that was up before
  const order = workout.exercises.map((e) => e.planDayExerciseId).join();
  const [beforeMove, setBeforeMove] = useState<{ order: string; focus: string | null; moved: string } | null>(null);
  const moveFocusTo = (id: string) => {
    setBeforeMove({ order, focus: lastInteractedId, moved: id });
    setLastInteractedId(id);
  };
  if (beforeMove && beforeMove.order === order) {
    if (lastInteractedId === beforeMove.moved) setLastInteractedId(beforeMove.focus);
    setBeforeMove(null);
  }
  // The working set completed last: its reserve can be added with one tap until the next set is done
  const [lastDoneSet, setLastDoneSet] = useState<{ exerciseId: string; setId: string } | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  // A number that contradicts everything Kilo knows is asked about once, before it counts
  const [asked, setAsked] = useState<string | null>(null);
  const issueOf = (draft: ActiveWorkoutExerciseDraft, set: ActiveWorkoutSetDraft) => {
    const ex = exercisesById.get(draft.exerciseId);
    return entryIssue(set, draft.sets, ex && resolveDeviceWeightSpec(ex, gymProfile).maxWeightKg);
  };
  const lastTapRef = useRef(-DOUBLE_TAP_MS);
  /** The field a set is waiting for, also if it is not on the screen */
  const goToField = (setId: string, field: EntryField) =>
    listRef.current
      ?.querySelector<HTMLElement>(`[data-set-id="${setId}"] input[aria-label$="${field === 'weightKg' ? 'kg' : 'Wiederholungen'}"]`)
      ?.focus();
  const toggleSetComplete = (planDayExerciseId: string, setId: string, confirmed = false) => {
    const now = performance.now();
    if (!confirmed && now - lastTapRef.current < DOUBLE_TAP_MS) return;
    lastTapRef.current = now;

    const draft = workout.exercises.find((e) => e.planDayExerciseId === planDayExerciseId);
    const sets = draft?.sets;
    const set = sets?.find((s) => s.id === setId);
    const issue = draft && set && !set.completed ? issueOf(draft, set) : undefined;
    if (issue && set && (issue.kind === 'unclear' || !confirmed)) {
      // The first tap asks. Another one is no answer, it only leads to the number
      if (issue.kind === 'unclear' || asked === askKey(set)) goToField(setId, issue.field);
      else setAsked(askKey(set));
      return;
    }
    setAsked(null);
    if (sets && set && !set.completed) {
      setLastDoneSet(set.setType === 'work' ? { exerciseId: planDayExerciseId, setId } : null);
      const finishesExercise =
        set.setType === 'work' &&
        sets.every((s) => s.setType !== 'work' || s.completed || s.id === setId);
      foldFromRef.current = finishesExercise ? readTops(listRef.current) : null;
    }
    onToggleSetComplete(planDayExerciseId, setId, issue?.field);
  };
  /** Where everything stood on screen before an exercise folded, moved or was swapped */
  const foldFromRef = useRef<Map<Element, number> | null>(null);
  // Another exercise is up: same short glide as after a finished one, not a scroll through the page
  const glideFromHere = () => {
    foldFromRef.current = readTops(listRef.current);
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

  // Already part of today: no use as a replacement
  const inWorkout = new Set(workout.exercises.map((e) => e.exerciseId));
  const allWorkSets = workout.exercises.flatMap((ex) =>
    ex.sets.filter((s) => s.setType === 'work')
  );
  const totalWorkSets = allWorkSets.length;
  const doneWorkSets = allWorkSets.filter((s) => s.completed).length;
  const remainingWorkSets = Math.max(0, totalWorkSets - doneWorkSets);
  // Nothing ticked: an empty workout must not count as done in the week
  const anyDone = workout.exercises.some((ex) => ex.sets.some((s) => s.completed));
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
  const openExercises = workout.exercises.filter(hasOpenWork);
  const firstOpen = openExercises[0];
  const activeExerciseId =
    interactedOpen?.planDayExerciseId ?? firstOpen?.planDayExerciseId ?? null;

  // The one set the big bottom button completes (same as the highlighted row)
  const activeDraft = workout.exercises.find((e) => e.planDayExerciseId === activeExerciseId);
  const activeMeta = activeDraft ? exercisesById.get(activeDraft.exerciseId) : undefined;
  const focusSetDraft = activeDraft ? nextOpenSet(activeDraft.sets) : undefined;
  let focusSet: FocusSetInfo | null = null;
  if (activeDraft && activeMeta && focusSetDraft) {
    // Exactly what will be stored, also for a field that was left empty
    const { weightKg: kg, reps } = enteredValues(focusSetDraft);
    const issue = issueOf(activeDraft, focusSetDraft);
    const set = focusSetDraft.setType === 'warmup' ? 'Aufwärmsatz' : `Satz ${focusSetDraft.setIndex}`;
    focusSet = {
      label: issue && asked === askKey(focusSetDraft) ? (issue.field === 'weightKg' ? 'Gewicht prüfen' : 'Wiederholungen prüfen') : `${set} fertig`,
      valueLabel:
        issue?.kind === 'unclear'
          ? issue.field === 'weightKg'
            ? 'Gewicht fehlt'
            : 'Wiederholungen fehlen'
          : activeMeta.isBodyweight && kg === 0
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
          otherExercise: lastDoneDraft.planDayExerciseId !== activeExerciseId,
          value: lastDone.rir,
        }
      : null;

  // After a set is done: keep the next one in view. A layout effect, because a finished exercise
  // folds in the same render: measuring earlier would scroll by the height that just disappeared.
  const focusSetId = focusSetDraft?.id ?? null;
  const mayCarryOver =
    focusSetDraft?.setType === 'work' && (activeDraft?.sets.filter((s) => s.setType === 'work' && !s.completed).length ?? 0) > 1;
  // Opened again in the middle: straight to the next set, nobody should have to look for it
  const cameBackRef = useRef(anyDone);
  const prevFocusSetIdRef = useRef<string | null>(anyDone ? null : focusSetId);
  useLayoutEffect(() => {
    const from = foldFromRef.current;
    foldFromRef.current = null;
    const cameBack = cameBackRef.current;
    cameBackRef.current = false;
    if (prevFocusSetIdRef.current === focusSetId) return;
    prevFocusSetIdRef.current = focusSetId;
    if (!focusSetId || document.activeElement instanceof HTMLInputElement) return; // never yank the page while typing
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>(`[data-set-id="${focusSetId}"]`);
    const block = Array.from(list?.children ?? []).find((el) => el.contains(row ?? null));
    const headerBottom = headerRef.current?.getBoundingClientRect().bottom;
    if (!list || !row || !block || headerBottom === undefined) return;

    const { top: rowTop, bottom } = row.getBoundingClientRect();
    // „60 kg auch für Satz 2 und 3“ may appear below: room for it now, instead of moving the page
    // under the finger later
    const rowBottom = bottom + (mayCarryOver ? CARRY_OVER_ROW_PX : 0);
    const headHeight = block.querySelector<HTMLElement>('[data-exercise-head]')?.offsetHeight ?? 0;
    const bar = document.querySelector('[data-bottom-bar]');
    const bottomLimit = (bar?.getBoundingClientRect().top ?? window.innerHeight) - 12;

    if (!from) {
      const delta = deltaForSet({ rowTop, rowBottom, topLimit: headerBottom + headHeight, bottomLimit });
      if (Math.abs(delta) >= 4) window.scrollBy({ top: delta, behavior: cameBack ? 'instant' : 'smooth' });
      return;
    }

    // Exercise finished: go to the final place at once and let everything glide there from where
    // it was. Folding and scrolling become one movement with a fixed length.
    const above = block.previousElementSibling?.getBoundingClientRect().height ?? 0;
    window.scrollBy({
      top: deltaForExercise({
        sectionTop: block.getBoundingClientRect().top,
        headerBottom,
        peek: above <= 96 ? above : 0,
        headHeight,
        rowTop,
        rowBottom,
        bottomLimit,
      }),
      behavior: 'instant',
    });
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    readTops(list).forEach((top, el) => {
      const shift = Math.max(-GLIDE_MAX_PX, Math.min(GLIDE_MAX_PX, (from.get(el) ?? top) - top));
      if (Math.abs(shift) < 2) return;
      el.animate([{ transform: `translateY(${shift}px)` }, { transform: 'none' }], {
        duration: GLIDE_MS,
        easing: 'cubic-bezier(0.2, 0, 0, 1)',
      });
    });
  });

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
                  <>
                    <label className="min-h-[52px] flex items-center justify-between gap-3 border-b border-line">
                      <span className="font-medium">Studio</span>
                      <select
                        value={workout.gymProfileId}
                        onChange={(e) => {
                          setOverflowOpen(false);
                          const gym = gymProfiles.find((g) => g.id === e.target.value);
                          if (gym) onChangeGym(gym);
                          else setShowNewGym(true);
                        }}
                        className="bg-raised min-h-[48px] min-w-0 max-w-[150px] text-right"
                      >
                        {gymProfiles.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name}
                          </option>
                        ))}
                        <option value="">Neues Studio</option>
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={() => setConfirmDiscard(true)}
                      className="w-full min-h-[52px] text-left font-medium"
                    >
                      Training verwerfen
                    </button>
                  </>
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
      <div ref={listRef} className="divide-y divide-line flex-1 [overflow-anchor:none]">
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
                glideFromHere();
                onPullForward(nextOpenAfterCurrent.planDayExerciseId, current.planDayExerciseId);
                moveFocusTo(nextOpenAfterCurrent.planDayExerciseId);
              },
            };
          } else if (current && currentEx && idx !== currentIdx && hasOpenWork(draft)) {
            moveAction = {
              label: 'Jetzt machen',
              warning: evaluatePullForwardOptions({
                skippedExercise: currentEx,
                laterExercises: [{ planDayExerciseId: draft.planDayExerciseId, exercise: ex }],
              })[0]?.preFatigueWarning,
              onMove: () => {
                glideFromHere();
                // Right above the current one: nothing has to move, it is simply its turn
                if (idx === currentIdx - 1) return setLastInteractedId(draft.planDayExerciseId);
                onPullForward(draft.planDayExerciseId, current.planDayExerciseId);
                moveFocusTo(draft.planDayExerciseId);
              },
            };
          }

          return (
            <div key={draft.planDayExerciseId}>
              <ExerciseCard
                draft={draft}
                exercise={ex}
                isCurrentExercise={activeExerciseId === draft.planDayExerciseId}
                swapPool={exercises.filter((e) => !inWorkout.has(e.id))}
                isDeload={workout.isDeload}
                moveAction={moveAction}
                onOpenOrder={
                  openExercises.length > 1 && hasOpenWork(draft) ? () => setShowOrder(true) : undefined
                }
                gymProfile={gymProfile}
                historicalExerciseIds={historicalExerciseIds}
                lastPerformanceByExerciseId={lastPerformanceByExerciseId}
                preferLowGrip={preferLowGrip}
                onInteract={() => setLastInteractedId(draft.planDayExerciseId)}
                onUpdateSetField={(...change) => {
                  lastTapRef.current = -DOUBLE_TAP_MS; // whoever changes a number in between means the next tap
                  onUpdateSetField(...change);
                }}
                onToggleSetComplete={toggleSetComplete}
                onConfirmSet={(planDayExerciseId, setId) => toggleSetComplete(planDayExerciseId, setId, true)}
                issueOf={(set) => issueOf(draft, set)}
                isAsked={(set) => asked === askKey(set)}
                onCarryOver={onCarryOver}
                onAddSet={onAddSet}
                onRemoveSet={onRemoveSet}
                onRemoveExercise={onRemoveWorkoutExercise}
                onSwapExercise={(planDayExerciseId, replacementExerciseId) => {
                  glideFromHere();
                  onSwapExercise(planDayExerciseId, replacementExerciseId);
                }}
                onSavePinnedNote={onSavePinnedNote}
                onOpenDevice={gymProfile && !ex.isBodyweight ? () => setDeviceFor(ex) : undefined}
              />
            </div>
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

          {/* Finishing early. Once everything is done, the big button at the bottom does it */}
          {!allWorkSetsDone && (
            <button
              type="button"
              onClick={anyDone ? onFinishWorkout : onDiscardWorkout}
              className="w-full min-h-[60px] px-4 py-2 rounded-[3px] text-left flex flex-wrap items-center justify-between gap-x-4 btn-secondary font-semibold"
            >
              <span>{anyDone ? 'Training abschließen' : 'Training verwerfen'}</span>
              {/* Say what finishing now means instead of asking again afterwards */}
              {anyDone && remainingWorkSets > 0 && (
                <span className="text-[0.9375rem] font-medium text-ink-2 tabular-nums">
                  {remainingWorkSets === 1 ? '1 Satz offen' : `${remainingWorkSets} Sätze offen`}
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Sticky thumb zone: rest, reserve and the one big button */}
      <RestTimerBar
        timer={timer}
        onFinish={allWorkSetsDone ? onFinishWorkout : undefined}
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

      {showOrder && (
        <OrderSheet
          items={openExercises.map((e) => ({
            id: e.planDayExerciseId,
            name: exercisesById.get(e.exerciseId)?.name ?? 'Übung',
          }))}
          onReorder={(ids) => {
            onReorder(ids);
            // Another one on top is the one to do now
            if (ids[0] !== firstOpen?.planDayExerciseId) moveFocusTo(ids[0]);
          }}
          onClose={() => setShowOrder(false)}
        />
      )}

      {deviceFor && gymProfile && (
        <DeviceSheet
          exercise={deviceFor}
          gym={gymProfile}
          onSave={(override) => onSaveDevice(deviceFor, override)}
          onClose={() => setDeviceFor(null)}
        />
      )}

      {showNewGym && <NewGymSheet onSave={onNewGym} onClose={() => setShowNewGym(false)} />}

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
