import type {
  AppSettings,
  Exercise,
  PlanDay,
  SetLog,
  WorkoutSession,
} from '../types/domain';
import { parseSlotStartTime, resolveEffectiveExternalEvents, toLocalDateKey } from './externalLoad';

export interface RecoveryNudge {
  id: string;
  title: string;
  detail: string;
  /** Offers a deload week next to the hint */
  offersDeloadWeek?: boolean;
  /** So long it stays away once closed */
  quietDays: number;
}

export interface RecoveryStatus {
  nudges: RecoveryNudge[];
  recentHardExternalLoad: boolean;
  consecutiveHardDays: number;
}

export function isHeavyLowerBodyDay(
  day: PlanDay | undefined,
  exercisesById: Map<string, Exercise>
): boolean {
  if (!day) return false;
  return day.exercises.some((pe) => {
    if (pe.targetSets <= 0) return false;
    const ex = exercisesById.get(pe.exerciseId);
    if (!ex) return false;
    return ex.isCompound && (ex.movementPattern === 'squat' || ex.movementPattern === 'hinge');
  });
}

const LOWER_BODY_MUSCLES = new Set(['Oberschenkel vorn', 'Beinbeuger', 'Gesäß', 'Waden', 'Adduktoren']);
const REGION_NEUTRAL_MUSCLES = new Set(['Rumpf', 'Unterer Rücken', 'Unterarme']);

export type BodyRegion = 'Oberkörper' | 'Unterkörper';

/** Upper/lower body by share of sets (≥ 70 %); mixed or core-only days have no region. */
function bodyRegionOf(muscleSets: Array<[string | undefined, number]>): BodyRegion | null {
  let upper = 0;
  let lower = 0;
  for (const [muscle, sets] of muscleSets) {
    if (!muscle || REGION_NEUTRAL_MUSCLES.has(muscle)) continue;
    if (LOWER_BODY_MUSCLES.has(muscle)) lower += sets;
    else upper += sets;
  }
  const total = upper + lower;
  if (total === 0) return null;
  if (upper / total >= 0.7) return 'Oberkörper';
  if (lower / total >= 0.7) return 'Unterkörper';
  return null;
}

/** Upper or lower body, as planned. */
export function planDayRegion(day: PlanDay, exercisesById: Map<string, Exercise>): BodyRegion | null {
  return bodyRegionOf(
    day.exercises.map((pe) => [exercisesById.get(pe.exerciseId)?.primaryMuscle, pe.targetSets])
  );
}

/**
 * Same rule as the plan builder: never the same body region on two days in a row.
 * Returns the region if a completed gym session yesterday (or today) trained the
 * same region as `planDay`; otherwise null (full-body days never clash).
 */
export function findSameRegionTrainedRecently(params: {
  planDay: PlanDay;
  sessions: WorkoutSession[];
  setLogs: SetLog[];
  exercisesById: Map<string, Exercise>;
  now: Date;
}): { region: BodyRegion; wasToday: boolean } | null {
  const { planDay, sessions, setLogs, exercisesById, now } = params;
  const region = planDayRegion(planDay, exercisesById);
  if (!region) return null;

  const todayKey = toLocalDateKey(now);
  const yesterdayKey = toLocalDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));

  for (const s of sessions) {
    if (s.isDeleted || s.type !== 'gym' || !s.completedAt) continue;
    const sessionKey = toLocalDateKey(new Date(s.dateUtc));
    if (sessionKey !== todayKey && sessionKey !== yesterdayKey) continue;
    const trained = bodyRegionOf(
      setLogs
        .filter((l) => l.sessionId === s.id && !l.isDeleted && l.setType === 'work')
        .map((l) => [exercisesById.get(l.exerciseId)?.primaryMuscle, 1])
    );
    if (trained === region) return { region, wasToday: sessionKey === todayKey };
  }
  return null;
}

