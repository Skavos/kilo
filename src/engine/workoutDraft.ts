import type {
  ActiveWorkoutExerciseDraft,
  ActiveWorkoutSetDraft,
  ActiveWorkoutState,
  SetLog,
  WorkoutSession,
} from '../types/domain';
import { asShown, enteredValues, isAsSuggested } from './entry';
import { calculateRirAdjustedE1rm } from './plateau';

export function reindexSets(sets: ActiveWorkoutSetDraft[]): ActiveWorkoutSetDraft[] {
  const warmups = sets
    .filter((s) => s.setType === 'warmup')
    .map((s, idx) => ({ ...s, setIndex: idx + 1 }));
  const works = sets
    .filter((s) => s.setType === 'work')
    .map((s, idx) => ({ ...s, setIndex: idx + 1 }));
  return [...warmups, ...works];
}

export function removeSetFromDraft(
  sets: ActiveWorkoutSetDraft[],
  setId: string
): ActiveWorkoutSetDraft[] {
  return reindexSets(sets.filter((s) => s.id !== setId));
}

/**
 * The set that is next: in order, warm-ups first. Once a working set is done, warm-ups that are
 * still open were left out on purpose and no longer come up.
 */
export function nextOpenSet(sets: ActiveWorkoutSetDraft[]): ActiveWorkoutSetDraft | undefined {
  const pastWarmup = sets.some((s) => s.setType === 'work' && s.completed);
  return sets.find((s) => isOpenSet(s) && (!pastWarmup || s.setType === 'work'));
}

/** Still to do: neither done nor left out on purpose */
export const isOpenSet = (s: Pick<ActiveWorkoutSetDraft, 'completed' | 'skipped'>): boolean =>
  !s.completed && !s.skipped;

/** The set that is up: the one chosen out of order as long as it is open, otherwise the next one. */
export function currentSet(
  sets: ActiveWorkoutSetDraft[],
  inHandId: string | undefined
): ActiveWorkoutSetDraft | undefined {
  return sets.find((s) => s.id === inHandId && isOpenSet(s)) ?? nextOpenSet(sets);
}

/**
 * Something left to do. Once all working sets are done the exercise is finished: a forgotten
 * warm-up must not hold on to it.
 */
export function hasOpenWork(ex: Pick<ActiveWorkoutExerciseDraft, 'sets'>): boolean {
  const work = ex.sets.filter((s) => s.setType === 'work');
  if (work.length > 0 && !work.some(isOpenSet)) return false;
  return ex.sets.some(isOpenSet);
}

/** The one exercise that is up: the one in hand as long as it is open, otherwise the first open one. */
export function currentExercise(
  exercises: readonly ActiveWorkoutExerciseDraft[],
  inHandId: string | undefined
): ActiveWorkoutExerciseDraft | undefined {
  const open = exercises.filter(hasOpenWork);
  return open.find((ex) => ex.planDayExerciseId === inHandId) ?? open[0];
}

/** Undo of a deleted set: puts it back in its place and leaves everything done since then alone. */
export function restoreSetInDraft(
  sets: ActiveWorkoutSetDraft[],
  set: ActiveWorkoutSetDraft,
  index: number
): ActiveWorkoutSetDraft[] {
  if (sets.some((s) => s.id === set.id)) return sets;
  return reindexSets([...sets.slice(0, index), set, ...sets.slice(index)]);
}

/** Undo of a removed exercise, same idea. */
export function restoreExerciseInDraft(
  exercises: ActiveWorkoutExerciseDraft[],
  exercise: ActiveWorkoutExerciseDraft,
  index: number
): ActiveWorkoutExerciseDraft[] {
  if (exercises.some((e) => e.planDayExerciseId === exercise.planDayExerciseId)) return exercises;
  return [...exercises.slice(0, index), exercise, ...exercises.slice(index)].map((e, i) => ({
    ...e,
    orderIndex: i,
  }));
}

/**
 * New order for the given exercises. They share the places they had, all others stay where they
 * are, so nothing gets lost even if the workout changed in the meantime.
 */
export function reorderExercises(
  exercises: ActiveWorkoutExerciseDraft[],
  ids: string[]
): ActiveWorkoutExerciseDraft[] {
  const byId = new Map(exercises.map((e) => [e.planDayExerciseId, e]));
  const order = [...new Set(ids)].filter((id) => byId.has(id));
  const moving = new Set(order);
  let next = 0;
  return exercises.map((e, i) => ({
    ...(moving.has(e.planDayExerciseId) ? byId.get(order[next++])! : e),
    orderIndex: i,
  }));
}

/** Warm-up weights for another exercise: same share of the working weight, on its own steps. */
export function scaleWarmups<T extends { weightKg: number }>(
  warmups: T[],
  fromWorkKg: number,
  toWorkKg: number,
  snap: (kg: number) => number
): T[] {
  return warmups.map((w) => ({
    ...w,
    weightKg:
      w.weightKg <= 0 || toWorkKg <= 0
        ? 0
        : fromWorkKg > 0
          ? Math.min(toWorkKg, snap((w.weightKg / fromWorkKg) * toWorkKg))
          : Math.min(toWorkKg, w.weightKg),
  }));
}

