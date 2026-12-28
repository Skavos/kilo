import { createId, nowIso } from '../db/database';
import type {
  EquipmentPreference,
  Exercise,
  ExternalScheduleSlot,
  MovementPattern,
  Plan,
  PlanDay,
  PlanDayExercise,
} from '../types/domain';
import { isAssisted } from './progression';
import { planWarmups, startWeightKg } from './startWeight';
import { optimizeExerciseOrder } from './swap';
import { derivePlanDayShortLabel, WEEKDAYS_MON_TO_SUN } from './weekSchedule';

export interface PlanWizardInput {
  name: string;
  daysPerWeek: number; // 2..6
  equipmentPreference: EquipmentPreference;
  availableExercises: Exercise[];
  externalSchedule?: ExternalScheduleSlot[];
  /** How long one workout may take. Not given: as long as it needs */
  minutes?: number;
}

export interface GeneratedPlanResult {
  plan: Plan;
  days: PlanDay[];
  schedulingNote?: string;
}

function scoreEquipment(ex: Exercise, pref: EquipmentPreference): number {
  const lower = ex.name.toLowerCase();
  const isMachineOrCable =
    lower.includes('maschine') ||
    lower.includes('machine') ||
    lower.includes('kabel') ||
    lower.includes('cable') ||
    lower.includes('pulldown') ||
    lower.includes('latzug') ||
    lower.includes('leg press') ||
    lower.includes('hack squat') ||
    lower.includes('pendulum') ||
    lower.includes('push down') ||
    lower.includes('face pull') ||
    lower.includes('adduktor') ||
    lower.includes('abduktor');

  const isFreeWeight =
    lower.includes('langhantel') ||
    lower.includes('barbell') ||
    lower.includes('kurzhantel') ||
    lower.includes('dumbbell') ||
    lower.includes('deadlift') ||
    lower.includes('overhead press') ||
    lower.includes('split squat') ||
    lower.includes('goblet') ||
    lower.includes('hip thrust') ||
    ex.isBodyweight;

  // More kilos are more help there: nobody gets that without having chosen it
  if (isAssisted(ex)) return -100;

  let score = ex.sfrTier === 'high' ? 10 : ex.sfrTier === 'medium' ? 5 : 1;
  if (pref === 'maschinen_kabel') {
    if (isMachineOrCable) score += 25;
    if (ex.gripDemand === 'low') score += 6;
  } else if (pref === 'freihantel') {
    if (isFreeWeight) score += 25;
  } else {
    // gemischt
    score += isMachineOrCable || isFreeWeight ? 12 : 5;
  }
  return score;
}

function pickExercise(
  pool: Exercise[],
  pattern: MovementPattern,
  isCompound: boolean,
  pref: EquipmentPreference,
  usedIds: Set<string>,
  preferredMuscle?: string,
  preferLowGrip = false
): Exercise | undefined {
  const eligible = pool.filter(
    (ex) =>
      !ex.isDeleted &&
      !ex.isExcluded &&
      ex.movementPattern === pattern &&
      ex.isCompound === isCompound &&
      !usedIds.has(ex.id) &&
      (preferredMuscle ? ex.primaryMuscle === preferredMuscle : true)
  );

  const fallback =
    eligible.length > 0
      ? eligible
      : pool.filter(
          (ex) =>
            !ex.isDeleted &&
            !ex.isExcluded &&
            ex.movementPattern === pattern &&
            ex.isCompound === isCompound &&
            (preferredMuscle ? ex.primaryMuscle === preferredMuscle : true)
        );

  if (fallback.length === 0) return undefined;

  const sorted = [...fallback].sort((a, b) => {
    const gripA = preferLowGrip && a.gripDemand === 'low' ? 15 : 0;
    const gripB = preferLowGrip && b.gripDemand === 'low' ? 15 : 0;
    return scoreEquipment(b, pref) + gripB - (scoreEquipment(a, pref) + gripA);
  });

  return sorted[0];
}

function makeSlot(
  ex: Exercise,
  orderIndex: number,
  sets: number,
  repMin: number,
  repMax: number,
  targetRir: number
): PlanDayExercise {
  return {
    id: createId(),
    exerciseId: ex.id,
    orderIndex,
    warmupSets: [],
    targetSets: sets,
    repMin,
    repMax,
    targetRir,
    progressionMode: ex.isCompound ? 'dynamic_dp' : 'standard_dp',
    defaultRestSec: ex.defaultRestSec,
    initialWeightKg: startWeightKg(ex),
  };
}

