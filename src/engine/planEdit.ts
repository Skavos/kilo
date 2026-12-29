import type { PlanDayExercise } from '../types/domain';

/** What the plan offers with one tap. Anything else can be typed in. */
export const REP_RANGES: readonly [number, number][] = [
  [5, 8],
  [8, 12],
  [10, 15],
  [12, 20],
];

/** The usual ranges, and first the own one if it is none of them */
export function repRangesFor({ repMin, repMax }: Pick<PlanDayExercise, 'repMin' | 'repMax'>): [number, number][] {
  const usual = REP_RANGES.map(([a, b]): [number, number] => [a, b]);
  return usual.some(([a, b]) => a === repMin && b === repMax) ? usual : [[repMin, repMax], ...usual];
}

/** One to six sets, and always one more than there are: larger numbers appear once they are near */
export function setChoicesFor(targetSets: number): number[] {
  const last = Math.max(6, targetSets, Math.min(12, targetSets + 1));
  return Array.from({ length: last }, (_, i) => i + 1);
}

/** A range that runs backwards would never let the weight rise, so it is not saved */
export function repRangeIssue(repMin: number, repMax: number): string | undefined {
  return repMin > repMax ? `Von ${repMin} bis ${repMax} geht nicht. Die zweite Zahl muss mindestens so groß sein.` : undefined;
}
