import type { ActiveWorkoutSetDraft } from '../types/domain';
import { formatKgDe } from './progression';

/**
 * What somebody typed into a set. One place decides what it counts as, for the row, the big button,
 * the stored set and the next suggestion.
 */

export type EntryField = 'weightKg' | 'reps';

/** What a field accepts while typing: a minus or letters could be shown but never be saved. */
export function cleanInput(field: EntryField, raw: string): string {
  return field === 'reps' ? (/\d+/.exec(raw)?.[0] ?? '') : raw.replace(/[^\d.,]/g, '');
}

/** A number, nothing at all, or something that could mean two things („62,5,5“). 0 is a number. */
export function readEntry(field: EntryField, raw: string): number | 'empty' | 'unclear' {
  const text = raw.trim();
  if (text === '') return 'empty';
  if (field === 'reps') return /^\d+$/.test(text) ? parseInt(text, 10) : 'unclear';
  if (!/^(\d+[.,]?\d*|[.,]\d+)$/.test(text)) return 'unclear';
  return Math.round(parseFloat(text.replace(',', '.')) * 100) / 100;
}

const UNCLEAR = 'Hier fehlt eine klare Zahl, zum Beispiel 62,5.';

export interface DeviceWeights {
  minIncrementKg?: number;
  weightStepsKg?: number[];
  maxWeightKg?: number;
}

/**
 * The weights of a machine as somebody typed them. Nothing is guessed: „10,20,30“ could be a list
 * or a slip, and read as 10,2 kg it would decide every weight from then on. A limit that leaves no
 * weight at all is asked about as well.
 */
export function readDeviceWeights(
  raw: Partial<Record<keyof DeviceWeights, string>>,
  /** The lightest there is without any steps: an empty bar */
  lightestKg = 0
): {
  values: DeviceWeights;
  unclear: Partial<Record<keyof DeviceWeights, string>>;
} {
  const values: DeviceWeights = {};
  const unclear: Partial<Record<keyof DeviceWeights, string>> = {};
  for (const field of ['minIncrementKg', 'maxWeightKg'] as const) {
    const kg = readEntry('weightKg', raw[field] ?? '');
    if (kg === 'unclear') unclear[field] = UNCLEAR;
    else if (kg !== 'empty' && kg > 0) values[field] = kg;
  }
  const steps = (raw.weightStepsKg ?? '')
    .split(/[;/\s]+|,(?=\s)/)
    .filter(Boolean)
    .map((token) => readEntry('weightKg', token));
  if (steps.some((s) => typeof s !== 'number')) {
    unclear.weightStepsKg = 'Mit Leerzeichen trennen, zum Beispiel 10 12,5 15.';
  } else {
    const kg = [...new Set(steps as number[])].filter((n) => n > 0).sort((a, b) => a - b);
    if (kg.length > 0) values.weightStepsKg = kg;
  }
  const lightest = values.weightStepsKg?.[0] ?? lightestKg;
  if (values.maxWeightKg !== undefined && values.maxWeightKg < lightest) {
    unclear.maxWeightKg = values.weightStepsKg
      ? `Schon die leichteste Stufe ist ${formatKgDe(lightest)} kg.`
      : `Schon die leere Stange wiegt ${formatKgDe(lightest)} kg.`;
  }
  return { values, unclear };
}

/** What a set counts as. A field left empty means „as suggested“, never 0. */
export function enteredValues(set: ActiveWorkoutSetDraft): { weightKg: number; reps: number } {
  const weight = readEntry('weightKg', set.weightKg);
  const reps = readEntry('reps', set.reps);
  return {
    weightKg: typeof weight === 'number' ? weight : set.targetWeightKg,
    reps: typeof reps === 'number' ? reps : set.targetReps,
  };
}

/** Still the numbers Kilo suggested: those may change with the gym, typed ones may not. */
export function isAsSuggested(set: ActiveWorkoutSetDraft): boolean {
  const { weightKg, reps } = enteredValues(set);
  return (
    readEntry('weightKg', set.weightKg) !== 'unclear' && weightKg === set.targetWeightKg && reps === set.targetReps
  );
}

/** Weights really lifted before: the same set last time and the other sets of today. */
function liftedBefore(set: ActiveWorkoutSetDraft, sets: readonly ActiveWorkoutSetDraft[]) {
  const last = set.previousWeightKg ?? 0;
  const today = sets
    .filter((s) => s.id !== set.id && s.setType === 'work' && s.completed)
    .map((s) => enteredValues(s).weightKg);
  return { last, all: [last, ...today].filter((kg) => kg > 0) };
}

const isFarFrom = (kg: number, others: readonly number[], factor: number) =>
  others.length > 0 && others.every((o) => Math.abs(kg - o) >= 10 && (kg >= o * factor || kg <= o / factor));

/**
 * Perhaps a slip of the finger: twice as heavy or half as heavy as ever lifted, or a lot of
 * repetitions. Can be meant, so the set is saved and only said out loud.
 */
export function looksLikeTypo(set: ActiveWorkoutSetDraft, sets: readonly ActiveWorkoutSetDraft[] = []): boolean {
  if (set.setType !== 'work') return false;
  const { weightKg, reps } = enteredValues(set);
  if (reps > 50 && reps > 2 * set.targetReps && reps !== set.checkedReps) return true;
  // The suggestion itself is never a slip, however far it is from last time
  if (Math.abs(weightKg - set.targetWeightKg) < 1e-6 || weightKg === set.checkedKg) return false;
  return isFarFrom(weightKg, liftedBefore(set, sets).all, 2);
}

