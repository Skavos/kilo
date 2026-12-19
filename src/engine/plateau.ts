import type { Exercise, SetLog, WorkoutSession } from '../types/domain';
import { formatKgDe } from './progression';
import { isSecondaryMuscleGroup } from './volume';

export interface ExerciseSessionPoint {
  sessionId: string;
  dateUtc: string;
  bestE1rm: number;
  avgRir: number;
  bestWeightKg: number;
  bestReps: number;
  isCalibrated: boolean;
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

export function analyzeExerciseTrend(
  exerciseId: string,
  allSetLogs: SetLog[],
  sessionsById: Map<string, WorkoutSession>
): ExerciseTrendAnalysis {
  const workLogs = allSetLogs.filter(
    (l) => !l.isDeleted && l.exerciseId === exerciseId && l.setType === 'work' && l.weightKg > 0
  );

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
    const source = calibrated.length > 0 ? calibrated : logs;

    let bestE1rm = 0;
    let bestWeightKg = 0;
    let bestReps = 0;
    let rirSum = 0;

    for (const l of source) {
      const est = l.e1rmEst > 0 ? l.e1rmEst : calculateRirAdjustedE1rm(l.weightKg, l.reps, l.rir);
      if (est > bestE1rm) {
        bestE1rm = est;
        bestWeightKg = l.weightKg;
        bestReps = l.reps;
      }
      rirSum += l.rir ?? 2;
    }

    points.push({
      sessionId,
      dateUtc: sess.dateUtc,
      bestE1rm: Number(bestE1rm.toFixed(1)),
      avgRir: Number((rirSum / source.length).toFixed(1)),
      bestWeightKg,
      bestReps,
      isCalibrated: calibrated.length > 0,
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

  const latest = points[points.length - 1];
  const prev = points[points.length - 2];
  const deltaPct =
    prev.bestE1rm > 0
      ? Number((((latest.bestE1rm - prev.bestE1rm) / prev.bestE1rm) * 100).toFixed(1))
      : 0;

  // Check Fatigue Regression: >= 2 consecutive sessions with stagnating/falling e1RM AND dropping RIR (higher effort)
  if (points.length >= 3) {
    const p3 = points[points.length - 3];
    const p2 = points[points.length - 2];
    const p1 = points[points.length - 1];

    const e1rmDecliningOrFlat = p2.bestE1rm <= p3.bestE1rm * 1.005 && p1.bestE1rm <= p2.bestE1rm * 1.005;
    const e1rmDroppedOverall = p1.bestE1rm < p3.bestE1rm * 0.99;
    const rirDropping = p1.avgRir < p3.avgRir - 0.3 && p1.avgRir <= p2.avgRir;

    if (e1rmDecliningOrFlat && rirDropping && (e1rmDroppedOverall || p1.avgRir <= 1)) {
      return {
        exerciseId,
        status: 'fatigue_regression',
        points,
        latestE1rm: latest.bestE1rm,
        deltaE1rmPct: deltaPct,
        message:
          'Ermüdungs-Regression erkannt: e1RM stagniert/fällt bei gleichzeitig sinkender RIR. Ein gezielter 1-Tap-Deload kann die Leistungsfähigkeit wiederherstellen.',
        suggestDeload: true,
      };
    }
  }

  // Check Stimulus Plateau: 3-4 sessions with flat e1RM (< +1%) and steady/increasing RIR
  if (points.length >= 3) {
    const windowSize = Math.min(4, points.length);
    const slice = points.slice(-windowSize);
    const first = slice[0];
    const last = slice[slice.length - 1];
    const windowGainPct =
      first.bestE1rm > 0 ? ((last.bestE1rm - first.bestE1rm) / first.bestE1rm) * 100 : 0;
    const rirSteadyOrUp = last.avgRir >= first.avgRir - 0.2;

    if (windowGainPct < 1.0 && windowGainPct > -2.5 && rirSteadyOrUp) {
      return {
        exerciseId,
        status: 'stimulus_plateau',
        points,
        latestE1rm: latest.bestE1rm,
        deltaE1rmPct: deltaPct,
        message: `Reiz-Plateau über ${windowSize} Einheiten bei stabiler RIR: Prüfe +2 Wochensätze für diese Muskelgruppe, einen Rep-Range-Wechsel oder eine Übungsvariation.`,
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

export interface SilverLiningHighlight {
  headline: string;
  detail: string;
}

/**
 * Peak-End Rule: always highlights at least one honest, data-driven positive signal
 * at the end of a workout.
 */
export function generateSilverLinings(params: {
  session: WorkoutSession;
  sessionLogs: SetLog[];
  historicalLogs: SetLog[];
  exercisesById: Map<string, Exercise>;
  weeklyMuscleVolumes: { muscle: string; sets: number }[];
}): SilverLiningHighlight[] {
  const { session, sessionLogs, historicalLogs, exercisesById, weeklyMuscleVolumes } = params;
  const highlights: SilverLiningHighlight[] = [];

  const workLogs = sessionLogs.filter((l) => l.setType === 'work' && !l.isDeleted);

  if (session.isDeload) {
    highlights.push({
      headline: 'Gezielter Deload sauber abgeschlossen',
      detail: `${workLogs.length} kontrollierte Arbeitssätze – Technik gefestigt und Ermüdung abgebaut.`,
    });
  }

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

    const prevLogs = historicalLogs.filter(
      (l) => !l.isDeleted && l.sessionId !== session.id && l.exerciseId === exerciseId && l.setType === 'work'
    );

    if (prevLogs.length === 0) continue;

    // 1. Check new all-time best e1RM (for weighted exercises)
    if (!ex.isBodyweight || curLogs.some((l) => l.weightKg > 0)) {
      const curBestE1rm = Math.max(...curLogs.map((l) => l.e1rmEst || calculateRirAdjustedE1rm(l.weightKg, l.reps, l.rir)));
      const histBestE1rm = Math.max(...prevLogs.map((l) => l.e1rmEst || calculateRirAdjustedE1rm(l.weightKg, l.reps, l.rir)));
      if (curBestE1rm > histBestE1rm + 0.4) {
        highlights.push({
          headline: `Neuer e1RM-Bestwert bei ${ex.name}`,
          detail: `${formatKgDe(curBestE1rm)} kg geschätztes 1RM (vorher ${formatKgDe(histBestE1rm)} kg).`,
        });
        continue;
      }
    }

    // 2. Check rep or weight improvement vs. most recent previous session
    const latestPrevSessionId = [...prevLogs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]?.sessionId;
    const lastSessionLogs = prevLogs.filter((l) => l.sessionId === latestPrevSessionId);
    if (lastSessionLogs.length > 0) {
      const curMaxWeight = Math.max(...curLogs.map((l) => l.weightKg));
      const lastMaxWeight = Math.max(...lastSessionLogs.map((l) => l.weightKg));
      const curTotalReps = curLogs.reduce((s, l) => s + l.reps, 0);
      const lastTotalReps = lastSessionLogs.reduce((s, l) => s + l.reps, 0);

      if (curMaxWeight > lastMaxWeight) {
        const diff = Number((curMaxWeight - lastMaxWeight).toFixed(2));
        highlights.push({
          headline: `+${formatKgDe(diff)} kg bei ${ex.name}`,
          detail: `Arbeitslast auf ${formatKgDe(curMaxWeight)} kg gesteigert.`,
        });
      } else if (curMaxWeight === lastMaxWeight && curTotalReps > lastTotalReps) {
        const repDiff = curTotalReps - lastTotalReps;
        highlights.push({
          headline: `+${repDiff} ${repDiff === 1 ? 'Rep' : 'Reps'} bei ${ex.name}`,
          detail:
            curMaxWeight > 0
              ? `Mehr Wiederholungen bei ${formatKgDe(curMaxWeight)} kg gegenüber der letzten Einheit.`
              : `Mehr Gesamtwiederholungen mit Eigengewicht als zuletzt.`,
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
        headline: `${vol.muscle}-Volumen im Zielkorridor`,
        detail: `${vol.sets.toFixed(1).replace('.', ',')} fraktionale Sätze in den letzten 7 Tagen (Ziel: 10–16).`,
      });
      break;
    }
  }

  // Guaranteed honest fallback
  if (highlights.length === 0) {
    highlights.push({
      headline: 'Einheit sauber durchgezogen',
      detail: `${workLogs.length} Arbeitssätze vollständig dokumentiert und gespeichert.`,
    });
  }

  return highlights.slice(0, 3);
}
