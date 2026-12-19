import type {
  AppSettings,
  Exercise,
  PlanDay,
  WorkoutSession,
} from '../types/domain';
import { DAY_OF_WEEK_LABELS } from '../types/domain';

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

function toDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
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
 * Computes calm, dismissible recovery / rest-day nudges based on real state transitions:
 * 1. >= 3 consecutive intense (non-deload) training days without a rest day
 * 2. Hard external load (e.g. BJJ sparring) in the last 24h (when external load is enabled)
 * 3. Heavy leg day < 24h before a planned external load slot (when external load is enabled)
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
  const hardDayKeys = new Set<string>();

  for (const s of activeSessions) {
    const isHardGym = s.type === 'gym' && Boolean(s.completedAt) && !s.isDeload;
    const isHardExternal =
      settings.enableExternalLoad &&
      s.type === 'external_load' &&
      s.externalIntensity === 'hard_sparring';
    if (isHardGym || isHardExternal) {
      hardDayKeys.add(toDayKey(new Date(s.dateUtc)));
    }
  }

  // Count consecutive hard days ending yesterday or today
  let consecutiveHardDays = 0;
  const startOffset = hardDayKeys.has(toDayKey(now)) ? 0 : 1;
  for (let offset = startOffset; offset < 14; offset++) {
    const d = new Date(now);
    d.setDate(d.getDate() - offset);
    if (hardDayKeys.has(toDayKey(d))) {
      consecutiveHardDays++;
    } else {
      break;
    }
  }

  if (consecutiveHardDays >= 3) {
    nudges.push({
      id: `consecutive-${consecutiveHardDays}`,
      title: `${consecutiveHardDays} intensive Trainingstage in Folge`,
      detail:
        'Ein geplanter Ruhetag oder eine leichte Deload-Einheit hält die Satzqualität hoch und beugt akkumulierter Ermüdung vor.',
      suggestDeload: consecutiveHardDays >= 4,
    });
  }

  const cutoff24h = now.getTime() - 24 * 60 * 60 * 1000;
  const recentHardExternalLoad =
    settings.enableExternalLoad &&
    activeSessions.some(
      (s) =>
        s.type === 'external_load' &&
        s.externalIntensity === 'hard_sparring' &&
        new Date(s.dateUtc).getTime() >= cutoff24h
    );

  if (recentHardExternalLoad) {
    nudges.push({
      id: 'recent-hard-external',
      title: `Hartes ${settings.externalLoadLabel}-Sparring in den letzten 24 h`,
      detail:
        'Bei Bedarf schlägt der 1-Tap-Swap heute bevorzugt griffschonende High-SFR-Alternativen vor.',
    });
  }

  // Check if next plan day is heavy lower body and a planned external schedule slot is today or tomorrow (< 24h)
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
          'Falls du frische Beine auf der Matte willst, kannst du heute zuerst einen Oberkörper-Tag vorziehen oder 1 RIR Puffer lassen.',
      });
    }
  }

  return {
    nudges,
    recentHardExternalLoad,
    consecutiveHardDays,
  };
}