/** Nobody gets four times as strong or loses three quarters: a zero or a comma is wrong. */
const GROSS = 4;
/**
 * Against a mere suggestion there is more room: the first weight is light on purpose, and strong
 * people start at five or six times of it. One zero too many is still ten times.
 */
const GROSS_GUESS = 8;

export interface EntryIssue {
  field: EntryField;
  /** unclear: cannot be read. unlikely: can be read, but contradicts everything Kilo knows */
  kind: 'unclear' | 'unlikely';
  text: string;
}

/** What has to be settled before a set may count, because it would decide the next workouts. */
export function entryIssue(
  set: ActiveWorkoutSetDraft,
  sets: readonly ActiveWorkoutSetDraft[] = [],
  /** Heaviest weight entered for this machine */
  limitKg?: number,
  /** A finished workout is put right: there it is compared with what stood in this set */
  entered?: { weightKg: number; reps: number }
): EntryIssue | undefined {
  if (readEntry('weightKg', set.weightKg) === 'unclear') {
    return { field: 'weightKg', kind: 'unclear', text: UNCLEAR };
  }
  if (readEntry('reps', set.reps) === 'unclear') {
    return { field: 'reps', kind: 'unclear', text: 'Hier fehlt eine klare Zahl, zum Beispiel 10.' };
  }
  if (set.setType !== 'work') return undefined;

  const { weightKg, reps } = enteredValues(set);
  if (weightKg !== set.checkedKg && Math.abs(weightKg - set.targetWeightKg) > 1e-6) {
    const { last, all } = liftedBefore(set, sets);
    const kg = `${formatKgDe(weightKg)} kg?`;
    const unlikely = (text: string): EntryIssue => ({ field: 'weightKg', kind: 'unlikely', text: `${kg} ${text}` });
    if (limitKg !== undefined && weightKg > limitKg + 1e-6 && !all.some((o) => o >= weightKg)) {
      return unlikely(`Dieses Gerät geht bis ${formatKgDe(limitKg)} kg.`);
    }
    if (isFarFrom(weightKg, all, GROSS)) {
      return unlikely(
        entered
          ? `Eingetragen waren ${formatKgDe(entered.weightKg)} kg.`
          : last > 0
            ? `Letztes Mal waren es ${formatKgDe(last)} kg.`
            : `Eben waren es ${formatKgDe(all[0])} kg.`
      );
    }
    if (all.length === 0 && set.targetWeightKg > 0 && weightKg >= GROSS_GUESS * set.targetWeightKg) {
      return unlikely(`${entered ? 'Eingetragen' : 'Vorgeschlagen'} waren ${formatKgDe(set.targetWeightKg)} kg.`);
    }
  }
  const usual = Math.max(set.targetReps, set.previousReps ?? 0);
  if (reps !== set.checkedReps && reps > 50 && reps >= GROSS_GUESS * usual) {
    return { field: 'reps', kind: 'unlikely', text: `${reps} Wiederholungen? ${entered ? 'Eingetragen' : 'Vorgeschlagen'} waren ${set.targetReps}.` };
  }
  return undefined;
}

/** „Yes, really“: from now on this number is known for the whole exercise and is not asked again. */
export function confirmEntry(
  sets: ActiveWorkoutSetDraft[],
  values: { weightKg: number; reps: number },
  field: EntryField
): ActiveWorkoutSetDraft[] {
  return sets.map((s) => ({
    ...s,
    ...(field === 'weightKg' ? { checkedKg: values.weightKg } : { checkedReps: values.reps }),
  }));
}

/** A number the way the fields of a set hold it */
export function formatNumberInput(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return String(Math.round(value * 100) / 100);
}

/** Exactly what is stored, also for a field that was left empty */
export const asShown = ({ weightKg, reps }: { weightKg: number; reps: number }) => ({
  weightKg: formatNumberInput(weightKg),
  reps: String(reps),
});

export interface SetChange {
  weightKg?: string;
  reps?: string;
  /** Named but undefined: the reserve is taken away again */
  rir?: number;
}

/** One set with new numbers. `confirmed`: surprising ones somebody was asked about and means. */
export function changeSet(
  sets: ActiveWorkoutSetDraft[],
  setId: string,
  change: SetChange,
  confirmed: readonly EntryField[] = []
): ActiveWorkoutSetDraft[] {
  const found = sets.find((s) => s.id === setId);
  if (!found) return sets;
  const { weightKg, reps } = change;
  let changed: ActiveWorkoutSetDraft = {
    ...found,
    ...(weightKg === undefined ? {} : { weightKg: cleanInput('weightKg', weightKg) }),
    ...(reps === undefined ? {} : { reps: cleanInput('reps', reps) }),
    ...('rir' in change ? { rir: change.rir } : {}),
  };
  // A finished set always shows exactly what is stored
  if (found.completed) changed = { ...changed, ...asShown(enteredValues(changed)) };
  const values = enteredValues(changed);
  return confirmed.reduce(
    (list, field) => confirmEntry(list, values, field),
    sets.map((s) => (s.id === setId ? changed : s))
  );
}
