import type { Equipment, Exercise } from '../types/domain';

/**
 * What an exercise is done with. Own exercises say it themselves. For all others, and for own ones
 * from before that question, the name tells it (also the English names FitNotes exports). In doubt
 * a machine: its history then stays with its gym instead of being mixed up with another one.
 */
export function equipmentOf(exercise: Pick<Exercise, 'name' | 'isBodyweight' | 'equipment'>): Equipment {
  const { name, equipment } = exercise;
  if (exercise.isBodyweight) return 'bodyweight';
  if (equipment) return equipment;
  if (/kabel|maschine|multipresse|cable|machine|smith/i.test(name)) return 'machine';
  if (/langhantel|sz-?stange|barbell|\blh\b/i.test(name)) return 'barbell';
  if (/kurzhantel|kettlebell|dumbbell|\bkh\b|bulgarisch/i.test(name)) return 'dumbbell';
  return 'machine';
}
