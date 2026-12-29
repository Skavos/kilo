import { createId } from '../db/database';
import type { ActiveWorkoutState, Exercise, PlanDay, PlanDayExercise } from '../types/domain';
import { startWeightKg } from './startWeight';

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

/** An exercise as it enters a plan by hand. Its real numbers come from training it */
export function newPlanExercise(exercise: Exercise, orderIndex: number, targetSets = 3, id = createId()): PlanDayExercise {
  return {
    id,
    exerciseId: exercise.id,
    orderIndex,
    warmupSets: [],
    targetSets,
    repMin: exercise.isCompound ? 8 : 10,
    repMax: exercise.isCompound ? 12 : 15,
    targetRir: exercise.isCompound ? 2 : 1,
    progressionMode: exercise.isCompound ? 'dynamic_dp' : 'standard_dp',
    defaultRestSec: exercise.defaultRestSec,
    initialWeightKg: startWeightKg(exercise),
    startIsGuess: true,
  };
}

/** Done beyond the plan: more sets of a planned exercise, or one that was not planned */
export interface PlanAddition {
  exerciseId: string;
  sets: number;
  /** The planned exercise that got more sets, and how many it had */
  planned?: { id: string; sets: number };
  /** For an exercise that was not planned: the row it gets in the plan. By it exactly this one can be taken back */
  rowId?: string;
}

/**
 * What was done today on top of the plan day and could stay in it. Only ever more: what was left out, shortened
 * or replaced says nothing about the plan, and a lighter workout says nothing at all. A failed set does not count.
 */
export function planAdditions(workout: ActiveWorkoutState, day: PlanDay | undefined): PlanAddition[] {
  if (!day || day.isDeleted || workout.isDeload) return [];
  const more = workout.exercises.flatMap((draft): PlanAddition[] => {
    const sets = draft.sets.filter((s) => s.setType === 'work' && s.completed && Number(s.reps) > 0).length;
    if (sets === 0) return [];
    if (!draft.isAdHoc) {
      const planned = day.exercises.find((pe) => pe.id === draft.planDayExerciseId);
      const isMore = planned && planned.exerciseId === draft.exerciseId && planned.targetSets > 0 && sets > planned.targetSets;
      return isMore ? [{ exerciseId: draft.exerciseId, sets, planned: { id: planned.id, sets: planned.targetSets } }] : [];
    }
    return day.exercises.some((pe) => pe.exerciseId === draft.exerciseId) ? [] : [{ exerciseId: draft.exerciseId, sets }];
  });
  // Added twice today it is still one exercise in the plan
  return more.filter((a, i) => a.planned || more.findIndex((b) => !b.planned && b.exerciseId === a.exerciseId) === i);
}

/**
 * Whether there is still something to offer. Changed in another window meanwhile: the planned exercise is gone,
 * or the new one was put into the plan there with its own numbers. Neither is touched from here.
 */
export function canStillAdd(exercises: PlanDayExercise[], { exerciseId, planned, rowId }: PlanAddition): boolean {
  if (planned) return exercises.some((pe) => pe.id === planned.id && pe.exerciseId === exerciseId);
  return rowId === undefined || !exercises.some((pe) => pe.exerciseId === exerciseId && pe.id !== rowId);
}

/** It is in the plan already, taken over a moment ago or changed there meanwhile */
export function hasAddition(exercises: PlanDayExercise[], { exerciseId, sets, planned }: PlanAddition): boolean {
  return exercises.some((pe) => pe.exerciseId === exerciseId && (!planned || (pe.id === planned.id && pe.targetSets >= sets)));
}

/** The exercises of a day with exactly this one addition, everything else as it is. Twice is the same as once */
export function withAddition(exercises: PlanDayExercise[], addition: PlanAddition, exercise: Exercise): PlanDayExercise[] {
  const { planned, sets } = addition;
  if (hasAddition(exercises, addition)) return exercises;
  if (!planned) return [...exercises, newPlanExercise(exercise, exercises.length, sets, addition.rowId)];
  return exercises.map((pe) => (pe.id === planned.id && pe.exerciseId === addition.exerciseId ? { ...pe, targetSets: sets } : pe));
}

/** Taken back: only this one goes, what was changed in the plan since then stays */
export function withoutAddition(exercises: PlanDayExercise[], { exerciseId, sets, planned, rowId }: PlanAddition): PlanDayExercise[] {
  if (!planned) return exercises.filter((pe) => pe.exerciseId !== exerciseId || (rowId !== undefined && pe.id !== rowId)).map((pe, orderIndex) => ({ ...pe, orderIndex }));
  return exercises.map((pe) => (pe.id === planned.id && pe.targetSets === sets ? { ...pe, targetSets: planned.sets } : pe));
}
