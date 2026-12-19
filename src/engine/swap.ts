import type {
  Exercise,
  GymProfile,
  PlanDayExercise,
  SetLog,
  WorkoutSession,
} from '../types/domain';

export interface SwapCandidate {
  exercise: Exercise;
  hasHistory: boolean;
  reasonTag?: string;
}

export interface PullForwardOption {
  planDayExerciseId: string;
  exercise: Exercise;
  preFatigueWarning?: string;
}

export interface PermanentSwapSuggestion {
  plannedExerciseId: string;
  replacementExerciseId: string;
  consecutiveCount: number;
}

/**
 * 1-Tap Swap candidates:
 * - Never includes excluded (blacklisted) or deleted exercises
 * - Exact same movementPattern AND exact same isCompound type
 * - Respects active gymProfile availability override
 * - Prioritizes low gripDemand & high SFR after hard external load (e.g. BJJ sparring)
 * - Prioritizes high SFR / joint-friendly alternatives when jointFlag is active
 */
export function findSwapCandidates(params: {
  currentExercise: Exercise;
  allExercises: Exercise[];
  gymProfile?: GymProfile;
  historicalExerciseIds: Set<string>;
  preferLowGrip?: boolean;
  preferJointFriendly?: boolean;
}): SwapCandidate[] {
  const {
    currentExercise,
    allExercises,
    gymProfile,
    historicalExerciseIds,
    preferLowGrip = false,
    preferJointFriendly = false,
  } = params;

  const candidates = allExercises.filter((ex) => {
    if (ex.isDeleted || ex.isExcluded) return false;
    if (ex.id === currentExercise.id) return false;
    if (ex.movementPattern !== currentExercise.movementPattern) return false;
    if (ex.isCompound !== currentExercise.isCompound) return false;
    const override = gymProfile?.exerciseOverrides?.[ex.id];
    if (override && override.available === false) return false;
    return true;
  });

  const score = (ex: Exercise): number => {
    let s = 0;
    if (ex.primaryMuscle === currentExercise.primaryMuscle) s += 30;
    if (historicalExerciseIds.has(ex.id)) s += 15;
    if (preferLowGrip) {
      if (ex.gripDemand === 'low') s += 40;
      else if (ex.gripDemand === 'medium') s += 10;
      if (ex.sfrTier === 'high') s += 20;
    }
    if (preferJointFriendly) {
      if (ex.sfrTier === 'high') s += 35;
      else if (ex.sfrTier === 'medium') s += 10;
    }
    if (ex.sfrTier === 'high') s += 8;
    return s;
  };

  return candidates
    .sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name, 'de'))
    .map((ex) => {
      let reasonTag: string | undefined;
      if (preferLowGrip && ex.gripDemand === 'low' && ex.sfrTier === 'high') {
        reasonTag = 'Griffschonend · High-SFR';
      } else if (preferJointFriendly && ex.sfrTier === 'high') {
        reasonTag = 'Gelenkschonend · High-SFR';
      } else if (historicalExerciseIds.has(ex.id)) {
        reasonTag = 'Historie vorhanden';
      } else if (ex.sfrTier === 'high') {
        reasonTag = 'High-SFR';
      }
      return {
        exercise: ex,
        hasHistory: historicalExerciseIds.has(ex.id),
        reasonTag,
      };
    });
}

/**
 * Checks if skipping a compound exercise and pulling forward a later exercise
 * would pre-fatigue a primary or secondary muscle of the skipped exercise.
 */
export function evaluatePullForwardOptions(params: {
  skippedExercise: Exercise;
  laterExercises: { planDayExerciseId: string; exercise: Exercise }[];
}): PullForwardOption[] {
  const { skippedExercise, laterExercises } = params;
  const skippedMuscles = new Set([
    skippedExercise.primaryMuscle,
    ...skippedExercise.secondaryMuscles,
  ]);

  return laterExercises.map(({ planDayExerciseId, exercise }) => {
    let preFatigueWarning: string | undefined;

    if (skippedExercise.isCompound) {
      if (skippedMuscles.has(exercise.primaryMuscle)) {
        preFatigueWarning = `Ermüdet ${exercise.primaryMuscle} vor – ${skippedExercise.name} danach ggf. schwerer.`;
      } else {
        const overlappingSecondary = exercise.secondaryMuscles.find((m) =>
          skippedMuscles.has(m)
        );
        if (overlappingSecondary) {
          preFatigueWarning = `Belastet ${overlappingSecondary} mit vor (${skippedExercise.name}).`;
        }
      }
    }

    return {
      planDayExerciseId,
      exercise,
      preFatigueWarning,
    };
  });
}

