import { enteredValues } from '../../engine/entry';
import { formatKgDe, isAssisted } from '../../engine/progression';
import type { ActiveWorkoutExerciseDraft, ActiveWorkoutSetDraft, Exercise } from '../../types/domain';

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

/**
 * Where today's numbers come from, in one line below them. Less weight than last time always comes with its
 * reason, more weight speaks for itself. The whole rule stands behind a tap on the weight.
 */
export function whyLine(
  draft: ActiveWorkoutExerciseDraft,
  set: ActiveWorkoutSetDraft,
  exercise: Exercise
): { text: string; strong?: string } | undefined {
  if (startIsReplaced(set)) return undefined;
  if (set.setType === 'warmup') {
    // The warm-ups follow the weight of the first set. Where that is a guess the very first number needs to say so
    return draft.startIsGuess && set.setIndex === 1 && !set.completed ? { text: 'Nur geschätzt. Stell ein, was passt.' } : undefined;
  }
  const { weightKg } = enteredValues(set);
  const { previousWeightKg: before, previousReps: reps } = set;
  if (before === undefined || reps === undefined) {
    return set.isExtra || !draft.progressionExplanation ? undefined : { text: draft.progressionExplanation };
  }
  const asPlanned = Math.abs(weightKg - (set.carriedKg ?? set.targetWeightKg)) < 1e-6;
  if (asPlanned && set.targetWeightKg < before - 1e-6 && draft.hasReason) return { text: draft.progressionExplanation };

  const last = `Letztes Mal ${setValue({ weightKg: before, reps })}`;
  if (!asPlanned) return { text: `${last}, Vorschlag ${formatKgDe(set.targetWeightKg)}\u00a0kg` };
  const more = weightKg - before;
  if (Math.abs(more) < 1e-6) return { text: last };
  const what = isAssisted(exercise) ? ' Hilfe' : '';
  return { text: `${last}, heute `, strong: `${formatKgDe(Math.abs(more))}\u00a0kg ${more > 0 ? 'mehr' : 'weniger'}${what}` };
}
