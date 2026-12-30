import { describe, expect, it } from 'vitest';
import type { Exercise, PlanDay, SetLog, WorkoutSession } from '../../types/domain';
import { analyzeExerciseTrend, generateSilverLinings } from '../plateau';
import { computeTrailing7DayVolume } from '../volume';
import { computeCompletedDayStats, findPlannedIncreases } from '../weekSchedule';
import { baseExercise, log, planFor } from './arbitraries';

/**
 * What Kilo says about a workout, everywhere it says something. The same sets go through all of
 * these places, because they were right in one and wrong in the next before.
 */
type Sets = [kg: number, reps: number][];

function everywhere(exercise: Exercise, ...workouts: Sets[]) {
  const sessions: WorkoutSession[] = [];
  const setLogs: SetLog[] = [];
  workouts.forEach((sets, n) => {
    const id = `s${n}`;
    const dateUtc = new Date(2026, 5, 1 + n * 3, 18).toISOString();
    sessions.push({ id, dateUtc, type: 'gym', isDeload: false, completedAt: dateUtc, updatedAt: '', isDeleted: false });
    sets.forEach(([kg, reps], i) => setLogs.push({ ...log(i + 1, kg, reps, undefined, id), exerciseId: exercise.id }));
  });
  const today = sessions[sessions.length - 1];
  const now = new Date(today.dateUtc);
  const exercisesById = new Map([[exercise.id, exercise]]);
  const sessionsById = new Map(sessions.map((s) => [s.id, s]));
  const trend = analyzeExerciseTrend(exercise.id, setLogs, sessionsById, now);
  const day = computeCompletedDayStats({
    session: today, allSessions: sessions, setLogs, exercisesById, weeklyGymDone: 1, weeklyGymTarget: 3,
  });
  const planDay: PlanDay = {
    id: 'd', planId: 'p', name: 'A', orderIndex: 0, updatedAt: '', isDeleted: false,
    exercises: [planFor({ exerciseId: exercise.id })],
  };
  return {
    trend,
    praise: generateSilverLinings({
      session: today, sessionLogs: setLogs.filter((l) => l.sessionId === today.id), historicalLogs: setLogs,
      exercisesById, weeklyMuscleVolumes: [], sessionsById,
    }).map((h) => h.detail),
    day: [day.progressedCount, day.bestPrExercise, day.exerciseRows[0].topSetLabel],
    setsThisWeek: computeTrailing7DayVolume(sessions, setLogs, exercisesById, now).map((v) => v.sets),
    increases: findPlannedIncreases({ planDay, exercisesById, sessions, setLogs, now }).map((i) => i.weightKg),
  };
}

describe('a weight that did not move', () => {
  it('is no praise, no best and no set', () => {
    const r = everywhere(baseExercise, [[120, 12]], [[140, 0]]);
    expect(r.praise).toEqual([]);
    expect(r.day).toEqual([0, undefined, '140 kg × 0']);
    expect(r.setsThisWeek).toEqual([1]);
    // Earned with 120 × 12 before, and still below what failed. Never the 140
    expect(r.increases).toEqual([125]);
    expect(r.trend.points.map((p) => p.topWeightKg)).toEqual([120]);
    expect(r.trend.points[r.trend.points.length - 1].bestWeightKg).toBe(120);
  });

  it('does not hide what was lifted beside it', () => {
    const r = everywhere(baseExercise, [[60, 8]], [[60, 9], [90, 0]]);
    expect(r.praise).toHaveLength(1);
    expect(r.praise[0]).not.toContain('90');
    expect(r.day).toEqual([1, 'Brustpresse', '60 kg × 9']);
  });

  it('lifted the next time: only then it is progress, compared with what was lifted before', () => {
    const r = everywhere(baseExercise, [[120, 12]], [[140, 0]], [[125, 8]]);
    expect(r.praise).toEqual(['5 kg mehr als letztes Mal, jetzt 125 kg']);
  });
});

