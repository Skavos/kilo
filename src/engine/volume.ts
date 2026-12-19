import {
  SECONDARY_MUSCLE_GROUPS,
  type AppSettings,
  type Exercise,
  type PauseRange,
  type PlanDay,
  type SetLog,
  type WorkoutSession,
} from '../types/domain';

export type MuscleVolumeTier = 'main' | 'secondary';

export interface MuscleVolumeSummary {
  muscle: string;
  sets: number;
  directSets: number;
  secondarySets: number;
  tier: MuscleVolumeTier;
  status: 'below' | 'optimal' | 'high' | 'info';
}

export interface SessionVolumeWarning {
  planDayId: string;
  planDayName: string;
  muscle: string;
  fractionalSets: number;
  directSets: number;
  message: string;
}

export interface RollingConsistencyStats {
  last7DaysGym: number;
  weeklyGymTarget: number;
  last28DaysGym: number;
  expected28DaysGym: number;
  activeDaysInWindow: number;
  pausedDaysInWindow: number;
  consistencyPct: number;
  last7DaysExternal: number;
  weeklyExternalTarget: number;
  isCurrentlyPaused: boolean;
  activePauseReason?: string;
}

const TARGET_MIN = 10;
const TARGET_MAX = 16;

const SECONDARY_SET = new Set<string>(SECONDARY_MUSCLE_GROUPS);

export function isSecondaryMuscleGroup(muscle: string): boolean {
  return SECONDARY_SET.has(muscle);
}

function classifyVolume(
  muscle: string,
  sets: number
): { tier: MuscleVolumeTier; status: 'below' | 'optimal' | 'high' | 'info' } {
  if (isSecondaryMuscleGroup(muscle)) {
    return { tier: 'secondary', status: 'info' };
  }
  if (sets < TARGET_MIN) return { tier: 'main', status: 'below' };
  if (sets <= TARGET_MAX) return { tier: 'main', status: 'optimal' };
  return { tier: 'main', status: 'high' };
}

/**
 * Computes fractional weekly sets from logged working sets in the last 7 days.
 * Primary muscle = 1.0, each secondary muscle = 0.5. Warmups are excluded.
 */
export function computeTrailing7DayVolume(
  sessions: WorkoutSession[],
  setLogs: SetLog[],
  exercisesById: Map<string, Exercise>,
  now: Date = new Date()
): MuscleVolumeSummary[] {
  const cutoffMs = now.getTime() - 7 * 24 * 60 * 60 * 1000;
  const recentGymSessionIds = new Set(
    sessions
      .filter(
        (s) =>
          !s.isDeleted &&
          s.type === 'gym' &&
          s.completedAt &&
          new Date(s.dateUtc).getTime() >= cutoffMs
      )
      .map((s) => s.id)
  );

  const map = new Map<string, { direct: number; secondary: number }>();

  for (const log of setLogs) {
    if (log.isDeleted || log.setType !== 'work') continue;
    if (!recentGymSessionIds.has(log.sessionId)) continue;
    const ex = exercisesById.get(log.exerciseId);
    if (!ex) continue;

    const pEntry = map.get(ex.primaryMuscle) ?? { direct: 0, secondary: 0 };
    pEntry.direct += 1;
    map.set(ex.primaryMuscle, pEntry);

    for (const sec of ex.secondaryMuscles) {
      if (sec === ex.primaryMuscle) continue;
      const sEntry = map.get(sec) ?? { direct: 0, secondary: 0 };
      sEntry.secondary += 0.5;
      map.set(sec, sEntry);
    }
  }

  return Array.from(map.entries())
    .map(([muscle, v]) => {
      const sets = Number((v.direct + v.secondary).toFixed(1));
      const { tier, status } = classifyVolume(muscle, sets);
      return {
        muscle,
        sets,
        directSets: v.direct,
        secondarySets: v.secondary,
        tier,
        status,
      };
    })
    .sort((a, b) => b.sets - a.sets);
}

/**
 * Plan-Check: computes planned weekly fractional sets per muscle across all days
 * of a training plan, and detects single-session stacking > 11 fractional sets.
 */
