import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Glyph } from '../../design/Glyph';
import { DeviceSheet } from '../../components/DeviceSheet';
import { NewGymSheet } from '../../components/NewGymSheet';
import { ExercisePickerSheet } from '../../components/ExercisePickerSheet';
import { formatDayLabelDe } from '../../engine/externalLoad';
import { enteredValues, entryIssue, type EntryField, type SetChange } from '../../engine/entry';
import { nextTime } from '../../engine/feedback';
import { noteOf } from '../../engine/lastSession';
import { isAssisted, resolveDeviceWeightSpec } from '../../engine/progression';
import { gainOf, recordSet } from '../../engine/records';
import { evaluatePullForwardOptions, findSwapCandidates } from '../../engine/swap';
import type { CarryOver } from '../../engine/carryOver';
import { currentExercise, currentSet, hasOpenWork, isOpenSet } from '../../engine/workoutDraft';
import type { RestTimerState } from '../../hooks/useRestTimer';
import type {
  ActiveWorkoutExerciseDraft,
  ActiveWorkoutState,
  WorkoutPlace,
  Exercise,
  GymExerciseOverride,
  GymProfile,
} from '../../types/domain';
import { ExercisesSheet, type ExerciseEntry } from './ExercisesSheet';
import { LiftView } from './LiftView';
import { NoteSheet } from './NoteSheet';
import { RestView, type SetInHand } from './RestView';
import { ReviewView } from './ReviewView';
import { RepsSheet, SetSheet } from './SetSheet';
import { SwapSheet } from './SwapSheet';
import { setName, startIsReplaced } from './labels';
import { WorkoutBar } from './parts';
import { useHold } from './useHold';

