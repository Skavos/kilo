import type { Exercise } from '../types/domain';
import type { ExerciseSessionPoint } from './plateau';
import { isAssisted } from './progression';
import { gainOf } from './records';

export interface ProgressSeries {
  /** What tells the story of this exercise: the estimated maximum, the repetitions, or the help of a machine */
  by: 'max' | 'reps' | 'help';
  /** The workouts that belong to it, oldest first */
  points: ExerciseSessionPoint[];
  valueOf: (p: ExerciseSessionPoint) => number;
}

/** One line per exercise, the same in the overview and behind it */
export function progressSeries(exercise: Pick<Exercise, 'id'>, points: readonly ExerciseSessionPoint[]): ProgressSeries {
  const help = isAssisted(exercise);
  // A machine that helps: the help tells the story, and once that stays the same the repetitions do
  if (help && new Set(points.map((p) => p.bestWeightKg)).size > 1) {
    return { by: 'help', points: [...points], valueOf: (p) => p.bestWeightKg };
  }
  // With added weight now and then the weighted sessions tell the story, otherwise repetitions do
  const weighted = points.filter((p) => p.bestWeightKg > 0);
  if (help || weighted.length === 0) return { by: 'reps', points: [...points], valueOf: (p) => p.bestReps };
  return { by: 'max', points: weighted, valueOf: (p) => p.bestE1rm };
}

const DAY_MS = 86_400_000;

/** Within two weeks a jump is finding the right weight, not strength: no claim before that */
export const isLongEnough = (first: Pick<ExerciseSessionPoint, 'dateUtc'>, latest: Pick<ExerciseSessionPoint, 'dateUtc'>): boolean =>
  new Date(latest.dateUtc).getTime() - new Date(first.dateUtc).getTime() >= 14 * DAY_MS;

/** „+30 kg“ since the first workout: both best sets as they were really done, nothing estimated */
export function gainSinceStart(exercise: Pick<Exercise, 'id'>, { points }: Pick<ProgressSeries, 'points'>): string | undefined {
  const [first, latest] = [points[0], points[points.length - 1]];
  if (!first || first === latest || !isLongEnough(first, latest)) return undefined;
  return gainOf(
    exercise,
    { weightKg: latest.bestWeightKg, reps: latest.bestReps },
    { weightKg: first.bestWeightKg, reps: first.bestReps }
  );
}
