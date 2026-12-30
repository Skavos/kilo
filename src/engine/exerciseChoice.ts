import type { EquipmentPreference, Exercise, SetLog } from '../types/domain';
import { equipmentOf } from './equipment';
import { isAssisted } from './progression';

/**
 * Which exercises Kilo may put into a plan without being asked. First comes whether an exercise is
 * suitable at all, only then which one is best. Everything else stays free to pick by hand.
 */

/**
 * In the order Kilo prefers them within one movement: what nearly every gym has, is set up quickly
 * and can start light. Our own judgement, not a study. Seated before lying leg curls and standing
 * before seated calf raises has one (docs/ENTSCHEIDUNGEN.md).
 * Not here on purpose: pull-ups, dips, hanging leg raises, ab wheel (one's own weight can be too
 * much) and the bent-over barbell row. They come once they were trained.
 */
const FIRST_CHOICE = [
  // legs, knees
  'ex-leg-press', 'ex-goblet-squat', 'ex-hack-squat', 'ex-barbell-back-squat', 'ex-bulgarian-split-squat', 'ex-pendulum-squat',
  // legs, hips
  'ex-back-extension-45', 'ex-hip-thrust', 'ex-db-rdl', 'ex-romanian-deadlift', 'ex-cable-pull-through',
  // chest
  'ex-chest-press-machine', 'ex-db-incline-press', 'ex-incline-chest-press-machine', 'ex-barbell-bench-press',
  'ex-seated-machine-fly', 'ex-cable-fly',
  // back
  'ex-lat-pulldown', 'ex-neutral-lat-pulldown', 'ex-high-row-machine',
  'ex-seated-cable-row', 'ex-single-arm-db-row', 'ex-chest-supported-row', 'ex-tbar-row',
  // shoulders
  'ex-shoulder-press-machine', 'ex-db-shoulder-press', 'ex-overhead-press',
  'ex-db-lateral-raise', 'ex-lateral-cable-raise', 'ex-lateral-raise-machine',
  'ex-reverse-pec-deck', 'ex-single-arm-face-pull',
  // arms
  'ex-cable-bicep-curl', 'ex-db-hammer-curl', 'ex-preacher-curl-machine', 'ex-ez-bar-curl',
  'ex-rope-pushdown', 'ex-overhead-cable-triceps', 'ex-triceps-dip-machine',
  // small leg exercises, abs
  'ex-leg-extension', 'ex-seated-leg-curl', 'ex-lying-leg-curl', 'ex-standing-calf-raise', 'ex-seated-calf-raise',
  'ex-crunch-machine', 'ex-cable-crunch', 'ex-pallof-press', 'ex-crunch',
];
const RANK = new Map(FIRST_CHOICE.map((id, i) => [id, i]));

const WARMUP_ONLY = /aufwärm|warm-?\s?up/i;
/** Skills that take months or years, also under the names somebody gives an own exercise */
const SKILL = /klimmzug.*einarmig|einarmig.*klimmzug|(one|single)[ -]?arm.*(pull|chin)[ -]?up|muscle[ -]?up|pistol|handstand|planche|front lever/i;

/** Exercises with at least one proper working set: weight, place and movement are known. */
export function provenExercises(setLogs: readonly SetLog[]): Set<string> {
  return new Set(setLogs.filter((l) => !l.isDeleted && l.setType === 'work' && l.reps >= 8).map((l) => l.exerciseId));
}

/**
 * No working exercise, a skill, or one's own body as the weight without ever having done it: nobody
 * can say how hard that is, and it cannot be made lighter.
 */
export function mayBeTooHard(ex: Exercise, proven: ReadonlySet<string>): boolean {
  return WARMUP_ONLY.test(ex.name) || (!proven.has(ex.id) && (ex.isBodyweight || SKILL.test(ex.name)));
}

/** Never a stand-in for another exercise, unless it was trained already: it only warms up, or it takes years to learn */
export function isNoStandIn(ex: Exercise, proven: ReadonlySet<string>): boolean {
  return !proven.has(ex.id) && (WARMUP_ONLY.test(ex.name) || SKILL.test(ex.name));
}

/** May Kilo put this into a plan without being asked? */
export function fitsUnasked(ex: Exercise, proven: ReadonlySet<string>): boolean {
  if (ex.isDeleted || ex.isExcluded || isAssisted(ex) || SKILL.test(ex.name) || mayBeTooHard(ex, proven)) return false;
  return proven.has(ex.id) || RANK.has(ex.id) || ex.isCustom;
}

/** What somebody likes to train with. A wish, not a ban: without a match another device is fine. */
export function matchesPreference(ex: Exercise, preference: EquipmentPreference): boolean {
  if (preference === 'gemischt') return true;
  // There are machines for it, but mostly it is a barbell on the floor
  const isFree = ex.id === 'ex-hip-thrust' || equipmentOf(ex) !== 'machine';
  return isFree === (preference === 'freihantel');
}

/**
 * The best suitable exercise for one place in a plan, or none. The order of the list given makes no
 * difference. Not used on another day comes before well known, so two similar days stay different.
 */
export function chooseExercise(params: {
  candidates: readonly Exercise[];
  proven: ReadonlySet<string>;
  preference: EquipmentPreference;
  /** Compounds: rather one for this muscle. Small exercises have it as a condition already */
  muscle?: string;
  usedOnOtherDays: ReadonlySet<string>;
  preferLowGrip: boolean;
}): Exercise | undefined {
  const { candidates, proven, preference, muscle, usedOnOtherDays, preferLowGrip } = params;
  const keys = (ex: Exercise): number[] => [
    matchesPreference(ex, preference) ? 0 : 1,
    muscle && ex.primaryMuscle !== muscle ? 1 : 0,
    usedOnOtherDays.has(ex.id) ? 1 : 0,
    preferLowGrip && ex.gripDemand !== 'low' ? 1 : 0,
    proven.has(ex.id) ? 0 : 1,
    RANK.get(ex.id) ?? FIRST_CHOICE.length,
  ];
  const better = (a: Exercise, b: Exercise): number => {
    const [x, y] = [keys(a), keys(b)];
    const i = x.findIndex((v, k) => v !== y[k]);
    return i >= 0 ? x[i] - y[i] : a.name.localeCompare(b.name, 'de') || a.id.localeCompare(b.id);
  };
  return candidates.filter((ex) => fitsUnasked(ex, proven)).sort(better)[0];
}
