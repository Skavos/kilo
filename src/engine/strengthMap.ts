import type { ExerciseSessionPoint } from './plateau';
import type { SetLog } from '../types/domain';

/**
 * "Kraftlinien": contour lines of equal strength in the plane repetitions × weight.
 * They use the same estimate as the rest of the app (Epley with repetitions in reserve):
 *   max = weight × (1 + (reps + reserve) / 30)
 * Every point on one line stands for the same estimated maximum. More repetitions (right)
 * or more weight (up) both lead to a higher line. That is exactly how double progression works.
 */
export const MAP_RESERVE = 2;

/** Weight that matches an estimated maximum at `reps` repetitions with `reserve` left. */
export function weightForReps(max: number, reps: number, reserve = MAP_RESERVE): number {
  const effective = reps + reserve;
  if (effective <= 1) return max;
  return max / (1 + effective / 30);
}

/**
 * Repetitions of a best set, normalised to the reserve of the map: a set stopped earlier
 * counts as if it had been continued to `MAP_RESERVE`. The point then lies exactly on its line.
 */
export function normalisedReps(point: { bestE1rm: number; bestWeightKg: number }): number {
  if (point.bestWeightKg <= 0) return 0;
  return 30 * (point.bestE1rm / point.bestWeightKg - 1) - MAP_RESERVE;
}

export interface MapPoint {
  sessionId: string;
  dateUtc: string;
  /** The set as it was done. `reps` below is only where the point lies */
  lifted: Pick<SetLog, 'weightKg' | 'reps' | 'rir'>;
  /** Worked out for MAP_RESERVE in reserve, never to be shown as repetitions somebody did */
  reps: number;
  weightKg: number;
  max: number;
}

export interface StrengthMap {
  points: MapPoint[];
  repsDomain: [number, number];
  weightDomain: [number, number];
  /** Estimated maxima at which a line is drawn (evenly spaced, round numbers) */
  levels: number[];
  weightTicks: number[];
  repTicks: number[];
  first: MapPoint;
  latest: MapPoint;
}

const STEPS = [0.5, 1, 2, 2.5, 5, 10, 20, 25, 50];

function niceStep(span: number, maxCount: number): number {
  return STEPS.find((s) => span / s <= maxCount) ?? 100;
}

function ticks(lo: number, hi: number, step: number): number[] {
  const out: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(Number(v.toFixed(2)));
  return out;
}

export function buildStrengthMap(
  sessionPoints: ExerciseSessionPoint[],
  options: { target?: { reps: number; weightKg: number }; limit?: number } = {}
): StrengthMap | null {
  const { target, limit = 12 } = options;
  const points: MapPoint[] = sessionPoints
    .filter((p) => p.bestWeightKg > 0 && p.bestE1rm > 0)
    .slice(-limit)
    .map((p) => ({
      sessionId: p.sessionId,
      dateUtc: p.dateUtc,
      lifted: { weightKg: p.bestWeightKg, reps: p.bestReps, rir: p.bestRir },
      reps: Math.max(1, normalisedReps(p)),
      weightKg: p.bestWeightKg,
      max: p.bestE1rm,
    }));
  if (points.length === 0) return null;

  const reps = [...points.map((p) => p.reps), ...(target ? [target.reps] : [])];
  const weights = [...points.map((p) => p.weightKg), ...(target ? [target.weightKg] : [])];

  let r0 = Math.max(1, Math.floor(Math.min(...reps) - 1.5));
  let r1 = Math.ceil(Math.max(...reps) + 1.5);
  while (r1 - r0 < 7) {
    if (r0 > 1) r0 -= 1;
    r1 += 1;
  }

  const wLo = Math.min(...weights);
  const wHi = Math.max(...weights);
  const pad = Math.max((wHi - wLo) * 0.22, wHi * 0.045);
  const w0 = Math.max(0, wLo - pad);
  const w1 = wHi + pad;

  const maxLo = w0 * (1 + (r0 + MAP_RESERVE) / 30);
  const maxHi = w1 * (1 + (r1 + MAP_RESERVE) / 30);

  return {
    points,
    repsDomain: [r0, r1],
    weightDomain: [w0, w1],
    levels: ticks(maxLo, maxHi, niceStep(maxHi - maxLo, 9)),
    weightTicks: ticks(w0, w1, niceStep(w1 - w0, 5)),
    repTicks: ticks(r0, r1, r1 - r0 > 9 ? 2 : 1),
    first: points[0],
    latest: points[points.length - 1],
  };
}
