import type { ActiveWorkoutSetDraft } from '../types/domain';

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
