import {
  SECONDARY_MUSCLE_GROUPS,
  type Exercise,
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
          message: `${day.name}: ${fractional.toString().replace('.', ',')} Sätze für ${muscle} in einem Training. Auf zwei Tage verteilt bringen sie mehr.`,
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

/** From this gap on, coming back counts as a fresh start (welcome back). */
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
