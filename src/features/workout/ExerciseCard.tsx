import { useEffect, useRef, useState } from 'react';
import { ChevronUp, MoreHorizontal } from 'lucide-react';
import { BarPlate } from '../../design/BarPlate';
import { formatKgDe, resolveDeviceWeightSpec, stepWeightKg } from '../../engine/progression';
import { nextTime, takenOverLine } from '../../engine/feedback';
import { findSwapCandidates } from '../../engine/swap';
import { enteredValues, type EntryField, type EntryIssue } from '../../engine/entry';
import { noteOf } from '../../engine/lastSession';
import { nextOpenSet } from '../../engine/workoutDraft';
import { carryOver, type CarryOver } from '../../engine/carryOver';
import type {
  ActiveWorkoutExerciseDraft,
  ActiveWorkoutSetDraft,
  Exercise,
  GymProfile,
} from '../../types/domain';
import { SetRow } from './SetRow';

interface ExerciseCardProps {
  draft: ActiveWorkoutExerciseDraft;
  exercise: Exercise;
  isCurrentExercise: boolean;
  /** What it can be swapped for: everything that is not part of this workout yet */
  swapPool: Exercise[];
  isDeload: boolean;
  /** Reorder within this workout: "Jetzt machen" (later exercise) or "Später machen" (current one). */
  moveAction?: { label: string; warning?: string; onMove: () => void };
  /** The list of all open exercises, to put them in another order */
  onOpenOrder?: () => void;
  gymProfile?: GymProfile;
  historicalExerciseIds: Set<string>;
  lastPerformanceByExerciseId: Map<string, string>;
  preferLowGrip: boolean;
  onInteract: () => void;
  onUpdateSetField: (
    planDayExerciseId: string,
    setId: string,
    field: EntryField | 'rir',
    value: string | number | undefined,
    confirmed?: boolean
  ) => void;
  /** What has to be settled about the numbers of a set before they count */
  issueOf: (set: ActiveWorkoutSetDraft) => EntryIssue | undefined;
  /** This set was tapped with a surprising number and waits for a yes */
  isAsked: (set: ActiveWorkoutSetDraft) => boolean;
  onToggleSetComplete: (planDayExerciseId: string, setId: string) => void;
  onConfirmSet: (planDayExerciseId: string, setId: string) => void;
  onCarryOver: (planDayExerciseId: string, offer: CarryOver) => void;
  onAddSet: (planDayExerciseId: string, setType: 'work' | 'warmup') => void;
  onRemoveSet: (planDayExerciseId: string, setId: string) => void;
  onRemoveExercise?: (planDayExerciseId: string) => void;
  onSwapExercise: (planDayExerciseId: string, replacementExerciseId: string) => void;
  onSavePinnedNote: (exerciseId: string, note: string) => void;
  /** The steps of this machine in this gym */
  onOpenDevice?: () => void;
}

function doneSummary(workSets: ActiveWorkoutSetDraft[], isBodyweight: boolean): string {
  const values = workSets.map(enteredValues);
  const weights = values.map((v) => v.weightKg);
  const max = Math.max(...weights);
  if (isBodyweight && max === 0) {
    return `${workSets.length} × ${Math.max(...values.map((v) => v.reps))} Wdh.`;
  }
  const same = Math.abs(max - Math.min(...weights)) < 1e-6;
  return same ? `${workSets.length} × ${formatKgDe(max)} kg` : `${workSets.length} Sätze, bis ${formatKgDe(max)} kg`;
}