/** So many training days follow one another in an ordinary week, the second sport included */
function longestPlannedRun(planDays: readonly PlanDay[], settings: AppSettings): number {
  const days = new Set([
    ...planDays.flatMap((d) => (typeof d.defaultWeekday === 'number' ? [d.defaultWeekday] : [])),
    ...(settings.enableExternalLoad ? settings.plannedExternalSchedule.map((slot) => slot.dayOfWeek) : []),
  ]);
  let longest = 0;
  // Twice through the week: Sunday and Monday follow one another too
  for (let i = 0, run = 0; i < 14; i++) {
    run = days.has(i % 7) ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  return longest;
}

/**
 * Computes calm, dismissible recovery nudges ordered strictly by priority:
 * 1. Heavy leg day before a planned external slot that is still to come today or tomorrow
 * 2. >= 3 consecutive (non-deload) training days without a rest day, and more than the plan has
 * 3. A good part of the exercises got weaker at the same time
 * Hard sparring in the last 24h is only reported as a flag: what it changes (alternatives that
 * spare the grip) is said where it happens, at the exercise.
 */
export function evaluateRecoveryStatus(params: {
  sessions: WorkoutSession[];
  settings: AppSettings;
  nextPlanDay?: PlanDay;
  exercisesById: Map<string, Exercise>;
  /** All days of the plan, for how many of them follow one another */
  planDays?: PlanDay[];
  /** See `findWeakerExercises` */
  weaker?: { names: string[]; of: number };
  now?: Date;
}): RecoveryStatus {
  const { sessions, settings, nextPlanDay, exercisesById, planDays = [], weaker, now = new Date() } = params;
  const nudges: RecoveryNudge[] = [];

  const activeSessions = sessions.filter((s) => !s.isDeleted);
  const effectiveExternal = resolveEffectiveExternalEvents(activeSessions, settings, now, 14);
  const hardDayKeys = new Set<string>();

  for (const s of activeSessions) {
    if (s.type === 'gym' && Boolean(s.completedAt) && !s.isDeload) {
      hardDayKeys.add(toLocalDateKey(new Date(s.dateUtc)));
    }
  }
  for (const ev of effectiveExternal) {
    if (ev.intensity === 'hard_sparring') {
      hardDayKeys.add(ev.dateKey);
    }
  }

  let consecutiveHardDays = 0;
  const startOffset = hardDayKeys.has(toLocalDateKey(now)) ? 0 : 1;
  for (let offset = startOffset; offset < 14; offset++) {
    const d = new Date(now);
    d.setDate(d.getDate() - offset);
    if (hardDayKeys.has(toLocalDateKey(d))) {
      consecutiveHardDays++;
    } else {
      break;
    }
  }

  const cutoff24h = now.getTime() - 24 * 60 * 60 * 1000;
  const recentHardExternalLoad = effectiveExternal.some(
    (ev) => ev.intensity === 'hard_sparring' && ev.occurredAt.getTime() >= cutoff24h
  );

  // Priority 1: Heavy leg day < 24h before planned external slot
  if (
    settings.enableExternalLoad &&
    settings.plannedExternalSchedule.length > 0 &&
    isHeavyLowerBodyDay(nextPlanDay, exercisesById)
  ) {
    const todayDow = now.getDay();
    const tomorrowDow = (todayDow + 1) % 7;
    const minutesNow = now.getHours() * 60 + now.getMinutes();
    const isAhead = (slot: { timeLabel: string }) => {
      const { hour, minute } = parseSlotStartTime(slot.timeLabel);
      return hour * 60 + minute > minutesNow;
    };
    const upcomingSlot =
      settings.plannedExternalSchedule.find((slot) => slot.dayOfWeek === todayDow && isAhead(slot)) ??
      settings.plannedExternalSchedule.find((slot) => slot.dayOfWeek === tomorrowDow);

    if (upcomingSlot) {
      const { hour, minute } = parseSlotStartTime(upcomingSlot.timeLabel);
      const isToday = upcomingSlot.dayOfWeek === todayDow;
      nudges.push({
        id: `leg-before-ext-${upcomingSlot.dayOfWeek}`,
        title: `${settings.externalLoadLabel} ist ${isToday ? 'heute' : 'morgen'} um ${hour}:${String(minute).padStart(2, '0')}`,
        detail:
          'Schwere Beinübungen davor machen müde. Unter „Anpassen“ kannst du verschieben.',
        quietDays: 28,
      });
    }
  }

  // Priority 2: more days in a row than the plan has. Whoever planned six does not have to be told
  if (consecutiveHardDays >= 3 && consecutiveHardDays > longestPlannedRun(planDays, settings)) {
    nudges.push({
      id: 'consecutive',
      title: `${consecutiveHardDays} Trainingstage in Folge`,
      detail: 'So viele sind es in deinem Plan nicht. Unter „Anpassen“ kannst du verschieben.',
      quietDays: 2,
    });
  }

  // Priority 3: less in every third exercise or more. Fewer are the usual ups and downs (docs/TECHNIK.md)
  if (weaker && weaker.names.length >= Math.max(2, weaker.of / 3)) {
    const { names, of } = weaker;
    nudges.push({
      id: 'weaker',
      title: `Bei ${names.length} von ${of} Übungen schaffst du zuletzt weniger`,
      detail: `${names.slice(0, 2).join(' und ')}${names.length > 2 ? ' zum Beispiel' : ''}. Bist du müde, kannst du eine Woche leichter trainieren.`,
      offersDeloadWeek: true,
      quietDays: 14,
    });
  }

  return {
    nudges,
    recentHardExternalLoad,
    consecutiveHardDays,
  };
}
