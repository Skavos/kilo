import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { ActiveWorkoutExerciseDraft, ProgressionMode, SetLog, WorkoutSession } from '../../types/domain';
import { nextTime, takenOverLine } from '../feedback';
import { latestReferenceLogs } from '../lastSession';
import { buildExerciseProgression } from '../progression';
import { findPlannedIncreases } from '../weekSchedule';
import { MODES, baseExercise, lastSets, log, machine, plan as anyPlan, planFor } from './arbitraries';

/**
 * Tried and failed, left out and never reported are three different things. All expected numbers
 * are worked out by hand: a machine with steps of 5 kg, 3 sets, 8 to 12 repetitions.
 */

/** `null` = this set was left out */
type Workout = ([kg: number, reps: number, rir?: number] | null)[];

function history(...workouts: Workout[]) {
  const sessionsById = new Map<string, WorkoutSession>();
  const setLogs: SetLog[] = [];
  workouts.forEach((sets, n) => {
    const id = `s${n}`;
    const dateUtc = new Date(2026, 5, 1 + n * 3, 18).toISOString();
    sessionsById.set(id, { id, dateUtc, type: 'gym', isDeload: false, completedAt: dateUtc, updatedAt: '', isDeleted: false });
    sets.forEach((s, i) => s && setLogs.push(log(i + 1, s[0], s[1], s[2], id)));
  });
  return { sessionsById, setLogs };
}

function next(progressionMode: ProgressionMode, ...workouts: Workout[]) {
  const { sessionsById, setLogs } = history(...workouts);
  return buildExerciseProgression({
    exercise: baseExercise, planExercise: planFor({ progressionMode, initialWeightKg: 40, targetRir: 2 }),
    lastSessionWorkLogs: latestReferenceLogs({ exerciseId: 'e', setLogs, sessionsById }), isDeload: false,
  });
}
const short = (p: { sets: { weightKg: number; reps: number }[] }) => p.sets.map((s) => `${s.weightKg}x${s.reps}`).join(' ');

const good: Workout = [[60, 12], [60, 12], [60, 12]];

describe('a weight that did not move once', () => {
  it.each(MODES)('%s: back to what was lifted, and says why', (mode) => {
    expect(short(next(mode, good))).toBe('65x8 65x8 65x8');
    for (const failed of [[[65, 0], [65, 0], [65, 0]], [[65, 0]]] as Workout[]) {
      const p = next(mode, good, failed);
      expect(short(p)).toBe('60x12 60x12 60x12');
      expect(p.summaryExplanation).toBe('60 kg, weil 65 kg zuletzt nicht geklappt haben.');
      expect(p.isReason).toBe(true);
    }
  });

  it.each(MODES)('%s: when the lighter one worked, the next step is tried again', (mode) => {
    expect(short(next(mode, good, [[65, 0]], good))).toBe('65x8 65x8 65x8');
  });

  it.each(MODES)('%s: even what used to work goes down a step', (mode) => {
    expect(short(next(mode, good, [[60, 0]]))).toBe('55x8 55x8 55x8');
  });

  it.each(MODES)('%s: a first guess that was far too heavy goes down clearly', (mode) => {
    // Nobody knows a weight that works: 40 × 30 / (30 + 8 + 2) = 30
    const p = next(mode, [[40, 0]]);
    expect(short(p)).toBe('30x8 30x8 30x8');
    expect(p.summaryExplanation).toBe('30 kg, weil 40 kg zuletzt nicht geklappt haben.');
  });

  it('corrected in the same workout: the corrected weight goes on', () => {
    expect(short(next('dynamic_dp', good, [[65, 0], [60, 8], [60, 8]]))).toBe('60x8 60x9 60x9');
    expect(short(next('standard_dp', good, [[65, 0], [60, 8], [60, 8]]))).toBe('60x8 60x9 60x9');
  });

  it('only the sets it was too heavy for get lighter', () => {
    const p = next('dynamic_dp', good, [[65, 9], [65, 0], [65, 0]]);
    expect(short(p)).toBe('65x10 60x8 60x8');
    expect(p.summaryExplanation).toBe('Satz 2 und 3: 60 kg, weil 65 kg zuletzt nicht geklappt haben.');
    expect(p.sets.map((s) => s.previousLabel)).toEqual(['65 × 9', '65 × 0', '65 × 0']);
    const both = next('dynamic_dp', [[65, 12], [65, 9], [65, 0]]);
    expect(short(both)).toBe('70x8 65x10 60x8');
    expect(both.summaryExplanation).toBe(
      'Satz 1: 70 kg statt 65 kg, weil 12 Wiederholungen geklappt haben. Satz 3: 60 kg, weil 65 kg zuletzt nicht geklappt haben.'
    );
  });

  it('one weight for all sets: what most of them managed decides', () => {
    expect(short(next('standard_dp', [[65, 12], [65, 10], [65, 0]]))).toBe('65x12 65x11 65x8');
    expect(short(next('standard_dp', [[65, 9], [65, 0], [65, 0]]))).toBe('60x8 60x8 60x8');
  });

  it('lifted after all in the next set: no failure', () => {
    expect(short(next('dynamic_dp', [[65, 0], [65, 9], [65, 9]]))).toBe('65x9 65x10 65x10');
  });

  it('is never promised as an increase', () => {
    const { sessionsById, setLogs } = history(good, [[65, 0]]);
    const increases = (logs: SetLog[]) =>
      findPlannedIncreases({
        planDay: { id: 'd', planId: 'p', name: 'A', orderIndex: 0, exercises: [planFor()], updatedAt: '', isDeleted: false },
        exercisesById: new Map([['e', baseExercise]]), sessions: [...sessionsById.values()], setLogs: logs,
        now: new Date(2026, 5, 6),
      });
    expect(increases(setLogs.filter((l) => l.reps > 0)).map((i) => i.weightKg)).toEqual([65]);
    expect(increases(setLogs)).toEqual([]);
  });

  it('is never asked for again, whatever was done before', () =>
    fc.assert(
      fc.property(machine, anyPlan, lastSets(), fc.integer({ min: 0, max: 60 }), (device, planExercise, sets, more) => {
        const heaviest = Math.max(...sets.map((s) => s.weightKg));
        const failedKg = heaviest + more * 2.5;
        const p = buildExerciseProgression({
          exercise: { ...baseExercise, ...device }, planExercise, isDeload: false,
          lastSessionWorkLogs: [...sets, log(1, failedKg, 0, undefined, 'later')],
        });
        for (const s of p.sets) {
          expect(s.weightKg).toBeGreaterThan(0);
          expect(s.reps).toBeGreaterThanOrEqual(1);
          // Nothing lighter known and none on the device: then it stays
          if (sets.some((l) => l.weightKg < failedKg)) expect(s.weightKg).toBeLessThan(failedKg);
          else expect(s.weightKg).toBeLessThanOrEqual(failedKg);
        }
      })
    ));
});

