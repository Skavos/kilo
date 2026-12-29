import { describe, expect, it } from 'vitest';
import type { ActiveWorkoutExerciseDraft, ActiveWorkoutSetDraft, GymProfile, SetLog, WorkoutSession } from '../../types/domain';
import { entryIssue, readDeviceWeights } from '../entry';
import { equipmentOf } from '../equipment';
import { takenOverLine } from '../feedback';
import {
  FIRST_GYM_ID,
  UNKNOWN_GYM_ID,
  comparableLogs,
  dependsOnGym,
  gymOfLogs,
  gymsOfExercise,
  latestReferenceLogs,
  noteOf,
} from '../lastSession';
import { buildExerciseProgression } from '../progression';
import { refreshOpenSets, restoreOpenSets } from '../workoutDraft';
import { baseExercise, log, planFor } from './arbitraries';

/**
 * Chest press A moves 100 kg, chest press B 60 kg for the same effort. No number of one may ever
 * pass for one of the other. Expected values are worked out by hand, steps of 5 kg.
 */

const A = FIRST_GYM_ID;
const B = 'gym-b';
const C = 'gym-c';

function visits(...list: [gym: string | undefined, kg: number, reps: number][]) {
  const sessionsById = new Map<string, WorkoutSession>();
  const setLogs: SetLog[] = [];
  list.forEach(([gymProfileId, kg, reps], n) => {
    const id = `s${n}`;
    const dateUtc = new Date(2026, 5, 1 + n * 3, 18).toISOString();
    sessionsById.set(id, { id, dateUtc, type: 'gym', gymProfileId, isDeload: false, completedAt: dateUtc, updatedAt: '', isDeleted: false });
    for (const i of [1, 2, 3]) setLogs.push(log(i, kg, reps, 2, id));
  });
  return { sessionsById, setLogs };
}

function next(gym: string, history: ReturnType<typeof visits>, exercise = baseExercise) {
  const last = latestReferenceLogs({ exerciseId: 'e', ...history, gymProfileId: dependsOnGym(exercise) ? gym : undefined });
  return buildExerciseProgression({
    exercise, planExercise: planFor({ progressionMode: 'standard_dp', targetRir: 2, initialWeightKg: 40 }),
    lastSessionWorkLogs: last, isDeload: false, ...gymOfLogs(last, history.sessionsById, exercise, gym),
  });
}
const short = (p: ReturnType<typeof next>) => p.sets.map((s) => `${s.weightKg}x${s.reps}`).join(' ');

describe('two machines with the same name', () => {
  const history = visits([A, 100, 10], [B, 60, 10]);

  it('each one goes on where it was', () => {
    expect(short(next(A, history))).toBe('100x11 100x11 100x11');
    expect(short(next(B, history))).toBe('60x11 60x11 60x11');
  });

  it('a new one gets a number to try, called what it is, and no „last time“', () => {
    const p = next(C, visits([A, 100, 10]));
    expect(short(p)).toBe('80x10 80x10 80x10');
    expect(p.summaryExplanation).toBe('An diesem Gerät zum ersten Mal: 80 kg zum Ausprobieren. Am anderen waren es 100 kg.');
    for (const s of p.sets) expect([s.previousWeightKg, s.previousReps, s.previousLabel]).toEqual([undefined, undefined, '—']);
  });

  it('a barbell weighs the same everywhere', () => {
    const p = next(C, visits([A, 100, 10]), { ...baseExercise, name: 'Kniebeuge (Langhantel)' });
    expect(short(p)).toBe('100x11 100x11 100x11');
    expect(p.sets[0].previousWeightKg).toBe(100);
  });

  it('workouts taken over without a gym belong to the first one, not to every new one', () => {
    const old = visits([undefined, 100, 10]);
    expect(short(next(A, old))).toBe('100x11 100x11 100x11');
    expect(short(next(B, old))).toBe('80x10 80x10 80x10');
    expect(gymsOfExercise(baseExercise, old.setLogs, old.sessionsById)).toEqual([A]);
  });

  it('„Weiß ich nicht mehr“ is no gym at all, but still a hint', () => {
    const old = visits([UNKNOWN_GYM_ID, 100, 10]);
    for (const gym of [A, B]) expect(short(next(gym, old))).toBe('80x10 80x10 80x10');
  });

  it('the curve of one gym holds nothing of the other', () => {
    const { setLogs, sessionsById } = visits([undefined, 95, 10], [A, 100, 10], [B, 60, 10]);
    expect(gymsOfExercise(baseExercise, setLogs, sessionsById)).toEqual([B, A]);
    const kg = (gym: string) => [...new Set(comparableLogs(baseExercise, setLogs, sessionsById, gym).map((l) => l.weightKg))];
    expect(kg(A)).toEqual([95, 100]);
    expect(kg(B)).toEqual([60]);
  });
});