export function computePlanVolumeCheck(
  planDays: PlanDay[],
  exercisesById: Map<string, Exercise>
): {
  weeklyVolume: MuscleVolumeSummary[];
  sessionWarnings: SessionVolumeWarning[];
} {
  const weeklyMap = new Map<string, { direct: number; secondary: number }>();
  const sessionWarnings: SessionVolumeWarning[] = [];

  for (const day of planDays) {
    if (day.isDeleted) continue;
    const dayMap = new Map<string, { direct: number; secondary: number }>();

    for (const pe of day.exercises) {
      if (pe.targetSets <= 0) continue;
      const ex = exercisesById.get(pe.exerciseId);
      if (!ex) continue;

      const addTo = (
        target: Map<string, { direct: number; secondary: number }>,
        muscle: string,
        directDelta: number,
        secDelta: number
      ) => {
        const cur = target.get(muscle) ?? { direct: 0, secondary: 0 };
        cur.direct += directDelta;
        cur.secondary += secDelta;
        target.set(muscle, cur);
      };

      addTo(weeklyMap, ex.primaryMuscle, pe.targetSets, 0);
      addTo(dayMap, ex.primaryMuscle, pe.targetSets, 0);

      for (const sec of ex.secondaryMuscles) {
        if (sec === ex.primaryMuscle) continue;
        addTo(weeklyMap, sec, 0, pe.targetSets * 0.5);
        addTo(dayMap, sec, 0, pe.targetSets * 0.5);
      }
    }

    for (const [muscle, counts] of dayMap.entries()) {
      const fractional = Number((counts.direct + counts.secondary).toFixed(1));
      if (fractional > 11) {
        sessionWarnings.push({
          planDayId: day.id,
          planDayName: day.name,
          muscle,
          fractionalSets: fractional,
          directSets: counts.direct,
          message: `${day.name}: ${muscle} stapelt ${fractional.toString().replace('.', ',')} fraktionale Sätze (${counts.direct} direkt) in einer Einheit (> 11). Aufteilen kann die Satzqualität verbessern.`,
        });
      }
    }
  }

  const weeklyVolume: MuscleVolumeSummary[] = Array.from(weeklyMap.entries())
    .map(([muscle, v]) => {
      const sets = Number((v.direct + v.secondary).toFixed(1));
      const { tier, status } = classifyVolume(muscle, sets);
      return {
        muscle,
        sets,
        directSets: v.direct,
        secondarySets: v.secondary,
        tier,
        status,
      };
    })
    .sort((a, b) => b.sets - a.sets);

  return { weeklyVolume, sessionWarnings };
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function findPauseForDate(
  dateKey: string,
  pauseRanges: PauseRange[]
): PauseRange | undefined {
  return pauseRanges.find((r) => dateKey >= r.start && dateKey <= r.end);
}

/**
 * Flexible weekly & rolling 28-day consistency (Anti-Streak).
 * Cleanly excludes Pause/Deload/Krank/Urlaub ranges from the expected denominator.
 */
export function computeRollingConsistency(
  sessions: WorkoutSession[],
  settings: AppSettings,
  now: Date = new Date()
): RollingConsistencyStats {
  const todayKey = toLocalDateKey(now);
  const activePause = findPauseForDate(todayKey, settings.pauseRanges);

  // Count paused days within the rolling 28-day window [today - 27, today]
  let pausedDays = 0;
  const pausedKeys = new Set<string>();
  for (let offset = 0; offset < 28; offset++) {
    const d = new Date(now);
    d.setDate(d.getDate() - offset);
    const key = toLocalDateKey(d);
    if (findPauseForDate(key, settings.pauseRanges)) {
      pausedDays++;
      pausedKeys.add(key);
    }
  }

  const activeDaysInWindow = Math.max(0, 28 - pausedDays);
  const cutoff28Ms = now.getTime() - 28 * 24 * 60 * 60 * 1000;
  const cutoff7Ms = now.getTime() - 7 * 24 * 60 * 60 * 1000;

  let last7DaysGym = 0;
  let last28DaysGym = 0;
  let last7DaysExternal = 0;

  for (const s of sessions) {
    if (s.isDeleted) continue;
    const t = new Date(s.dateUtc).getTime();
    if (t < cutoff28Ms) continue;

    if (s.type === 'gym' && s.completedAt) {
      last28DaysGym++;
      if (t >= cutoff7Ms) last7DaysGym++;
    } else if (s.type === 'external_load') {
      if (t >= cutoff7Ms) last7DaysExternal++;
    }
  }

  const expected28DaysGym =
    activeDaysInWindow === 0
      ? 0
      : Math.max(1, Math.round((settings.weeklyGymTarget / 7) * activeDaysInWindow));

  const consistencyPct =
    expected28DaysGym === 0
      ? 100
      : Math.min(100, Math.round((last28DaysGym / expected28DaysGym) * 100));

  return {
    last7DaysGym,
    weeklyGymTarget: settings.weeklyGymTarget,
    last28DaysGym,
    expected28DaysGym,
    activeDaysInWindow,
    pausedDaysInWindow: pausedDays,
    consistencyPct,
    last7DaysExternal,
    weeklyExternalTarget: settings.weeklyExternalTarget,
    isCurrentlyPaused: Boolean(activePause),
    activePauseReason: activePause?.reason,
  };
}