describe('a set that was left out', () => {
  it('does not move the others: set 3 stays set 3', () => {
    const p = next('dynamic_dp', [[60, 12], null, [55, 9]]);
    // Set 2 goes by set 3: what worked when more tired works here as well
    expect(short(p)).toBe('65x8 55x9 55x10');
    expect(p.sets.map((s) => s.previousLabel)).toEqual(['60 × 12', '—', '55 × 9']);
    expect(short(next('dynamic_dp', [null, [60, 9], [60, 8]]))).toBe('60x9 60x10 60x9');
    expect(short(next('dynamic_dp', [[60, 12], [60, 10], null]))).toBe('65x8 60x11 60x10');
  });

  it('is no failure: the others keep what they earned', () => {
    expect(short(next('dynamic_dp', [[60, 12], [60, 12], null]))).toBe('65x8 65x8 60x12');
    expect(short(next('standard_dp', [[60, 12], [60, 12], null]))).toBe('60x12 60x12 60x12');
    expect(short(next('dynamic_dp', good, []))).toBe('65x8 65x8 65x8');
  });

  it('one done on top stands in for it', () => {
    expect(short(next('dynamic_dp', [[60, 9], null, [60, 9], [60, 8]]))).toBe('60x10 60x9 60x10');
  });
});

describe('the reserve is only quoted if it was entered', () => {
  it.each(MODES)('%s', (mode) => {
    for (const rir of [undefined, 0, 1, 2, 3]) {
      const text = next(mode, [[60, 12, rir], [60, 12, rir], [60, 12, rir]]).summaryExplanation;
      const quoted = text.match(/nur (\d) in Reserve|noch (\d) Wiederholungen gegangen/);
      if (rir === undefined) expect(quoted).toBeNull();
      if (rir === 0) expect(quoted?.[1]).toBe('0');
      if (quoted) expect(Number(quoted[1] ?? quoted[2])).toBe(rir);
    }
  });
});

describe('what is said after the last set is what comes the next time', () => {
  const draftOf = (sets: Workout, progressionMode: ProgressionMode): ActiveWorkoutExerciseDraft => ({
    planDayExerciseId: 'p', plannedExerciseId: 'e', exerciseId: 'e', orderIndex: 0, targetSets: 3, repMin: 8, repMax: 12,
    targetRir: 2, progressionMode, restSec: 90, progressionExplanation: '',
    sets: [0, 1, 2].map((i) => ({
      id: `${i}`, setIndex: i + 1, setType: 'work', weightKg: String(sets[i]?.[0] ?? 60), reps: String(sets[i]?.[1] ?? 8),
      targetWeightKg: 60, targetReps: 8, targetRir: 2, previousLabel: '', completed: Boolean(sets[i]),
    })),
  });
  it.each([
    [[[65, 9], [65, 0], [65, 0]], 'Nächstes Mal Satz 2 und 3 mit 60 kg'],
    [[[60, 12], null, [60, 12]], 'Nächstes Mal Satz 1 und 3 mit 65 kg'],
    [[[60, 12], [60, 12], [60, 12]], 'Nächstes Mal 65 kg'],
  ] as [Workout, string][])('%j', (sets, text) => {
    expect(nextTime(draftOf(sets, 'dynamic_dp'), baseExercise, false)?.text).toBe(text);
    const kg = Number(text.match(/(\d+) kg/)![1]);
    const real = next('dynamic_dp', good, sets);
    const named = text.includes('Satz') ? [...text.matchAll(/(\d) und (\d)/g)][0].slice(1).map(Number) : [1, 2, 3];
    for (const s of real.sets) expect(s.weightKg === kg).toBe(named.includes(s.setIndex));
  });
  it('nothing lifted today: it promises nothing, because an earlier workout decides', () => {
    expect(nextTime(draftOf([[65, 0], [65, 0], [65, 0]], 'dynamic_dp'), baseExercise, false)).toBeUndefined();
  });
  it('„Wie letztes Mal“ never means a failed set', () => {
    const p = next('standard_dp', [[65, 12], [65, 10], [65, 0]]);
    const draft = draftOf([], 'standard_dp');
    draft.sets = draft.sets.map((s, i) => ({
      ...s, targetWeightKg: p.sets[i].weightKg, targetReps: p.sets[i].reps,
      previousWeightKg: p.sets[i].previousWeightKg, previousReps: p.sets[i].previousReps,
    }));
    expect(takenOverLine(draft)).toBeUndefined();
  });
});
