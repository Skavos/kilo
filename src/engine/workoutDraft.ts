import type { ActiveWorkoutExerciseDraft, ActiveWorkoutSetDraft } from '../types/domain';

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

/** Forgotten to finish: from this gap after the last set on, the workout ended with that set. */
const FORGOTTEN_AFTER_MS = 60 * 60_000;

/** When a workout really ended. `lastSetAt`: when its last set was ticked, if known. */
export function workoutEnd(startedAt: string, lastSetAt: string | undefined, now: string): string {
  if (!lastSetAt || lastSetAt < startedAt || lastSetAt > now) return now;
  return new Date(now).getTime() - new Date(lastSetAt).getTime() > FORGOTTEN_AFTER_MS ? lastSetAt : now;
}
