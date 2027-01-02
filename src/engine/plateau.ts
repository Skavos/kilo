import type { Exercise, SetLog, WorkoutSession } from '../types/domain';
import { calendarDays } from './days';
import { comparableLogs, dependsOnGym, gymOfSession, isSameGym, wasLifted } from './lastSession';
import { formatE1rmDe, formatKgDe, isAssisted } from './progression';
import { recordSet, repsGain, weightGain, weightToBeat } from './records';
import { RE_ENTRY_GAP_DAYS, isSecondaryMuscleGroup } from './volume';

export interface ExerciseSessionPoint {
  sessionId: string;
  dateUtc: string;
  bestE1rm: number;
  /** Mean of the RIR values actually logged; undefined when none was entered (RIR is optional). */
  avgRir?: number;
  bestWeightKg: number;
  bestReps: number;
  /** Left in reserve in that best set, only if it was entered */
  bestRir?: number;
  isCalibrated: boolean;
  /** Over all working sets, to see progress the estimate hides (more weight, fewer repetitions) */
  topWeightKg: number;
  avgWeightKg: number;
  avgReps: number;
}

export type ExerciseTrendStatus = 'progressing' | 'standing_still' | 'falling' | 'insufficient_data';

export interface ExerciseTrendAnalysis {
  exerciseId: string;
  status: ExerciseTrendStatus;
  points: ExerciseSessionPoint[];
  latestE1rm: number;
  deltaE1rmPct: number;
  message?: string;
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

/** The harder set of the two: more weight (with assistance less help), then more repetitions. */
export function isHarderSet(
  exercise: Pick<Exercise, 'id'>,
  a: Pick<SetLog, 'weightKg' | 'reps'>,
  b: Pick<SetLog, 'weightKg' | 'reps'>
): boolean {
  if (a.weightKg === b.weightKg) return a.reps > b.reps;
  return isAssisted(exercise) ? a.weightKg < b.weightKg : a.weightKg > b.weightKg;
}

/** The hardest set that was really lifted, or none. A failed attempt is no achievement. */
export function hardestSet(exercise: Pick<Exercise, 'id'>, logs: readonly SetLog[]): SetLog | undefined {
  return logs.filter(wasLifted).reduce<SetLog | undefined>((best, l) => (!best || isHarderSet(exercise, l, best) ? l : best), undefined);
}

/**
 * Repetitions of two workouts that can be compared: all sets when the same weights were used,
 * otherwise only those with the weight itself. 40 × 12 says nothing about 60 kg.
 * After more sets than last time only as many count as there were: four sets of 7 are not four repetitions more
 * than three of 8, they are one set more.
 */
function comparableReps(
  cur: readonly SetLog[],
  prev: readonly SetLog[],
  kg: number
): { cur: number; prev: number; sameKg: boolean; moreSets: number; total: number } {
  const weights = (logs: readonly SetLog[]) => logs.map((l) => l.weightKg).sort((a, b) => a - b).join();
  const all = weights(cur) === weights(prev);
  const counted = (logs: readonly SetLog[]) => logs.filter((l) => all || l.weightKg === kg).sort((a, b) => a.setIndex - b.setIndex);
  const sum = (logs: readonly SetLog[]) => logs.reduce((n, l) => n + l.reps, 0);
  const [now, then] = [counted(cur), counted(prev)];
  return {
    cur: sum(now.length > then.length ? now.slice(0, then.length) : now),
    prev: sum(then),
    sameKg: !all || cur.every((l) => l.weightKg === kg),
    moreSets: now.length - then.length,
    total: sum(now),
  };
}

/** More weight than before, or the same weight with more repetitions. */
function hasProgressed(from: ExerciseSessionPoint, to: ExerciseSessionPoint): boolean {
  if (to.topWeightKg > from.topWeightKg + 1e-6) return true;
  if (to.topWeightKg < from.topWeightKg - 1e-6) return false;
  if (Math.abs(to.avgWeightKg - from.avgWeightKg) > 1e-6) return to.avgWeightKg > from.avgWeightKg;
  return to.avgReps > from.avgReps + 1e-6;
}

/**
 * How much more was left in reserve than before, on average over the sets that have an entry both times.
 * The last set always has less left than the first: comparing two different ones says nothing about effort.
 */
function reserveChange(from: readonly SetLog[], to: readonly SetLog[]): number | undefined {
  const before = new Map(from.map((l) => [l.setIndex, l.rir]));
  const diffs = to.flatMap((l) => {
    const was = before.get(l.setIndex);
    return l.rir === undefined || was === undefined ? [] : [l.rir - was];
  });
  return diffs.length > 0 ? diffs.reduce((a, b) => a + b, 0) / diffs.length : undefined;
}

/**
 * Only what came after the last long break: Kilo itself takes weight off then, and nobody comes back as strong
 * as before. Counted between any gym workouts, somebody with four days meets an exercise less often than that.
 */
function sinceBreak(points: ExerciseSessionPoint[], sessionsById: Map<string, WorkoutSession>): ExerciseSessionPoint[] {
  const dates = [...sessionsById.values()].flatMap((s) => (!s.isDeleted && s.type === 'gym' && s.completedAt ? [s.dateUtc] : [])).sort();
  const back = dates.filter((d, i) => i > 0 && calendarDays(new Date(dates[i - 1]), new Date(d)) >= RE_ENTRY_GAP_DAYS).at(-1);
  return back === undefined ? points : points.filter((p) => p.dateUtc >= back);
}

/**
 * Really the same every time, not only at both ends of the window: 8, 10, 12 and 8 repetitions are up and down.
 * One repetition of one set may differ. The same with more or less left in reserve is not the same effort.
 */
function isStandingStill(points: ExerciseSessionPoint[], setsOf: (p: ExerciseSessionPoint) => SetLog[]): boolean {
  const [first, ...others] = points;
  const spread = (of: (p: ExerciseSessionPoint) => number) => Math.max(...points.map(of)) - Math.min(...points.map(of));
  return (
    spread((p) => setsOf(p).length) === 0 &&
    spread((p) => p.topWeightKg) < 1e-6 &&
    spread((p) => p.avgWeightKg) < 1e-6 &&
    spread((p) => p.avgReps) <= 0.5 &&
    spread((p) => (p.bestE1rm === 0 ? p.bestReps : p.bestE1rm / first.bestE1rm)) < 0.01 &&
    others.every((p) => Math.abs(reserveChange(setsOf(first), setsOf(p)) ?? 0) <= 0.5) &&
    !hasProgressed(first, points[points.length - 1])
  );
}

const median = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

/** Less than this share of before. One and the same person differs by about 4 % from one maximum test to the next */
const FALLEN_TO = 0.97;
/** Older workouts say nothing about today */
const FALL_WINDOW_DAYS = 84;

/**
 * The last two workouts both clearly below the usual one of the three before. One bad day is not enough, and fewer
 * repetitions after more weight are how double progression works. It has to be less with and without the reserve
 * that was entered: a missing entry counts as two, and that guess must never make the difference.
 */
function isFalling(points: ExerciseSessionPoint[], setsOf: (p: ExerciseSessionPoint) => SetLog[]): boolean {
  if (points.length < 5) return false;
  const [before, now] = [points.slice(-5, -2), points.slice(-2)];
  if (calendarDays(new Date(before[0].dateUtc), new Date(now[1].dateUtc)) > FALL_WINDOW_DAYS) return false;
  if (Math.max(...now.map((p) => p.topWeightKg)) > Math.min(...before.map((p) => p.topWeightKg)) + 1e-6) return false;

  // Without a weight that counts, the repetitions decide, on the same scale
  const byReps = points.every((p) => p.bestE1rm === 0);
  return [true, false].every((asEntered) => {
    const best = (p: ExerciseSessionPoint) =>
      Math.max(...setsOf(p).map((l) => calculateRirAdjustedE1rm(byReps ? 1 : l.weightKg, l.reps, asEntered ? l.rir : undefined)));
    return Math.max(...now.map(best)) <= FALLEN_TO * median(before.map(best));
  });
}

/**
 * The exercises with less strength than before, out of those trained lately. `of` belongs to it: three of six say
 * more than three of thirty.
 */
export function findWeakerExercises(
  exercises: Iterable<Exercise>,
  setLogs: SetLog[],
  sessionsById: Map<string, WorkoutSession>,
  now: Date
): { names: string[]; of: number } {
  const names: string[] = [];
  let of = 0;
  for (const ex of exercises) {
    const { points, status } = analyzeExerciseTrend(ex.id, comparableLogs(ex, setLogs, sessionsById), sessionsById, now);
    const last = points[points.length - 1];
    if (!last || now.getTime() - new Date(last.dateUtc).getTime() > TREND_FRESH_DAYS * 86_400_000) continue;
    of += 1;
    if (status === 'falling') names.push(ex.name);
  }
  return { names, of };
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
      wasLifted(l) &&
      !sessionsById.get(l.sessionId)?.isDeload
  );
  // As soon as weight was used, only those sets are comparable. Pure bodyweight goes by repetitions.
  // With assistance 0 kg is the hardest there is, not a set without weight.
  const assisted = isAssisted({ id: exerciseId });
  const weighted = assisted ? [] : allWork.filter((l) => l.weightKg > 0);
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

