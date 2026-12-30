import { deloadSetCount } from './deload';
import { equipmentOf } from './equipment';
import { wasLifted } from './lastSession';
import { RE_ENTRY_GAP_DAYS, formatGapDe } from './volume';
import type {
  Exercise,
  GymProfile,
  PlanDayExercise,
  SetLog,
} from '../types/domain';

const EPS = 1e-6;

export interface DeviceWeightSpec {
  minIncrementKg: number;
  weightStepsKg?: number[];
  maxWeightKg?: number;
  /** An empty barbell weighs something already */
  minWeightKg?: number;
}

interface SetTarget {
  setIndex: number;
  weightKg: number;
  reps: number;
  targetRir: number;
}

export interface SetTargetSuggestion extends SetTarget {
  previousLabel: string;
  previousWeightKg?: number;
  previousReps?: number;
}

interface Targets {
  sets: SetTarget[];
  summaryExplanation: string;
  /** The text gives the reason for today's numbers, it is not just the general rule */
  isReason?: boolean;
  /** The same reasons set by set, where every set goes its own way */
  reasons?: SetReason[];
}

export interface ExerciseProgressionPlan extends Targets {
  sets: SetTargetSuggestion[];
}

interface SetReason {
  set: number;
  text: string;
}

/** Sets with the same reason share one sentence: „Alle 3 Sätze: …“, „Satz 1 und 2: …“. */
export function joinReasons(reasons: readonly SetReason[], setCount: number): string {
  const byText = new Map<string, number[]>();
  for (const { set, text } of reasons) byText.set(text, [...(byText.get(text) ?? []), set]);
  return [...byText]
    .map(([text, sets]) => {
      const who =
        sets.length === setCount && setCount > 1
          ? setCount === 2 ? 'Beide Sätze' : `Alle ${setCount} Sätze`
          : `Satz ${sets.length > 1 ? `${sets.slice(0, -1).join(', ')} und ${sets.at(-1)}` : sets[0]}`;
      return `${who}: ${text}.`;
    })
    .join(' ');
}

export function formatKgDe(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 100) / 100;
  return rounded.toString().replace('.', ',');
}

/** Estimated 1RM: max. 1 decimal, German comma (e.g. 286,7). */
export function formatE1rmDe(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return (Math.round(value * 10) / 10).toString().replace('.', ',');
}

export function resolveDeviceWeightSpec(
  exercise: Exercise,
  gymProfile?: GymProfile
): DeviceWeightSpec {
  const override = gymProfile?.exerciseOverrides?.[exercise.id];
  const rawSteps = override?.weightStepsKg ?? exercise.weightStepsKg;
  const sortedSteps =
    rawSteps && rawSteps.length > 0
      ? [...new Set(rawSteps.filter((n) => Number.isFinite(n) && n >= 0))].sort((a, b) => a - b)
      : undefined;

  const minIncrementKg =
    override?.minIncrementKg ??
    exercise.minIncrementKg ??
    (exercise.isBodyweight ? 0 : 2.5);

  const rawMax = override?.maxWeightKg ?? exercise.maxWeightKg;
  const limitKg = rawMax !== undefined && Number.isFinite(rawMax) && rawMax > 0 ? rawMax : undefined;
  const minWeightKg = emptyBarKg(exercise, gymProfile);

  const spec = { minIncrementKg: Math.max(0, minIncrementKg), minWeightKg };
  if (limitKg === undefined) return { ...spec, weightStepsKg: sortedSteps, maxWeightKg: undefined };
  if (!sortedSteps) {
    return { ...spec, weightStepsKg: undefined, maxWeightKg: limitKg < (minWeightKg ?? 0) ? undefined : limitKg };
  }
  // With steps 20 30 40 and a limit of 35 the machine ends at 30
  const reachable = sortedSteps.filter((s) => s <= limitKg + 1e-6);
  if (reachable.some((s) => s > 0)) {
    return { ...spec, weightStepsKg: reachable, maxWeightKg: reachable[reachable.length - 1] };
  }
  // Steps and limit exclude each other. What was entered for this gym goes before what is usual;
  // if both come from the same place, neither can be trusted
  const [stepsHere, limitHere] = [Boolean(override?.weightStepsKg?.length), override?.maxWeightKg !== undefined];
  return {
    ...spec,
    weightStepsKg: stepsHere && !limitHere ? sortedSteps : undefined,
    maxWeightKg: limitHere && !stepsHere ? limitKg : undefined,
  };
}

/** The bar alone, for everything that is done with one */
export function emptyBarKg(exercise: Pick<Exercise, 'name'>, gymProfile?: GymProfile): number | undefined {
  return /langhantel/i.test(exercise.name) ? gymProfile?.barWeightKg ?? 20 : undefined;
}

export function snapToDeviceWeight(
  desiredWeightKg: number,
  spec: DeviceWeightSpec
): number {
  if (!Number.isFinite(desiredWeightKg) || desiredWeightKg <= 0) return 0;

  const cappedDesired =
    spec.maxWeightKg !== undefined
      ? Math.min(desiredWeightKg, spec.maxWeightKg)
      : desiredWeightKg;

  if (spec.weightStepsKg && spec.weightStepsKg.length > 0) {
    const allowedSteps =
      spec.maxWeightKg !== undefined
        ? spec.weightStepsKg.filter((s) => s <= spec.maxWeightKg! + 1e-6)
        : spec.weightStepsKg;
    const pool = allowedSteps.length > 0 ? allowedSteps : spec.weightStepsKg;

    let best = pool[0];
    let bestDiff = Math.abs(cappedDesired - best);
    for (const step of pool) {
      const diff = Math.abs(cappedDesired - step);
      if (diff < bestDiff) {
        best = step;
        bestDiff = diff;
      }
    }
    return best;
  }

  if (spec.minIncrementKg <= 0) {
    return Math.round(cappedDesired * 4) / 4;
  }

  // At least one step: a weight never turns into none
  let snapped = Math.max(1, Math.round(cappedDesired / spec.minIncrementKg)) * spec.minIncrementKg;
  if (spec.maxWeightKg !== undefined && snapped > spec.maxWeightKg) {
    snapped = spec.maxWeightKg;
  }
  return Number(Math.max(spec.minWeightKg ?? 0, snapped).toFixed(2));
}

