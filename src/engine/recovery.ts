import type {
  AppSettings,
  Exercise,
  PlanDay,
  SetLog,
  WorkoutSession,
} from '../types/domain';
import { DAY_OF_WEEK_LABELS } from '../types/domain';
import { resolveEffectiveExternalEvents, toLocalDateKey } from './externalLoad';

export interface RecoveryNudge {
  id: string;
  title: string;
  detail: string;
  suggestDeload?: boolean;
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
  const region = bodyRegionOf(
    planDay.exercises.map((pe) => [exercisesById.get(pe.exerciseId)?.primaryMuscle, pe.targetSets])
  );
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

/**
 * Computes calm, dismissible recovery nudges ordered strictly by priority:
 * 1. Heavy leg day < 24h before a planned external load slot
 * 2. Hard external load (automatic scheduled or manual sparring) in the last 24h
 * 3. >= 3 consecutive intense (non-deload) training days without a rest day
 */
export function evaluateRecoveryStatus(params: {
  sessions: WorkoutSession[];
  settings: AppSettings;
  nextPlanDay?: PlanDay;
  exercisesById: Map<string, Exercise>;
  now?: Date;
}): RecoveryStatus {
  const { sessions, settings, nextPlanDay, exercisesById, now = new Date() } = params;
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
    const upcomingSlot = settings.plannedExternalSchedule.find(
      (slot) => slot.dayOfWeek === todayDow || slot.dayOfWeek === tomorrowDow
    );

    if (upcomingSlot) {
      const dayLabel = DAY_OF_WEEK_LABELS[upcomingSlot.dayOfWeek] ?? '';
      nudges.push({
        id: `leg-before-ext-${upcomingSlot.dayOfWeek}`,
        title: `Schwerer Beintag vor ${settings.externalLoadLabel} (${dayLabel} ${upcomingSlot.timeLabel})`,
        detail:
          'Für frische Beine heute lieber Oberkörper vorziehen oder 1 Wdh. Reserve mehr lassen.',
      });
    }
  }

  // Priority 2: Hard sparring in the last 24h (scheduled automatically or logged manually)
  if (recentHardExternalLoad) {
    nudges.push({
      id: 'recent-hard-external',
      title: `Hartes ${settings.externalLoadLabel}-Sparring in den letzten 24 h`,
      detail:
        'Unter „Tauschen“ werden heute bevorzugt griffschonende Übungen vorgeschlagen.',
    });
  }

  // Priority 3: >= 3 consecutive intense days
  if (consecutiveHardDays >= 3) {
    nudges.push({
      id: `consecutive-${consecutiveHardDays}`,
      title: `${consecutiveHardDays} intensive Trainingstage in Folge`,
      detail:
        'Ein Ruhetag oder eine Entlastungswoche hält die Satzqualität hoch und beugt Ermüdung vor.',
      suggestDeload: consecutiveHardDays >= 4,
    });
  }

  return {
    nudges,
    recentHardExternalLoad,
    consecutiveHardDays,
  };
}
