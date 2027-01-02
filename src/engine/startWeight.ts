import type { Exercise, GymProfile, PlanDayExercise, WarmupSetSpec } from '../types/domain';
import { equipmentOf } from './equipment';
import { isAssisted, resolveDeviceWeightSpec, snapToDeviceWeight } from './progression';

/**
 * First weight for an exercise nobody has done yet. Kilo cannot know it, so this is on purpose a
 * light one that hardly anyone fails with, never a claim about somebody's strength. The values are
 * our own estimate. What fits is found at the machine.
 */
export function startWeightKg(exercise: Exercise, gymProfile?: GymProfile): number {
  if (exercise.isBodyweight) return 0;
  return snapToDeviceWeight(roughStart(exercise), resolveDeviceWeightSpec(exercise, gymProfile));
}

function roughStart(ex: Exercise): number {
  if (isAssisted(ex)) return 40; // the other way round: a lot of help to begin with
  if (equipmentOf(ex) === 'dumbbell') return ex.isCompound ? 8 : 4;
  if (/beinpresse/i.test(ex.name)) return 40;
  // One arm on a cable, or a plate held in front of the chest: ten kilos are a lot there
  if (/seitheben|face pull|rückenstrecken/i.test(ex.name)) return 5;
  return ex.isCompound ? 20 : 10;
}

const WARMUP_SHARES = [
  { share: 0.5, reps: 8 },
  { share: 0.75, reps: 4 },
];

/** Its muscle has worked already that day: directly, or in a big exercise that shares it */
const isWarmedBy = (exercise: Exercise, earlier: Exercise): boolean =>
  earlier.primaryMuscle === exercise.primaryMuscle ||
  (earlier.isCompound &&
    (exercise.secondaryMuscles.includes(earlier.primaryMuscle) || earlier.secondaryMuscles.includes(exercise.primaryMuscle)));

/**
 * How many warm-ups an exercise needs at its place in the day, and no more than that: two for the first big one,
 * one for a later big one whose muscle has done nothing yet, none for everything else.
 */
export function warmupCount(exercise: Exercise, before: readonly Exercise[]): number {
  if (!exercise.isCompound || !warmsUpByShare(exercise) || before.some((b) => isWarmedBy(exercise, b))) return 0;
  return before.some((b) => b.isCompound) ? 1 : 2;
}

/** Those warm-ups as shares of the working weight, the lighter one first */
export function planWarmups(exercise: Exercise, workKg: number, count: number): WarmupSetSpec[] {
  if (count <= 0) return [];
  return WARMUP_SHARES.slice(-count).map(({ share, reps }) => ({ weightKg: warmsUpByShare(exercise) ? workKg * share : 0, reps }));
}

/** Warm-ups together with the working weight they are meant for, as `warmupsForToday` takes them */
export interface PlannedWarmups {
  warmups: WarmupSetSpec[];
  plannedForKg: number;
}

const NONE: PlannedWarmups = { warmups: [], plannedForKg: 0 };

/**
 * The warm-ups of an exercise in the plan. Where nobody set any it gets those a suggested plan would have:
 * an exercise put in by hand needs them just as much, and nobody should have to think of it.
 * `before` is what comes earlier that day.
 */
export function warmupsOf(
  pe: Pick<PlanDayExercise, 'warmupSets' | 'noWarmup' | 'targetSets' | 'initialWeightKg'>,
  exercise: Exercise,
  before: readonly (Pick<PlanDayExercise, 'exerciseId' | 'targetSets'>)[],
  exercisesById: ReadonlyMap<string, Exercise>
): PlannedWarmups {
  if (pe.warmupSets.length > 0) return { warmups: pe.warmupSets, plannedForKg: pe.initialWeightKg ?? 0 };
  if (pe.noWarmup || pe.targetSets === 0) return NONE;
  const earlier = before.filter((b) => b.targetSets > 0).flatMap((b) => exercisesById.get(b.exerciseId) ?? []);
  return { warmups: planWarmups(exercise, 100, warmupCount(exercise, earlier)), plannedForKg: 100 };
}

/**
 * One more warm-up in the middle of a workout: the recommended one that is still missing, otherwise the last
 * one again. `done` has been lifted already, nothing lighter makes sense after it.
 */
export function oneMoreWarmup(params: {
  exercise: Exercise;
  workKg: number;
  warmups: readonly (WarmupSetSpec & { done: boolean })[];
  gymProfile?: GymProfile;
}): WarmupSetSpec | undefined {
  const { exercise, workKg, warmups, gymProfile } = params;
  const last = warmups[warmups.length - 1];
  const again = last && { weightKg: last.weightKg, reps: last.reps };
  if (!warmsUpByShare(exercise) || workKg <= 0) return again;
  const doneKg = Math.max(0, ...warmups.filter((w) => w.done).map((w) => w.weightKg));
  const missing = warmupsForToday({
    warmups: planWarmups(exercise, 100, 2), plannedForKg: 100, todayKg: workKg, exercise, gymProfile,
  }).filter((w) => w.weightKg > doneKg + 1e-6 && !warmups.some((v) => Math.abs(v.weightKg - w.weightKg) < 1e-6));
  return missing[missing.length - 1] ?? again;
}

/** Without weight, or with help instead of weight, there is no share of a working weight to warm up with */
const warmsUpByShare = (ex: Exercise) => !ex.isBodyweight && !isAssisted(ex);

/**
 * Warm-ups for an exercise that takes the place of another. Kilos of the old one mean nothing on the
 * new one, only their share of the working weight can go along, and only between two exercises of the
 * same kind: there it says how somebody wants to warm up. Otherwise the new one warms up as in a new plan.
 */
export function warmupsAfterSwap(params: {
  from: Exercise;
  /** What stood there so far */
  old: PlannedWarmups;
  to: Exercise;
  /** So many it needs at this place (`warmupCount`) */
  count: number;
}): PlannedWarmups {
  const { from, old, to, count } = params;
  if (!warmsUpByShare(to)) return NONE;
  if (warmsUpByShare(from) && from.isCompound === to.isCompound && old.plannedForKg > 0) return old;
  return { warmups: planWarmups(to, 100, count), plannedForKg: 100 };
}

/**
 * Warm-ups of the plan for today's working weight. They were planned for one weight (`plannedForKg`)
 * and keep their share of it, so they grow along instead of staying where they began. A warm-up
 * that would be as heavy as the working set is none and falls away.
 */
export function warmupsForToday(params: {
  warmups: readonly WarmupSetSpec[];
  plannedForKg: number;
  todayKg: number;
  exercise: Exercise;
  gymProfile?: GymProfile;
}): WarmupSetSpec[] {
  const { warmups, plannedForKg, todayKg, exercise, gymProfile } = params;
  if (!warmsUpByShare(exercise) || todayKg <= 0) return warmups.map((w) => ({ ...w }));
  const spec = resolveDeviceWeightSpec(exercise, gymProfile);
  return warmups
    .map((w) => {
      if (w.weightKg <= 0) return { ...w };
      const share = plannedForKg > 0 ? w.weightKg / plannedForKg : w.weightKg / todayKg;
      return { ...w, weightKg: snapToDeviceWeight(share * todayKg, spec) };
    })
    .filter((w) => w.weightKg < todayKg - 1e-6);
}