/** Exercises without an own increment (bodyweight): added weight goes in plates of 2,5 kg. */
function addedWeightStep(currentWeightKg: number, spec: DeviceWeightSpec): number {
  if (spec.minIncrementKg > 0) return spec.minIncrementKg;
  return currentWeightKg > 0 ? 2.5 : 0;
}

export function getNextWeightUp(
  currentWeightKg: number,
  spec: DeviceWeightSpec
): number {
  if (spec.weightStepsKg && spec.weightStepsKg.length > 0) {
    const nextStep = spec.weightStepsKg.find((step) => step > currentWeightKg + 1e-6);
    if (nextStep !== undefined) return nextStep;
    const lastStep = spec.weightStepsKg[spec.weightStepsKg.length - 1];
    const fallbackInc = spec.minIncrementKg > 0 ? spec.minIncrementKg : 2.5;
    return Number((Math.max(currentWeightKg, lastStep) + fallbackInc).toFixed(2));
  }

  const inc = addedWeightStep(currentWeightKg, spec);
  return inc > 0 ? Number((currentWeightKg + inc).toFixed(2)) : currentWeightKg;
}

export function getNextWeightDown(
  currentWeightKg: number,
  spec: DeviceWeightSpec
): number {
  if (spec.weightStepsKg && spec.weightStepsKg.length > 0) {
    const lowerSteps = spec.weightStepsKg.filter((step) => step < currentWeightKg - 1e-6);
    if (lowerSteps.length > 0) {
      return lowerSteps[lowerSteps.length - 1];
    }
    // Lighter than the lightest known plate already: stay, never „down“ to something heavier
    return Math.min(currentWeightKg, spec.weightStepsKg[0]);
  }

  const step = addedWeightStep(currentWeightKg, spec);
  // The limit can lie between two steps (68 kg, steps of 5): below it comes 65, not 63
  const atLimit = spec.maxWeightKg !== undefined && step > 0 && Math.abs(currentWeightKg - spec.maxWeightKg) < 1e-6;
  const below = atLimit ? (Math.ceil(currentWeightKg / step - 1e-6) - 1) * step : currentWeightKg - step;
  const down = Math.max(spec.minWeightKg ?? 0, below);
  // Already below the empty bar (a lighter one was used): there is no next step we know of
  return Number(Math.min(currentWeightKg, down).toFixed(2));
}

/**
 * One tap on the − / + stepper of a set: the next real weight on this device
 * (stack steps or min increment), never below 0 and never past the device limit.
 * Bodyweight exercises without a stack step in 2,5 kg (added weight, e.g. a belt).
 */
export function stepWeightKg(
  currentWeightKg: number,
  direction: 1 | -1,
  spec: DeviceWeightSpec
): number {
  const cur = Number.isFinite(currentWeightKg) && currentWeightKg > 0 ? currentWeightKg : 0;
  const fallbackInc = spec.minIncrementKg > 0 ? spec.minIncrementKg : 2.5;
  const hasSteps = Boolean(spec.weightStepsKg && spec.weightStepsKg.length > 0);

  if (direction > 0) {
    if (spec.maxWeightKg !== undefined && cur >= spec.maxWeightKg - 1e-6) return cur;
    let next = getNextWeightUp(cur, spec);
    if (next <= cur + 1e-6) next = cur + fallbackInc;
    if (spec.maxWeightKg !== undefined) next = Math.min(next, spec.maxWeightKg);
    return Number(next.toFixed(2));
  }

  if (cur <= 0) return 0;
  let next = getNextWeightDown(cur, spec);
  if (next >= cur - 1e-6) {
    // Lowest stack step reached: stay there instead of inventing a weight the machine lacks
    if (hasSteps) return cur;
    next = cur - fallbackInc;
  }
  return Math.max(0, Number(next.toFixed(2)));
}

export function wouldExceedTwelvePercentJump(
  currentWeightKg: number,
  nextWeightKg: number
): boolean {
  if (currentWeightKg <= 0) return false;
  return (nextWeightKg - currentWeightKg) / currentWeightKg > 0.12;
}

/**
 * A device step bigger than 12 % is first bridged with extra reps at the same weight.
 * Once this many reps above the range are done, the big step is taken anyway (the extra
 * reps carry it) – otherwise coarse stacks would let reps grow forever.
 */
export const PIVOT_MAX_EXTRA_REPS = 3;

/**
 * Reps to add next time at the same weight. RIR is optional: without it the classic +1
 * applies; a logged "much easier than planned" (≥ 2 above target) earns +2; below the
 * target the reps are held.
 */
export function repIncrement(rir: number | undefined, targetRir: number): number {
  if (rir === undefined) return 1;
  if (rir >= targetRir + 2) return 2;
  if (rir >= targetRir) return 1;
  return 0;
}

function mustBridgeJump(currentWeightKg: number, nextWeightKg: number, prevReps: number, repMax: number): boolean {
  return (
    wouldExceedTwelvePercentJump(currentWeightKg, nextWeightKg) &&
    prevReps < repMax + PIVOT_MAX_EXTRA_REPS
  );
}

/** „+10 kg“ if today is heavier than last time, otherwise nothing. */
export function weightGainLabel(weightKg: number, previousKg: number | undefined): string | undefined {
  if (previousKg === undefined || !(weightKg > previousKg + 1e-6)) return undefined;
  return `+${formatKgDe(weightKg - previousKg)} kg`;
}

export function minutesLabel(minutes: number): string {
  return minutes === 1 ? 'eine Minute' : `${minutes} Minuten`;
}

function formatPrevSet(log?: SetLog, isBodyweight?: boolean): string {
  if (!log) return '—';
  const rirPart = log.rir !== undefined ? ` · noch ${log.rir === 3 ? '3+' : log.rir}` : '';
  if (isBodyweight && log.weightKg === 0) {
    return `${log.reps} Wdh.${rirPart}`;
  }
  return `${formatKgDe(log.weightKg)} × ${log.reps}${rirPart}`;
}

/**
 * The one weight an exercise was done with, for modes where all sets share it: the most used one.
 * A first set that was too light or too heavy and then corrected must not decide the next workout.
 * No weight used more often than another: the heaviest that reached `repMin`, else the lightest.
 */
export function sharedWeight(logs: readonly SetLog[], repMin: number): number {
  const count = new Map<number, number>();
  for (const l of logs) count.set(l.weightKg, (count.get(l.weightKg) ?? 0) + 1);
  const most = Math.max(...count.values());
  const candidates = [...count.keys()].filter((w) => count.get(w) === most);
  const managed = candidates.filter((w) => logs.some((l) => l.weightKg === w && l.reps >= repMin));
  return managed.length > 0 ? Math.max(...managed) : Math.min(...candidates);
}

