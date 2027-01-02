export type MovementPattern =
  | 'squat'
  | 'hinge'
  | 'horizontal_push'
  | 'horizontal_pull'
  | 'vertical_push'
  | 'vertical_pull'
  | 'isolation_arm'
  | 'isolation_leg'
  | 'isolation_shoulder'
  | 'core';

export type SfrTier = 'high' | 'medium' | 'low';
export type GripDemand = 'low' | 'medium' | 'high';
export type ProgressionMode = 'standard_dp' | 'dynamic_dp' | 'rir_auto';
export type SessionType = 'gym' | 'external_load';
export type ExternalIntensity = 'light_tech' | 'hard_sparring' | 'skipped';
export type SetType = 'warmup' | 'work';
export type JointFlag = 'knee' | 'shoulder' | 'elbow';
export type EquipmentPreference = 'maschinen_kabel' | 'gemischt' | 'freihantel';

export const MAIN_MUSCLE_GROUPS = [
  'Brust',
  'Rücken (Lat)',
  'Oberer Rücken',
  'Oberschenkel vorn',
  'Beinbeuger',
  'Gesäß',
  'Vordere Schulter',
  'Seitliche Schulter',
  'Hintere Schulter',
  'Bizeps',
  'Trizeps',
] as const;

export const SECONDARY_MUSCLE_GROUPS = [
  'Unterarme',
  'Waden',
  'Rumpf',
  'Adduktoren',
  'Unterer Rücken',
] as const;

export const MUSCLE_GROUPS = [
  ...MAIN_MUSCLE_GROUPS,
  ...SECONDARY_MUSCLE_GROUPS,
] as const;

export type MuscleGroup = (typeof MUSCLE_GROUPS)[number] | string;

export interface BaseEntity {
  id: string;
  updatedAt: string;
  isDeleted: boolean;
}

/** What the weight hangs on. Machines and cables differ from gym to gym, the rest weighs the same everywhere. */
export type Equipment = 'machine' | 'barbell' | 'dumbbell' | 'bodyweight';

export interface Exercise extends BaseEntity {
  name: string;
  /** Chosen for an own exercise. Without it the name tells (`equipmentOf`). */
  equipment?: Equipment;
  movementPattern: MovementPattern;
  isCompound: boolean;
  isBodyweight: boolean;
  primaryMuscle: MuscleGroup;
  secondaryMuscles: MuscleGroup[];
  sfrTier: SfrTier;
  gripDemand: GripDemand;
  defaultRestSec: number;
  minIncrementKg: number;
  weightStepsKg?: number[];
  maxWeightKg?: number;
  pinnedNote?: string;
  isCustom: boolean;
  isExcluded: boolean;
  excludeReason?: string;
}

export interface GymExerciseOverride {
  available: boolean;
  minIncrementKg?: number;
  weightStepsKg?: number[];
  maxWeightKg?: number;
  /** When the steps were entered: weights lifted before that may not exist on this machine */
  changedAt?: string;
  /** Seat, pad, name of this machine. With one gym only, the note stays at the exercise. */
  note?: string;
}

export interface GymProfile extends BaseEntity {
  name: string;
  barWeightKg?: number;
  availablePlatesKg?: number[];
  exerciseOverrides: Record<string, GymExerciseOverride>;
}

export interface WarmupSetSpec {
  weightKg: number;
  reps: number;
}

export interface PlanDayExercise {
  id: string;
  exerciseId: string;
  /** Empty: Kilo puts in what fits the place in the day (`warmupsOf`) */
  warmupSets: WarmupSetSpec[];
  /** Chosen in the plan: no warm-up here. Missing in everything older */
  noWarmup?: boolean;
  targetSets: number;
  repMin: number;
  repMax: number;
  targetRir: number;
  progressionMode: ProgressionMode;
  orderIndex: number;
  defaultRestSec?: number;
  initialWeightKg?: number;
  /** Kilo made that weight up as a light start. Missing: unknown, for example from an older plan */
  startIsGuess?: boolean;
}

export interface Plan extends BaseEntity {
  name: string;
  isActive: boolean;
}

export interface PlanDay extends BaseEntity {
  planId: string;
  name: string;
  orderIndex: number;
  defaultWeekday?: number | null; // 1 = Mo .. 6 = Sa, 0 = So; null = Flexibel
  shortLabel?: string;
  /** First date this day belongs to the plan (YYYY-MM-DD): nothing before it can be open */
  since?: string;
  exercises: PlanDayExercise[];
}

export interface WorkoutSession extends BaseEntity {
  dateUtc: string;
  type: SessionType;
  planDayId?: string;
  planDayName?: string;
  gymProfileId?: string;
  externalIntensity?: ExternalIntensity;
  isDeload: boolean;
  completedAt?: string;
}

export interface SetLog extends BaseEntity {
  sessionId: string;
  exerciseId: string;
  plannedExerciseId: string;
  setIndex: number;
  setType: SetType;
  weightKg: number;
  reps: number;
  rir?: number;
  jointFlag?: JointFlag;
  e1rmEst: number;
  sessionNote?: string;
}

export interface ExternalScheduleSlot {
  dayOfWeek: number; // 0 = Sunday ... 6 = Saturday
  timeLabel: string;
}

export interface PauseRange {
  id: string;
  start: string; // YYYY-MM-DD
  end: string;   // YYYY-MM-DD
  reason: string; // Pause | Deload | Krank | Urlaub
}

export interface WeekScheduleOverrides {
  weekStartKey: string; // YYYY-MM-DD of Monday (local)
  planDayWeekdays: Record<string, number>; // planDayId -> weekday (0..6)
  /** The whole week as it was after the last move. Without it (earlier version) the weekdays above count. */
  arrangement?: {
    /** Training days from the day of the move on */
    weekdays: number[];
    /** Workouts of the week in order (planDayId), done ones included; one can come twice */
    list: string[];
    /** weekday -> planDayId that was open on a past day */
    open: Record<string, string>;
  };
}

