import type { Exercise, SetLog, WorkoutSession } from '../types/domain';
import { dependsOnGym, isSameGym, wasLifted } from './lastSession';
import { formatKgDe, isAssisted } from './progression';

/**
 * Two things are worth a word after a set: more than last time, and heavier than ever before.
 * Only what was really lifted counts. A record is about the weight alone: repetitions rise almost every
 * time, and an estimated maximum is an estimate.
 */

const EPS = 1e-6;

/** So many workouts of an exercise come first. In the beginning every weight is new, that is no record */
export const WORKOUTS_BEFORE_RECORD = 3;

type Numbers = Pick<SetLog, 'weightKg' | 'reps'>;

/** Heavier, or with a machine that helps: with less help */
function isHeavier(exercise: Pick<Exercise, 'id'>, kg: number, than: number): boolean {
  return isAssisted(exercise) ? kg < than - EPS : kg > than + EPS;
}

/** The working sets of an exercise by workout, the oldest first. Deloads are lighter on purpose and stay out */
function workoutsOf(
  exercise: Exercise,
  setLogs: readonly SetLog[],
  sessionsById: Map<string, WorkoutSession>,
  gymProfileId?: string
): { session: WorkoutSession; sets: SetLog[] }[] {
  const byId = new Map<string, { session: WorkoutSession; sets: SetLog[] }>();
  for (const l of setLogs) {
    if (l.isDeleted || l.setType !== 'work' || l.exerciseId !== exercise.id || !wasLifted(l)) continue;
    const session = sessionsById.get(l.sessionId);
    if (!session || session.isDeleted || session.type !== 'gym' || session.isDeload || !session.completedAt) continue;
    if (dependsOnGym(exercise) && !isSameGym(session, gymProfileId)) continue;
    const known = byId.get(session.id);
    if (known) known.sets.push(l);
    else byId.set(session.id, { session, sets: [l] });
  }
  return [...byId.values()].sort((a, b) => a.session.dateUtc.localeCompare(b.session.dateUtc));
}

/** The first set with the heaviest weight, if that is heavier than what there was */
export function recordSet<T extends Numbers>(exercise: Pick<Exercise, 'id'>, sets: readonly T[], toBeat: number | undefined): T | undefined {
  if (toBeat === undefined) return undefined;
  return sets.filter(wasLifted).reduce<T | undefined>(
    (best, s) => (isHeavier(exercise, s.weightKg, best?.weightKg ?? toBeat) ? s : best),
    undefined
  );
}

/** The weight a set has to beat to be a record. Undefined as long as there is too little to compare with */
export function weightToBeat(p: {
  exercise: Exercise;
  setLogs: readonly SetLog[];
  sessionsById: Map<string, WorkoutSession>;
  gymProfileId?: string;
  /** Only workouts before this moment: a day entered afterwards is compared with what was before it */
  before?: string;
}): number | undefined {
  const earlier = workoutsOf(p.exercise, p.setLogs, p.sessionsById, p.gymProfileId).filter(
    ({ session }) => p.before === undefined || session.dateUtc < p.before
  );
  if (earlier.length < WORKOUTS_BEFORE_RECORD) return undefined;
  const kg = earlier.flatMap(({ sets }) => sets.map((s) => s.weightKg));
  return isAssisted(p.exercise) ? Math.min(...kg) : Math.max(...kg);
}

/** The record that stands: when it was set and with which set */
export function standingRecord(p: {
  exercise: Exercise;
  setLogs: readonly SetLog[];
  sessionsById: Map<string, WorkoutSession>;
  gymProfileId?: string;
}): { set: SetLog; dateUtc: string } | undefined {
  let toBeat: number | undefined;
  let found: { set: SetLog; dateUtc: string } | undefined;
  workoutsOf(p.exercise, p.setLogs, p.sessionsById, p.gymProfileId).forEach(({ session, sets }, i) => {
    const inOrder = [...sets].sort((a, b) => a.setIndex - b.setIndex);
    const best = i >= WORKOUTS_BEFORE_RECORD ? recordSet(p.exercise, inOrder, toBeat) : undefined;
    if (best) found = { set: best, dateUtc: session.dateUtc };
    for (const { weightKg } of sets) if (toBeat === undefined || isHeavier(p.exercise, weightKg, toBeat)) toBeat = weightKg;
  });
  return found;
}

/** „+10 kg“ or „+1 Wdh.“ against the same set last time. Less weight or the same says nothing */
export function gainOf(exercise: Pick<Exercise, 'id'>, now: Numbers, before: Partial<Numbers>): string | undefined {
  if (!wasLifted(now) || before.weightKg === undefined || before.reps === undefined) return undefined;
  if (isHeavier(exercise, now.weightKg, before.weightKg)) return weightGain(exercise, Math.abs(now.weightKg - before.weightKg));
  if (Math.abs(now.weightKg - before.weightKg) > EPS || now.reps <= before.reps) return undefined;
  return repsGain(now.reps - before.reps);
}

export const weightGain = (exercise: Pick<Exercise, 'id'>, kg: number): string =>
  isAssisted(exercise) ? `${formatKgDe(kg)}\u00a0kg weniger Hilfe` : `+${formatKgDe(kg)}\u00a0kg`;

export const repsGain = (reps: number): string => `+${reps}\u00a0Wdh.`;