/**
 * Swapping an exercise in the middle of a workout. Sets that are done stay with the exercise they
 * were done with (`kept`), the new exercise takes over only what is still open.
 */
export function splitForSwap(draft: ActiveWorkoutExerciseDraft): {
  kept?: ActiveWorkoutExerciseDraft;
  openWorkSets: number;
} {
  const work = draft.sets.filter((s) => s.setType === 'work');
  const doneWork = work.filter((s) => s.completed);
  if (doneWork.length === 0) return { openWorkSets: work.length };
  return {
    kept: { ...draft, sets: reindexSets(draft.sets.filter((s) => s.completed)) },
    openWorkSets: work.length - doneWork.length,
  };
}

const hasLifted = (e: ActiveWorkoutExerciseDraft) => e.sets.some((s) => s.setType === 'work' && s.completed);

/**
 * New numbers for a workout that is already running (another gym, other steps of the machine). What
 * is ticked was lifted and stays, typed numbers stay as well but are measured against the new
 * machine. From the first working set on, the open ones belong to it and nothing changes any more.
 * A warm-up falls away if this machine has no step for it.
 */
export function refreshOpenSets(
  old: ActiveWorkoutExerciseDraft,
  fresh: ActiveWorkoutExerciseDraft
): ActiveWorkoutExerciseDraft {
  if (hasLifted(old)) return old;
  const sets = old.sets.flatMap((s): ActiveWorkoutSetDraft[] => {
    if (s.completed) return [s];
    const same = fresh.sets.filter((f) => f.setType === s.setType);
    const own: ActiveWorkoutSetDraft | undefined = same[s.setIndex - 1];
    const next = own ?? same[same.length - 1];
    if (!own && s.setType === 'warmup' && !s.isExtra && isAsSuggested(s)) return [];
    if (!next) return [s];
    return [
      {
        ...next,
        id: s.id,
        setIndex: s.setIndex,
        isExtra: s.isExtra,
        rir: s.rir,
        completed: false,
        skipped: s.skipped,
        setLogId: s.setLogId,
        ...(isAsSuggested(s) ? {} : { weightKg: s.weightKg, reps: s.reps }),
        ...(s.isExtra
          ? { previousLabel: s.previousLabel, previousWeightKg: s.previousWeightKg, previousReps: s.previousReps }
          : {}),
      },
    ];
  });
  return {
    ...old,
    sets: reindexSets(sets),
    progressionExplanation: fresh.progressionExplanation,
    hasReason: fresh.hasReason,
    startIsGuess: fresh.startIsGuess,
  };
}

/**
 * Undo of `refreshOpenSets`: the numbers from before and the warm-ups that fell away. What was
 * ticked, typed or added in the meantime stays.
 */
export function restoreOpenSets(
  now: ActiveWorkoutExerciseDraft,
  before: ActiveWorkoutExerciseDraft
): ActiveWorkoutExerciseDraft {
  if (hasLifted(now)) return now;
  const current = new Map(now.sets.map((s) => [s.id, s]));
  const known = new Set(before.sets.map((s) => s.id));
  const sets = [
    ...before.sets.map((b) => {
      const s = current.get(b.id);
      if (!s) return b;
      if (s.completed || b.completed) return s;
      return isAsSuggested(s) ? b : { ...b, weightKg: s.weightKg, reps: s.reps };
    }),
    ...now.sets.filter((s) => !known.has(s.id)),
  ];
  return {
    ...now,
    sets: reindexSets([...sets.filter((s) => s.setType === 'warmup'), ...sets.filter((s) => s.setType === 'work')]),
    progressionExplanation: before.progressionExplanation,
    hasReason: before.hasReason,
    startIsGuess: before.startIsGuess,
  };
}

/**
 * Undo of a swap: the exercise is back with its open sets. What was ticked in the meantime, with the
 * old or the new exercise, was really lifted and stays.
 */
export function undoSwapInDraft(
  exercises: ActiveWorkoutExerciseDraft[],
  before: ActiveWorkoutExerciseDraft,
  swappedId: string
): ActiveWorkoutExerciseDraft[] {
  const position = exercises.findIndex((e) => e.planDayExerciseId === swappedId);
  if (position < 0) return exercises;
  const kept = exercises.find((e) => e.planDayExerciseId === before.planDayExerciseId && e.planDayExerciseId !== swappedId);
  const known = new Set(kept?.sets.map((s) => s.id));
  const back = kept
    ? { ...before, sets: reindexSets([...kept.sets, ...before.sets.filter((s) => !s.completed && !known.has(s.id))]) }
    : before;
  const swapped = exercises[position];
  const lifted = swapped.sets.filter((s) => s.completed);
  const rest =
    lifted.length > 0
      ? [{ ...swapped, planDayExerciseId: `${swapped.planDayExerciseId}-kept`, sets: reindexSets(lifted) }]
      : [];
  return exercises
    .flatMap((e) => (e === kept ? [] : e === swapped ? [...rest, back] : [e]))
    .map((e, i) => ({ ...e, orderIndex: i }));
}

