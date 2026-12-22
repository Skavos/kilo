import type { PlanDay, SetLog, WorkoutSession } from '../types/domain';

/**
 * After a break this long, the light sessions are the new starting point. Before that, a
 * deload is only a detour: the next normal workout goes on where the last normal one ended.
 */
export const DELOAD_DETOUR_DAYS = 28;

const DAY_MS = 86_400_000;

/**
 * The plan day whose own history counts for an exercise – only when the same exercise is planned
 * with different repetition ranges on several days (heavy on Monday, light on Friday). Otherwise
 * both days share one history.
 */
export function ownHistoryDayId(
  exerciseId: string,
  planDayId: string | undefined,
  planDays: readonly PlanDay[]
): string | undefined {
  const own = planDays.find((d) => d.id === planDayId);
  if (!own) return undefined;
  const ranges = new Set(
    planDays
      .filter((d) => d.planId === own.planId && !d.isDeleted)
      .flatMap((d) => d.exercises)
      .filter((pe) => pe.exerciseId === exerciseId && pe.targetSets > 0)
      .map((pe) => `${pe.repMin}-${pe.repMax}`)
  );
  return ranges.size > 1 ? own.id : undefined;
}

/**
 * The working sets the next workout builds on: those of the latest completed gym session with
 * this exercise. Deloads are skipped (see DELOAD_DETOUR_DAYS), sets without a repetition as well.
 */
export function latestReferenceLogs(params: {
  exerciseId: string;
  setLogs: readonly SetLog[];
  sessionsById: Map<string, WorkoutSession>;
  excludeSessionId?: string;
  /** From `ownHistoryDayId`: prefer sessions of this plan day */
  planDayId?: string;
}): SetLog[] {
  const { exerciseId, setLogs, sessionsById, excludeSessionId, planDayId } = params;
  let normal: WorkoutSession | undefined;
  let sameDay: WorkoutSession | undefined;
  let deload: WorkoutSession | undefined;
  const matching: SetLog[] = [];

  for (const l of setLogs) {
    if (l.isDeleted || l.setType !== 'work' || l.exerciseId !== exerciseId || l.reps <= 0) continue;
    if (l.sessionId === excludeSessionId) continue;
    const s = sessionsById.get(l.sessionId);
    if (!s || s.isDeleted || s.type !== 'gym' || !s.completedAt) continue;
    matching.push(l);
    if (s.isDeload) {
      if (!deload || s.dateUtc > deload.dateUtc) deload = s;
    } else {
      if (!normal || s.dateUtc > normal.dateUtc) normal = s;
      if (planDayId && s.planDayId === planDayId && (!sameDay || s.dateUtc > sameDay.dateUtc)) sameDay = s;
    }
  }

  const daysBefore = (a: WorkoutSession, b: WorkoutSession) =>
    (new Date(b.dateUtc).getTime() - new Date(a.dateUtc).getTime()) / DAY_MS;

  let ref = normal ?? deload;
  if (normal && sameDay && daysBefore(sameDay, normal) < DELOAD_DETOUR_DAYS) ref = sameDay;
  if (normal && deload && daysBefore(normal, deload) >= DELOAD_DETOUR_DAYS) ref = deload;
  if (!ref) return [];

  const refId = ref.id;
  return matching.filter((l) => l.sessionId === refId).sort((a, b) => a.setIndex - b.setIndex);
}
