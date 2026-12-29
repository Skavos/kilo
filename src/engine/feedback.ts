import type { ActiveWorkoutExerciseDraft, Exercise, GymProfile, SetLog } from '../types/domain';
import { buildExerciseProgression, formatKgDe, isAssisted } from './progression';
import { enteredValues } from './entry';
import { wasLifted } from './lastSession';

/**
 * Two short lines that show what Kilo does with the numbers: what was taken over from last time,
 * and what follows from today. Both are worked out with the same rules as the suggestion itself,
 * so they can never promise something else.
 */

const EPS = 1e-6;

function setList(sets: number[]): string {
  return `Satz ${sets.length > 1 ? `${sets.slice(0, -1).join(', ')} und ${sets.at(-1)}` : sets[0]}`;
}

/** „Wie letztes Mal, eine Wiederholung mehr.“ Undefined if the weight differs: then the reason stands there. */
export function takenOverLine(draft: ActiveWorkoutExerciseDraft): string | undefined {
  const work = draft.sets.filter((s) => s.setType === 'work' && !s.isExtra);
  if (work.length === 0 || work.some((s) => !s.previousReps || s.previousWeightKg === undefined)) {
    return undefined;
  }
  if (work.some((s) => Math.abs(s.targetWeightKg - s.previousWeightKg!) > EPS)) return undefined;
  const more = work.filter((s) => s.targetReps > s.previousReps!);
  if (work.some((s) => s.targetReps < s.previousReps!)) return undefined;
  if (more.length === 0) return 'Genau wie letztes Mal.';
  const by = new Set(more.map((s) => s.targetReps - s.previousReps!));
  const what = by.size > 1 ? 'mehr Wiederholungen' : [...by][0] === 1 ? 'eine Wiederholung mehr' : `${[...by][0]} Wiederholungen mehr`;
  return more.length === work.length
    ? `Wie letztes Mal, ${what}.`
    : `Wie letztes Mal, ${what} in ${setList(more.map((s) => s.setIndex))}.`;
}

export interface NextTime {
  text: string;
  /** More weight than today: the one thing worth standing out */
  heavier: boolean;
}

/**
 * What the finished sets lead to the next time, e.g. „Nächstes Mal 60 kg“. Nothing after a deload
 * (the way goes on where it was before) and for exercises that are not in the plan.
 */
export function nextTime(
  draft: ActiveWorkoutExerciseDraft,
  exercise: Exercise,
  isDeload: boolean,
  gymProfile?: GymProfile
): NextTime | undefined {
  if (isDeload || draft.isAdHoc || draft.exerciseId !== draft.plannedExerciseId) return undefined;
  const now = new Date().toISOString();
  const logs = draft.sets
    .filter((s) => s.setType === 'work' && s.completed)
    .map((s): SetLog => {
      const { weightKg, reps } = enteredValues(s);
      return {
        id: s.id, sessionId: '', exerciseId: draft.exerciseId, plannedExerciseId: draft.plannedExerciseId,
        setIndex: s.setIndex, setType: 'work', weightKg, reps, rir: s.rir, e1rmEst: 0, updatedAt: now, isDeleted: false,
      };
    });
  // Not lifted once: the next time goes by an earlier workout, which is not known here
  if (!logs.some(wasLifted)) return undefined;

  const { sets } = buildExerciseProgression({
    exercise,
    planExercise: {
      id: draft.planDayExerciseId, exerciseId: draft.exerciseId, warmupSets: [], targetSets: draft.targetSets,
      repMin: draft.repMin, repMax: draft.repMax, targetRir: draft.targetRir,
      progressionMode: draft.progressionMode, orderIndex: 0,
    },
    lastSessionWorkLogs: logs,
    gymProfile,
    isDeload: false,
  });
  const known = sets.filter((s) => s.previousWeightKg !== undefined && s.previousReps !== undefined);
  if (known.length === 0) return undefined;

  const changed = (dir: 1 | -1) => known.filter((s) => (s.weightKg - s.previousWeightKg!) * dir > EPS);
  const weights = (list: typeof known) => {
    const kg = new Set(list.map((s) => s.weightKg));
    return kg.size === 1 ? `${formatKgDe([...kg][0])} kg` : undefined;
  };
  const say = (list: typeof known, otherwise: string) => {
    const kg = weights(list);
    if (list.length === sets.length) return `Nächstes Mal ${kg ?? otherwise}`;
    const which = setList(list.map((s) => s.setIndex));
    return kg ? `Nächstes Mal ${which} mit ${kg}` : `Nächstes Mal ${which} ${otherwise}`;
  };

  const up = changed(1);
  if (up.length > 0 && !isAssisted(exercise)) return { text: say(up, 'mehr Gewicht'), heavier: true };
  const down = changed(-1);
  if (down.length > 0) return { text: say(down, 'etwas leichter'), heavier: false };
  return known.some((s) => s.reps > s.previousReps!)
    ? { text: 'Nächstes Mal mehr Wiederholungen', heavier: false }
    : { text: 'Nächstes Mal genauso', heavier: false };
}
