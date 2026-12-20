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
import { optimizeExerciseOrder } from './swap';
import { derivePlanDayShortLabel, WEEKDAYS_MON_TO_SUN } from './weekSchedule';

export interface PlanWizardInput {
  name: string;
  daysPerWeek: number; // 2..6
  equipmentPreference: EquipmentPreference;
  availableExercises: Exercise[];
  externalSchedule?: ExternalScheduleSlot[];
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
    warmupSets: ex.isCompound ? [{ weightKg: ex.isBodyweight ? 0 : 40, reps: 6 }] : [],
    targetSets: sets,
    repMin,
    repMax,
    targetRir,
    progressionMode: ex.isCompound ? 'dynamic_dp' : 'standard_dp',
    defaultRestSec: ex.defaultRestSec,
    initialWeightKg: ex.isBodyweight ? 0 : ex.weightStepsKg?.[1] ?? (ex.isCompound ? 60 : 20),
  };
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
      { pattern: 'horizontal_push', isCompound: true, sets: 3, repMin: 8, repMax: 12, rir: 2 },
      { pattern: 'vertical_pull', isCompound: true, sets: 3, repMin: 8, repMax: 12, rir: 1 },
      { pattern: 'vertical_push', isCompound: true, sets: 3, repMin: 8, repMax: 12, rir: 2 },
      { pattern: 'horizontal_pull', isCompound: true, sets: 3, repMin: 10, repMax: 12, rir: 1 },
      { pattern: 'isolation_shoulder', isCompound: false, sets: 3, repMin: 12, repMax: 15, rir: 1, muscle: 'Seitliche Schulter' },
      { pattern: 'isolation_arm', isCompound: false, sets: 3, repMin: 10, repMax: 12, rir: 1, muscle: 'Bizeps' },
      { pattern: 'isolation_arm', isCompound: false, sets: 3, repMin: 10, repMax: 12, rir: 1, muscle: 'Trizeps' },
    ],
  };

  const upperB: DayBlueprint = {
    name: 'Oberkörper B',
    kind: 'upper',
    slots: [
      { pattern: 'horizontal_pull', isCompound: true, sets: 3, repMin: 8, repMax: 12, rir: 1 },
      { pattern: 'horizontal_push', isCompound: true, sets: 3, repMin: 8, repMax: 12, rir: 2 },
      { pattern: 'vertical_pull', isCompound: true, sets: 3, repMin: 8, repMax: 12, rir: 1 },
      { pattern: 'horizontal_push', isCompound: false, sets: 3, repMin: 10, repMax: 15, rir: 1 },
      { pattern: 'isolation_shoulder', isCompound: false, sets: 3, repMin: 12, repMax: 15, rir: 1, muscle: 'Hintere Schulter' },
      { pattern: 'isolation_arm', isCompound: false, sets: 3, repMin: 10, repMax: 12, rir: 1, muscle: 'Trizeps' },
      { pattern: 'isolation_arm', isCompound: false, sets: 3, repMin: 10, repMax: 12, rir: 1, muscle: 'Bizeps' },
    ],
  };

  const lowerA: DayBlueprint = {
    name: 'Unterkörper A',
    kind: 'lower',
    slots: [
      { pattern: 'squat', isCompound: true, sets: 3, repMin: 8, repMax: 12, rir: 2 },
      { pattern: 'hinge', isCompound: true, sets: 3, repMin: 8, repMax: 10, rir: 2, muscle: 'Hamstrings' },
      { pattern: 'isolation_leg', isCompound: false, sets: 3, repMin: 10, repMax: 12, rir: 1, muscle: 'Quads' },
      { pattern: 'isolation_leg', isCompound: false, sets: 3, repMin: 10, repMax: 12, rir: 1, muscle: 'Hamstrings' },
      { pattern: 'isolation_leg', isCompound: false, sets: 4, repMin: 10, repMax: 15, rir: 1, muscle: 'Waden' },
      { pattern: 'core', isCompound: false, sets: 3, repMin: 12, repMax: 15, rir: 1 },
    ],
  };

  const lowerB: DayBlueprint = {
    name: 'Unterkörper B',
    kind: 'lower',
    slots: [
      { pattern: 'hinge', isCompound: true, sets: 3, repMin: 8, repMax: 12, rir: 2, muscle: 'Glutes' },
      { pattern: 'squat', isCompound: true, sets: 3, repMin: 8, repMax: 12, rir: 2 },
      { pattern: 'isolation_leg', isCompound: false, sets: 3, repMin: 10, repMax: 12, rir: 1, muscle: 'Hamstrings' },
      { pattern: 'isolation_leg', isCompound: false, sets: 3, repMin: 10, repMax: 12, rir: 1, muscle: 'Quads' },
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
      { pattern: 'isolation_leg', isCompound: false, sets: 3, repMin: 10, repMax: 12, rir: 1, muscle: 'Hamstrings' },
      { pattern: 'isolation_shoulder', isCompound: false, sets: 3, repMin: 12, repMax: 15, rir: 1, muscle: 'Seitliche Schulter' },
      { pattern: 'core', isCompound: false, sets: 3, repMin: 12, repMax: 15, rir: 1 },
    ],
  };

  const fullB: DayBlueprint = {
    name: 'Ganzkörper B',
    kind: 'full',
    slots: [
      { pattern: 'hinge', isCompound: true, sets: 3, repMin: 8, repMax: 10, rir: 2 },
      { pattern: 'vertical_push', isCompound: true, sets: 3, repMin: 8, repMax: 12, rir: 2 },
      { pattern: 'horizontal_pull', isCompound: true, sets: 3, repMin: 8, repMax: 12, rir: 1 },
      { pattern: 'isolation_leg', isCompound: false, sets: 3, repMin: 10, repMax: 12, rir: 1, muscle: 'Quads' },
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

export function buildGuidedPlan(input: PlanWizardInput): GeneratedPlanResult {
  const ts = nowIso();
  const planId = createId();
  const hasExternalSchedule = (input.externalSchedule?.length ?? 0) > 0;
  const blueprints = getBlueprints(Math.max(2, Math.min(6, input.daysPerWeek)));

  // If external load schedule is active (e.g. BJJ on Thu & Sun), arrange OK/UK order so
  // heavy lower body isn't placed right before the external slot & grip-heavy days are moderated
  let orderedBlueprints = [...blueprints];
  let schedulingNote: string | undefined;

  if (hasExternalSchedule && blueprints.length === 4) {
    // Pattern: OK -> UK -> UK -> OK keeps lower days clustered early/mid-week away from weekend sparring
    orderedBlueprints = [blueprints[0], blueprints[1], blueprints[3], blueprints[2]];
    schedulingNote =
      'Tagesreihenfolge an deine externen Termine angepasst: griffschonende Varianten priorisiert und schwere Beintage von festen Terminen entkoppelt.';
  } else if (hasExternalSchedule) {
    schedulingNote =
      'Bei aktiven externen Terminen wurden bevorzugt griffschonende Übungen gewählt.';
  }

  const exercisesById = new Map(input.availableExercises.map((e) => [e.id, e]));
  const globalUsedPerPattern = new Map<string, Set<string>>();

  const externalDays = new Set(
    (input.externalSchedule ?? []).map((slot) => slot.dayOfWeek)
  );
  const defaultWeekdaysByCount: Record<number, number[]> = {
    2: [1, 4],
    3: [1, 3, 5],
    4: [1, 2, 5, 6],
    5: [1, 2, 3, 5, 6],
    6: [1, 2, 3, 4, 5, 6],
  };
  const preferredWeekdays =
    defaultWeekdaysByCount[orderedBlueprints.length] ?? [1, 2, 5, 6];
  const freeWeekdays = WEEKDAYS_MON_TO_SUN.filter((d) => !externalDays.has(d));
  const assignedWeekdays =
    externalDays.size > 0 && freeWeekdays.length >= orderedBlueprints.length
      ? freeWeekdays.slice(0, orderedBlueprints.length)
      : preferredWeekdays;

  const days: PlanDay[] = orderedBlueprints.map((bp, dayIdx) => {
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

    const optimized = optimizeExerciseOrder(rawSlots, exercisesById);

    return {
      id: createId(),
      planId,
      name: bp.name,
      orderIndex: dayIdx,
      defaultWeekday: assignedWeekdays[dayIdx] ?? null,
      shortLabel: derivePlanDayShortLabel({ name: bp.name }),
      exercises: optimized,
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
