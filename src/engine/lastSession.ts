import type { Exercise, PlanDay, SetLog, WorkoutSession } from '../types/domain';

/**
 * After a break this long, the light sessions are the new starting point. Before that, a
 * deload is only a detour: the next normal workout goes on where the last normal one ended.
 */
export const DELOAD_DETOUR_DAYS = 28;

const DAY_MS = 86_400_000;

/**
 * 100 kg on one chest press can be 60 kg on another. Machines and cables therefore keep a history
 * per gym. A barbell, a dumbbell or your own body weighs the same everywhere.
 */
export function dependsOnGym(exercise: Pick<Exercise, 'name' | 'isBodyweight'>): boolean {
  return !exercise.isBodyweight && !/langhantel|kurzhantel|sz-stange|bulgarisch/i.test(exercise.name);
}

/** Numbers from this session can be compared with this gym. Without a gym (old, imported): with all. */
export function isSameGym(session: WorkoutSession | undefined, gymProfileId: string | undefined): boolean {
  return !session?.gymProfileId || !gymProfileId || session.gymProfileId === gymProfileId;
}

/**
 * Where these sets were done, seen from this gym. `elsewhere`: in another one, so a weight may not
 * exist here. `otherGym`: on another machine, so the numbers cannot be compared at all.
 */
export function gymOfLogs(
  lastLogs: readonly SetLog[],
  sessionsById: Map<string, WorkoutSession>,
  exercise: Pick<Exercise, 'name' | 'isBodyweight'>,
  gymProfileId: string | undefined
): { elsewhere: boolean; otherGym: boolean } {
  const elsewhere = lastLogs.length > 0 && !isSameGym(sessionsById.get(lastLogs[0].sessionId), gymProfileId);
  return { elsewhere, otherGym: elsewhere && dependsOnGym(exercise) };
}

/** The gyms an exercise was really trained in, the latest first. Only for exercises that depend on it. */
export function gymsOfExercise(
  exercise: Pick<Exercise, 'id' | 'name' | 'isBodyweight'>,
  setLogs: readonly SetLog[],
  sessionsById: Map<string, WorkoutSession>
): string[] {
  if (!dependsOnGym(exercise)) return [];
  const latest = new Map<string, string>();
  for (const l of setLogs) {
    if (l.isDeleted || l.setType !== 'work' || l.exerciseId !== exercise.id) continue;
    const s = sessionsById.get(l.sessionId);
    if (!s?.gymProfileId || s.isDeleted || s.type !== 'gym') continue;
    if (s.dateUtc > (latest.get(s.gymProfileId) ?? '')) latest.set(s.gymProfileId, s.dateUtc);
  }
  return [...latest].sort((a, b) => b[1].localeCompare(a[1])).map(([id]) => id);
}

/**
 * Sets whose numbers can be compared over time: those of one gym, normally the one the exercise was
 * last done in. Otherwise every change of the gym would look like a jump or a loss of strength.
 */
export function comparableLogs(
  exercise: Pick<Exercise, 'id' | 'name' | 'isBodyweight'>,
  setLogs: SetLog[],
  sessionsById: Map<string, WorkoutSession>,
  gymProfileId = gymsOfExercise(exercise, setLogs, sessionsById)[0]
): SetLog[] {
  if (!gymProfileId || !dependsOnGym(exercise)) return setLogs;
  return setLogs.filter((l) => isSameGym(sessionsById.get(l.sessionId), gymProfileId));
}

/**
 * The longest time without any gym workout since these sets, in whole days. Not simply the age of
 * the sets: someone who trains twice a week meets an exercise of a four day plan every two weeks
 * and has had no break. It still counts in the second and third workout after coming back.
 */
export function trainingBreakDays(
  lastLogs: readonly SetLog[],
  sessionsById: Map<string, WorkoutSession>,
  now: Date = new Date()
): number {
  const since = lastLogs[0] && sessionsById.get(lastLogs[0].sessionId)?.dateUtc;
  if (!since) return 0;
  const times = [now.getTime()];
  for (const s of sessionsById.values()) {
    if (!s.isDeleted && s.type === 'gym' && s.completedAt && s.dateUtc >= since) times.push(new Date(s.dateUtc).getTime());
  }
  times.sort((a, b) => a - b);
  let longest = 0;
  for (let i = 1; i < times.length; i++) longest = Math.max(longest, times[i] - times[i - 1]);
  return Math.floor(longest / DAY_MS);
}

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

/** A tried set without a single repetition is a failed attempt. It is known, but nothing was lifted. */
export const wasLifted = (l: Pick<SetLog, 'reps'>): boolean => l.reps > 0;

/**
 * The working sets the next workout builds on: those of the latest completed gym session in which
 * this exercise was lifted. Deloads are skipped (see DELOAD_DETOUR_DAYS). Behind them stand the
 * failed attempts since then that still count: nobody lifted that weight afterwards.
 */
export function latestReferenceLogs(params: {
  exerciseId: string;
  setLogs: readonly SetLog[];
  sessionsById: Map<string, WorkoutSession>;
  excludeSessionId?: string;
  /** From `ownHistoryDayId`: prefer sessions of this plan day */
  planDayId?: string;
  /** Only for exercises that depend on it (`dependsOnGym`): sets of this gym come first */
  gymProfileId?: string;
}): SetLog[] {
  const { exerciseId, setLogs, sessionsById, excludeSessionId, planDayId, gymProfileId } = params;
  if (gymProfileId) {
    const here = setLogs.filter((l) => isSameGym(sessionsById.get(l.sessionId), gymProfileId));
    const own = latestReferenceLogs({ ...params, setLogs: here, gymProfileId: undefined });
    if (own.some(wasLifted)) return own;
  }
  let normal: WorkoutSession | undefined;
  let sameDay: WorkoutSession | undefined;
  let deload: WorkoutSession | undefined;
  const matching: SetLog[] = [];
  const failed: SetLog[] = [];

  for (const l of setLogs) {
    if (l.isDeleted || l.setType !== 'work' || l.exerciseId !== exerciseId) continue;
    if (l.sessionId === excludeSessionId) continue;
    const s = sessionsById.get(l.sessionId);
    if (!s || s.isDeleted || s.type !== 'gym' || !s.completedAt) continue;
    if (!wasLifted(l)) {
      if (!s.isDeload) failed.push(l);
      continue;
    }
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

  const refId = ref?.id;
  const inOrder = (a: SetLog, b: SetLog) =>
    sessionsById.get(a.sessionId)!.dateUtc.localeCompare(sessionsById.get(b.sessionId)!.dateUtc) || a.setIndex - b.setIndex;
  const stillFailed = failed.filter(
    (f) =>
      (!ref || sessionsById.get(f.sessionId)!.dateUtc >= ref.dateUtc) &&
      !matching.some((l) => l.weightKg >= f.weightKg && inOrder(l, f) > 0 && !sessionsById.get(l.sessionId)!.isDeload)
  );
  return [...matching.filter((l) => l.sessionId === refId).sort(inOrder), ...stillFailed.sort(inOrder)];
}