    // The best of all sets, only a reserve above 3 is too rough a guess as long as there is another set.
    // No limit on the repetitions: whoever went from 10 to 12 would drop out and leave a weaker set behind
    const calibrated = logs.filter((l) => (l.rir ?? 2) <= 3);
    // Without weight the estimate is always 0: there the repetitions of every set count
    const noWeight = logs.every((l) => l.weightKg <= 0);
    const source = calibrated.length > 0 && !noWeight ? calibrated : logs;

    let bestE1rm = 0;
    let bestWeightKg = 0;
    let bestReps = 0;
    let bestRir: number | undefined;
    let rirSum = 0;
    let rirCount = 0;
    // How strong somebody is on such a machine depends on the own weight, which Kilo does not know
    const hardest = assisted ? hardestSet({ id: exerciseId }, logs)! : undefined;

    for (const l of assisted ? logs : source) {
      const est = l.e1rmEst > 0 ? l.e1rmEst : calculateRirAdjustedE1rm(l.weightKg, l.reps, l.rir);
      if (!assisted && (est > bestE1rm || (noWeight && l.reps > bestReps))) {
        bestE1rm = est;
        bestWeightKg = l.weightKg;
        bestReps = l.reps;
        bestRir = l.rir;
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
      bestWeightKg: hardest?.weightKg ?? bestWeightKg,
      bestReps: hardest?.reps ?? bestReps,
      bestRir: hardest ? hardest.rir : bestRir,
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
    };
  }