/** Lighter on this device (0.9 = 10 %); the same weight only if the next step down is far too light. */
function lighterWeight(weightKg: number, spec: DeviceWeightSpec, share = 0.9): number {
  const snapped = snapToDeviceWeight(weightKg * share, spec);
  if (snapped < weightKg - 1e-6) return snapped;
  const down = getNextWeightDown(weightKg, spec);
  return down >= weightKg * (share - 0.1) - 1e-6 ? down : weightKg;
}

/** One repetition more or less in reserve is worth about 3 % of the weight. */
const SHARE_PER_REP = 0.03;

/** So many repetitions short of the range and one step less is not enough. */
const FAR_BELOW_REPS = 4;

/**
 * Lighter because the set stayed below the range. Normally one step. Far below it (another range in
 * the plan, or much too heavy) the weight is worked out from the set that was done, with the same
 * formula as the estimated maximum.
 */
function weightBelowRange(prev: SetLog, plan: PlanDayExercise, spec: DeviceWeightSpec): number {
  let down = getNextWeightDown(prev.weightKg, spec);
  // By reserve a set at the limit goes down by a share. Too few repetitions on top never cost less
  if (plan.progressionMode === 'rir_auto' && prev.rir !== undefined && prev.rir < plan.targetRir) {
    down = Math.min(down, snapToDeviceWeight(prev.weightKg * (1 + (prev.rir - plan.targetRir) * SHARE_PER_REP), spec));
  }
  if (plan.repMin - prev.reps < FAR_BELOW_REPS) return down;
  const managed = prev.reps + (prev.rir ?? plan.targetRir);
  const needed = plan.repMin + plan.targetRir;
  return Math.min(down, snapToDeviceWeight((prev.weightKg * (30 + managed)) / (30 + needed), spec));
}

function stoppedEarly(prev: SetLog, plan: PlanDayExercise): boolean {
  return prev.rir !== undefined && prev.reps + prev.rir - plan.targetRir >= plan.repMin;
}

/**
 * After a break nothing goes up at first. Strength holds for about three weeks and then falls,
 * in athletes by some 14 % after seven weeks (McMaster et al. 2013). The two shares are our own
 * cautious reading of that, not taken from a study.
 */
export const LIGHTER_AFTER_DAYS = 28;
export const MUCH_LIGHTER_AFTER_DAYS = 84;

/** The same number can be much heavier on another machine: begin lighter, our own cautious value. */
const OTHER_GYM_SHARE = 0.8;

function shareAfterBreak(breakDays: number): number {
  if (breakDays >= MUCH_LIGHTER_AFTER_DAYS) return 0.8;
  return breakDays >= LIGHTER_AFTER_DAYS ? 0.9 : 1;
}

/** On these machines more kilos are more help, so a higher number is the easier set. */
export function isAssisted(exercise: Pick<Exercise, 'id'>): boolean {
  return exercise.id === 'ex-assisted-pullup';
}

function formatEquipmentLimitMessage(maxWeightKg: number): string {
  return `Mehr als ${formatKgDe(maxWeightKg)} kg gibt das Gerät nicht her. Deshalb eine Wiederholung mehr.`;
}

/**
 * Generates adaptive working set targets for an exercise based on its last session,
 * progression mode, real machine weight steps, equipment maxWeightKg limit,
 * >12% rep-pivot, bodyweight handling, and optional 1-Tap Deload mode.
 */
export function buildExerciseProgression(params: ProgressionParams): ExerciseProgressionPlan {
  const lifted = params.lastSessionWorkLogs.filter(wasLifted);
  // Lifted after all in a later set: then it was no failure (right after the workout, `nextTime`)
  const failed = params.lastSessionWorkLogs.filter(
    (f) =>
      !wasLifted(f) &&
      !lifted.some((l) => l.sessionId === f.sessionId && l.setIndex > f.setIndex && l.weightKg >= f.weightKg - EPS)
  );
  const own = ownSets(lifted, params.planExercise.targetSets);
  const targets = computeProgression({ ...params, lastSessionWorkLogs: lifted });
  const plan = fitToGym(respectFailures(targets, params, lifted, failed), params);
  return {
    ...plan,
    sets: plan.sets.map((s, i) => {
      // „65 × 0“ belongs to its own line as well, but only from the workout the others come from
      // Another machine is no „last time“: nothing here is more or less than there
      const before = params.otherGym
        ? undefined
        : own[i] ?? failed.find((f) => f.setIndex === i + 1 && f.sessionId === lifted[0]?.sessionId);
      return {
        ...s,
        previousLabel: formatPrevSet(before, params.exercise.isBodyweight),
        previousWeightKg: before?.weightKg,
        previousReps: before?.reps,
      };
    }),
  };
}

/**
 * Last time's sets in their own places: set 3 stays set 3 if set 2 was left out. One done on top
 * stands in for one that is missing.
 */
function ownSets(logs: readonly SetLog[], targetSets: number): (SetLog | undefined)[] {
  const sorted = [...logs].sort((a, b) => a.setIndex - b.setIndex);
  const places = Array.from({ length: Math.max(0, targetSets) }, (_, i) => sorted.find((l) => l.setIndex === i + 1));
  const onTop = sorted.filter((l) => !places.includes(l));
  return places.map((l) => l ?? onTop.shift());
}

/**
 * A set that was not done goes by the one after it: what worked later, more tired, works here as
 * well. If there is none, by the one before it.
 */
function nearestSet(own: readonly (SetLog | undefined)[], idx: number): SetLog {
  return (own.slice(idx).find(Boolean) ?? own.slice(0, idx).filter(Boolean).pop())!;
}

/**
 * A weight that did not move once is not suggested again at once: back to the heaviest one that
 * was lifted, otherwise one step lighter. When that worked, the next step is tried again.
 * Sets that were lifted at this weight in the same workout go on as usual.
 */
