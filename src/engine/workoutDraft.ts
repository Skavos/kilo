import type {
  ActiveWorkoutExerciseDraft,
  ActiveWorkoutSetDraft,
  ActiveWorkoutState,
  SetLog,
  WorkoutSession,
} from '../types/domain';

function reindexSets(sets: ActiveWorkoutSetDraft[]): ActiveWorkoutSetDraft[] {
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
  return sets.find((s) => !s.completed && (!pastWarmup || s.setType === 'work'));
}

/** What a set counts as. A field left empty means "as suggested", never 0. */
export function enteredValues(set: ActiveWorkoutSetDraft): { weightKg: number; reps: number } {
  const weight = parseFloat(set.weightKg.replace(',', '.'));
  const reps = parseInt(set.reps, 10);
  return {
    weightKg: Number.isFinite(weight) ? Math.max(0, weight) : set.targetWeightKg,
    reps: Number.isFinite(reps) ? Math.max(0, reps) : set.targetReps,
  };
}

/** What a field accepts while typing: a minus or letters could be shown but never be saved. */
export function cleanInput(field: 'weightKg' | 'reps', raw: string): string {
  return field === 'reps' ? (/\d+/.exec(raw)?.[0] ?? '') : raw.replace(/[^\d.,]/g, '');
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

/**
 * New numbers for a workout that is already running (another gym, other steps of the machine). Only
 * what is still open and was not typed over changes. Sets that were added stay and go along.
 */
export function refreshOpenSets(
  old: ActiveWorkoutExerciseDraft,
  fresh: ActiveWorkoutExerciseDraft
): ActiveWorkoutExerciseDraft {
  // Begun: what was ticked was lifted, and the open sets belong to it
  if (old.sets.some((s) => s.completed)) return old;
  const sets = old.sets.map((s) => {
    const same = fresh.sets.filter((f) => f.setType === s.setType);
    const next = same[s.setIndex - 1] ?? same[same.length - 1];
    const asSuggested = enteredValues(s).weightKg === s.targetWeightKg && enteredValues(s).reps === s.targetReps;
    return next && asSuggested
      ? { ...next, id: s.id, setIndex: s.setIndex, isExtra: s.isExtra, rir: s.rir, completed: false, setLogId: s.setLogId }
      : s;
  });
  return {
    ...old,
    sets,
    progressionExplanation: fresh.progressionExplanation,
    hasReason: fresh.hasReason,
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

/**
 * A slip of the finger rather than a new weight: 600 instead of 60, 8 instead of 80. Only compared
 * with a weight that was really lifted, because the first one of an exercise is a guess.
 */
export function looksLikeTypo(set: ActiveWorkoutSetDraft): boolean {
  if (set.setType !== 'work') return false;
  const { weightKg, reps } = enteredValues(set);
  if (reps > 50 && reps > 2 * set.targetReps) return true;
  const last = set.previousWeightKg ?? 0;
  if (last <= 0 || Math.abs(weightKg - last) < 10) return false;
  // The suggestion itself is never a slip, however far it is from last time
  if (Math.abs(weightKg - set.targetWeightKg) < 1e-6) return false;
  return weightKg >= last * 2 || weightKg <= last / 2;
}

/** Forgotten to finish: from this gap after the last set on, the workout ended with that set. */
const FORGOTTEN_AFTER_MS = 60 * 60_000;

/** When a workout really ended. `lastSetAt`: when its last set was ticked, if known. */
export function workoutEnd(startedAt: string, lastSetAt: string | undefined, now: string): string {
  if (!lastSetAt || lastSetAt < startedAt || lastSetAt > now) return now;
  return new Date(now).getTime() - new Date(lastSetAt).getTime() > FORGOTTEN_AFTER_MS ? lastSetAt : now;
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
