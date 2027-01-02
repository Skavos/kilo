import {
  MAIN_MUSCLE_GROUPS,
  SECONDARY_MUSCLE_GROUPS,
  type Exercise,
  type PlanDay,
  type SetLog,
  type WorkoutSession,
} from '../types/domain';
import { calendarDays } from './days';
import { wasLifted } from './lastSession';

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
 * Primary muscle = 1.0, each secondary muscle = 0.5. Warmups and failed attempts are excluded.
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
    if (!wasLifted(log) || !recentGymSessionIds.has(log.sessionId)) continue;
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
    .sort((a, b) => b.sets - a.sets || a.muscle.localeCompare(b.muscle, 'de'));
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
    .sort((a, b) => b.sets - a.sets || a.muscle.localeCompare(b.muscle, 'de'));

  return { weeklyVolume, sessionWarnings };
}

/** From this gap on, coming back counts as a fresh start (welcome back). */
export const RE_ENTRY_GAP_DAYS = 14;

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
  return calendarDays(new Date(lastMs), now);
}

/** German dative phrase for a gap: "vor 3 Wochen", "nach einem Monat", "nach 2 Monaten". */
export function formatGapDe(days: number): string {
  if (days < 28) return `${Math.max(1, Math.round(days / 7))} Wochen`;
  const months = Math.max(1, Math.round(days / 30));
  return months === 1 ? 'einem Monat' : `${months} Monaten`;
}

/** Trained by hardly anything else: whoever has these has the whole body */
const BASIC: readonly string[] = ['Brust', 'Rücken (Lat)', 'Oberschenkel vorn', 'Beinbeuger'];
/** The least that is advised when time is short (Iversen et al. 2021, every set counted in which it works) */
const START_MIN = 4;

/** The big muscles the plan does nothing for. They have no entry of their own in the weekly sets */
export function musclesLeftOut(weeklyVolume: MuscleVolumeSummary[]): string[] {
  const has = new Set(weeklyVolume.filter((v) => v.sets > 0).map((v) => v.muscle));
  return MAIN_MUSCLE_GROUPS.filter((m) => !has.has(m));
}

/** Is the plan enough for every muscle? Names instead of a count: only then it says what to do. */
export function describePlanVolume(weeklyVolume: MuscleVolumeSummary[]): string {
  const byMuscle = new Map(weeklyVolume.map((v) => [v.muscle, v]));
  const setsOf = (muscle: string) => byMuscle.get(muscle)?.sets ?? 0;
  const low = MAIN_MUSCLE_GROUPS.filter((m) => setsOf(m) < TARGET_MIN).sort((a, b) => setsOf(a) - setsOf(b));
  if (low.length === 0) return `Alle großen Muskeln bekommen mindestens ${TARGET_MIN} Sätze pro Woche`;

  // Two short days are small on purpose: naming almost every muscle would only run the plan down
  const worked = (muscle: string) => (byMuscle.get(muscle)?.directSets ?? 0) + 2 * (byMuscle.get(muscle)?.secondarySets ?? 0);
  if (low.length > MAIN_MUSCLE_GROUPS.length / 2 && BASIC.every((m) => worked(m) >= START_MIN)) {
    return `Am wenigsten bekommen ${low[0]} und ${low[1]}`;
  }
  const missing = low.filter((m) => setsOf(m) === 0);
  const names = missing.length > 0 ? missing : low;
  const list = names.slice(0, 2).join(names.length === 2 ? ' und ' : ', ');
  return `${missing.length > 0 ? 'Nicht dabei' : `Weniger als ${TARGET_MIN} Sätze pro Woche`}: ${list}${names.length > 2 ? ` und ${names.length - 2} weitere` : ''}`;
}
