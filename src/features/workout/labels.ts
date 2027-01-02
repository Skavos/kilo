import { enteredValues } from '../../engine/entry';
import { formatKgDe } from '../../engine/progression';
import type { ActiveWorkoutExerciseDraft, ActiveWorkoutSetDraft } from '../../types/domain';

/** „Satz 2“, „Aufwärmen“, and „Aufwärmen 2“ only if there are several */
export function setName(set: ActiveWorkoutSetDraft, sets: readonly ActiveWorkoutSetDraft[]): string {
  if (set.setType === 'work') return `Satz ${set.setIndex}`;
  return sets.filter((s) => s.setType === 'warmup').length > 1 ? `Aufwärmen ${set.setIndex}` : 'Aufwärmen';
}

/** „130 × 8“, without any weight „8 Wdh.“ With the unit it says as well when the kilos are help, not load */
export function setValue({ weightKg, reps }: { weightKg: number; reps: number }, unit = false, isHelp = false): string {
  const kg = unit ? `\u00a0kg${isHelp ? ' Hilfe' : ''}` : '';
  return weightKg > 0 ? `${formatKgDe(weightKg)}${kg}\u00a0×\u00a0${reps}` : `${reps}\u00a0Wdh.`;
}

export function setState(set: ActiveWorkoutSetDraft): string {
  return set.completed ? 'eingetragen' : set.skipped ? 'übersprungen' : 'offen';
}

/** „40 kg sind nur ein Startwert“ is about the suggested weight. Once somebody has set their own it is no longer true */
export function startIsReplaced(set: ActiveWorkoutSetDraft): boolean {
  return set.previousWeightKg === undefined && Math.abs(enteredValues(set).weightKg - set.targetWeightKg) > 1e-6;
}

/** More or less weight than in the same set last time, for the arrow above the number. 0: the same, or nothing to compare with */
export function weightStep(set: ActiveWorkoutSetDraft): number {
  if (set.setType === 'warmup' || set.previousWeightKg === undefined || set.previousReps === undefined) return 0;
  const step = enteredValues(set).weightKg - set.previousWeightKg;
  return Math.abs(step) < 1e-6 ? 0 : Math.round(step * 100) / 100;
}

/**
 * The one case in which the numbers need a sentence: a guess one has to correct, and less weight than last time.
 * More weight speaks for itself, and the same weight needs nothing. The whole rule stands behind a tap on the weight.
 */
export function reasonLine(draft: ActiveWorkoutExerciseDraft, set: ActiveWorkoutSetDraft): string | undefined {
  if (startIsReplaced(set)) return undefined;
  if (set.setType === 'warmup') {
    // The warm-ups follow the weight of the first set. Where that is a guess the very first number needs to say so
    return draft.startIsGuess && set.setIndex === 1 && !set.completed ? 'Nur geschätzt. Stell ein, was passt.' : undefined;
  }
  const isFirstTime = set.previousWeightKg === undefined || set.previousReps === undefined;
  if (isFirstTime) {
    const hasBegun = draft.sets.some((s) => s.setType === 'work' && s.completed);
    return set.isExtra || hasBegun ? undefined : draft.progressionExplanation || undefined;
  }
  const isAsPlanned = Math.abs(enteredValues(set).weightKg - (set.carriedKg ?? set.targetWeightKg)) < 1e-6;
  return isAsPlanned && draft.hasReason && weightStep(set) < 0 ? draft.progressionExplanation : undefined;
}

/** What an exercise takes in all its sets: „40 kg“, „40 bis 50 kg“, and „8 Wdh.“ without any weight */
export function loadText(draft: Pick<ActiveWorkoutExerciseDraft, 'sets'>): string {
  const work = draft.sets.filter((s) => s.setType === 'work').map(enteredValues);
  if (work.length === 0) return '';
  const kg = [...new Set(work.map((v) => v.weightKg))].sort((a, b) => a - b);
  const most = kg[kg.length - 1];
  if (most <= 0) return `${Math.max(...work.map((v) => v.reps))}\u00a0Wdh.`;
  return kg.length > 1 ? `${formatKgDe(kg[0])} bis ${formatKgDe(most)}\u00a0kg` : `${formatKgDe(most)}\u00a0kg`;
}
