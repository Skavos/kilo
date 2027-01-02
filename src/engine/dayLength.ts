import type { Exercise, PlanDay, PlanDayExercise } from '../types/domain';
import { warmupsOf } from './startWeight';

/** A set takes about this long, and so does getting to the next machine and setting it up. Our own estimate. */
const SET_SEC = 40;
const CHANGE_SEC = 90;
const WARMUP_SEC = 60;

/** Roughly how long this takes. Once a day was trained, „Heute“ shows the real time instead. */
export function estimateMinutes(day: Pick<PlanDay, 'exercises'>, exercisesById?: ReadonlyMap<string, Exercise>): number {
  const warmups = (pe: PlanDayExercise, i: number) => {
    const exercise = exercisesById?.get(pe.exerciseId);
    return (exercise ? warmupsOf(pe, exercise, day.exercises.slice(0, i), exercisesById!).warmups : pe.warmupSets).length;
  };
  const seconds = day.exercises.reduce(
    (n, pe, i) =>
      n + CHANGE_SEC + warmups(pe, i) * WARMUP_SEC + pe.targetSets * (SET_SEC + (pe.defaultRestSec ?? 120)),
    0
  );
  return Math.round(seconds / 60 / 5) * 5;
}

/**
 * Shortens a day until it fits. What matters least goes first: fourth sets, then the third ones of
 * small exercises, then the small exercises at the end. The big ones train most muscles in the least
 * time and lose their third set only when nothing else is left (Iversen et al. 2021).
 */
export function fitToTime(
  exercises: PlanDayExercise[],
  minutes: number | undefined,
  isCompound: (pe: PlanDayExercise) => boolean
): PlanDayExercise[] {
  const fits = (list: PlanDayExercise[]) => minutes === undefined || estimateMinutes({ exercises: list }) <= minutes;
  let list = [...exercises];
  const lowerSets = (which: (pe: PlanDayExercise) => boolean, to: number) => {
    for (let i = list.length - 1; i >= 0 && !fits(list); i--) {
      if (which(list[i]) && list[i].targetSets > to) {
        list = list.map((pe, k) => (k === i ? { ...pe, targetSets: to } : pe));
      }
    }
  };
  const small = (pe: PlanDayExercise) => !isCompound(pe);
  lowerSets(() => true, 3);
  lowerSets(small, 2);
  for (let i = list.length - 1; i >= 0 && !fits(list); i--) {
    if (small(list[i]) && list.length > 3) list = list.filter((_, k) => k !== i);
  }
  lowerSets(isCompound, 2);
  return list.map((pe, orderIndex) => ({ ...pe, orderIndex }));
}

const SHORT_MINUTES = 30;
/** Less than this is not worth leaving something out for */
const WORTH_IT_MINUTES = 10;

export interface ShortDay {
  /** About how long it takes, and how long the whole day does */
  minutes: number;
  fullMinutes: number;
  /** What is left of it: exercise of the plan and its number of sets */
  sets: Map<string, number>;
  /** Exercises that fall away today */
  leftOut: PlanDayExercise[];
  /** Some of the others lose a set */
  fewerSets: boolean;
}

/**
 * Little time today: the same day in about half an hour. The plan stays, and nothing has to be made
 * up for. Undefined if the day is short anyway.
 */
export function shortenDay(
  day: Pick<PlanDay, 'exercises'>,
  exercisesById: ReadonlyMap<string, Exercise>,
  /** Really needed lately: whoever takes longer than estimated does so for the short one as well */
  usualMinutes?: number
): ShortDay | undefined {
  const all = [...day.exercises].sort((a, b) => a.orderIndex - b.orderIndex).filter((pe) => pe.targetSets > 0);
  const left = fitToTime(all, SHORT_MINUTES, (pe) => Boolean(exercisesById.get(pe.exerciseId)?.isCompound));
  const estimate = estimateMinutes({ exercises: all }, exercisesById);
  const fullMinutes = usualMinutes ?? estimate;
  const pace = estimate > 0 ? fullMinutes / estimate : 1;
  const minutes = Math.round((estimateMinutes({ exercises: left }, exercisesById) * pace) / 5) * 5;
  if (fullMinutes - minutes < WORTH_IT_MINUTES) return undefined;
  const sets = new Map(left.map((pe) => [pe.id, pe.targetSets]));
  return {
    minutes,
    fullMinutes,
    sets,
    leftOut: all.filter((pe) => !sets.has(pe.id)),
    fewerSets: all.some((pe) => (sets.get(pe.id) ?? pe.targetSets) < pe.targetSets),
  };
}