  const bodyweightOnly = points.every((p) => p.bestE1rm === 0);
  const strength = (p: ExerciseSessionPoint) => (bodyweightOnly ? p.bestReps : p.bestE1rm);

  const latest = points[points.length - 1];
  const prev = points[points.length - 2];
  // Repetitions with different help cannot be compared: then nothing is claimed
  if (assisted && points.slice(-5).some((p) => p.bestWeightKg !== latest.bestWeightKg)) {
    return { exerciseId, status: 'progressing', points, latestE1rm: 0, deltaE1rmPct: 0 };
  }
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

  const setsOf = (p: ExerciseSessionPoint) => {
    const sets = bySession.get(p.sessionId)!;
    // Extra reps with more help are not evidence of strength at the help shown on the curve.
    return assisted ? sets.filter((l) => l.weightKg === p.bestWeightKg) : sets;
  };
  const recent = sinceBreak(points, sessionsById);

  if (!deloadSince && !isStale && isFalling(recent, setsOf)) {
    // No words: that it was less is what the curve shows, and why it was less Kilo does not know
    return { exerciseId, status: 'falling', points, latestE1rm: latest.bestE1rm, deltaE1rmPct: deltaPct };
  }

  // The last three or four workouts, one like the other. What would help depends on
  // things Kilo does not know (sleep, food, effort, the rest of the plan), so it only says what it sees
  const window = recent.slice(-4);
  if (window.length >= 3 && !isStale && isStandingStill(window, setsOf)) {
    return {
      exerciseId,
      status: 'standing_still',
      points,
      latestE1rm: latest.bestE1rm,
      deltaE1rmPct: deltaPct,
      message: `Seit ${window.length} Trainings gleich.`,
    };
  }