export function ExerciseCard({
  draft,
  exercise,
  isCurrentExercise,
  swapPool,
  isDeload,
  moveAction,
  onOpenOrder,
  gymProfile,
  historicalExerciseIds,
  lastPerformanceByExerciseId,
  preferLowGrip,
  onInteract,
  onUpdateSetField,
  issueOf,
  isAsked,
  onToggleSetComplete,
  onConfirmSet,
  onCarryOver,
  onAddSet,
  onRemoveSet,
  onRemoveExercise,
  onSwapExercise,
  onSavePinnedNote,
  onOpenDevice,
}: ExerciseCardProps) {
  const id = draft.planDayExerciseId;
  const warmupSets = draft.sets.filter((s) => s.setType === 'warmup');
  const workSets = draft.sets.filter((s) => s.setType === 'work');
  const allWorkDone = workSets.length > 0 && workSets.every((s) => s.completed);

  // A finished exercise is folded in the same render as its last tick, so the page can be
  // measured right away. Opening it again is a choice and lasts until it is finished anew.
  const [reopened, setReopened] = useState(false);
  if (!allWorkDone && reopened) setReopened(false);
  const wasOpen = useRef(!allWorkDone);
  const [openSetMenu, setOpenSetMenu] = useState<string | null>(null);
  const [menu, setMenu] = useState<'closed' | 'open' | 'swap'>('closed');
  const [addWeight, setAddWeight] = useState(false);
  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  const note = noteOf(exercise, gymProfile);

  // No kg column on pure bodyweight exercises until weight is added
  const showWeight =
    !exercise.isBodyweight || addWeight || draft.sets.some((s) => enteredValues(s).weightKg > 0);

  // Exactly ONE focus set: same rule as the big button (nextOpenSet)
  const focusSetId = isCurrentExercise ? nextOpenSet(draft.sets)?.id ?? null : null;

  // Real device steps for kg, one repetition for reps
  const weightSpec = resolveDeviceWeightSpec(exercise, gymProfile);
  const stepSet = (set: ActiveWorkoutSetDraft, field: 'weightKg' | 'reps', direction: 1 | -1) => {
    onInteract();
    const entered = enteredValues(set);
    if (field === 'weightKg') {
      const next = stepWeightKg(entered.weightKg, direction, weightSpec);
      onUpdateSetField(id, set.id, 'weightKg', String(Math.round(next * 100) / 100));
    } else {
      onUpdateSetField(id, set.id, 'reps', String(Math.max(0, entered.reps + direction)));
    }
  };

  // No empty "Vorher" column while there is no history
  const hasHistory = workSets.some(
    (s) => s.previousLabel && s.previousLabel !== '—' && s.previousLabel !== 'Zusatzsatz'
  );

  useEffect(() => {
    if (!allWorkDone) {
      wasOpen.current = true;
      return;
    }
    setNoteDraft(null);
    setMenu('closed');
    setOpenSetMenu(null);
  }, [allWorkDone]);

  useEffect(() => {
    if (!openSetMenu) return;
    const close = () => setOpenSetMenu(null);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [openSetMenu]);

  if (allWorkDone && !reopened) {
    const next = nextTime(draft, exercise, isDeload, gymProfile);
    return (
      <section aria-label={`${exercise.name}, erledigt`}>
        <button
          type="button"
          onClick={() => {
            wasOpen.current = false;
            setReopened(true);
          }}
          className="w-full min-h-[60px] px-4 py-3 flex items-center gap-3 text-left"
        >
          <span className="flex gap-[3px] shrink-0">
            {workSets.slice(0, 6).map((s, i, shown) => (
              <BarPlate
                key={s.id}
                width={6}
                height={26}
                state="done"
                className={wasOpen.current && i === shown.length - 1 ? 'animate-fill-plate' : ''}
              />
            ))}
          </span>
          <span className="flex-1 min-w-0 leading-snug">
            <span className="flex items-baseline gap-3">
              <span className="flex-1 min-w-0 font-medium">{exercise.name}</span>
              <span className="text-[0.9375rem] tabular-nums text-ink-2 shrink-0">
                {doneSummary(workSets, exercise.isBodyweight)}
              </span>
            </span>
            {next && (
              <span className={`mt-0.5 block text-[0.9375rem] tabular-nums ${next.heavier ? 'font-semibold' : 'text-ink-2'}`}>
                {next.text}
              </span>
            )}
          </span>
        </button>
      </section>
    );
  }

  const swapCandidates =
    menu === 'swap'
      ? findSwapCandidates({
          currentExercise: exercise,
          allExercises: swapPool,
          gymProfile,
          historicalExerciseIds,
          lastPerformanceByExerciseId,
          preferLowGrip,
        })
      : [];

  // Same columns with and without history: the second one also holds the reserve of a done set
  const gridCols = showWeight
    ? 'grid-cols-[36px_minmax(0,1fr)_clamp(76px,4.4rem,26vw)_clamp(60px,3.4rem,19vw)_44px]'
    : 'grid-cols-[36px_minmax(0,1fr)_80px_44px]';

  const tags = [
    draft.exerciseId !== draft.plannedExerciseId ? 'getauscht' : null,
    draft.isAdHoc ? 'nur heute' : null,
  ].filter(Boolean);

  const saveNote = () => {
    if (noteDraft === null) return;
    if (noteDraft.trim() !== (note ?? '')) onSavePinnedNote(exercise.id, noteDraft.trim());
    setNoteDraft(null);
  };

  const offer = isCurrentExercise ? carryOver(draft.sets, exercise, gymProfile) : undefined;

  const row = (set: ActiveWorkoutSetDraft) => (
    <SetRow
      key={set.id}
      set={set}
      gridCols={gridCols}
      showWeight={showWeight}
      showPrevious={hasHistory}
      isFocus={focusSetId === set.id}
      isMenuOpen={openSetMenu === set.id}
      onToggleMenu={() => {
        onInteract();
        setOpenSetMenu((prev) => (prev === set.id ? null : set.id));
      }}
      onInteract={() => {
        onInteract();
        setOpenSetMenu(null);
      }}
      issueOf={issueOf}
      isAsked={isAsked(set)}
      onUpdateField={(field, value, confirmed) => {
        onInteract();
        onUpdateSetField(id, set.id, field, value, confirmed);
      }}
      onToggleComplete={() => {
        onInteract();
        setOpenSetMenu(null);
        onToggleSetComplete(id, set.id);
      }}
      onConfirm={() => {
        onInteract();
        setOpenSetMenu(null);
        onConfirmSet(id, set.id);
      }}
      onRemove={() => {
        onInteract();
        setOpenSetMenu(null);
        onRemoveSet(id, set.id);
      }}
      onStep={(field, direction) => stepSet(set, field, direction)}
      onSetReserve={(value) => {
        onInteract();
        onUpdateSetField(id, set.id, 'rir', value);
        setOpenSetMenu(null);
      }}
      offer={
        offer?.fromId === set.id
          ? {
              label: offer.label,
              onTake: () => {
                onInteract();
                onCarryOver(id, offer);
              },
            }
          : undefined
      }
    />
  );

  // Where the numbers come from always stands at the exercise you are doing: taken over from last
  // time in one quiet line, or the reason why it is another weight. The whole rule is in the menu.
  const takenOver = takenOverLine(draft);
  const showWhy =
    isCurrentExercise &&
    workSets.length > 0 &&
    Boolean(draft.progressionExplanation) &&
    (draft.hasReason || !takenOver);

  const action = 'w-full min-h-[52px] py-2 text-left font-medium leading-snug';

  return (
    <section aria-label={exercise.name} className="pt-4 pb-3">
      <div
        data-exercise-head=""
        style={{ top: 'var(--workout-header-h, 68px)' }}
        className="sticky z-20 bg-ground pl-4 pr-2 pt-1 pb-2 flex items-start justify-between gap-2"
      >
        <div className="min-w-0 flex-1">
          <h2 className="text-[1.25rem] font-bold leading-tight break-words hyphens-auto">{exercise.name}</h2>
          <p className="mt-1 text-[0.9375rem] leading-snug text-ink-2 tabular-nums">
            {workSets.length > 0
              ? `${draft.repMin} bis ${draft.repMax} Wdh., ${draft.targetRir} in Reserve`
              : 'Aufwärmen'}
            {tags.length > 0 && ` (${tags.join(', ')})`}
          </p>
        </div>
        {allWorkDone && (
          <button
            type="button"
            onClick={() => setReopened(false)}
            aria-label={`${exercise.name} zuklappen`}
            className="w-12 h-12 -mt-2 flex items-center justify-center text-ink-2"
          >
            <ChevronUp className="w-6 h-6" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setMenu((prev) => (prev === 'closed' ? 'open' : 'closed'))}
          aria-label={`Optionen für ${exercise.name}`}
          aria-expanded={menu !== 'closed'}
          className={`w-12 h-12 -mt-2 shrink-0 rounded-[3px] flex items-center justify-center ${
            menu !== 'closed' ? 'seg-on' : 'text-ink-2'
          }`}
        >
          <MoreHorizontal className="w-6 h-6" />
        </button>
      </div>

      {menu !== 'closed' && (
        <div className="mx-4 mb-4 px-4 py-1 bg-surface divide-y divide-line">
          {draft.progressionExplanation && !showWhy && (
            <p className="py-3 text-[0.9375rem] leading-snug text-ink-2">{draft.progressionExplanation}</p>
          )}
          {/* Nothing left to swap once every set is done */}
          {!allWorkDone && <div>
            <button
              type="button"
              aria-expanded={menu === 'swap'}
              onClick={() => setMenu((prev) => (prev === 'swap' ? 'open' : 'swap'))}
              className={action}
            >
              Übung tauschen
            </button>
            {menu === 'swap' && (
              <div className="pb-3">
                {swapCandidates.length === 0 ? (
                  <p className="text-[0.9375rem] text-ink-2">
                    Für {exercise.primaryMuscle} gibt es in deinem Studio keine andere Übung.
                  </p>
                ) : (
                  <ul className="border-l-[3px] border-steel max-h-[45vh] overflow-y-auto overscroll-contain">
                    {swapCandidates.map(({ exercise: cand, reasonTag }) => (
                      <li key={cand.id}>
                        <button
                          type="button"
                          onClick={() => {
                            onInteract();
                            onSwapExercise(id, cand.id);
                            setMenu('closed');
                          }}
                          className="w-full min-h-[52px] pl-3 py-2 text-left leading-snug"
                        >
                          <span className="block font-medium">{cand.name}</span>
                          {reasonTag && (
                            <span className="block text-[0.875rem] text-ink-2 tabular-nums">{reasonTag}</span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>}
          {moveAction && (
            <button
              type="button"
              onClick={() => {
                moveAction.onMove();
                setMenu('closed');
              }}
              className={action}
            >
              {moveAction.label}
              {moveAction.warning && (
                <span className="block text-[0.875rem] font-normal text-ink-2">{moveAction.warning}</span>
              )}
            </button>
          )}
          {onOpenOrder && (
            <button
              type="button"
              onClick={() => {
                onOpenOrder();
                setMenu('closed');
              }}
              className={action}
            >
              Reihenfolge ändern
            </button>
          )}
          {exercise.isBodyweight && !showWeight && (
            <button
              type="button"
              onClick={() => {
                onInteract();
                setAddWeight(true);
                setMenu('closed');
              }}
              className={action}
            >
              Zusatzgewicht hinzufügen
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setNoteDraft(note ?? '');
              setMenu('closed');
            }}
            className={action}
          >
            {note ? 'Notiz ändern' : 'Notiz schreiben'}
          </button>
          {onOpenDevice && (
            <button
              type="button"
              onClick={() => {
                onOpenDevice();
                setMenu('closed');
              }}
              className={action}
            >
              Gewichtsstufen ändern
            </button>
          )}
          {draft.isAdHoc && onRemoveExercise && (
            <button
              type="button"
              onClick={() => {
                onRemoveExercise(id);
                setMenu('closed');
              }}
              className={action}
            >
              Übung entfernen
            </button>
          )}
        </div>
      )}

      {/* One lasting note: seat position, grip, technique. With several gyms a machine has one in each */}
      {noteDraft !== null ? (
        <div className="px-4 mb-3">
          <label htmlFor={`note-${id}`} className="text-[0.9375rem] text-ink-2">
            Notiz, steht ab jetzt immer hier
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              id={`note-${id}`}
              autoFocus
              type="text"
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              onBlur={saveNote}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              placeholder="z. B. Sitzstufe 4"
              className="flex-1 min-w-0 min-h-[48px] px-3 rounded-[3px] bg-ground border-2 border-line-strong focus:border-ink focus:outline-none placeholder:text-ink-3"
            />
            <button type="button" onClick={saveNote} className="btn-secondary min-h-[48px] px-4 rounded-[3px] font-semibold">
              Fertig
            </button>
          </div>
        </div>
      ) : (
        note && (
          <button
            type="button"
            onClick={() => setNoteDraft(note ?? '')}
            aria-label={`Notiz ändern: ${note}`}
            className="mx-4 mb-2 min-h-[44px] pl-3 border-l-[3px] border-steel text-left leading-snug"
          >
            {note}
          </button>
        )
      )}

      {showWhy && (
        <p className="mx-4 mb-3 text-[0.9375rem] leading-snug">{draft.progressionExplanation}</p>
      )}
      {isCurrentExercise && takenOver && !showWhy && (
        <p className="mx-4 mb-3 text-[0.9375rem] leading-snug text-ink-2">{takenOver}</p>
      )}

      {draft.gripWarning && menu !== 'swap' && (
        <p className="mx-4 mb-3 pl-3 border-l-[3px] border-ink text-[0.9375rem] leading-snug text-ink-2">
          Braucht viel Griffkraft, und dein Sparring war hart. Über „Übung tauschen“ findest du
          Übungen, die den Griff schonen.
        </p>
      )}

      <div
        aria-hidden="true"
        className={`grid ${gridCols} items-center gap-2 px-4 pb-1 text-[0.875rem] text-ink-2`}
      >
        <span>Satz</span>
        <span>{hasHistory && 'Vorher'}</span>
        {showWeight && <span className="text-center">kg</span>}
        <span className="text-center">Wdh.</span>
        <span />
      </div>

      {warmupSets.length > 0 && workSets.length > 0 && (
        <p className="px-4 pt-1 text-[0.875rem] text-ink-2">Aufwärmen</p>
      )}
      {warmupSets.map(row)}
      {warmupSets.length > 0 && workSets.length > 0 && (
        <p className="px-4 pt-3 text-[0.875rem] text-ink-2">Arbeitssätze</p>
      )}
      {workSets.map(row)}

      <div className="px-4 mt-1 flex flex-wrap gap-x-6">
        <button
          type="button"
          onClick={() => {
            onInteract();
            onAddSet(id, 'work');
          }}
          className="btn-text min-h-[48px] text-[0.9375rem]"
        >
          Noch ein Satz
        </button>
        <button
          type="button"
          onClick={() => {
            onInteract();
            onAddSet(id, 'warmup');
          }}
          className="btn-text min-h-[48px] text-[0.9375rem]"
        >
          Aufwärmsatz hinzufügen
        </button>
      </div>
    </section>
  );
}