/** Forgotten to finish: from this gap after the last set on, the workout ended with that set. */
const FORGOTTEN_AFTER_MS = 60 * 60_000;

/** When a workout really ended. `lastSetAt`: when its last set was ticked, if known. */
export function workoutEnd(startedAt: string, lastSetAt: string | undefined, now: string): string {
  if (!lastSetAt || lastSetAt < startedAt || lastSetAt > now) return now;
  return new Date(now).getTime() - new Date(lastSetAt).getTime() > FORGOTTEN_AFTER_MS ? lastSetAt : now;
}

/** A ticked set as it is stored */
export function toSetLog(
  sessionId: string,
  exercise: ActiveWorkoutExerciseDraft,
  set: ActiveWorkoutSetDraft,
  id: string,
  updatedAt: string
): SetLog {
  const { weightKg, reps } = enteredValues(set);
  return {
    id,
    sessionId,
    exerciseId: exercise.exerciseId,
    plannedExerciseId: exercise.plannedExerciseId,
    setIndex: set.setIndex,
    setType: set.setType,
    weightKg,
    reps,
    rir: set.rir,
    e1rmEst: set.setType === 'work' ? calculateRirAdjustedE1rm(weightKg, reps, set.rir) : 0,
    sessionNote: set.sessionNote?.trim() || undefined,
    updatedAt,
    isDeleted: false,
  };
}

/** The sets of one exercise of a finished workout, the way the sheet for a set wants them: done, and nothing suggested */
export function finishedSets(logs: readonly SetLog[]): ActiveWorkoutSetDraft[] {
  return logs.map((l) => ({
    id: l.id,
    setIndex: l.setIndex,
    setType: l.setType,
    ...asShown(l),
    targetWeightKg: l.weightKg,
    targetReps: l.reps,
    targetRir: 0,
    previousLabel: '',
    rir: l.rir,
    completed: true,
  }));
}

/** Sets that are ticked but never reached the training data, because the phone refused or was closed */
export function missingLogs(workout: ActiveWorkoutState, logs: readonly SetLog[], now: string): SetLog[] {
  const known = new Set(logs.map((l) => l.id));
  return workout.exercises.flatMap((e) =>
    e.sets.flatMap((s) =>
      s.completed && s.setLogId && !known.has(s.setLogId) ? [toSetLog(workout.sessionId, e, s, s.setLogId, now)] : []
    )
  );
}

/**
 * Opening the app again. The training data decides, not the saved screen:
 * - A workout that is finished or discarded there is over, whatever the screen says.
 * - Every set saved there is ticked, every set taken back there is open again. So a set is never
 *   lost, even if the app was closed in the very moment of the tick.
 */
export function resumeWorkout(
  saved: ActiveWorkoutState,
  session: WorkoutSession | undefined,
  logs: readonly SetLog[]
): ActiveWorkoutState | null {
  if (session?.completedAt || session?.isDeleted) return null;

  const byId = new Map(logs.map((l) => [l.id, l]));
  const fromLog = (s: ActiveWorkoutSetDraft, l: SetLog): ActiveWorkoutSetDraft => ({
    ...s,
    weightKg: String(l.weightKg),
    reps: String(l.reps),
    rir: l.rir,
    completed: true,
    setLogId: l.id,
  });

  const placed = new Set<string>();
  const exercises = saved.exercises.map((ex) => ({
    ...ex,
    sets: ex.sets.map((s) => {
      const log = s.setLogId ? byId.get(s.setLogId) : undefined;
      if (!log || log.exerciseId !== ex.exerciseId) return s;
      placed.add(log.id);
      return log.isDeleted ? { ...s, completed: false } : fromLog(s, log);
    }),
  }));

  for (const log of [...logs].sort((a, b) => a.setIndex - b.setIndex)) {
    if (log.isDeleted || placed.has(log.id)) continue;
    const same = exercises.filter((ex) => ex.exerciseId === log.exerciseId);
    const isFree = (s: ActiveWorkoutSetDraft) => s.setType === log.setType && !s.completed;
    const ex = same.find((e) => e.sets.some(isFree)) ?? same[0];
    if (!ex) continue;
    const slot = ex.sets.find((s) => isFree(s) && s.setIndex === log.setIndex) ?? ex.sets.find(isFree);
    if (slot) {
      ex.sets = ex.sets.map((s) => (s === slot ? fromLog(s, log) : s));
    } else {
      const added: ActiveWorkoutSetDraft = {
        id: log.id,
        setIndex: log.setIndex,
        setType: log.setType,
        weightKg: '',
        reps: '',
        targetWeightKg: log.weightKg,
        targetReps: log.reps,
        targetRir: log.setType === 'warmup' ? 4 : ex.targetRir,
        previousLabel: log.setType === 'warmup' ? 'Aufwärmen' : 'Zusatzsatz',
        completed: true,
        isExtra: true,
      };
      ex.sets = reindexSets([...ex.sets, fromLog(added, log)]);
    }
  }
  return { ...saved, exercises };
}