function respectFailures(
  plan: Targets,
  { exercise, planExercise, gymProfile }: ProgressionParams,
  lifted: readonly SetLog[],
  failed: readonly SetLog[]
): Targets {
  // With assistance more kilos are easier: how much help is right, the user decides at the machine
  if (failed.length === 0 || isAssisted(exercise)) return plan;
  const { repMin, repMax } = planExercise;
  const spec = resolveDeviceWeightSpec(exercise, gymProfile);
  const own = ownSets(lifted, planExercise.targetSets);
  const sameWorkout = failed.filter((f) => f.sessionId === lifted[0]?.sessionId);
  const wasFine = (f: SetLog, idx: number): boolean => {
    if (!sameWorkout.includes(f)) return false;
    if (planExercise.progressionMode !== 'standard_dp') return (own[idx]?.weightKg ?? -1) >= f.weightKg - EPS;
    // One weight for all sets: what most of them managed counts
    return lifted.filter((l) => l.weightKg >= f.weightKg - EPS).length > sameWorkout.length;
  };

  const reasons: SetReason[] = [];
  const sets = plan.sets.map((s, idx): SetTarget => {
    const tooHeavy = Math.min(...failed.filter((f) => !wasFine(f, idx)).map((f) => f.weightKg));
    if (s.weightKg < tooHeavy - EPS) {
      const triedHere = !own[idx] && sameWorkout.some((f) => f.setIndex === idx + 1);
      return triedHere ? { ...s, reps: Math.min(s.reps, repMin) } : s;
    }
    // Without any weight there is nothing lighter, only no more repetitions than before
    if (tooHeavy <= 0) return own[idx] ? { ...s, reps: Math.min(s.reps, own[idx].reps) } : s;
    const lighter = lifted.filter((l) => l.weightKg < tooHeavy - EPS).map((l) => l.weightKg);
    const kg =
      lighter.length > 0
        ? Math.max(...lighter)
        : lifted.length > 0
          ? getNextWeightDown(tooHeavy, spec)
          : weightBelowRange({ ...failed[0], weightKg: tooHeavy, reps: 0, rir: 0 }, planExercise, spec);
    if (kg >= tooHeavy - EPS || (kg <= 0 && !exercise.isBodyweight)) {
      reasons.push({ set: s.setIndex, text: `${formatKgDe(tooHeavy)} kg, leichter geht es am Gerät nicht` });
      return { ...s, weightKg: tooHeavy, reps: repMin };
    }
    const done = own[idx]?.weightKg === kg ? own[idx] : lifted.filter((l) => l.weightKg === kg).pop();
    reasons.push({
      set: s.setIndex,
      text: `${kg > 0 ? `${formatKgDe(kg)} kg` : 'ohne Zusatzgewicht'}, weil ${formatKgDe(tooHeavy)} kg zuletzt nicht geklappt haben`,
    });
    return { ...s, weightKg: kg, reps: Math.min(Math.max(done?.reps ?? repMin, repMin), repMax) };
  });
  if (reasons.length === 0) return { ...plan, sets };

  const changed = new Set(reasons.map((r) => r.set));
  const all = [...(plan.reasons ?? []).filter((r) => !changed.has(r.set)), ...reasons].sort((a, b) => a.set - b.set);
  const isOne = changed.size === sets.length && new Set(reasons.map((r) => r.text)).size === 1;
  const text = isOne ? `${reasons[0].text}.` : joinReasons(all, sets.length);
  return { sets, reasons: all, isReason: true, summaryExplanation: text[0].toUpperCase() + text.slice(1) };
}

/**
 * A weight from another gym (a dumbbell weighs the same there) or from the plan that this gym lacks
 * goes to the next easier one, and the text says so. What was lifted in this gym exists here, even
 * off the usual steps (an extra small plate on the stack), unless the steps were entered later than
 * that. Without steps entered for this gym nobody knows what is missing.
 */
function fitToGym(plan: Targets, params: ProgressionParams): Targets {
  const { exercise, gymProfile, elsewhere } = params;
  const own = gymProfile?.exerciseOverrides?.[exercise.id];
  const liftedHere =
    !elsewhere && params.lastSessionWorkLogs.some((l) => !own?.changedAt || l.updatedAt > own.changedAt);
  if (liftedHere || (!own?.minIncrementKg && !own?.weightStepsKg?.length)) return plan;
  const spec = resolveDeviceWeightSpec(exercise, gymProfile);
  const reasons: SetReason[] = [];
  const missing = new Set<string>();
  const sets = plan.sets.map((s) => {
    if (s.weightKg <= 0) return s;
    const near = snapToDeviceWeight(s.weightKg, spec);
    // Round toward the easier step. On an assisted machine that is MORE kilos, up to its last step.
    const easier = isAssisted(exercise)
      ? near < s.weightKg - EPS ? snapToDeviceWeight(getNextWeightUp(near, spec), spec) : near
      : near > s.weightKg + EPS ? getNextWeightDown(near, spec) : near;
    const to = easier > 0 ? easier : near;
    if (Math.abs(to - s.weightKg) < 1e-6) return s;
    missing.add(formatKgDe(s.weightKg));
    reasons.push({ set: s.setIndex, text: `${formatKgDe(to)} kg, weil es ${formatKgDe(s.weightKg)} kg in diesem Studio nicht gibt` });
    return { ...s, weightKg: to };
  });
  if (reasons.length === 0) return plan;
  const all = reasons.length === sets.length && new Set(reasons.map((r) => r.text)).size === 1;
  // The reason for the other sets stays, unless it speaks of a weight that is gone now
  const others = plan.isReason && ![...missing].some((kg) => plan.summaryExplanation.includes(`${kg} kg`));
  return {
    sets,
    isReason: true,
    summaryExplanation: all
      ? `${reasons[0].text}.`
      : `${others ? `${plan.summaryExplanation} ` : ''}${joinReasons(reasons, sets.length)}`,
  };
}

interface ProgressionParams {
  exercise: Exercise;
  planExercise: PlanDayExercise;
  lastSessionWorkLogs: SetLog[];
  gymProfile?: GymProfile;
  isDeload: boolean;
  /** Days without training since these sets (`trainingBreakDays`) */
  breakDays?: number;
  /** The sets were done in another gym (`gymOfLogs`) */
  elsewhere?: boolean;
  /** … and on another machine, where the same number can be much heavier or lighter */
  otherGym?: boolean;
}

function computeProgression(params: ProgressionParams): Targets {
  const { exercise, planExercise, lastSessionWorkLogs, isDeload, breakDays = 0 } = params;
  if (lastSessionWorkLogs.length > 0 && !isDeload && planExercise.targetSets > 0) {
    if (isAssisted(exercise)) return assistedPlan(params);
    if (params.otherGym) return firstTryPlan(params);
    if (breakDays >= RE_ENTRY_GAP_DAYS) {
      return planCarefully(params, shareAfterBreak(breakDays), `Nach ${formatGapDe(breakDays)} Pause`);
    }
  }
  return regularProgression(params);
}