interface ActiveWorkoutViewProps {
  workout: ActiveWorkoutState;
  /** Kept with the workout, so it goes on at the same set after an interruption */
  place: WorkoutPlace;
  onPlace: (change: WorkoutPlace) => void;
  /** Position of the training day in its plan: decides the plate colour */
  exercises: Exercise[];
  exercisesById: Map<string, Exercise>;
  gymProfile?: GymProfile;
  historicalExerciseIds: Set<string>;
  lastPerformanceByExerciseId: Map<string, string>;
  /** Weight a set has to beat to be a record, by exercise. Missing: too little to compare with */
  recordsToBeat: Map<string, number>;
  preferLowGrip: boolean;
  timer: RestTimerState;
  onStartTimer: (sec: number) => void;
  onAdjustTimer: (deltaSec: number) => void;
  onSkipTimer: () => void;
  /** `confirmed`: surprising numbers that were asked about and are meant */
  onUpdateSet: (planDayExerciseId: string, setId: string, change: SetChange, confirmed?: EntryField[]) => void;
  onSkipSets: (planDayExerciseId: string, setIds: string[], skipped: boolean, message?: string) => void;
  onToggleSetComplete: (planDayExerciseId: string, setId: string, startsRest?: boolean) => void;
  onCarryOver: (
    planDayExerciseId: string,
    setId: string,
    change: SetChange,
    confirmed: EntryField[],
    offer: CarryOver
  ) => void;
  onAddSet: (planDayExerciseId: string, setType: 'work' | 'warmup') => void;
  onRemoveSet: (planDayExerciseId: string, setId: string) => void;
  onAddAdHocExercise: (exercise: Exercise) => void;
  onRemoveWorkoutExercise: (planDayExerciseId: string) => void;
  onSwapExercise: (planDayExerciseId: string, replacementExerciseId: string) => void;
  /** More than one: the gym of this workout can be corrected in the list */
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

/** What lies on top. The list stays open below the others, so closing them leads back to it */
type OnTop =
  | { kind: 'set'; exerciseId: string; setId: string; startWith?: EntryField }
  | { kind: 'reps' }
  | { kind: 'swap'; exerciseId: string }
  | { kind: 'note'; exerciseId: string }
  | { kind: 'device'; exerciseId: string }
  | { kind: 'add' }
  | { kind: 'gym' };

/**
 * The workout. Three pictures and never two at once: lift (wine and blue), rest (green, running out) and a
 * last look at everything. Which one it is follows from what is entered and from the clock, nothing is stored.
 */
export function ActiveWorkoutView({
  workout,
  place,
  onPlace,
  exercises,
  exercisesById,
  gymProfile,
  historicalExerciseIds,
  lastPerformanceByExerciseId,
  recordsToBeat,
  preferLowGrip,
  timer,
  onStartTimer,
  onAdjustTimer,
  onSkipTimer,
  onUpdateSet,
  onSkipSets,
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
  /** The list of all exercises. From the name of one it opens with this one unfolded */
  const [list, setList] = useState<{ unfolded?: string } | null>(null);
  const [onTop, setOnTop] = useState<OnTop | null>(null);
  const [asksDiscard, setAsksDiscard] = useState(false);
  /** Wants to finish although something is open */
  const [isReviewing, setIsReviewing] = useState(false);

  const nameOf = (draft: ActiveWorkoutExerciseDraft) => exercisesById.get(draft.exerciseId)?.name ?? 'Übung';
  // An exercise nobody knows any more has nothing to show
  const known = workout.exercises.filter((e) => exercisesById.has(e.exerciseId));
  const draftOf = (id: string) => known.find((e) => e.planDayExerciseId === id);

  const current = currentExercise(known, place.exerciseId);
  const set = current && currentSet(current.sets, place.setId);
  const currentId = current?.planDayExerciseId;

  const workSets = known.flatMap((e) => e.sets.filter((s) => s.setType === 'work'));
  const doneSets = workSets.filter((s) => s.completed).length;
  const openSets = workSets.filter(isOpenSet).length;
  // Nothing done: an empty workout must not count as done in the week
  const anyDone = known.some((e) => e.sets.some((s) => s.completed));

  const phase = !set || !current || isReviewing ? 'review' : timer.isRunning ? 'rest' : 'lift';

  // Nothing left to rest for
  const timerActive = timer.isRunning || timer.justFinished;
  useEffect(() => {
    if (phase === 'review' && timerActive) onSkipTimer();
  }, [phase, timerActive, onSkipTimer]);
  // Something new to do while looking at it, or the last open set is done after all
  const openBefore = useRef(openSets);
  useEffect(() => {
    if (openSets > openBefore.current || openSets === 0) setIsReviewing(false);
    openBefore.current = openSets;
  }, [openSets]);

  // „Rückgängig“ after another order also gives the exercise back that was up before
  const order = workout.exercises.map((e) => e.planDayExerciseId).join();
  const [beforeMove, setBeforeMove] = useState<{ order: string; focus: string | undefined; moved: string } | null>(null);
  const takeInHand = (exerciseId: string, setId?: string) => onPlace({ exerciseId, setId });
  const moveFocusTo = (id: string) => {
    setBeforeMove({ order, focus: currentId, moved: id });
    takeInHand(id);
  };
  useLayoutEffect(() => {
    if (!beforeMove || beforeMove.order !== order) return;
    if (place.exerciseId === beforeMove.moved) onPlace({ exerciseId: beforeMove.focus, setId: undefined });
    setBeforeMove(null);
  }, [beforeMove, order, place.exerciseId, onPlace]);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const picture = `${phase} ${phase === 'review' ? '' : set?.id}`;
  const { held, isBusy } = useHold(picture);
  // The button that was just tapped is gone: a screen reader goes on here and not at the top of the page
  useLayoutEffect(() => {
    if (document.activeElement === document.body) stageRef.current?.focus({ preventScroll: true });
  }, [picture]);

  const openList = () => setList({});
  const closeAll = () => {
    setList(null);
    setOnTop(null);
    setAsksDiscard(false);
  };
  /** Back to the workout, with something else in hand */
  const goOnWith = (go: () => void) => {
    go();
    setIsReviewing(false);
    closeAll();
  };
  const editSet = (exerciseId: string, setId: string, startWith?: EntryField) =>
    setOnTop({ kind: 'set', exerciseId, setId, startWith });

  /** Enters a set, or takes it back. A number that contradicts everything Kilo knows is asked about first */
  const toggle = (draft: ActiveWorkoutExerciseDraft, setId: string, startsRest: boolean) => {
    const id = draft.planDayExerciseId;
    const found = draft.sets.find((s) => s.id === setId);
    const ex = exercisesById.get(draft.exerciseId);
    if (!found) return;
    if (found.completed) {
      onPlace({ exerciseId: id, setId, ...(place.lastDone?.setId === setId ? { lastDone: null } : {}) });
      if (timer.isRunning && place.lastDone?.setId === setId) onSkipTimer();
      setIsReviewing(false);
      return onToggleSetComplete(id, setId);
    }
    const issue = entryIssue(found, draft.sets, ex && resolveDeviceWeightSpec(ex, gymProfile).maxWeightKg);
    if (issue) return editSet(id, setId, issue.field);
    onPlace({ lastDone: { exerciseId: id, setId }, ...(startsRest ? { exerciseId: id, setId: undefined } : {}) });
    onToggleSetComplete(id, setId, startsRest);
  };

  const helps = (draft: ActiveWorkoutExerciseDraft) => {
    const ex = exercisesById.get(draft.exerciseId);
    return Boolean(ex && isAssisted(ex));
  };
  const inHand = (exerciseId: string, setId: string): SetInHand | undefined => {
    const draft = draftOf(exerciseId);
    const found = draft?.sets.find((s) => s.id === setId);
    return draft && found ? { draft, set: found, name: nameOf(draft), isHelp: helps(draft) } : undefined;
  };
  const lastDone = place.lastDone ? inHand(place.lastDone.exerciseId, place.lastDone.setId) : undefined;
  const last = lastDone?.set.completed ? lastDone : undefined;
  // The set just entered was taken back: nothing to rest from, it is up again
  const isTakenBack = Boolean(lastDone && !last);
  useEffect(() => {
    if (!isTakenBack) return;
    onPlace({ lastDone: null });
    if (timerActive) onSkipTimer();
  }, [isTakenBack, timerActive, onPlace, onSkipTimer]);
  const setReserve = (value: number | undefined) =>
    last && onUpdateSet(last.draft.planDayExerciseId, last.set.id, { rir: value });

  /** The one set of an exercise that is heavier than ever before */
  const recordOf = (draft: ActiveWorkoutExerciseDraft): string | undefined => {
    const ex = exercisesById.get(draft.exerciseId);
    const done = draft.sets.filter((s) => s.setType === 'work' && s.completed).map((s) => ({ id: s.id, ...enteredValues(s) }));
    return ex && recordSet(ex, done, recordsToBeat.get(ex.id))?.id;
  };
  const recordIds = new Set(known.flatMap((e) => recordOf(e) ?? []));
  /** What was better about the set just entered. Lighter on purpose has nothing to compare */
  const lastEx = last && exercisesById.get(last.draft.exerciseId);
  const mark =
    last && lastEx && last.set.setType === 'work' && !workout.isDeload
      ? {
          isRecord: recordIds.has(last.set.id),
          gain: gainOf(lastEx, enteredValues(last.set), { weightKg: last.set.previousWeightKg, reps: last.set.previousReps }),
        }
      : undefined;

  /** What a finished exercise leads to the next time */
  const promiseOf = (draft: ActiveWorkoutExerciseDraft) => {
    const ex = exercisesById.get(draft.exerciseId);
    return ex && !hasOpenWork(draft) ? nextTime(draft, ex, workout.isDeload, gymProfile) : undefined;
  };

  const finish = () => {
    if (isBusy()) return;
    if (anyDone) onFinishWorkout();
    else onDiscardWorkout();
  };

  const currentEx = current && exercisesById.get(current.exerciseId);
  const entries: ExerciseEntry[] = known.map((draft, index) => {
    const id = draft.planDayExerciseId;
    const ex = exercisesById.get(draft.exerciseId)!;
    const isOpen = hasOpenWork(draft);
    const currentIndex = known.findIndex((e) => e.planDayExerciseId === currentId);
    const after = known.slice(currentIndex + 1).find(hasOpenWork);
    let move: ExerciseEntry['move'];
    if (current && id === currentId && after) {
      move = {
        when: 'later',
        onMove: () =>
          goOnWith(() => {
            onPullForward(after.planDayExerciseId, current.planDayExerciseId);
            moveFocusTo(after.planDayExerciseId);
          }),
      };
    } else if (current && currentEx && id !== currentId && isOpen) {
      move = {
        when: 'now',
        warning: evaluatePullForwardOptions({
          skippedExercise: currentEx,
          laterExercises: [{ planDayExerciseId: id, exercise: ex }],
        })[0]?.preFatigueWarning,
        onMove: () =>
          goOnWith(() => {
            // Right above the current one: nothing has to move, it is simply its turn
            if (index === currentIndex - 1) return takeInHand(id);
            onPullForward(id, current.planDayExerciseId);
            moveFocusTo(id);
          }),
      };
    }
    const openIds = draft.sets.filter(isOpenSet).map((s) => s.id);
    const note = noteOf(ex, gymProfile);
    const work = draft.sets.filter((s) => s.setType === 'work');
    return {
      draft,
      name: ex.name,
      isHelp: isAssisted(ex),
      move,
      promise: promiseOf(draft)?.text,
      explanation: `${
        work.length > 0
          ? `${draft.repMin} bis ${draft.repMax} Wiederholungen, ${draft.targetRir} in Reserve. `
          : ''
      }${work.length > 0 && work.every(startIsReplaced) ? '' : draft.progressionExplanation}`.trim(),
      onSwap: isOpen ? () => setOnTop({ kind: 'swap', exerciseId: id }) : undefined,
      onAddSet: () => onAddSet(id, 'work'),
      more: [
        ...(isOpen ? [{ glyph: 'flame' as const, label: 'Aufwärmsatz hinzufügen', onDo: () => onAddSet(id, 'warmup') }] : []),
        ...(ex.isBodyweight && isOpen && openIds.length > 0
          ? [{ glyph: 'plus' as const, label: 'Zusatzgewicht hinzufügen', onDo: () => editSet(id, openIds[0], 'weightKg') }]
          : []),
        { glyph: 'note' as const, label: note ? 'Notiz ändern' : 'Notiz schreiben', onDo: () => setOnTop({ kind: 'note', exerciseId: id }) },
        ...(gymProfile && !ex.isBodyweight
          ? [{ glyph: 'tune' as const, label: 'Gewichtsstufen ändern', onDo: () => setOnTop({ kind: 'device', exerciseId: id }) }]
          : []),
        ...(id === currentId && phase === 'lift'
          ? [{ glyph: 'clock' as const, label: 'Pause starten', onDo: () => goOnWith(() => onStartTimer(draft.restSec)) }]
          : []),
        ...(isOpen
          ? [
              {
                glyph: 'skip' as const,
                label: draft.sets.some((s) => s.setType === 'work' && s.completed)
                  ? 'Rest der Übung überspringen'
                  : 'Übung überspringen',
                onDo: () => onSkipSets(id, openIds, true, `${ex.name} übersprungen`),
              },
            ]
          : []),
        ...(draft.isAdHoc ? [{ glyph: 'trash' as const, label: 'Übung entfernen', onDo: () => onRemoveWorkoutExercise(id) }] : []),
      ],
    };
  });

  const after = current && (known.slice(known.indexOf(current) + 1).find(hasOpenWork) ?? known.find((e) => e !== current && hasOpenWork(e)));

  const firstOpen = known.find(hasOpenWork)?.planDayExerciseId;
  const reorder = (ids: string[]) => {
    onReorder(ids);
    // Another one on top is the one to do now
    const top = ids.find((id) => id && hasOpenWork(draftOf(id)!));
    if (top && top !== firstOpen) moveFocusTo(top);
  };

  const editing = onTop?.kind === 'set' ? inHand(onTop.exerciseId, onTop.setId) : undefined;
  const editingEx = editing && exercisesById.get(editing.draft.exerciseId);
  const topDraft = onTop && 'exerciseId' in onTop ? draftOf(onTop.exerciseId) : undefined;
  const topEx = topDraft && exercisesById.get(topDraft.exerciseId);
  const inWorkout = new Set(workout.exercises.map((e) => e.exerciseId));
  const closeTop = () => setOnTop(null);

  const progressText =
    workSets.length === 0
      ? 'Nur Aufwärmen'
      : doneSets === workSets.length
        ? `Alle ${workSets.length} Sätze geschafft`
        : openSets === 1 && doneSets === workSets.length - 1
          ? 'Noch ein Satz'
          : `${doneSets} von ${workSets.length} Sätzen`;
  const about = [
    workout.planDayName,
    workout.isDeload ? 'Entlastung' : '',
    workout.sessionDateUtc ? `nachgetragen für ${formatDayLabelDe(new Date(workout.sessionDateUtc))}` : '',
  ].filter(Boolean);

  return (
    <div className="wo">
      <header className="sr-only">
        <h1>{about.join(', ')}</h1>
        <p role="status">{timer.isRunning ? progressText : timer.justFinished ? `Pause vorbei. ${progressText}` : progressText}</p>
      </header>
      <div
        ref={stageRef}
        tabIndex={-1}
        role="region"
        aria-label={phase === 'review' ? 'Überblick' : phase === 'rest' ? 'Pause' : current && nameOf(current)}
        className={`wo-v outline-none ${held ? 'is-held' : ''}`}
      >
        <WorkoutBar
          exercises={known}
          currentId={phase === 'review' ? undefined : currentId}
          recordIds={recordIds}
          onOpen={openList}
        />
        {phase === 'review' || !current || !set ? (
          <ReviewView
            exercises={known.map((draft) => ({ draft, name: nameOf(draft) }))}
            last={last}
            openSets={openSets}
            anyDone={anyDone}
            held={held}
            onEditSet={editSet}
            onReserve={setReserve}
            onGoOn={set ? () => setIsReviewing(false) : undefined}
            onAddExercise={() => setOnTop({ kind: 'add' })}
            onFinish={finish}
          />
        ) : phase === 'rest' ? (
          <RestView
            timer={timer}
            last={last}
            mark={mark}
            next={{ draft: current, set, name: nameOf(current), isHelp: helps(current) }}
            promise={
              last && last.draft !== current && promiseOf(last.draft)?.heavier ? promiseOf(last.draft)?.text : undefined
            }
            held={held}
            onOpenList={openList}
            onEditSet={editSet}
            onReserve={setReserve}
            onAdjust={onAdjustTimer}
            onEnd={() => {
              if (!isBusy()) onSkipTimer();
            }}
          />
        ) : (
          <LiftView
            key={set.id}
            draft={current}
            set={set}
            exercise={currentEx!}
            note={noteOf(currentEx!, gymProfile)}
            next={after && nameOf(after)}
            isLastSet={current.sets.filter(isOpenSet).length === 1}
            recordIds={recordIds}
            held={held}
            onOpenExercise={() => setList({ unfolded: currentId })}
            onOpenList={openList}
            onOpenNote={() => setOnTop({ kind: 'note', exerciseId: current.planDayExerciseId })}
            onEditSet={(setId) => editSet(current.planDayExerciseId, setId)}
            onPickReps={(reps) => onUpdateSet(current.planDayExerciseId, set.id, { reps: String(reps) })}
            onOtherReps={() => setOnTop({ kind: 'reps' })}
            onDone={() => {
              if (!isBusy()) toggle(current, set.id, true);
            }}
          />
        )}
      </div>

      {list && (
        <ExercisesSheet
          title="Übungen"
          subtitle={about.join(', ')}
          entries={entries}
          currentId={currentId}
          currentSetId={set?.id}
          recordIds={recordIds}
          unfolded={list.unfolded}
          // Entered afterwards: the rest belongs to the big button, none begins here
          onTick={(id, setId) => toggle(draftOf(id)!, setId, false)}
          onEditSet={editSet}
          onRemoveSet={onRemoveSet}
          onReorder={reorder}
          onAdd={() => setOnTop({ kind: 'add' })}
          onClose={closeAll}
          rare={
            <div className="rows">
              <label className="row">
                <Glyph name="house" size={21} className="text-ink-2" />
                <span className="font-bold">Studio</span>
                <select
                  value={workout.gymProfileId}
                  onChange={(e) => {
                    const gym = gymProfiles.find((g) => g.id === e.target.value);
                    if (gym) onChangeGym(gym);
                    else setOnTop({ kind: 'gym' });
                  }}
                  className="pick [--pick-inset:0px] ml-auto bg-tile min-h-[44px] min-w-0 max-w-[58%] text-right text-ink-2"
                >
                  {gymProfiles.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                  <option value="">Neues Studio</option>
                </select>
              </label>
              {anyDone &&
                (asksDiscard ? (
                  <div className="px-4 py-3">
                    <p className="leading-snug font-bold">
                      {doneSets > 0
                        ? `Wirklich verwerfen? ${doneSets === 1 ? 'Ein Satz geht' : `${doneSets} Sätze gehen`} verloren.`
                        : 'Wirklich verwerfen?'}
                    </p>
                    <div className="tiles mt-3">
                      <button type="button" onClick={() => setAsksDiscard(false)}>
                        Behalten
                      </button>
                      <button type="button" onClick={onDiscardWorkout}>
                        Verwerfen
                      </button>
                    </div>
                  </div>
                ) : (
                  <button type="button" onClick={() => setAsksDiscard(true)} className="row font-bold">
                    <Glyph name="trash" size={21} className="text-ink-2" />
                    Training verwerfen
                  </button>
                ))}
            </div>
          }
          footer={
            phase !== 'review' && (
              <button
                type="button"
                onClick={() => {
                  if (!anyDone) return onDiscardWorkout();
                  setIsReviewing(true);
                  closeAll();
                }}
                className="btn-secondary w-full min-h-[58px]"
              >
                <Glyph name={anyDone ? 'flag' : 'trash'} size={21} />
                {anyDone ? 'Training abschließen' : 'Training verwerfen'}
              </button>
            )
          }
        />
      )}

      {onTop?.kind === 'set' && editing && editingEx && (
        <SetSheet
          key={editing.set.id}
          draft={editing.draft}
          set={editing.set}
          exercise={editingEx}
          gymProfile={gymProfile}
          startWith={onTop.startWith}
          onChange={(change, confirmed) =>
            onUpdateSet(editing.draft.planDayExerciseId, editing.set.id, change, confirmed)
          }
          running={{
            isCurrent: phase !== 'review' && editing.set.id === set?.id,
            onCarryOver: (change, confirmed, offer) =>
              onCarryOver(editing.draft.planDayExerciseId, editing.set.id, change, confirmed, offer),
            onJump: () =>
              goOnWith(() => {
                if (editing.set.skipped) onSkipSets(editing.draft.planDayExerciseId, [editing.set.id], false);
                takeInHand(editing.draft.planDayExerciseId, editing.set.id);
                if (timer.isRunning) onSkipTimer();
              }),
            onSkip: () => {
              onSkipSets(
                editing.draft.planDayExerciseId,
                [editing.set.id],
                true,
                `${setName(editing.set, editing.draft.sets)} übersprungen`
              );
              closeTop();
            },
            onReopen: () => goOnWith(() => toggle(editing.draft, editing.set.id, false)),
          }}
          onRemove={() => {
            onRemoveSet(editing.draft.planDayExerciseId, editing.set.id);
            closeTop();
          }}
          onClose={closeTop}
        />
      )}

      {onTop?.kind === 'reps' && set && current && (
        <RepsSheet
          target={set.targetReps}
          reps={Number(set.reps) || set.targetReps}
          onPick={(reps) => onUpdateSet(current.planDayExerciseId, set.id, { reps: String(reps) })}
          onClose={closeTop}
        />
      )}

      {onTop?.kind === 'swap' && topDraft && topEx && (
        <SwapSheet
          exercise={topEx}
          candidates={findSwapCandidates({
            currentExercise: topEx,
            // Already part of today: no use as a replacement
            allExercises: exercises.filter((e) => !inWorkout.has(e.id)),
            gymProfile,
            historicalExerciseIds,
            lastPerformanceByExerciseId,
            preferLowGrip,
          })}
          onSwap={(exerciseId) =>
            goOnWith(() => {
              onSwapExercise(topDraft.planDayExerciseId, exerciseId);
            })
          }
          onClose={closeTop}
        />
      )}

      {onTop?.kind === 'note' && topEx && (
        <NoteSheet
          name={topEx.name}
          note={noteOf(topEx, gymProfile)}
          onSave={(note) => onSavePinnedNote(topEx.id, note)}
          onClose={closeTop}
        />
      )}

      {onTop?.kind === 'device' && topEx && gymProfile && (
        <DeviceSheet
          exercise={topEx}
          gym={gymProfile}
          onSave={(override) => onSaveDevice(topEx, override)}
          onClose={closeTop}
        />
      )}

      {onTop?.kind === 'gym' && <NewGymSheet onSave={onNewGym} onClose={closeTop} />}

      {onTop?.kind === 'add' && (
        <ExercisePickerSheet
          title="Übung hinzufügen"
          subtitle="Nur für heute. Dein Plan bleibt, wie er ist."
          exercises={exercises}
          onSelectExercise={onAddAdHocExercise}
          onClose={closeTop}
        />
      )}
    </div>
  );
}