  return {
    exerciseId,
    status: 'progressing',
    points,
    latestE1rm: latest.bestE1rm,
    deltaE1rmPct: deltaPct,
  };
}

/** The estimate wobbles by about a percent from day to day: less than that is no new best. */
export function isNewBest(current: number, best: number): boolean {
  return best > 0 && current - best >= Math.max(1, best * 0.01);
}

/** One exercise and what went better, as two lines: the name, then the fact. */
export interface SilverLiningHighlight {
  /** Of an exercise: which one */
  exerciseId?: string;
  headline: string;
  detail: string;
  /** The same in short: „+10 kg“, „+2 Wdh.“, for a record the weight itself */
  gain?: string;
  isRecord?: boolean;
}

/** More than this is a list to read and no longer something to be glad about */
const MOST_GAINS = 5;

interface HighlightParams {
  session: WorkoutSession;
  sessionLogs: SetLog[];
  historicalLogs: SetLog[];
  exercisesById: Map<string, Exercise>;
  /** For "vs. last session": ordered by training date, deleted sessions ignored. */
  sessionsById?: Map<string, WorkoutSession>;
}

/** Of every exercise the one thing that got better in this workout: a record, more weight, more repetitions, or else a better estimate */
function highlightsOfExercises({ session, sessionLogs, historicalLogs, exercisesById, sessionsById }: HighlightParams) {
  const records: SilverLiningHighlight[] = [];
  const heavier: SilverLiningHighlight[] = [];
  const longer: SilverLiningHighlight[] = [];
  const estimates: SilverLiningHighlight[] = [];

  const workLogs = sessionLogs.filter((l) => l.setType === 'work' && !l.isDeleted && wasLifted(l));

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
      if (l.isDeleted || l.sessionId === session.id || l.exerciseId !== exerciseId || l.setType !== 'work' || !wasLifted(l)) {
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

    // 1. Heavier than ever before
    if (sessionsById && !session.isDeload) {
      const toBeat = weightToBeat({
        exercise: ex, setLogs: historicalLogs, sessionsById, gymProfileId: gymOfSession(session), before: session.dateUtc,
      });
      const record = recordSet(ex, curLogs, toBeat);
      if (record) {
        const help = isAssisted(ex) ? ' Hilfe' : '';
        records.push({
          exerciseId,
          headline: ex.name,
          detail: `Rekord: ${formatKgDe(record.weightKg)} kg${help}, vorher ${formatKgDe(toBeat!)} kg`,
          gain: `${formatKgDe(record.weightKg)}\u00a0kg${help}`,
          isRecord: true,
        });
        continue;
      }
    }

    // 2. More weight or more repetitions than the last time
    const logDate = (l: SetLog) => sessionsById?.get(l.sessionId)?.dateUtc ?? l.updatedAt;
    const latestPrevSessionId = [...prevLogs].sort((a, b) => logDate(b).localeCompare(logDate(a)))[0].sessionId;
    const lastSessionLogs = prevLogs.filter((l) => l.sessionId === latestPrevSessionId);
    const cur = hardestSet(ex, curLogs)!;
    const last = hardestSet(ex, lastSessionLogs)!;
    if (cur.weightKg !== last.weightKg) {
      if (isHarderSet(ex, cur, last)) {
        const diff = Number(Math.abs(cur.weightKg - last.weightKg).toFixed(2));
        heavier.push({
          exerciseId,
          headline: ex.name,
          detail: `${formatKgDe(diff)} kg ${isAssisted(ex) ? 'weniger Hilfe' : 'mehr'} als letztes Mal, jetzt ${formatKgDe(cur.weightKg)} kg`,
          gain: weightGain(ex, diff),
        });
        continue;
      }
    } else {
      const reps = comparableReps(curLogs, lastSessionLogs, cur.weightKg);
      const diff = reps.cur - reps.prev;
      const kg = reps.sameKg && cur.weightKg > 0 ? `, mit ${formatKgDe(cur.weightKg)} kg${isAssisted(ex) ? ' Hilfe' : ''}` : '';
      if (diff > 0) {
        longer.push({
          exerciseId,
          headline: ex.name,
          detail: `${diff === 1 ? 'Eine Wiederholung' : `${diff} Wiederholungen`} mehr als letztes Mal${kg}`,
          gain: repsGain(diff),
        });
        continue;
      }
      if (reps.moreSets > 0 && reps.total > reps.prev) {
        const n = reps.moreSets;
        const sets = `${n}\u00a0${n === 1 ? 'Satz' : 'Sätze'}`;
        longer.push({
          exerciseId,
          headline: ex.name,
          detail: `${n === 1 ? 'Ein Satz' : `${n} Sätze`} mehr als letztes Mal${kg}`,
          // The same number of sets, only more of them with the weight: then the weight belongs to it
          gain: curLogs.length > lastSessionLogs.length ? `+${sets}` : `+${sets} mit ${formatKgDe(cur.weightKg)}\u00a0kg`,
        });
        continue;
      }
    }

    // 3. Neither, and still the best estimate so far (for weighted exercises)
    if (!isAssisted(ex) && (!ex.isBodyweight || curLogs.some((l) => l.weightKg > 0))) {
      const best = (logs: SetLog[]) => Math.max(...logs.map((l) => l.e1rmEst || calculateRirAdjustedE1rm(l.weightKg, l.reps, l.rir)));
      const [curBest, histBest] = [best(curLogs), best(prevLogs)];
      if (isNewBest(curBest, histBest)) {
        estimates.push({
          exerciseId,
          headline: ex.name,
          detail: `Neuer Bestwert: geschätztes Maximum ${formatE1rmDe(curBest)} kg, vorher ${formatE1rmDe(histBest)} kg`,
        });
      }
    }
  }

  return { records, heavier, longer, estimates };
}