export interface AppSettings extends BaseEntity {
  weeklyGymTarget: number;
  enableExternalLoad: boolean;
  externalLoadLabel: string;
  weeklyExternalTarget: number;
  defaultExternalIntensity?: 'light_tech' | 'hard_sparring';
  plannedExternalSchedule: ExternalScheduleSlot[];
  weekScheduleOverrides?: WeekScheduleOverrides;
  /** Lighter week, switched on by the user (first and last day, YYYY-MM-DD) */
  deloadWeek?: { start: string; end: string };
  pauseRanges: PauseRange[];
  wakeLockEnabled: boolean;
  soundEnabled: boolean;
  /** The plate that hits the bar after a workout. Not chosen yet = like the rest signal */
  finishSoundEnabled?: boolean;
  hapticsEnabled: boolean;
  notificationsEnabled: boolean;
  activeGymProfileId?: string;
  activePlanId?: string;
  /** New on this phone: nobody has chosen a plan yet. Missing on every phone that was in use before */
  setupOpen?: boolean;
  defaultWarmupRestSec: number;
  defaultIsolationRestSec: number;
  defaultCompoundRestSec: number;
  /** Last backup, by Kilo or by Klarheit (ISO time) */
  lastBackupAt?: string;
  /** Backup hint dismissed (ISO time) */
  backupSnoozedAt?: string;
}

export interface ActiveWorkoutSetDraft {
  id: string;
  setIndex: number;
  setType: SetType;
  weightKg: string;
  reps: string;
  targetWeightKg: number;
  targetReps: number;
  targetRir: number;
  previousLabel: string;
  /** Weight of the same set last time, to show how much more it is today */
  previousWeightKg?: number;
  previousReps?: number;
  /** Weight taken over from another set with one tap: from then on it counts as the plan for today */
  carriedKg?: number;
  /** A surprising number somebody confirmed: not asked about again */
  checkedKg?: number;
  checkedReps?: number;
  rir?: number;
  sessionNote?: string;
  completed: boolean;
  /** Left out on purpose: no longer comes up, but stands there and can still be done */
  skipped?: boolean;
  setLogId?: string;
  isExtra?: boolean;
}

export interface ActiveWorkoutExerciseDraft {
  planDayExerciseId: string;
  plannedExerciseId: string;
  exerciseId: string;
  orderIndex: number;
  targetSets: number;
  repMin: number;
  repMax: number;
  targetRir: number;
  progressionMode: ProgressionMode;
  restSec: number;
  sets: ActiveWorkoutSetDraft[];
  progressionExplanation: string;
  /** The explanation is the reason for today's numbers, not just the general rule */
  hasReason?: boolean;
  /** Never trained and no number of one's own in the plan: today's weight is estimated, and so are its warm-ups */
  startIsGuess?: boolean;
  gripWarning?: boolean;
  isAdHoc?: boolean;
}

/** A rest that is running: what is needed to go on with it after the app was closed */
export interface RunningRest {
  /** Clock time in ms */
  endsAt: number;
  totalSec: number;
}

/** Where somebody is in the workout. A set or exercise that is gone or done simply no longer counts. */
export interface WorkoutPlace {
  /** The exercise in hand (`planDayExerciseId`), also out of order */
  exerciseId?: string;
  /** The set chosen out of order in that exercise */
  setId?: string;
  /** The set entered last: it can be corrected during the rest, a working set also gets its reserve */
  lastDone?: { exerciseId: string; setId: string } | null;
}

export interface ActiveWorkoutState {
  sessionId: string;
  planDayId: string;
  planDayName: string;
  gymProfileId: string;
  isDeload: boolean;
  startedAt: string;
  /** Set when a past day is backfilled ("Für Di nachtragen"): the session is dated to that day. */
  sessionDateUtc?: string;
  exercises: ActiveWorkoutExerciseDraft[];
  /** Only in the stored draft, missing in older ones */
  place?: WorkoutPlace;
}

export const MOVEMENT_PATTERN_LABELS: Record<MovementPattern, string> = {
  squat: 'Kniebeugen',
  hinge: 'Hüftstreckung',
  horizontal_push: 'Drücken nach vorn',
  horizontal_pull: 'Rudern',
  vertical_push: 'Drücken nach oben',
  vertical_pull: 'Ziehen von oben',
  isolation_arm: 'Arme',
  isolation_leg: 'Beine einzeln',
  isolation_shoulder: 'Schultern einzeln',
  core: 'Bauch und Rumpf',
};

export const PROGRESSION_MODE_LABELS: Record<ProgressionMode, string> = {
  standard_dp: 'Alle Sätze gemeinsam',
  dynamic_dp: 'Jeder Satz für sich',
  rir_auto: 'Nach Reserve',
};

/** One line each: what the mode does (shown under the selector in the plan editor). */
export const PROGRESSION_MODE_HINTS: Record<ProgressionMode, string> = {
  standard_dp: 'Das Gewicht steigt erst, wenn alle Sätze die obere Grenze schaffen. Gut für kleine Übungen.',
  dynamic_dp: 'Schafft ein Satz die obere Grenze, bekommt er mehr Gewicht. Gut für große Übungen.',
  rir_auto: 'Wie „Jeder Satz für sich“. Zusätzlich passt deine eingetragene Reserve das Gewicht an.',
};

export const DAY_OF_WEEK_LABELS: Record<number, string> = {
  1: 'Mo',
  2: 'Di',
  3: 'Mi',
  4: 'Do',
  5: 'Fr',
  6: 'Sa',
  0: 'So',
};