/** With assistance only the repetitions go up. How much help is right, the user decides at the machine. */
function assistedPlan({ planExercise, lastSessionWorkLogs, breakDays = 0 }: ProgressionParams): Targets {
  const last = ownSets(lastSessionWorkLogs, planExercise.targetSets);
  const back = breakDays >= RE_ENTRY_GAP_DAYS;
  return {
    sets: Array.from({ length: planExercise.targetSets }, (_, idx) => {
      const prev = nearestSet(last, idx);
      const more = back ? 0 : repIncrement(prev.rir, planExercise.targetRir);
      return {
        setIndex: idx + 1,
        weightKg: prev.weightKg,
        reps: Math.max(1, Math.min(Math.max(planExercise.repMax, prev.reps), prev.reps + more)),
        targetRir: planExercise.targetRir,
      };
    }),
    summaryExplanation: `Mehr Kilo heißt hier mehr Hilfe. Schaffst du ${planExercise.repMax} Wiederholungen, stell eine Stufe weniger ein.`,
  };
}

/**
 * After a break or on another machine: as last time or a share of it, never more. `because` begins the
 * sentence that says so.
 */
function planCarefully(params: ProgressionParams, share: number, because: string): Targets {
  const { exercise, planExercise, lastSessionWorkLogs, gymProfile } = params;
  const plan = regularProgression(params);
  const spec = resolveDeviceWeightSpec(exercise, gymProfile);
  const last = ownSets(lastSessionWorkLogs, planExercise.targetSets);
  const shared =
    planExercise.progressionMode === 'standard_dp' ? sharedWeight(lastSessionWorkLogs, planExercise.repMin) : undefined;
  const from = plan.sets.map((_, idx) => shared ?? nearestSet(last, idx).weightKg);
  const sets = plan.sets.map((s, idx): SetTarget => {
    const prev = nearestSet(last, idx);
    if (exercise.isBodyweight && from[idx] <= 0) {
      return { ...s, weightKg: 0, reps: Math.max(1, Math.round(prev.reps * share)) };
    }
    const asLastTime = Math.min(Math.max(prev.reps, planExercise.repMin), planExercise.repMax);
    const cap = Math.min(from[idx], spec.maxWeightKg ?? Infinity, share === 1 ? s.weightKg : Infinity);
    return {
      ...s,
      // It was too heavy already before the break: then the lighter of the two
      weightKg: share === 1 ? cap : Math.min(lighterWeight(cap, spec, share), s.weightKg),
      // Repetitions of another weight say nothing about this one
      reps: share < 1 ? asLastTime : cap === prev.weightKg ? prev.reps : s.reps,
    };
  });

  const isLighter = sets.some((s, idx) => s.weightKg < from[idx] - 1e-6);
  const oneWeight = new Set(from).size === 1 && new Set(sets.map((s) => s.weightKg)).size === 1;
  const fewerReps = share < 1 && sets.every((s) => s.weightKg === 0);
  return {
    sets,
    isReason: true,
    summaryExplanation: isLighter
      ? oneWeight
        ? `${because} etwas leichter: ${formatKgDe(sets[0].weightKg)} kg statt ${formatKgDe(from[0])} kg.`
        : `${because} etwas leichter als letztes Mal.`
      : fewerReps
        ? `${because} erst einmal weniger Wiederholungen.`
        : `${because} erst einmal wie letztes Mal, ohne Steigerung.`,
  };
}

/**
 * The first time on this machine. Kilo cannot know what it weighs, so the number is a guess to begin
 * with and is called one.
 */
function firstTryPlan(params: ProgressionParams): Targets {
  const plan = planCarefully(params, OTHER_GYM_SHARE, 'An diesem Gerät zum ersten Mal, deshalb');
  const one = (kg: number[]) => (new Set(kg).size === 1 && kg[0] > 0 ? `${formatKgDe(kg[0])} kg` : undefined);
  const here = one(plan.sets.map((s) => s.weightKg));
  const there = one(params.lastSessionWorkLogs.map((l) => l.weightKg));
  if (plan.sets.every((s) => s.weightKg <= 0)) return plan;
  return {
    ...plan,
    summaryExplanation: `An diesem Gerät zum ersten Mal: ${here ?? 'Gewichte'} zum Ausprobieren${
      here && there ? `. Am anderen waren es ${there}.` : ', etwas leichter als am anderen.'
    }`,
  };
}