describe('a machine that helps', () => {
  const pullup: Exercise = { ...baseExercise, id: 'ex-assisted-pullup', name: 'Klimmzug unterstützt' };

  it('less help is progress, not a loss of strength', () => {
    const r = everywhere(pullup, [[40, 8]], [[35, 8]], [[30, 8]]);
    expect(r.trend).toMatchObject({ status: 'progressing' });
    expect(r.praise).toEqual(['5 kg weniger Hilfe als letztes Mal, jetzt 30 kg']);
    expect(r.day).toEqual([1, undefined, '30 kg Hilfe × 8']);
  });

  it('more help is no record, and no loss either', () => {
    const r = everywhere(pullup, [[30, 8]], [[30, 8]], [[30, 8]], [[35, 8]], [[40, 6]]);
    expect(r.trend.status).not.toBe('falling');
    expect(r.praise).toEqual([]);
    expect(r.day).toEqual([0, undefined, '40 kg Hilfe × 6']);
    expect(r.increases).toEqual([]);
  });

  it('no help at all is the best there is', () => {
    const r = everywhere(pullup, [[5, 8]], [[0, 6], [5, 8]]);
    expect(r.trend.points[1]).toMatchObject({ bestWeightKg: 0, bestReps: 6 });
    expect(r.praise).toEqual(['5 kg weniger Hilfe als letztes Mal, jetzt 0 kg']);
  });

  it('dropping an easier set does not turn the same pull-ups into a decline', () => {
    const mixed: Sets = [[20, 8], [40, 14]];
    expect(everywhere(pullup, mixed, mixed, mixed, [[20, 8]], [[20, 8]]).trend.status).not.toBe('falling');
  });

  it('with the same help the repetitions decide', () => {
    expect(everywhere(pullup, [[40, 8]], [[40, 10]]).praise).toEqual(['2 Wiederholungen mehr als letztes Mal, mit 40 kg Hilfe']);
    expect(everywhere(pullup, [[40, 12]], [[40, 12]], [[40, 12]], [[40, 10]], [[40, 9]]).trend.status).toBe('falling');
    expect(everywhere(pullup, [[40, 8]], [[40, 8]], [[40, 8]]).trend.status).toBe('standing_still');
  });
});

describe('sets with different weights', () => {
  it.each([
    // [last time, today, what is said]
    ['a lighter set adds nothing to the heavy one', [[60, 8], [60, 8]], [[60, 8], [40, 12]], []],
    // Eight repetitions more would be true and still sound as if one set had grown by eight
    ['one more set with the weight counts, as a set', [[60, 8]], [[60, 8], [60, 8]], ['Ein Satz mehr als letztes Mal, mit 60 kg']],
    ['three of 8, then four of 7: a set more, not four repetitions', [[60, 8], [60, 8], [60, 8]], [[60, 7], [60, 7], [60, 7], [60, 7]], ['Ein Satz mehr als letztes Mal, mit 60 kg']],
    ['two sets more', [[60, 8]], [[60, 8], [60, 8], [60, 7]], ['2 Sätze mehr als letztes Mal, mit 60 kg']],
    ['a set more and the others longer too: only what the others gained', [[60, 8], [60, 8]], [[60, 9], [60, 8], [60, 6]], ['Eine Wiederholung mehr als letztes Mal, mit 60 kg']],
    ['more sets, but less in all', [[60, 12], [60, 12]], [[60, 7], [60, 7], [60, 7]], []],
    ['as many sets, one more of them heavy', [[60, 8], [50, 8]], [[60, 8], [60, 8]], ['Ein Satz mehr als letztes Mal, mit 60 kg']],
    ['the same weights: all of them count, without naming one', [[60, 12], [50, 8]], [[60, 12], [50, 10]], ['2 Wiederholungen mehr als letztes Mal']],
  ] as [string, Sets, Sets, string[]][])('%s', (_, before, today, said) =>
    expect(everywhere(baseExercise, before, today).praise).toEqual(said)
  );
});