describe('what it is done with', () => {
  const of = (name: string, more = {}) => equipmentOf({ name, isBodyweight: false, ...more });

  it.each([
    ['Kniebeuge (Langhantel)', 'barbell'], ['Bizepscurl (SZ-Stange)', 'barbell'], ['Flat Barbell Bench Press', 'barbell'],
    ['Rudern LH', 'barbell'], ['Hammercurl (Kurzhantel)', 'dumbbell'], ['Bulgarische Kniebeuge', 'dumbbell'],
    ['Dumbbell Curl', 'dumbbell'], ['KH Schrägbank', 'dumbbell'], ['Kettlebell Swing', 'dumbbell'],
    ['Seitheben (Kabel)', 'machine'], ['Beinpresse', 'machine'], ['Kniebeuge Langhantel Multipresse', 'machine'],
    ['Smith Machine Barbell Squat', 'machine'], ['Khaki-Presse', 'machine'],
  ])('%s: %s', (name, expected) => expect(of(name)).toBe(expected));

  it('what somebody chose wins over the name', () => {
    expect(of('Brustpresse', { equipment: 'dumbbell' })).toBe('dumbbell');
    expect(of('Klimmzug', { isBodyweight: true })).toBe('bodyweight');
  });
});

describe('the note of a machine', () => {
  const gym = (note?: string): GymProfile => ({
    id: B, name: 'B', updatedAt: '', isDeleted: false,
    exerciseOverrides: note === undefined ? {} : { e: { available: true, note } },
  });
  it('the one of this gym first, otherwise the one of the exercise', () => {
    const exercise = { id: 'e', pinnedNote: 'Sitz 4' };
    expect(noteOf(exercise, gym('Sitz 7'))).toBe('Sitz 7');
    expect(noteOf(exercise, gym())).toBe('Sitz 4');
    expect(noteOf(exercise, gym(''))).toBeUndefined(); // deleted on purpose
  });
});

