import type { Exercise, GymProfile, PlanDay, PlanDayExercise, SetLog, WorkoutSession } from '../types/domain';
import { dependsOnGym, gymOfLogs, latestReferenceLogs, ownHistoryDayId, trainingBreakDays } from './lastSession';
import { buildExerciseProgression } from './progression';

/**
 * What an exercise of the plan is done with the next time: from the history that counts for this day and this gym,
 * with breaks and deloads. The one place for it. The workout itself, „+10 kg“ on „Heute“ and „Nächstes Mal“ in
 * „Fortschritt“ all ask here, so none of them can promise what another one does not keep.
 */
export function plannedSets(params: {
  exercise: Exercise;
  planExercise: PlanDayExercise;
  planDayId: string;
  /** All days of the plan: the same exercise can have its own range on another day */
  planDays: readonly PlanDay[];
  setLogs: readonly SetLog[];
  sessionsById: Map<string, WorkoutSession>;
  /** The workout these sets are for */
  excludeSessionId?: string;
  gymProfile?: GymProfile;
  isDeload: boolean;
  now?: Date;
}): { lastLogs: SetLog[]; progression: ReturnType<typeof buildExerciseProgression> } {
  const { exercise, planExercise, planDayId, planDays, setLogs, sessionsById, excludeSessionId, gymProfile, isDeload, now } = params;
  const lastLogs = latestReferenceLogs({
    exerciseId: exercise.id,
    setLogs,
    sessionsById,
    excludeSessionId,
    planDayId: ownHistoryDayId(exercise.id, planDayId, planDays),
    gymProfileId: dependsOnGym(exercise) ? gymProfile?.id : undefined,
  });
  return {
    lastLogs,
    progression: buildExerciseProgression({
      exercise,
      planExercise,
      lastSessionWorkLogs: lastLogs,
      gymProfile,
      isDeload,
      breakDays: trainingBreakDays(lastLogs, sessionsById, now),
      ...gymOfLogs(lastLogs, sessionsById, exercise, gymProfile?.id),
    }),
  };
}
