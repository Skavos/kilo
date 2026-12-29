import type { ActiveWorkoutSetDraft, Exercise, GymProfile } from '../types/domain';
import { entryIssue, enteredValues, readEntry } from './entry';
import { formatKgDe, isAssisted, resolveDeviceWeightSpec, snapToDeviceWeight } from './progression';
import { reindexSets, scaleWarmups } from './workoutDraft';

/**
 * Another weight than suggested has to be entered only once. The other sets never change by
 * themselves, but one tap takes it over for them. Offered is only what is still as suggested.
 */
export interface CarryOver {
  /** The set the weight was entered at: the offer stands below it */
  fromId: string;
  /** „65 kg auch für Satz 2 und 3“: everything the tap will change */
  label: string;
  /** All sets of the exercise after the tap */
  sets: ActiveWorkoutSetDraft[];
}

const EPS = 1e-6;
const isSame = (a: number, b: number) => Math.abs(a - b) < EPS;
const kgOf = (s: ActiveWorkoutSetDraft) => enteredValues(s).weightKg;
const plannedKg = (s: ActiveWorkoutSetDraft) => s.carriedKg ?? s.targetWeightKg;
const isAsPlanned = (s: ActiveWorkoutSetDraft) =>
  readEntry('weightKg', s.weightKg) !== 'unclear' && isSame(kgOf(s), plannedKg(s));
const isUntouched = (s: ActiveWorkoutSetDraft) => !s.completed && isAsPlanned(s);

export const listDe = (items: (string | number)[]) =>
  items.length > 1 ? `${items.slice(0, -1).join(', ')} und ${items.at(-1)}` : String(items[0]);

export function carryOver(
  sets: ActiveWorkoutSetDraft[],
  exercise: Exercise,
  gymProfile?: GymProfile
): CarryOver | undefined {
  const spec = resolveDeviceWeightSpec(exercise, gymProfile);
  const work = sets.filter((s) => s.setType === 'work');
  const done = work.filter((s) => s.completed);
  // The number entered for the set that comes next, otherwise the one just lifted
  const from = [work.find((s) => !s.completed), done.at(-1)].find((s) => s && !isAsPlanned(s));
  if (!from || kgOf(from) <= 0) return undefined;
  if (!from.completed && entryIssue(from, sets, spec.maxWeightKg)) return undefined;

  const kg = kgOf(from);
  // A set that was planned lighter or heavier than this one stays that way
  const others = work.filter((s) => s.id !== from.id && isUntouched(s) && isSame(plannedKg(s), plannedKg(from)));
  const warmups =
    done.length > 0 || exercise.isBodyweight || isAssisted(exercise) || plannedKg(from) <= 0
      ? []
      : scaleWarmups(
          sets
            .filter((s) => s.setType === 'warmup' && isUntouched(s) && plannedKg(s) > 0)
            .map((s) => ({ id: s.id, old: plannedKg(s), weightKg: plannedKg(s) })),
          plannedKg(from),
          kg,
          (w) => snapToDeviceWeight(w, spec)
        );
  // As heavy as the work itself: that is no warm-up any more
  const gone = new Set(warmups.filter((w) => w.weightKg >= kg - EPS).map((w) => w.id));
  const moved = new Map(warmups.filter((w) => !gone.has(w.id) && !isSame(w.weightKg, w.old)).map((w) => [w.id, w.weightKg]));
  if (others.length === 0 && moved.size === 0 && gone.size === 0) return undefined;

  const next = new Map([...moved, ...others.map((s) => [s.id, kg] as const)]);
  const warm = [...new Set(moved.values())].map(formatKgDe);
  const parts = [
    ...(others.length > 0 ? [`${formatKgDe(kg)} kg auch für Satz ${listDe(others.map((s) => s.setIndex))}`] : []),
    ...(warm.length > 0 ? [`Aufwärmen mit ${listDe(warm)} kg`] : []),
    ...(gone.size > 0 ? [`ohne Aufwärmsatz ${listDe(sets.filter((s) => gone.has(s.id)).map((s) => s.setIndex))}`] : []),
  ];
  return {
    fromId: from.id,
    label: parts.join(', '),
    sets: reindexSets(
      sets
        .filter((s) => !gone.has(s.id))
        .map((s) => {
          if (s.id === from.id) return { ...s, carriedKg: kg };
          const own = next.get(s.id);
          return own === undefined ? s : { ...s, weightKg: String(own), carriedKg: own };
        })
    ),
  };
}

/** „Rückgängig“: only what the tap has changed and nobody has touched since */
export function undoCarryOver(
  now: ActiveWorkoutSetDraft[],
  before: ActiveWorkoutSetDraft[],
  after: ActiveWorkoutSetDraft[]
): ActiveWorkoutSetDraft[] {
  const back = now.map((s) => {
    const old = before.find((b) => b.id === s.id);
    const taken = after.find((a) => a.id === s.id);
    if (!old || !taken || s.completed !== old.completed) return s;
    return { ...s, carriedKg: old.carriedKg, weightKg: s.weightKg === taken.weightKg ? old.weightKg : s.weightKg };
  });
  // Warm-ups that fell away come back to where they were
  const lost = before.filter((s) => !after.some((a) => a.id === s.id) && !now.some((n) => n.id === s.id));
  if (lost.length === 0) return back;
  const place = (s: ActiveWorkoutSetDraft) => {
    const at = before.findIndex((b) => b.id === s.id);
    return at < 0 ? before.length : at; // added since: behind the others
  };
  const warm = [...back.filter((s) => s.setType === 'warmup'), ...lost].sort((a, b) => place(a) - place(b));
  return reindexSets([...warm, ...back.filter((s) => s.setType === 'work')]);
}
