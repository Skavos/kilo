import {
  SECONDARY_MUSCLE_GROUPS,
  type AppSettings,
  type Exercise,
  type PauseRange,
  type PlanDay,
  type SetLog,
  type WorkoutSession,
} from '../types/domain';
import { resolveEffectiveExternalEvents, toLocalDateKey } from './externalLoad';

export interface TodayGymStatus {
  completedTodaySession?: WorkoutSession;
  completedTodayWorkSets: number;
  completedPlanDayIdsLast7Days: Set<string>;
}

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
  /** Calendar days in the window (7..28): starts at the first logged gym session. */
  windowDays: number;
  /** "7 Tage" | "Seit Start" | "Seit Rückkehr" | "28 Tage" */
  windowLabel: string;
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
          message: `${day.name}: Sehr viele Sätze für ${muscle} (${fractional.toString().replace('.', ',')} in einer Einheit). Aufteilen kann die Qualität verbessern.`,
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

export function evaluateTodayGymStatus(
  sessions: WorkoutSession[],
  setLogs: SetLog[],
  now: Date = new Date()
): TodayGymStatus {
  const todayKey = toLocalDateKey(now);
  const cutoff7Ms = now.getTime() - 7 * 24 * 60 * 60 * 1000;

  let completedTodaySession: WorkoutSession | undefined;
  const completedPlanDayIdsLast7Days = new Set<string>();

  for (const s of sessions) {
    if (s.isDeleted || s.type !== 'gym' || !s.completedAt) continue;
    const completedDate = new Date(s.completedAt);
    const sessionDate = new Date(s.dateUtc);

    if (
      toLocalDateKey(completedDate) === todayKey ||
      toLocalDateKey(sessionDate) === todayKey
    ) {
      if (
        !completedTodaySession ||
        (s.completedAt ?? '') > (completedTodaySession.completedAt ?? '')
      ) {
        completedTodaySession = s;
      }
    }

    if (sessionDate.getTime() >= cutoff7Ms && s.planDayId) {
      completedPlanDayIdsLast7Days.add(s.planDayId);
    }
  }

  const completedTodayWorkSets = completedTodaySession
    ? setLogs.filter(
        (l) =>
          !l.isDeleted &&
          l.sessionId === completedTodaySession!.id &&
          l.setType === 'work'
      ).length
    : 0;

  return {
    completedTodaySession,
    completedTodayWorkSets,
    completedPlanDayIdsLast7Days,
  };
}

/** From this gap on, coming back counts as a fresh start (welcome back, quote restarts). */
export const RE_ENTRY_GAP_DAYS = 14;

const DAY_MS = 86400000;

