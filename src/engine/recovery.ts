import type {
  AppSettings,
  Exercise,
  PlanDay,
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
          'Für frische Beine auf der Matte kannst du heute einen Oberkörper-Tag vorziehen oder 1 RIR Puffer lassen.',
      });
    }
  }

  // Priority 2: Hard sparring in the last 24h (scheduled automatically or logged manually)
  if (recentHardExternalLoad) {
    nudges.push({
      id: 'recent-hard-external',
      title: `Hartes ${settings.externalLoadLabel}-Sparring in den letzten 24 h`,
      detail:
        'Bei Bedarf schlägt Tauschen heute bevorzugt griffschonende Alternativen vor.',
    });
  }

  // Priority 3: >= 3 consecutive intense days
  if (consecutiveHardDays >= 3) {
    nudges.push({
      id: `consecutive-${consecutiveHardDays}`,
      title: `${consecutiveHardDays} intensive Trainingstage in Folge`,
      detail:
        'Ein Ruhetag oder Deload hält die Satzqualität hoch und beugt Ermüdung vor.',
      suggestDeload: consecutiveHardDays >= 4,
    });
  }

  return {
    nudges,
    recentHardExternalLoad,
    consecutiveHardDays,
  };
}
