import type { Exercise, SetLog, WorkoutSession } from '../types/domain';
import { dependsOnGym, isSameGym } from './lastSession';
import { formatE1rmDe, formatKgDe } from './progression';
import { isSecondaryMuscleGroup } from './volume';

export interface ExerciseSessionPoint {
  sessionId: string;
  dateUtc: string;
  bestE1rm: number;
  /** Mean of the RIR values actually logged; undefined when none was entered (RIR is optional). */
  avgRir?: number;
  bestWeightKg: number;
  bestReps: number;
  isCalibrated: boolean;
  /** Over all working sets, to see progress the estimate hides (more weight, fewer repetitions) */
  topWeightKg: number;
  avgWeightKg: number;
  avgReps: number;
}

export type ExerciseTrendStatus = 'progressing' | 'stimulus_plateau' | 'fatigue_regression' | 'insufficient_data';

export interface ExerciseTrendAnalysis {
  exerciseId: string;
  status: ExerciseTrendStatus;
  points: ExerciseSessionPoint[];
  latestE1rm: number;
  deltaE1rmPct: number;
  message?: string;
  suggestDeload: boolean;
}

/**
 * RIR-adjusted Epley e1RM.
 * effectiveReps = reps + (rir ?? 2)
 */
export function calculateRirAdjustedE1rm(
  weightKg: number,
  reps: number,
  rir?: number
): number {
  if (!Number.isFinite(weightKg) || weightKg <= 0 || !Number.isFinite(reps) || reps <= 0) {
    return 0;
  }
  const effectiveReps = reps + (rir ?? 2);
  if (effectiveReps <= 1) return Number(weightKg.toFixed(2));
  return Number((weightKg * (1 + effectiveReps / 30)).toFixed(2));
}

export const TREND_FRESH_DAYS = 28;

/** More weight than before, or the same weight with more repetitions. */
function hasProgressed(from: ExerciseSessionPoint, to: ExerciseSessionPoint): boolean {
  if (to.topWeightKg > from.topWeightKg + 1e-6) return true;
  if (to.topWeightKg < from.topWeightKg - 1e-6) return false;
  if (Math.abs(to.avgWeightKg - from.avgWeightKg) > 1e-6) return to.avgWeightKg > from.avgWeightKg;
  return to.avgReps > from.avgReps + 1e-6;
}

