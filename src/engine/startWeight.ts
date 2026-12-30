import type { Exercise, GymProfile, WarmupSetSpec } from '../types/domain';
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

/** The shares of the working weight a new plan warms up with: the first compound of a day twice. */
export function planWarmups(exercise: Exercise, workKg: number, isFirst: boolean): WarmupSetSpec[] {
  if (!exercise.isCompound || !warmsUpByShare(exercise)) return [];
  const last = { weightKg: workKg * 0.75, reps: 4 };
  return isFirst ? [{ weightKg: workKg * 0.5, reps: 8 }, last] : [last];
}

/** Warm-ups together with the working weight they are meant for, as `warmupsForToday` takes them */
export interface PlannedWarmups {
  warmups: WarmupSetSpec[];
  plannedForKg: number;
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
  /** It is the first exercise of the day */
  isFirst: boolean;
}): PlannedWarmups {
  const { from, old, to, isFirst } = params;
  if (!warmsUpByShare(to)) return { warmups: [], plannedForKg: 0 };
  if (warmsUpByShare(from) && from.isCompound === to.isCompound && old.plannedForKg > 0) return old;
  return { warmups: planWarmups(to, 100, isFirst), plannedForKg: 100 };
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