/**
 * Detects if the user swapped the same plannedExerciseId to the exact same
 * replacement exerciseId in 3 consecutive sessions.
 */
export function detectRepeatedSwaps(params: {
  currentSessionLogs: SetLog[];
  allSetLogs: SetLog[];
  sessionsById: Map<string, WorkoutSession>;
}): PermanentSwapSuggestion[] {
  const { currentSessionLogs, allSetLogs, sessionsById } = params;

  // Find distinct swapped pairs in the current session
  const currentSwaps = new Map<string, string>();
  for (const log of currentSessionLogs) {
    if (log.isDeleted || log.setType !== 'work') continue;
    if (log.plannedExerciseId && log.exerciseId !== log.plannedExerciseId) {
      currentSwaps.set(log.plannedExerciseId, log.exerciseId);
    }
  }

  if (currentSwaps.size === 0) return [];

  const suggestions: PermanentSwapSuggestion[] = [];

  for (const [plannedExerciseId, replacementExerciseId] of currentSwaps.entries()) {
    // Group all logs for this plannedExerciseId by session chronologically (newest first)
    const sessionToEx = new Map<string, { dateUtc: string; exerciseId: string }>();
    for (const log of allSetLogs) {
      if (log.isDeleted || log.setType !== 'work') continue;
      if (log.plannedExerciseId !== plannedExerciseId) continue;
      const sess = sessionsById.get(log.sessionId);
      if (!sess || sess.isDeleted) continue;
      if (!sessionToEx.has(log.sessionId)) {
        sessionToEx.set(log.sessionId, {
          dateUtc: sess.dateUtc,
          exerciseId: log.exerciseId,
        });
      }
    }

    const timeline = Array.from(sessionToEx.values()).sort((a, b) =>
      b.dateUtc.localeCompare(a.dateUtc)
    );

    let streak = 0;
    for (const entry of timeline) {
      if (entry.exerciseId === replacementExerciseId) {
        streak++;
      } else {
        break;
      }
    }

    if (streak >= 3) {
      suggestions.push({
        plannedExerciseId,
        replacementExerciseId,
        consecutiveCount: streak,
      });
    }
  }

  return suggestions;
}

/**
 * Sports-science exercise order optimizer:
 * 1. Technical / CNS-heavy compounds (squat/hinge, low/medium SFR, heavy compounds)
 * 2. Secondary compounds (high-SFR machine/cable compounds)
 * 3. Non-core isolations
 * 4. Core exercises
 * Warmup-only exercises (targetSets === 0) are placed right before the first exercise
 * with the same movementPattern (or at the top).
 */
export function optimizeExerciseOrder(
  planExercises: PlanDayExercise[],
  exercisesById: Map<string, Exercise>
): PlanDayExercise[] {
  const warmupOnly = planExercises.filter((pe) => pe.targetSets === 0);
  const working = planExercises.filter((pe) => pe.targetSets > 0);

  const priority = (pe: PlanDayExercise): number => {
    const ex = exercisesById.get(pe.exerciseId);
    if (!ex) return 50;
    if (ex.movementPattern === 'core') return 90;
    if (!ex.isCompound) return 60;

    // Compound exercises
    const isHeavyLower = ex.movementPattern === 'squat' || ex.movementPattern === 'hinge';
    const cnsScore = ex.sfrTier === 'low' ? 0 : ex.sfrTier === 'medium' ? 10 : 22;
    const gripBonus = ex.gripDemand === 'high' ? -3 : 0;
    return (isHeavyLower ? 5 : 15) + cnsScore + gripBonus;
  };

  const sortedWorking = [...working].sort((a, b) => {
    const diff = priority(a) - priority(b);
    if (diff !== 0) return diff;
    return a.orderIndex - b.orderIndex;
  });

  // Re-insert warmup-only entries right before their matching movementPattern exercise
  const result = [...sortedWorking];
  for (const wu of warmupOnly) {
    const wuEx = exercisesById.get(wu.exerciseId);
    const matchIdx = wuEx
      ? result.findIndex(
          (item) => exercisesById.get(item.exerciseId)?.movementPattern === wuEx.movementPattern
        )
      : -1;
    if (matchIdx >= 0) {
      result.splice(matchIdx, 0, wu);
    } else {
      result.unshift(wu);
    }
  }

  return result.map((item, idx) => ({ ...item, orderIndex: idx }));
}