export function analyzeExerciseTrend(
  exerciseId: string,
  allSetLogs: SetLog[],
  sessionsById: Map<string, WorkoutSession>,
  /** Given: an exercise not trained for TREND_FRESH_DAYS raises no alert any more */
  now?: Date
): ExerciseTrendAnalysis {
  // A deload is lighter on purpose: it says nothing about strength and must not look like a loss
  const allWork = allSetLogs.filter(
    (l) =>
      !l.isDeleted &&
      l.exerciseId === exerciseId &&
      l.setType === 'work' &&
      l.reps > 0 &&
      !sessionsById.get(l.sessionId)?.isDeload
  );
  // As soon as weight was used, only those sets are comparable. Pure bodyweight goes by repetitions.
  const weighted = allWork.filter((l) => l.weightKg > 0);
  const workLogs = weighted.length > 0 ? weighted : allWork;

  // Group by sessionId
  const bySession = new Map<string, SetLog[]>();
  for (const log of workLogs) {
    const sess = sessionsById.get(log.sessionId);
    if (!sess || sess.isDeleted || sess.type !== 'gym') continue;
    const list = bySession.get(log.sessionId) ?? [];
    list.push(log);
    bySession.set(log.sessionId, list);
  }

  const points: ExerciseSessionPoint[] = [];
  for (const [sessionId, logs] of bySession.entries()) {
    const sess = sessionsById.get(sessionId);
    if (!sess) continue;

    // Primarily calibrated on reps <= 10 and (rir ?? 2) <= 3, fallback to all work sets
    const calibrated = logs.filter((l) => l.reps <= 10 && (l.rir ?? 2) <= 3);
    // Without weight the estimate is always 0: there the repetitions of every set count
    const noWeight = logs.every((l) => l.weightKg <= 0);
    const source = calibrated.length > 0 && !noWeight ? calibrated : logs;

    let bestE1rm = 0;
    let bestWeightKg = 0;
    let bestReps = 0;
    let rirSum = 0;
    let rirCount = 0;

    for (const l of source) {
      const est = l.e1rmEst > 0 ? l.e1rmEst : calculateRirAdjustedE1rm(l.weightKg, l.reps, l.rir);
      if (est > bestE1rm || (noWeight && l.reps > bestReps)) {
        bestE1rm = est;
        bestWeightKg = l.weightKg;
        bestReps = l.reps;
      }
      if (l.rir !== undefined) {
        rirSum += l.rir;
        rirCount += 1;
      }
    }

    points.push({
      sessionId,
      dateUtc: sess.dateUtc,
      bestE1rm: Number(bestE1rm.toFixed(1)),
      avgRir: rirCount > 0 ? Number((rirSum / rirCount).toFixed(1)) : undefined,
      bestWeightKg,
      bestReps,
      isCalibrated: calibrated.length > 0,
      topWeightKg: Math.max(...logs.map((l) => l.weightKg)),
      avgWeightKg: logs.reduce((n, l) => n + l.weightKg, 0) / logs.length,
      avgReps: logs.reduce((n, l) => n + l.reps, 0) / logs.length,
    });
  }

  points.sort((a, b) => a.dateUtc.localeCompare(b.dateUtc));

  if (points.length < 2) {
    return {
      exerciseId,
      status: 'insufficient_data',
      points,
      latestE1rm: points[points.length - 1]?.bestE1rm ?? 0,
      deltaE1rmPct: 0,
      suggestDeload: false,
    };
  }

  const bodyweightOnly = points.every((p) => p.bestE1rm === 0);
  const strength = (p: ExerciseSessionPoint) => (bodyweightOnly ? p.bestReps : p.bestE1rm);

  const latest = points[points.length - 1];
  const prev = points[points.length - 2];
  const deltaPct =
    strength(prev) > 0
      ? Number((((strength(latest) - strength(prev)) / strength(prev)) * 100).toFixed(1))
      : 0;

  // Answered already: a deload since then, or the exercise is no longer trained
  const deloadSince = [...sessionsById.values()].some(
    (s) => !s.isDeleted && s.type === 'gym' && s.isDeload && Boolean(s.completedAt) && s.dateUtc > latest.dateUtc
  );
  const isStale =
    now !== undefined &&
    now.getTime() - new Date(latest.dateUtc).getTime() > TREND_FRESH_DAYS * 86_400_000;

  // Check Fatigue Regression: two sessions in a row stagnating/falling e1RM while effort rises
  // (less RIR). RIR is compared only when it was really logged in those sessions – an assumed
  // default must not fake a "rising effort". Without RIR: only a clear drop (two declines, ≥ 3 %).
  // Fewer repetitions right after more weight are how double progression works, not fatigue.
  if (
    points.length >= 3 &&
    !deloadSince &&
    !isStale &&
    latest.topWeightKg <= points[points.length - 3].topWeightKg + 1e-6
  ) {
    const p3 = points[points.length - 3];
    const p2 = points[points.length - 2];
    const p1 = points[points.length - 1];

    const e1rmDecliningOrFlat = strength(p2) <= strength(p3) * 1.005 && strength(p1) <= strength(p2) * 1.005;
    const e1rmDroppedOverall = strength(p1) < strength(p3) * 0.99;
    const hasRir = p1.avgRir !== undefined && p3.avgRir !== undefined;
    const rirDropping =
      hasRir &&
      p1.avgRir! < p3.avgRir! - 0.3 &&
      (p2.avgRir === undefined || p1.avgRir! <= p2.avgRir);
    const clearDropWithoutRir =
      !hasRir && strength(p2) < strength(p3) && strength(p1) < strength(p2) && strength(p1) <= strength(p3) * 0.97;

    if (
      (e1rmDecliningOrFlat && rirDropping && (e1rmDroppedOverall || p1.avgRir! <= 1)) ||
      clearDropWithoutRir
    ) {
      return {
        exerciseId,
        status: 'fatigue_regression',
        points,
        latestE1rm: latest.bestE1rm,
        deltaE1rmPct: deltaPct,
        message: rirDropping
          ? 'Du schaffst weniger, obwohl du dich mehr anstrengst. Eine Entlastung kann helfen, du findest sie auf „Heute“.'
          : 'Du schaffst seit zwei Trainings weniger. Eine Entlastung kann helfen, du findest sie auf „Heute“.',
        suggestDeload: true,
      };
    }
  }

  // Check Stimulus Plateau: 3-4 sessions without more weight or repetitions, flat e1RM (< +1%)
  // and steady/increasing RIR
  if (points.length >= 3 && !isStale) {
    const windowSize = Math.min(4, points.length);
    const slice = points.slice(-windowSize);
    const first = slice[0];
    const last = slice[slice.length - 1];
    const windowGainPct =
      strength(first) > 0 ? ((strength(last) - strength(first)) / strength(first)) * 100 : 0;
    const rirSteadyOrUp =
      last.avgRir === undefined || first.avgRir === undefined || last.avgRir >= first.avgRir - 0.2;

    if (!hasProgressed(first, last) && windowGainPct < 1.0 && windowGainPct > -2.5 && rirSteadyOrUp) {
      return {
        exerciseId,
        status: 'stimulus_plateau',
        points,
        latestE1rm: latest.bestE1rm,
        deltaE1rmPct: deltaPct,
        message: `Seit ${windowSize} Trainings gleich. Zwei Sätze mehr pro Woche oder eine andere Übung können helfen.`,
        suggestDeload: false,
      };
    }
  }

  return {
    exerciseId,
    status: 'progressing',
    points,
    latestE1rm: latest.bestE1rm,
    deltaE1rmPct: deltaPct,
    suggestDeload: false,
  };
}