/** A set takes about this long, and so does getting to the next machine and setting it up. Our own estimate. */
const SET_SEC = 40;
const CHANGE_SEC = 90;
const WARMUP_SEC = 60;

/** Roughly how long this takes. Once a day was trained, „Heute“ shows the real time instead. */
export function estimateMinutes(day: Pick<PlanDay, 'exercises'>): number {
  const seconds = day.exercises.reduce(
    (n, pe) =>
      n + CHANGE_SEC + pe.warmupSets.length * WARMUP_SEC + pe.targetSets * (SET_SEC + (pe.defaultRestSec ?? 120)),
    0
  );
  return Math.round(seconds / 60 / 5) * 5;
}

/**
 * Shortens a day until it fits. What matters least goes first: fourth sets, then the third ones of
 * small exercises, then the small exercises at the end. The big ones train most muscles in the least
 * time and lose their third set only when nothing else is left (Iversen et al. 2021).
 */
function fitToTime(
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

interface DayBlueprint {
  name: string;
  kind: 'upper' | 'lower' | 'full' | 'push' | 'pull';
  slots: {
    pattern: MovementPattern;
    isCompound: boolean;
    sets: number;
    repMin: number;
    repMax: number;
    rir: number;
    muscle?: string;
  }[];
}

function getBlueprints(daysPerWeek: number): DayBlueprint[] {
  const upperA: DayBlueprint = {
    name: 'Oberkörper A',
    kind: 'upper',
    slots: [
      { pattern: 'horizontal_push', isCompound: true, sets: 4, repMin: 8, repMax: 12, rir: 2 },
      { pattern: 'vertical_pull', isCompound: true, sets: 3, repMin: 8, repMax: 12, rir: 1 },
      { pattern: 'vertical_push', isCompound: true, sets: 4, repMin: 8, repMax: 12, rir: 2 },
      { pattern: 'horizontal_pull', isCompound: true, sets: 4, repMin: 10, repMax: 12, rir: 1 },
      { pattern: 'isolation_shoulder', isCompound: false, sets: 4, repMin: 12, repMax: 15, rir: 1, muscle: 'Seitliche Schulter' },
      { pattern: 'isolation_arm', isCompound: false, sets: 2, repMin: 10, repMax: 12, rir: 1, muscle: 'Bizeps' },
      { pattern: 'isolation_arm', isCompound: false, sets: 3, repMin: 10, repMax: 12, rir: 1, muscle: 'Trizeps' },
    ],
  };

  const upperB: DayBlueprint = {
    name: 'Oberkörper B',
    kind: 'upper',
    slots: [
      { pattern: 'horizontal_pull', isCompound: true, sets: 4, repMin: 8, repMax: 12, rir: 1 },
      { pattern: 'horizontal_push', isCompound: true, sets: 3, repMin: 8, repMax: 12, rir: 2 },
      { pattern: 'vertical_pull', isCompound: true, sets: 3, repMin: 8, repMax: 12, rir: 1 },
      { pattern: 'horizontal_push', isCompound: false, sets: 3, repMin: 10, repMax: 15, rir: 1 },
      { pattern: 'isolation_shoulder', isCompound: false, sets: 3, repMin: 12, repMax: 15, rir: 1, muscle: 'Seitliche Schulter' },
      { pattern: 'isolation_shoulder', isCompound: false, sets: 4, repMin: 12, repMax: 15, rir: 1, muscle: 'Hintere Schulter' },
      { pattern: 'isolation_arm', isCompound: false, sets: 3, repMin: 10, repMax: 12, rir: 1, muscle: 'Trizeps' },
      { pattern: 'isolation_arm', isCompound: false, sets: 2, repMin: 10, repMax: 12, rir: 1, muscle: 'Bizeps' },
    ],
  };

  const lowerA: DayBlueprint = {
    name: 'Unterkörper A',
    kind: 'lower',
    slots: [
      { pattern: 'squat', isCompound: true, sets: 4, repMin: 8, repMax: 12, rir: 2 },
      { pattern: 'hinge', isCompound: true, sets: 4, repMin: 8, repMax: 10, rir: 2, muscle: 'Beinbeuger' },
      { pattern: 'isolation_leg', isCompound: false, sets: 3, repMin: 10, repMax: 12, rir: 1, muscle: 'Oberschenkel vorn' },
      { pattern: 'isolation_leg', isCompound: false, sets: 3, repMin: 10, repMax: 12, rir: 1, muscle: 'Beinbeuger' },
      { pattern: 'isolation_leg', isCompound: false, sets: 4, repMin: 10, repMax: 15, rir: 1, muscle: 'Waden' },
      { pattern: 'core', isCompound: false, sets: 3, repMin: 12, repMax: 15, rir: 1 },
    ],
  };

  const lowerB: DayBlueprint = {
    name: 'Unterkörper B',
    kind: 'lower',
    slots: [
      { pattern: 'hinge', isCompound: true, sets: 4, repMin: 8, repMax: 12, rir: 2, muscle: 'Gesäß' },
      { pattern: 'squat', isCompound: true, sets: 4, repMin: 8, repMax: 12, rir: 2 },
      { pattern: 'isolation_leg', isCompound: false, sets: 3, repMin: 10, repMax: 12, rir: 1, muscle: 'Beinbeuger' },
      { pattern: 'isolation_leg', isCompound: false, sets: 3, repMin: 10, repMax: 12, rir: 1, muscle: 'Oberschenkel vorn' },
      { pattern: 'isolation_leg', isCompound: false, sets: 4, repMin: 10, repMax: 15, rir: 1, muscle: 'Waden' },
      { pattern: 'core', isCompound: false, sets: 3, repMin: 12, repMax: 15, rir: 1 },
    ],
  };

  const fullA: DayBlueprint = {
    name: 'Ganzkörper A',
    kind: 'full',
    slots: [
      { pattern: 'squat', isCompound: true, sets: 3, repMin: 8, repMax: 12, rir: 2 },
      { pattern: 'horizontal_push', isCompound: true, sets: 3, repMin: 8, repMax: 12, rir: 2 },
      { pattern: 'vertical_pull', isCompound: true, sets: 3, repMin: 8, repMax: 12, rir: 1 },
      { pattern: 'isolation_leg', isCompound: false, sets: 3, repMin: 10, repMax: 12, rir: 1, muscle: 'Beinbeuger' },
      { pattern: 'isolation_shoulder', isCompound: false, sets: 3, repMin: 12, repMax: 15, rir: 1, muscle: 'Seitliche Schulter' },
      { pattern: 'core', isCompound: false, sets: 3, repMin: 12, repMax: 15, rir: 1 },
    ],
  };

  const fullB: DayBlueprint = {
    name: 'Ganzkörper B',
    kind: 'full',
    slots: [
      { pattern: 'hinge', isCompound: true, sets: 3, repMin: 8, repMax: 10, rir: 2 },
      // Not an overhead press: with two or three days the chest would have its turn only once a week
      { pattern: 'horizontal_push', isCompound: true, sets: 3, repMin: 8, repMax: 12, rir: 2 },
      { pattern: 'horizontal_pull', isCompound: true, sets: 3, repMin: 8, repMax: 12, rir: 1 },
      { pattern: 'isolation_leg', isCompound: false, sets: 3, repMin: 10, repMax: 12, rir: 1, muscle: 'Oberschenkel vorn' },
      { pattern: 'isolation_arm', isCompound: false, sets: 3, repMin: 10, repMax: 12, rir: 1, muscle: 'Bizeps' },
      { pattern: 'isolation_leg', isCompound: false, sets: 3, repMin: 10, repMax: 15, rir: 1, muscle: 'Waden' },
    ],
  };

  const push: DayBlueprint = {
    name: 'Push',
    kind: 'push',
    slots: [
      { pattern: 'horizontal_push', isCompound: true, sets: 4, repMin: 8, repMax: 12, rir: 2 },
      { pattern: 'vertical_push', isCompound: true, sets: 3, repMin: 8, repMax: 12, rir: 2 },
      { pattern: 'horizontal_push', isCompound: false, sets: 3, repMin: 10, repMax: 15, rir: 1 },
      { pattern: 'isolation_shoulder', isCompound: false, sets: 3, repMin: 12, repMax: 15, rir: 1, muscle: 'Seitliche Schulter' },
      { pattern: 'isolation_arm', isCompound: false, sets: 3, repMin: 10, repMax: 12, rir: 1, muscle: 'Trizeps' },
    ],
  };

  const pull: DayBlueprint = {
    name: 'Pull',
    kind: 'pull',
    slots: [
      { pattern: 'vertical_pull', isCompound: true, sets: 4, repMin: 8, repMax: 12, rir: 1 },
      { pattern: 'horizontal_pull', isCompound: true, sets: 4, repMin: 8, repMax: 12, rir: 1 },
      { pattern: 'isolation_shoulder', isCompound: false, sets: 3, repMin: 12, repMax: 15, rir: 1, muscle: 'Hintere Schulter' },
      { pattern: 'isolation_arm', isCompound: false, sets: 3, repMin: 10, repMax: 12, rir: 1, muscle: 'Bizeps' },
      { pattern: 'core', isCompound: false, sets: 3, repMin: 12, repMax: 15, rir: 1 },
    ],
  };

  switch (daysPerWeek) {
    case 2:
      return [fullA, fullB];
    case 3:
      return [upperA, lowerA, fullB];
    case 4:
      return [upperA, lowerA, upperB, lowerB];
    case 5:
      return [upperA, lowerA, push, pull, lowerB];
    case 6:
    default:
      return [
        { ...push, name: 'Push 1' },
        { ...pull, name: 'Pull 1' },
        { ...lowerA, name: 'Beine 1' },
        { ...push, name: 'Push 2' },
        { ...pull, name: 'Pull 2' },
        { ...lowerB, name: 'Beine 2' },
      ];
  }
}

const HARD = 1000;

/**
 * Assigns a weekday to every blueprint by exhaustive search (≤ 7 choose n × n! candidates).
 * Hard constraints: no two lower / two upper (same-kind) days on adjacent calendar days
 * (incl. So→Mo), no lower day directly before a fixed external slot.
 * Soft: avoid gym on external days, avoid 3 training days in a row, keep A before B.
 * Ties resolve to the earliest weekdays in Mon–Sun order and the original blueprint order.
 */
export function assignBlueprintWeekdays(
  kinds: DayBlueprint['kind'][],
  externalWeekdays: Set<number>
): { weekdays: number[]; cost: number } {
  const n = kinds.length;
  const positions = [0, 1, 2, 3, 4, 5, 6];
  const weekdayAt = (pos: number) => WEEKDAYS_MON_TO_SUN[(pos + 7) % 7];
  const isUpperish = (k: DayBlueprint['kind']) => k === 'upper' || k === 'push' || k === 'pull';

  const evaluate = (posByIdx: number[]): number => {
    const kindAt = new Map<number, DayBlueprint['kind']>();
    posByIdx.forEach((pos, idx) => kindAt.set(pos, kinds[idx]));
    let cost = 0;
    for (const [pos, kind] of kindAt) {
      const next = kindAt.get((pos + 1) % 7);
      if (externalWeekdays.has(weekdayAt(pos))) cost += 50;
      if (kind === 'lower') {
        if (externalWeekdays.has(weekdayAt(pos + 1))) cost += HARD;
        if (externalWeekdays.has(weekdayAt(pos - 1))) cost += 5;
      }
      if (next !== undefined) {
        if (next === kind && kind !== 'full') cost += HARD;
        else if (next === kind) cost += 30;
        else if (isUpperish(kind) && isUpperish(next)) cost += 20;
      }
      if (kindAt.has((pos + 1) % 7) && kindAt.has((pos + 2) % 7)) cost += 3;
    }
    return cost;
  };

  let best: { posByIdx: number[]; cost: number } | null = null;

  const permute = (subset: number[], used: boolean[], acc: number[]) => {
    if (acc.length === n) {
      const cost = evaluate(acc);
      if (!best || cost < best.cost) best = { posByIdx: [...acc], cost };
      return;
    }
    for (let i = 0; i < subset.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      acc.push(subset[i]);
      permute(subset, used, acc);
      acc.pop();
      used[i] = false;
    }
  };

  const combine = (start: number, subset: number[]) => {
    if (subset.length === n) {
      permute(subset, new Array(n).fill(false), []);
      return;
    }
    for (let i = start; i < positions.length; i++) {
      subset.push(positions[i]);
      combine(i + 1, subset);
      subset.pop();
    }
  };
  combine(0, []);

  const result = best as { posByIdx: number[]; cost: number } | null;
  if (!result) return { weekdays: kinds.map((_, i) => weekdayAt(i)), cost: 0 };
  return { weekdays: result.posByIdx.map(weekdayAt), cost: result.cost };
}

export function buildGuidedPlan(input: PlanWizardInput): GeneratedPlanResult {
  const ts = nowIso();
  const planId = createId();
  const hasExternalSchedule = (input.externalSchedule?.length ?? 0) > 0;
  const blueprints = getBlueprints(Math.max(2, Math.min(6, input.daysPerWeek)));

  const externalDays = new Set(
    (input.externalSchedule ?? []).map((slot) => slot.dayOfWeek)
  );
  const { weekdays, cost } = assignBlueprintWeekdays(
    blueprints.map((bp) => bp.kind),
    externalDays
  );

  // Plan order follows the calendar week (Mo → So)
  const monFirst = (wd: number) => (wd + 6) % 7;
  const ordered = blueprints
    .map((bp, idx) => ({ bp, weekday: weekdays[idx] }))
    .sort((x, y) => monFirst(x.weekday) - monFirst(y.weekday));

  let schedulingNote: string | undefined;
  if (cost >= HARD) {
    schedulingNote =
      'Bei so vielen Trainingstagen liegen manche ähnlichen Tage direkt hintereinander. Die Wochentage kannst du danach ändern.';
  } else if (hasExternalSchedule) {
    schedulingNote =
      'Passt zu deinen festen Terminen: kein Beintag direkt davor, und Übungen, die den Griff schonen.';
  }

  const exercisesById = new Map(input.availableExercises.map((e) => [e.id, e]));
  const globalUsedPerPattern = new Map<string, Set<string>>();

  const days: PlanDay[] = ordered.map(({ bp, weekday }, dayIdx) => {
    const usedToday = new Set<string>();
    const rawSlots: PlanDayExercise[] = [];

    bp.slots.forEach((slot, slotIdx) => {
      const patternKey = `${slot.pattern}-${slot.isCompound}-${slot.muscle ?? ''}`;
      const priorUsed = globalUsedPerPattern.get(patternKey) ?? new Set<string>();
      const avoid = new Set([...usedToday, ...priorUsed]);

      let picked = pickExercise(
        input.availableExercises,
        slot.pattern,
        slot.isCompound,
        input.equipmentPreference,
        avoid,
        slot.muscle,
        hasExternalSchedule
      );

      // If avoiding across days exhausted options, only avoid duplicates within same day
      if (!picked) {
        picked = pickExercise(
          input.availableExercises,
          slot.pattern,
          slot.isCompound,
          input.equipmentPreference,
          usedToday,
          slot.muscle,
          hasExternalSchedule
        );
      }

      if (picked) {
        usedToday.add(picked.id);
        priorUsed.add(picked.id);
        globalUsedPerPattern.set(patternKey, priorUsed);
        rawSlots.push(
          makeSlot(picked, slotIdx, slot.sets, slot.repMin, slot.repMax, slot.rir)
        );
      }
    });

    // Warm-ups depend on the final order: the first exercise of the day gets the most
    const optimized = optimizeExerciseOrder(rawSlots, exercisesById).map((pe, idx) => {
      const ex = exercisesById.get(pe.exerciseId);
      return ex ? { ...pe, warmupSets: planWarmups(ex, pe.initialWeightKg ?? 0, idx === 0) } : pe;
    });
    const fitting = fitToTime(optimized, input.minutes, (pe) => Boolean(exercisesById.get(pe.exerciseId)?.isCompound));

    return {
      id: createId(),
      planId,
      name: bp.name,
      orderIndex: dayIdx,
      defaultWeekday: weekday,
      shortLabel: derivePlanDayShortLabel({ name: bp.name }),
      exercises: fitting,
      updatedAt: ts,
      isDeleted: false,
    };
  });

  const plan: Plan = {
    id: planId,
    name: input.name.trim() || `${input.daysPerWeek}-Tage-Plan`,
    isActive: true,
    updatedAt: ts,
    isDeleted: false,
  };

  return { plan, days, schedulingNote };
}
