import type { ActiveWorkoutSetDraft, SetType } from '../types/domain';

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

export function toggleSetTypeInDraft(
  sets: ActiveWorkoutSetDraft[],
  setId: string,
  defaultWorkTargetRir: number
): ActiveWorkoutSetDraft[] {
  const toggled = sets.map((s) => {
    if (s.id !== setId) return s;
    const nextType: SetType = s.setType === 'warmup' ? 'work' : 'warmup';
    return {
      ...s,
      setType: nextType,
      targetRir: nextType === 'warmup' ? 4 : defaultWorkTargetRir,
      rir: nextType === 'warmup' ? undefined : s.rir,
      previousLabel:
        nextType === 'warmup'
          ? 'Aufwärmen'
          : s.previousLabel === 'Aufwärmen' || s.previousLabel === 'Warm-up'
            ? '—'
            : s.previousLabel,
    };
  });
  return reindexSets(toggled);
}
