import { formatKgDe } from '../engine/progression';
import type { Exercise } from '../types/domain';

/** One quiet line under the name of an exercise, e.g. "Brust, Schritte von 2,5 kg, bis 105 kg". */
export function exerciseMeta(ex: Exercise): string {
  return [
    ex.primaryMuscle,
    ex.isBodyweight
      ? 'Eigengewicht'
      : ex.weightStepsKg?.length
        ? 'feste Stufen'
        : `Schritte von ${formatKgDe(ex.minIncrementKg)} kg`,
    ex.maxWeightKg ? `bis ${formatKgDe(ex.maxWeightKg)} kg` : null,
  ]
    .filter(Boolean)
    .join(', ');
}