/** What got better in this workout, for every exercise where something did. The same comparison as in the highlights */
export function gainsByExercise(params: HighlightParams): Map<string, SilverLiningHighlight> {
  const { records, heavier, longer } = highlightsOfExercises(params);
  return new Map([...records, ...heavier, ...longer].map((h) => [h.exerciseId!, h]));
}

/**
 * Peak-End Rule: what really stood out in this workout, records first, then more weight, then more
 * repetitions. Empty when nothing did: the summary already says that it is done and how many sets it had.
 */
export function generateSilverLinings(
  params: HighlightParams & { weeklyMuscleVolumes: { muscle: string; sets: number }[] }
): SilverLiningHighlight[] {
  const { sessionLogs, exercisesById, weeklyMuscleVolumes } = params;
  const { records, heavier, longer, estimates: others } = highlightsOfExercises(params);
  const workLogs = sessionLogs.filter((l) => l.setType === 'work' && !l.isDeleted && wasLifted(l));

  // 4. Check if any trained primary muscle is inside the 10-16 weekly corridor: the plain number, less is no failure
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
      others.push({
        headline: vol.muscle,
        detail: `${vol.sets.toFixed(1).replace('.', ',').replace(',0', '')} Sätze in den letzten 7 Tagen`,
      });
      break;
    }
  }

  const gains = [...records, ...heavier, ...longer].slice(0, MOST_GAINS);
  return [...gains, ...others.slice(0, Math.max(0, 3 - gains.length))];
}