describe('another gym in the middle of a workout', () => {
  let ids = 0;
  const set = (setType: 'warmup' | 'work', setIndex: number, kg: number, more: Partial<ActiveWorkoutSetDraft> = {}): ActiveWorkoutSetDraft => ({
    id: `x${(ids += 1)}`, setIndex, setType, weightKg: String(kg), reps: '10', targetWeightKg: kg, targetReps: 10, targetRir: 2,
    previousLabel: setType === 'work' ? `${kg} kg × 10` : 'Aufwärmen', previousWeightKg: setType === 'work' ? kg : undefined,
    previousReps: setType === 'work' ? 10 : undefined, completed: false, ...more,
  });
  const draft = (sets: ActiveWorkoutSetDraft[], progressionExplanation: string): ActiveWorkoutExerciseDraft => ({
    planDayExerciseId: 'p', plannedExerciseId: 'e', exerciseId: 'e', orderIndex: 0, targetSets: 3, repMin: 8, repMax: 12,
    targetRir: 2, progressionMode: 'standard_dp', restSec: 90, sets, progressionExplanation,
  });
  const atA = (change: (sets: ActiveWorkoutSetDraft[]) => ActiveWorkoutSetDraft[] = (s) => s) =>
    draft(change([set('warmup', 1, 50), set('warmup', 2, 75), set('work', 1, 100), set('work', 2, 100), set('work', 3, 100)]), 'A');
  const atB = draft([set('warmup', 1, 30), set('warmup', 2, 45), set('work', 1, 60), set('work', 2, 60), set('work', 3, 60)], 'B');
  const kg = (e: ActiveWorkoutExerciseDraft) => e.sets.map((s) => s.weightKg).join(' ');

  it('nothing done: everything from B', () => {
    const e = refreshOpenSets(atA(), atB);
    expect(kg(e)).toBe('30 45 60 60 60');
    expect(e.sets[2].previousWeightKg).toBe(60);
    expect(e.progressionExplanation).toBe('B');
  });

  it('only warmed up: that set stays, the work comes from B', () => {
    const e = refreshOpenSets(atA(([w, ...rest]) => [{ ...w, completed: true }, ...rest]), atB);
    expect(kg(e)).toBe('50 45 60 60 60');
    expect(e.sets[0].completed).toBe(true);
    expect(e.progressionExplanation).toBe('B');
    expect(takenOverLine(e)).toBe('Genau wie letztes Mal.');
  });

  it('a working set done: the open ones belong to it', () => {
    const old = atA((s) => s.map((x) => (x.setType === 'warmup' || x.setIndex === 1 ? { ...x, completed: true } : x)));
    expect(refreshOpenSets(old, atB)).toBe(old);
  });

  it('a typed weight stays, but is measured against B', () => {
    const old = atA((s) => s.map((x) => (x.setType === 'work' && x.setIndex === 1 ? { ...x, weightKg: '105', checkedKg: 105 } : x)));
    expect(entryIssue(old.sets[2], old.sets, 60)).toBeUndefined();
    const e = refreshOpenSets(old, atB);
    expect(kg(e)).toBe('30 45 105 60 60');
    expect(entryIssue(e.sets[2], e.sets, 60)?.text).toBe('105 kg? Für dieses Gerät sind höchstens 60 kg eingetragen.');
    expect(kg(restoreOpenSets(e, old))).toBe('50 75 105 100 100');
  });

  it('no second row for a warm-up that B has no step for, and undo brings it back', () => {
    const light = draft([set('warmup', 1, 10), set('work', 1, 15), set('work', 2, 15), set('work', 3, 15)], 'B');
    const old = atA();
    const e = refreshOpenSets(old, light);
    expect(kg(e)).toBe('10 15 15 15');
    expect(restoreOpenSets(e, old)).toEqual(old);
  });

  it('a set on top stays one and gets no „last time“', () => {
    const extra = set('work', 4, 100, { isExtra: true, previousLabel: 'Zusatzsatz', previousWeightKg: undefined, previousReps: undefined });
    const e = refreshOpenSets(atA((s) => [...s, extra]), atB);
    expect(e.sets.at(-1)).toMatchObject({ weightKg: '60', previousLabel: 'Zusatzsatz', previousWeightKg: undefined, isExtra: true });
  });

  it('taking it back keeps what was ticked and typed in the meantime', () => {
    const old = atA();
    const now = refreshOpenSets(old, atB);
    const later = { ...now, sets: now.sets.map((s, i) => (i === 0 ? { ...s, completed: true } : i === 3 ? { ...s, weightKg: '62,5' } : s)) };
    expect(kg(restoreOpenSets(later, old))).toBe('30 75 100 62,5 100');
  });
});

describe('the weights of a machine, typed by hand', () => {
  it.each([
    ['8,75; 13,75; 16,25', [8.75, 13.75, 16.25]], ['10, 20, 30', [10, 20, 30]], ['30 10 20 10', [10, 20, 30]],
    ['141;157;173', [141, 157, 173]], ['5.5 / 7', [5.5, 7]], ['', undefined], ['0', undefined],
  ])('„%s“', (raw, steps) => expect(readDeviceWeights({ weightStepsKg: raw })).toEqual({ values: steps ? { weightStepsKg: steps } : {}, unclear: {} }));

  it('nothing is guessed', () => {
    expect(readDeviceWeights({ weightStepsKg: '10,20,30' })).toEqual({
      values: {}, unclear: { weightStepsKg: 'Mit Leerzeichen trennen, zum Beispiel 10 12,5 15.' },
    });
    expect(Object.keys(readDeviceWeights({ minIncrementKg: '2,5,', maxWeightKg: '100kg' }).unclear)).toEqual(['minIncrementKg', 'maxWeightKg']);
    expect(readDeviceWeights({ minIncrementKg: '1,25', maxWeightKg: '105' }).values).toEqual({ minIncrementKg: 1.25, maxWeightKg: 105 });
  });
});