/** The estimate wobbles by about a percent from day to day: less than that is no new best. */
export function isNewBest(current: number, best: number): boolean {
  return best > 0 && current - best >= Math.max(1, best * 0.01);
}

/** One exercise and what went better, as two lines: the name, then the fact. */
export interface SilverLiningHighlight {
  headline: string;
  detail: string;
}

/**
 * Peak-End Rule: what really stood out in this workout. Empty when nothing did – the summary
 * already says that it is done and how many sets it had.
 */
export function generateSilverLinings(params: {
  session: WorkoutSession;
  sessionLogs: SetLog[];
  historicalLogs: SetLog[];
  exercisesById: Map<string, Exercise>;
  weeklyMuscleVolumes: { muscle: string; sets: number }[];
  /** For "vs. last session": ordered by training date, deleted sessions ignored. */
  sessionsById?: Map<string, WorkoutSession>;
}): SilverLiningHighlight[] {
  const { session, sessionLogs, historicalLogs, exercisesById, weeklyMuscleVolumes, sessionsById } = params;
  const highlights: SilverLiningHighlight[] = [];

  const workLogs = sessionLogs.filter((l) => l.setType === 'work' && !l.isDeleted);

  // Group current work logs by exerciseId
  const byEx = new Map<string, SetLog[]>();
  for (const log of workLogs) {
    const arr = byEx.get(log.exerciseId) ?? [];
    arr.push(log);
    byEx.set(log.exerciseId, arr);
  }

  for (const [exerciseId, curLogs] of byEx.entries()) {
    const ex = exercisesById.get(exerciseId);
    if (!ex) continue;

    const prevLogs = historicalLogs.filter((l) => {
      if (l.isDeleted || l.sessionId === session.id || l.exerciseId !== exerciseId || l.setType !== 'work') {
        return false;
      }
      if (!sessionsById) return true;
      const s = sessionsById.get(l.sessionId);
      // Compared with real workouts before this one: a deload is lighter on purpose
      return Boolean(
        s && !s.isDeleted && s.type === 'gym' && !s.isDeload && s.completedAt && s.dateUtc < session.dateUtc &&
          (!dependsOnGym(ex) || isSameGym(s, session.gymProfileId))
      );
    });

    if (prevLogs.length === 0) continue;

    // 1. Check new all-time best e1RM (for weighted exercises)
    if (!ex.isBodyweight || curLogs.some((l) => l.weightKg > 0)) {
      const curBestE1rm = Math.max(...curLogs.map((l) => l.e1rmEst || calculateRirAdjustedE1rm(l.weightKg, l.reps, l.rir)));
      const histBestE1rm = Math.max(...prevLogs.map((l) => l.e1rmEst || calculateRirAdjustedE1rm(l.weightKg, l.reps, l.rir)));
      if (isNewBest(curBestE1rm, histBestE1rm)) {
        highlights.push({
          headline: ex.name,
          detail: `Neuer Bestwert: geschätztes Maximum ${formatE1rmDe(curBestE1rm)} kg, vorher ${formatE1rmDe(histBestE1rm)} kg`,
        });
        continue;
      }
    }

    // 2. Check rep or weight improvement vs. most recent previous session
    const logDate = (l: SetLog) => sessionsById?.get(l.sessionId)?.dateUtc ?? l.updatedAt;
    const latestPrevSessionId = [...prevLogs].sort((a, b) => logDate(b).localeCompare(logDate(a)))[0]?.sessionId;
    const lastSessionLogs = prevLogs.filter((l) => l.sessionId === latestPrevSessionId);
    if (lastSessionLogs.length > 0) {
      const curMaxWeight = Math.max(...curLogs.map((l) => l.weightKg));
      const lastMaxWeight = Math.max(...lastSessionLogs.map((l) => l.weightKg));
      const curTotalReps = curLogs.reduce((s, l) => s + l.reps, 0);
      const lastTotalReps = lastSessionLogs.reduce((s, l) => s + l.reps, 0);

      if (curMaxWeight > lastMaxWeight) {
        const diff = Number((curMaxWeight - lastMaxWeight).toFixed(2));
        highlights.push({
          headline: ex.name,
          detail: `${formatKgDe(diff)} kg mehr als letztes Mal, jetzt ${formatKgDe(curMaxWeight)} kg`,
        });
      } else if (curMaxWeight === lastMaxWeight && curTotalReps > lastTotalReps) {
        const repDiff = curTotalReps - lastTotalReps;
        highlights.push({
          headline: ex.name,
          detail: `${repDiff === 1 ? 'Eine Wiederholung' : `${repDiff} Wiederholungen`} mehr als letztes Mal${
            curMaxWeight > 0 ? `, mit ${formatKgDe(curMaxWeight)} kg` : ''
          }`,
        });
      }
    }
  }

  // 3. Check if any trained primary muscle is inside the 10-16 weekly target corridor
  const trainedMuscles = new Set(
    workLogs
      .map((l) => exercisesById.get(l.exerciseId)?.primaryMuscle)
      .filter((m): m is string => Boolean(m))
  );

  for (const vol of weeklyMuscleVolumes) {
    if (
      trainedMuscles.has(vol.muscle) &&
      !isSecondaryMuscleGroup(vol.muscle) &&
      vol.sets >= 10 &&
      vol.sets <= 16
    ) {
      highlights.push({
        headline: vol.muscle,
        detail: `Im Ziel: ${vol.sets.toFixed(1).replace('.', ',').replace(',0', '')} Sätze in den letzten 7 Tagen`,
      });
      break;
    }
  }

  return highlights.slice(0, 3);
}