function localMidnightMs(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** Whole calendar days since the last completed gym session (undefined: none yet). */
export function daysSinceLastGym(
  sessions: WorkoutSession[],
  now: Date = new Date()
): number | undefined {
  let lastMs = -Infinity;
  for (const s of sessions) {
    if (s.isDeleted || s.type !== 'gym' || !s.completedAt) continue;
    lastMs = Math.max(lastMs, new Date(s.dateUtc).getTime());
  }
  if (!Number.isFinite(lastMs)) return undefined;
  return Math.round((localMidnightMs(now) - localMidnightMs(new Date(lastMs))) / DAY_MS);
}

/** German dative phrase for a gap: "vor 3 Wochen", "nach einem Monat", "nach 2 Monaten". */
export function formatGapDe(days: number): string {
  if (days < 28) return `${Math.max(1, Math.round(days / 7))} Wochen`;
  const months = Math.max(1, Math.round(days / 30));
  return months === 1 ? 'einem Monat' : `${months} Monaten`;
}

/** Days after `fromMs` up to (excl.) `toMs` that are not inside a logged pause (Urlaub, Krank …). */
function countUnpausedDaysBetween(fromMs: number, toMs: number, pauseRanges: PauseRange[]): number {
  let count = 0;
  const d = new Date(fromMs);
  d.setDate(d.getDate() + 1);
  while (d.getTime() < toMs - 1e3) {
    if (!findPauseForDate(toLocalDateKey(d), pauseRanges)) count++;
    d.setDate(d.getDate() + 1);
  }
  return count;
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
 * Counts automatic scheduled external load slots unless opted out (`skipped`).
 */
export function computeRollingConsistency(
  sessions: WorkoutSession[],
  settings: AppSettings,
  now: Date = new Date()
): RollingConsistencyStats {
  const todayKey = toLocalDateKey(now);
  const activePause = findPauseForDate(todayKey, settings.pauseRanges);

  // Fair ramp-up: the window starts on the day of the first logged gym session
  // (min. 7, max. 28 days), so new users are not judged against 28 empty days.
  // Fresh start: after a gap of ≥ 14 days (logged pauses not counted) the window restarts on
  // the day of the return, so an old break does not drag the quote down for weeks.
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const gymDays = [
    ...new Set(
      sessions
        .filter((s) => !s.isDeleted && s.type === 'gym' && Boolean(s.completedAt))
        .map((s) => localMidnightMs(new Date(s.dateUtc)))
    ),
  ].sort((a, b) => a - b);
  let startMs: number | undefined = gymDays[0];
  let restarted = false;
  for (let i = 1; i < gymDays.length; i++) {
    if (countUnpausedDaysBetween(gymDays[i - 1], gymDays[i], settings.pauseRanges) >= RE_ENTRY_GAP_DAYS) {
      startMs = gymDays[i];
      restarted = true;
    }
  }
  let daysSinceStart = 1; // no gym session yet → first-week window
  if (startMs !== undefined) {
    daysSinceStart = Math.round((todayMidnight.getTime() - startMs) / DAY_MS) + 1;
  }
  const windowDays = Math.min(28, Math.max(7, daysSinceStart));
  const windowLabel =
    windowDays >= 28 ? '28 Tage' : windowDays <= 7 ? '7 Tage' : restarted ? 'Seit Rückkehr' : 'Seit Start';

  let pausedDays = 0;
  for (let offset = 0; offset < windowDays; offset++) {
    const d = new Date(todayMidnight);
    d.setDate(d.getDate() - offset);
    if (findPauseForDate(toLocalDateKey(d), settings.pauseRanges)) {
      pausedDays++;
    }
  }

  const activeDaysInWindow = Math.max(0, windowDays - pausedDays);
  const windowStart = new Date(todayMidnight);
  windowStart.setDate(windowStart.getDate() - (windowDays - 1));
  const cutoff28Ms = windowStart.getTime();
  const cutoff7Ms = now.getTime() - 7 * 24 * 60 * 60 * 1000;

  let last7DaysGym = 0;
  let last28DaysGym = 0;

  for (const s of sessions) {
    if (s.isDeleted) continue;
    const t = new Date(s.dateUtc).getTime();
    if (t < cutoff28Ms) continue;

    if (s.type === 'gym' && s.completedAt) {
      last28DaysGym++;
      if (t >= cutoff7Ms) last7DaysGym++;
    }
  }

  const effectiveExternal7d = resolveEffectiveExternalEvents(sessions, settings, now, 7);
  const last7DaysExternal = effectiveExternal7d.filter(
    (ev) => ev.occurredAt.getTime() >= cutoff7Ms
  ).length;

  const expected28DaysGym =
    activeDaysInWindow === 0
      ? 0
      : // floor: only fully elapsed share of the target is expected (no "behind" before you could act)
        Math.max(1, Math.floor((settings.weeklyGymTarget / 7) * activeDaysInWindow + 1e-9));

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
    windowDays,
    windowLabel,
    consistencyPct,
    last7DaysExternal,
    weeklyExternalTarget: settings.weeklyExternalTarget,
    isCurrentlyPaused: Boolean(activePause),
    activePauseReason: activePause?.reason,
  };
}