function regularProgression(params: ProgressionParams): Targets {
  const { exercise, planExercise, lastSessionWorkLogs, gymProfile, isDeload } = params;
  const resolved = resolveDeviceWeightSpec(exercise, gymProfile);
  // Lifted more than the general limit of the exercise: then this device has more to give
  const limitIsWrong =
    gymProfile?.exerciseOverrides?.[exercise.id]?.maxWeightKg === undefined &&
    lastSessionWorkLogs.some((l) => l.weightKg > (resolved.maxWeightKg ?? Infinity) + 1e-6);
  const spec = limitIsWrong ? { ...resolved, maxWeightKg: undefined } : resolved;
  const maxWeight = spec.maxWeightKg;

  const rawTargetSets = Math.max(0, planExercise.targetSets);
  const targetSets = isDeload ? deloadSetCount(rawTargetSets) : rawTargetSets;

  if (targetSets === 0) {
    return {
      sets: [],
      summaryExplanation: 'Reine Aufwärmübung ohne Arbeitssätze.',
    };
  }

  const sortedLastLogs = [...lastSessionWorkLogs].sort((a, b) => a.setIndex - b.setIndex);
  const hasHistory = sortedLastLogs.length > 0;
  const own = ownSets(sortedLastLogs, rawTargetSets);

  const rawBaseWeight =
    planExercise.initialWeightKg ??
    (exercise.isBodyweight ? 0 : spec.weightStepsKg?.[0] ?? 20);
  const baseWeight =
    maxWeight !== undefined && rawBaseWeight > maxWeight ? maxWeight : rawBaseWeight;
  const effectiveTargetRir = isDeload ? planExercise.targetRir + 2 : planExercise.targetRir;
  const deloadText = (load: string) =>
    `Entlastung: ${
      targetSets === rawTargetSets ? (targetSets === 1 ? 'ein Satz' : `${targetSets} Sätze`) : `${targetSets} statt ${rawTargetSets} Sätze`
    } ${load}. Hör auf, solange noch ${effectiveTargetRir} Wiederholungen gingen.`;
  const deloadLoad = (from: number, to: number) =>
    to < from - 1e-6
      ? `mit ${formatKgDe(to)} statt ${formatKgDe(from)} kg`
      : from > 0
        ? `mit gleichem Gewicht`
        : 'mit weniger Wiederholungen';

  // No history yet: start with plan defaults (adjusted if Deload)
  if (!hasHistory) {
    const startWeight =
      isDeload && baseWeight > 0 && !isAssisted(exercise)
        ? lighterWeight(baseWeight, spec)
        : baseWeight;

    const sets: SetTarget[] = Array.from({ length: targetSets }, (_, idx) => ({
      setIndex: idx + 1,
      weightKg: startWeight,
      reps: planExercise.repMin,
      targetRir: effectiveTargetRir,
    }));

    return {
      sets,
      isReason: true,
      summaryExplanation: isDeload
        ? deloadText(deloadLoad(baseWeight, startWeight))
        : exercise.isBodyweight && startWeight === 0
          ? 'Zum ersten Mal: Start mit Eigengewicht.'
          : planExercise.startIsGuess
            ? `Zum ersten Mal: ${formatKgDe(startWeight)} kg${isAssisted(exercise) ? ' Hilfe' : equipmentOf(exercise) === 'dumbbell' ? ' je Hantel' : ''} sind nur ein Startwert. Stell ein, was passt.`
            : `Zum ersten Mal: ${formatKgDe(startWeight)} kg${isAssisted(exercise) ? ' Hilfe' : ''} stehen im Plan. Stell ein, was passt.`,
    };
  }

  // Deload with history: -50% sets (min 1-2), -10% load, +2 RIR
  if (isDeload) {
    const lastWeight = sharedWeight(sortedLastLogs, planExercise.repMin);
    const refWeight = maxWeight !== undefined ? Math.min(lastWeight, maxWeight) : lastWeight;
    const refLog = sortedLastLogs.find((l) => l.weightKg === lastWeight) ?? sortedLastLogs[0];
    const deloadWeight = isAssisted(exercise)
      ? refWeight
      : refWeight > 0
        ? lighterWeight(refWeight, spec, shareAfterBreak(params.breakDays ?? 0) < 0.9 ? 0.8 : 0.9)
        : 0;
    const deloadReps =
      exercise.isBodyweight && refWeight === 0
        ? Math.max(1, Math.min(planExercise.repMin, Math.round(refLog.reps * 0.8)))
        : planExercise.repMin;

    const sets: SetTarget[] = Array.from({ length: targetSets }, (_, idx) => ({
      setIndex: idx + 1,
      weightKg: deloadWeight,
      reps: deloadReps,
      targetRir: effectiveTargetRir,
    }));

    return {
      sets,
      isReason: true,
      summaryExplanation: deloadText(deloadLoad(refWeight, deloadWeight)),
    };
  }

  // A bodyweight set without added weight only ever grows in repetitions. Past the top of the range with less in
  // reserve than planned it stays where it is, like every other set
  const bodyweightSet = (prev: SetLog, idx: number): SetTarget => {
    const prevRir = prev.rir ?? planExercise.targetRir;
    const hitTop = prev.reps >= planExercise.repMax && prevRir >= planExercise.targetRir;
    return {
      setIndex: idx + 1,
      weightKg: 0,
      reps: hitTop
        ? prev.reps + 1
        : Math.max(prev.reps, Math.min(planExercise.repMax, prev.reps + repIncrement(prev.rir, planExercise.targetRir))),
      targetRir: planExercise.targetRir,
    };
  };

  // Pure bodyweight progression (weight === 0 across last session)
  const isPureBodyweight =
    exercise.isBodyweight && sortedLastLogs.every((l) => l.weightKg === 0);

  if (isPureBodyweight) {
    const sets = Array.from({ length: targetSets }, (_, idx) =>
      bodyweightSet(nearestSet(own, idx), idx)
    );

    return {
      sets,
      summaryExplanation: `Mit Eigengewicht steigerst du dich über mehr Wiederholungen, von ${planExercise.repMin} bis ${planExercise.repMax}.`,
    };
  }

  // MODE 1: Standard Double Progression
  if (planExercise.progressionMode === 'standard_dp') {
    const refWeight = sharedWeight(sortedLastLogs, planExercise.repMin);
    const allHitMax =
      own.every((l) => {
        if (!l) return false;
        const effRir = l.rir ?? planExercise.targetRir;
        return (
          l.weightKg >= refWeight - 1e-6 &&
          l.reps >= planExercise.repMax &&
          effRir >= planExercise.targetRir
        );
      });

    if (allHitMax) {
      const rawNextUp =
        exercise.isBodyweight && refWeight <= 0 ? refWeight : getNextWeightUp(refWeight, spec);

      // Equipment limit check
      if (maxWeight !== undefined && rawNextUp > maxWeight + 1e-6) {
        if (refWeight >= maxWeight - 1e-6) {
          const minLoggedReps = Math.min(
            ...own.map((l) => l!.reps)
          );
          const nextReps = minLoggedReps + 1;
          const limitMsg = formatEquipmentLimitMessage(maxWeight);
          const sets = Array.from({ length: targetSets }, (_, idx) => ({
            setIndex: idx + 1,
            weightKg: maxWeight,
            reps: nextReps,
            targetRir: planExercise.targetRir,
          }));
          return {
            sets,
            isReason: true,
            summaryExplanation: limitMsg,
          };
        }
      }

      const nextUp =
        maxWeight !== undefined ? Math.min(rawNextUp, maxWeight) : rawNextUp;

      const minTopReps = Math.min(
        ...own.map((l) => l!.reps)
      );
      if (refWeight <= 0 && nextUp <= 0) {
        return {
          sets: Array.from({ length: targetSets }, (_, idx) => bodyweightSet(nearestSet(own, idx), idx)),
          summaryExplanation: `Mit Eigengewicht steigerst du dich über mehr Wiederholungen.`,
        };
      }
      // Added weight on a bodyweight exercise is a small part of the load: no jump to bridge
      if (!exercise.isBodyweight && mustBridgeJump(refWeight, nextUp, minTopReps, planExercise.repMax)) {
        const jumpPct = Math.round(((nextUp - refWeight) / refWeight) * 100);
        const pivotReps = minTopReps + 1;
        const sets = Array.from({ length: targetSets }, (_, idx) => ({
          setIndex: idx + 1,
          weightKg: refWeight,
          reps: pivotReps,
          targetRir: planExercise.targetRir,
        }));

        return {
          sets,
          isReason: true,
          summaryExplanation: `Der nächste Schritt am Gerät (${formatKgDe(nextUp)} kg) wären ${jumpPct} % mehr. Über 12 % ist das viel auf einmal, deshalb erst ${pivotReps} Wiederholungen mit ${formatKgDe(refWeight)} kg.`,
        };
      }

      const sets = Array.from({ length: targetSets }, (_, idx) => ({
        setIndex: idx + 1,
        weightKg: nextUp,
        reps: planExercise.repMin,
        targetRir: planExercise.targetRir,
      }));

      return {
        sets,
        isReason: true,
        summaryExplanation: `Letztes Mal hast du ${targetSets === 1 ? 'deinen Satz' : targetSets === 2 ? 'beide Sätze' : `alle ${targetSets} Sätze`} mit ${planExercise.repMax} Wiederholungen geschafft. Heute ${formatKgDe(nextUp)} kg, dafür wieder ab ${planExercise.repMin} Wiederholungen.`,
      };
    }

    // Not all sets hit repMax -> hold weight, nudge +1 rep where below repMax & within RIR
    const atLimit = maxWeight !== undefined && refWeight >= maxWeight - 1e-6;
    const holdWeight = atLimit ? maxWeight! : refWeight;

    const atRef = sortedLastLogs.filter((l) => l.weightKg === refWeight);

    // Not a single set reached the range: too heavy, as in the other modes
    const best = atRef.reduce((a, b) => (b.reps > a.reps ? b : a));
    if (best.reps < planExercise.repMin && refWeight > 0 && !atRef.some((l) => stoppedEarly(l, planExercise))) {
      const lighter = Math.min(weightBelowRange(best, planExercise, spec), maxWeight ?? Infinity);
      if (lighter < refWeight - 1e-6 && (lighter > 0 || exercise.isBodyweight)) {
        return {
          sets: Array.from({ length: targetSets }, (_, idx) => ({
            setIndex: idx + 1,
            weightKg: lighter,
            reps: planExercise.repMin,
            targetRir: planExercise.targetRir,
          })),
          isReason: true,
          summaryExplanation: `${lighter > 0 ? `${formatKgDe(lighter)} kg statt ${formatKgDe(refWeight)} kg` : 'Ohne Zusatzgewicht'}, weil es zuletzt unter ${planExercise.repMin} Wiederholungen waren.`,
        };
      }
    }
    const sets = Array.from({ length: targetSets }, (_, idx) => {
      // Repetitions only say something about the weight they were done with
      const prev = own[idx]?.weightKg === refWeight ? own[idx] : atRef[atRef.length - 1];
      const inc = repIncrement(prev.rir, planExercise.targetRir);
      const targetReps =
        prev.reps < planExercise.repMax && inc > 0
          ? Math.min(planExercise.repMax, prev.reps + inc)
          : atLimit
            ? Math.max(prev.reps, planExercise.repMin)
            : Math.min(Math.max(prev.reps, planExercise.repMin), planExercise.repMax);

      return {
        setIndex: idx + 1,
        weightKg: holdWeight,
        reps: targetReps,
        targetRir: planExercise.targetRir,
      };
    });

    // The repetitions were there, only the reserve was missing: say that and not the general rule
    const missing = own.filter((l) => l !== undefined && l.weightKg >= refWeight - 1e-6 && l.reps >= planExercise.repMax);
    if (missing.length === targetSets) {
      const least = Math.min(...missing.map((l) => l!.rir ?? planExercise.targetRir));
      return {
        sets,
        isReason: true,
        summaryExplanation: `Noch einmal ${formatKgDe(holdWeight)} kg, weil letztes Mal nur ${least} in Reserve waren.`,
      };
    }

    return {
      sets,
      summaryExplanation: `Bleib bei ${formatKgDe(holdWeight)} kg, bis ${
        targetSets === 1 ? 'dein Satz' : targetSets === 2 ? 'beide Sätze' : `alle ${targetSets} Sätze`
      } ${planExercise.repMax} Wiederholungen ${targetSets === 1 ? 'hat' : 'haben'}. Dann steigt das Gewicht.`,
    };
  }

  // MODE 2 + 3: each set regulated on its own (DDP). RIR mode adds a weight correction
  // whenever a RIR was logged that missed the target; without RIR it is plain DDP.
  let hitEquipmentLimit = false;
  const shortReasons: SetReason[] = [];

  const ddpSet = (prev: SetLog, idx: number): SetTarget => {
    if (exercise.isBodyweight && prev.weightKg <= 0) return bodyweightSet(prev, idx);
    const inc = repIncrement(prev.rir, planExercise.targetRir);

    if (prev.reps >= planExercise.repMax && inc > 0) {
      const rawNextUp = getNextWeightUp(prev.weightKg, spec);

      if (maxWeight !== undefined && rawNextUp > maxWeight + 1e-6 && prev.weightKg >= maxWeight - 1e-6) {
        hitEquipmentLimit = true;
        shortReasons.push({ set: idx + 1, text: `eine Wiederholung mehr` });
        return {
          setIndex: idx + 1,
          weightKg: maxWeight,
          reps: prev.reps + 1,
          targetRir: planExercise.targetRir,
        };
      }

      const nextUp = maxWeight !== undefined ? Math.min(rawNextUp, maxWeight) : rawNextUp;

      if (!exercise.isBodyweight && mustBridgeJump(prev.weightKg, nextUp, prev.reps, planExercise.repMax)) {
        const jumpPct = Math.round(((nextUp - prev.weightKg) / prev.weightKg) * 100);
        const pivotReps = prev.reps + 1;
        shortReasons.push({ set: idx + 1, text: `${pivotReps} Wiederholungen, denn der nächste Schritt wären ${jumpPct} % mehr Gewicht` });
        return {
          setIndex: idx + 1,
          weightKg: prev.weightKg,
          reps: pivotReps,
          targetRir: planExercise.targetRir,
        };
      }
      shortReasons.push({ set: idx + 1, text: `${formatKgDe(nextUp)} kg statt ${formatKgDe(prev.weightKg)} kg, weil ${prev.reps} Wiederholungen geklappt haben` });
      return {
        setIndex: idx + 1,
        weightKg: nextUp,
        reps: planExercise.repMin,
        targetRir: planExercise.targetRir,
      };
    }

    if (prev.reps < planExercise.repMin) {
      // Stopped early with enough in reserve: the weight was fine, only the set was short
      const early = stoppedEarly(prev, planExercise);
      const down = weightBelowRange(prev, planExercise, spec);
      const isLowest = down >= prev.weightKg - 1e-6 || (down <= 0 && !exercise.isBodyweight);
      const kept = early || isLowest ? prev.weightKg : down;
      const nextDown = maxWeight !== undefined ? Math.min(kept, maxWeight) : kept;
      if (!early) {
        shortReasons.push({
          set: idx + 1,
          text: isLowest
            ? `bleib bei ${formatKgDe(nextDown)} kg, leichter geht es am Gerät nicht`
            : `${nextDown > 0 ? `${formatKgDe(nextDown)} kg` : 'ohne Zusatzgewicht'}, weil es zuletzt unter ${planExercise.repMin} Wiederholungen waren`,
        });
      }
      return {
        setIndex: idx + 1,
        weightKg: nextDown,
        reps: planExercise.repMin,
        targetRir: planExercise.targetRir,
      };
    }

    if (prev.reps >= planExercise.repMax) {
      shortReasons.push({
        set: idx + 1,
        text: `noch einmal ${formatKgDe(prev.weightKg)} kg, weil letztes Mal nur ${prev.rir} in Reserve waren`,
      });
    }
    const atLimit = maxWeight !== undefined && prev.weightKg >= maxWeight - 1e-6;
    const holdWeight = atLimit ? maxWeight! : prev.weightKg;
    const nextReps = atLimit
      ? prev.reps + inc
      : Math.max(prev.reps, Math.min(planExercise.repMax, prev.reps + inc));

    return {
      setIndex: idx + 1,
      weightKg: holdWeight,
      reps: nextReps,
      targetRir: planExercise.targetRir,
    };
  };

  const rirSet = (prev: SetLog, idx: number): SetTarget => {
    if (prev.rir === undefined || prev.weightKg <= 0) return ddpSet(prev, idx);
    // Below the range the repetitions decide: one step less, whatever was left in reserve
    if (prev.reps < planExercise.repMin) return ddpSet(prev, idx);
    const byReserve = prev.rir - planExercise.targetRir;
    if (byReserve === 0) return ddpSet(prev, idx);
    // Less in reserve after more repetitions than asked for is not „too hard“: they count as reserve
    const extraReps = Math.max(0, prev.reps - planExercise.repMax);
    const rirDelta = byReserve > 0 ? byReserve : Math.min(0, byReserve + extraReps);
    if (rirDelta === 0) return ddpSet(prev, idx);

    const snapped = snapToDeviceWeight(prev.weightKg * (1 + rirDelta * SHARE_PER_REP), spec);

    if (rirDelta > 0) {
      // Easier than planned: heavier, if the device allows a sensible step; else more reps
      const fullStep = getNextWeightUp(prev.weightKg, spec);
      // A step that is too much at once does not rule out a smaller one below it
      let heavier = snapped;
      while (heavier > prev.weightKg + 1e-6 && wouldExceedTwelvePercentJump(prev.weightKg, heavier)) {
        const down = getNextWeightDown(heavier, spec);
        heavier = down < heavier - 1e-6 ? down : prev.weightKg;
      }
      const earnedMore =
        prev.reps >= planExercise.repMax &&
        fullStep > heavier &&
        !mustBridgeJump(prev.weightKg, fullStep, prev.reps, planExercise.repMax);
      if (heavier > prev.weightKg + 1e-6 && !earnedMore) {
        const left = prev.rir === 1 ? 'noch eine Wiederholung gegangen wäre' : `noch ${prev.rir} Wiederholungen gegangen wären`;
        shortReasons.push({ set: idx + 1, text: `${formatKgDe(heavier)} kg, weil letztes Mal ${left}` });
        return {
          setIndex: idx + 1,
          weightKg: heavier,
          reps: Math.min(prev.reps, planExercise.repMax),
          targetRir: planExercise.targetRir,
        };
      }
      return ddpSet(prev, idx);
    }

    // Harder than planned: lighter, at least one device step when the snap stays put
    let lighter = snapped;
    if (lighter >= prev.weightKg - 1e-6 && rirDelta <= -2) lighter = getNextWeightDown(prev.weightKg, spec);
    if (lighter < prev.weightKg - 1e-6 && lighter > 0) {
      shortReasons.push({ set: idx + 1, text: `${formatKgDe(lighter)} kg, weil letztes Mal nur ${prev.rir} in Reserve waren` });
      return {
        setIndex: idx + 1,
        weightKg: lighter,
        reps: Math.min(prev.reps, planExercise.repMax),
        targetRir: planExercise.targetRir,
      };
    }
    // One RIR below target and no smaller step: hold weight and reps
    return {
      setIndex: idx + 1,
      weightKg: prev.weightKg,
      reps: Math.min(prev.reps, planExercise.repMax),
      targetRir: planExercise.targetRir,
    };
  };

  const isRirMode = planExercise.progressionMode === 'rir_auto';
  const sets: SetTarget[] = Array.from({ length: targetSets }, (_, idx) => {
    const prev = nearestSet(own, idx);
    // This set was not done last time: it has not earned more weight
    if (!own[idx] && prev.weightKg > 0 && prev.reps >= planExercise.repMin) {
      return {
        setIndex: idx + 1,
        weightKg: Math.min(prev.weightKg, maxWeight ?? Infinity),
        reps: Math.min(prev.reps, planExercise.repMax),
        targetRir: planExercise.targetRir,
      };
    }
    return isRirMode ? rirSet(prev, idx) : ddpSet(prev, idx);
  });

  const summary =
    hitEquipmentLimit && maxWeight !== undefined
      ? formatEquipmentLimitMessage(maxWeight)
      : shortReasons.length > 0
        ? joinReasons(shortReasons, targetSets)
        : isRirMode
          ? `Eine Wiederholung mehr als letztes Mal, bis ${planExercise.repMax}. Trägst du deine Reserve ein, passt sich das Gewicht an.`
          : `Jeder Satz steigert sich für sich bis ${planExercise.repMax} Wiederholungen. Danach steigt sein Gewicht.`;

  return {
    sets,
    isReason: hitEquipmentLimit || shortReasons.length > 0,
    reasons: shortReasons,
    summaryExplanation: summary,
  };
}
