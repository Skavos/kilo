import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { SEED_EXERCISES } from '../../db/seed';
import type { Exercise, SetLog, WorkoutSession } from '../../types/domain';
import { analyzeExerciseTrend, generateSilverLinings, isNewBest } from '../plateau';
import { detectRepeatedSwaps, evaluatePullForwardOptions, findSwapCandidates } from '../swap';
import { baseExercise, gymWith, log, reserve } from './arbitraries';

const DAY = 86_400_000;
const START = Date.UTC(2026, 0, 5, 17);

type Day = { kg: number; reps: number[]; rir?: number; deload?: boolean };

function history(days: Day[]): { logs: SetLog[]; sessions: Map<string, WorkoutSession>; last: number } {
  const logs: SetLog[] = [];
  const sessions = new Map<string, WorkoutSession>();
  days.forEach((d, i) => {
    const id = `s${i}`;
    const dateUtc = new Date(START + i * 4 * DAY).toISOString();
    sessions.set(id, {
      id, type: 'gym', dateUtc, completedAt: dateUtc, isDeload: Boolean(d.deload), isDeleted: false, updatedAt: '',
    } as WorkoutSession);
    d.reps.forEach((r, k) => logs.push(log(k + 1, d.kg, r, d.rir, id)));
  });
  return { logs, sessions, last: START + (days.length - 1) * 4 * DAY };
}

const trend = (days: Day[], now?: Date) => {
  const { logs, sessions } = history(days);
  return analyzeExerciseTrend('e', logs, sessions, now);
};

/** Always with weight or never: an exercise is one or the other */
const someDays = fc
  .record({
    noWeight: fc.boolean(),
    days: fc.array(
      fc.record({
        kg: fc.integer({ min: 1, max: 60 }).map((n) => n * 2.5),
        reps: fc.array(fc.integer({ min: 1, max: 20 }), { minLength: 1, maxLength: 4 }),
        rir: reserve,
      }),
      { minLength: 3, maxLength: 8 }
    ),
  })
  .map(({ noWeight, days }) => (noWeight ? days.map((d) => ({ ...d, kg: 0 })) : days));

describe('the way an exercise goes', () => {
  it('whoever does more every time is never told to stand still or to get weaker', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 4, max: 40 }),
        fc.array(fc.boolean(), { minLength: 2, maxLength: 7 }),
        reserve,
        (start, heavier, rir) => {
          let day: Day = { kg: start * 2.5, reps: [8, 8, 8], rir };
          const days = [day];
          for (const up of heavier) {
            day = up ? { ...day, kg: day.kg + 2.5 } : { ...day, reps: day.reps.map((r) => r + 1) };
            days.push(day);
          }
          expect(trend(days).status).toBe('progressing');
        }
      )
    );
  });

  it('exactly the same three times is no progress, twice says nothing yet', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 60 }), fc.integer({ min: 1, max: 20 }), reserve, (kg, reps, rir) => {
        const day = { kg: kg * 2.5, reps: [reps, reps], rir };
        expect(trend([day, day]).status).not.toBe('standing_still');
        expect(trend([day, day, day]).message).toMatch(/^Seit 3 Trainings gleich/);
        expect(trend([day, day, day, day, day]).message).toMatch(/^Seit 4 Trainings gleich/);
      })
    );
  });

  it('does not depend on the order of the stored sets, and a deload in between changes nothing', async () => {
    await fc.assert(
      fc.property(someDays, fc.nat(), (days, at) => {
        const { logs, sessions } = history(days);
        const plain = analyzeExerciseTrend('e', logs, sessions);
        expect(analyzeExerciseTrend('e', [...logs].reverse(), sessions)).toEqual(plain);
        const between = history(days.flatMap((d, i) => (i === at % (days.length - 1) ? [d, { ...d, kg: d.kg / 2, deload: true }] : [d])));
        expect(analyzeExerciseTrend('e', between.logs, between.sessions).status).toBe(plain.status);
      })
    );
  });

  it('says less only for a real loss, and never long after or once there was a deload', async () => {
    await fc.assert(
      fc.property(someDays, (days) => {
        const t = trend(days);
        if (t.status !== 'falling') return;
        const [a, b, c, ...now] = t.points.slice(-5);
        const strength = (p: typeof a) => p.bestE1rm || p.bestReps;
        for (const p of now) {
          expect([a, b, c].filter((q) => strength(q) > strength(p)).length).toBeGreaterThanOrEqual(2);
          for (const q of [a, b, c]) expect(p.topWeightKg).toBeLessThanOrEqual(q.topWeightKg);
        }
        expect(trend([...days, { kg: 10, reps: [8], deload: true }]).status).not.toBe('falling');
        const { last } = history(days);
        expect(trend(days, new Date(last + 28 * DAY)).status).toBe('falling');
        expect(trend(days, new Date(last + 28 * DAY + 1)).status).not.toBe('falling');
      })
    );
  });

  it.each([
    // [best before, now, a new best]
    [50, 50.9, false], [50, 51, true], [100, 100.9, false], [100, 101, true], [200, 201.9, false], [200, 202, true], [0, 50, false],
  ])('best %d, now %d: new best %s', (best, now, isNew) => expect(isNewBest(now, best)).toBe(isNew));
});

describe('what the end of a workout praises', () => {
  const exercisesById = new Map([['e', baseExercise]]);
  const praise = (before: Day, today: Day) => {
    const { logs, sessions } = history([before, today]);
    return generateSilverLinings({
      session: sessions.get('s1')!, sessionLogs: logs.filter((l) => l.sessionId === 's1'), historicalLogs: logs,
      exercisesById, weeklyMuscleVolumes: [], sessionsById: sessions,
    }).map((h) => h.detail);
  };

  it('is always true', async () => {
    const day = fc.record({
      kg: fc.integer({ min: 1, max: 60 }).map((n) => n * 2.5),
      reps: fc.array(fc.integer({ min: 1, max: 15 }), { minLength: 1, maxLength: 4 }),
      rir: reserve,
    });
    await fc.assert(
      fc.property(day, day, (before, today) => {
        const sum = (d: Day) => d.reps.reduce((a, b) => a + b, 0);
        for (const text of praise(before, today)) {
          if (text.startsWith('Neuer Bestwert')) {
            const [now, then] = [...text.matchAll(/([\d,]+) kg/g)].map((m) => Number(m[1].replace(',', '.')));
            expect(now).toBeGreaterThan(then);
          } else if (text.includes('kg mehr als letztes Mal')) expect(today.kg).toBeGreaterThan(before.kg);
          else expect([today.kg, sum(today) > sum(before)]).toEqual([before.kg, true]);
        }
        if (today.kg <= before.kg && Math.max(...today.reps) + (today.rir ?? 2) <= Math.min(...before.reps) + (before.rir ?? 2)
          && sum(today) <= sum(before)) expect(praise(before, today)).toEqual([]);
      })
    );
  });

  it('says it in good German', () => {
    expect(praise({ kg: 60, reps: [8, 8] }, { kg: 60, reps: [8, 9] })[0]).toMatch(/^(Neuer Bestwert|Eine Wiederholung mehr)/);
    expect(praise({ kg: 60, reps: [10, 8] }, { kg: 60, reps: [10, 10] })).toEqual(['2 Wiederholungen mehr als letztes Mal, mit 60 kg']);
    expect(praise({ kg: 60, reps: [12] }, { kg: 62.5, reps: [8] })).toEqual(['2,5 kg mehr als letztes Mal, jetzt 62,5 kg']);
    expect(praise({ kg: 60, reps: [12] }, { kg: 60, reps: [12] })).toEqual([]);
  });
});

describe('swapping, for every exercise Kilo brings along', () => {
  const all: Exercise[] = SEED_EXERCISES.map((e) => ({ ...e, isCustom: false, isExcluded: false, isDeleted: false, updatedAt: '' }));
  const candidates = (ex: Exercise, o: Partial<Parameters<typeof findSwapCandidates>[0]> = {}) =>
    findSwapCandidates({ currentExercise: ex, allExercises: all, historicalExerciseIds: new Set(), ...o }).map((c) => c.exercise);

  it.each(all.map((ex) => [ex.name, ex] as const))('%s: only what trains the same muscle', (_, ex) => {
    const list = candidates(ex);
    expect(new Set(list.map((e) => e.id)).size).toBe(list.length);
    for (const c of list) {
      expect(c.id).not.toBe(ex.id);
      expect(c.isExcluded || c.isDeleted).toBe(false);
      expect([c.primaryMuscle, ...c.secondaryMuscles]).toContain(ex.primaryMuscle);
    }
    // The same muscle first: helping along is second best
    const own = list.map((c) => c.primaryMuscle === ex.primaryMuscle);
    expect(own.indexOf(false) === -1 || !own.slice(own.indexOf(false)).includes(true)).toBe(true);
  });

  it('never offers what this gym does not have, what is locked or deleted', () => {
    for (const ex of all) {
      const [first] = candidates(ex);
      if (!first) continue;
      const without = { allExercises: all.map((e) => (e.id === first.id ? { ...e, isExcluded: true } : e)) };
      const gone = { allExercises: all.map((e) => (e.id === first.id ? { ...e, isDeleted: true } : e)) };
      const gym = { gymProfile: gymWith({ exerciseOverrides: { [first.id]: { available: false } } }) };
      for (const o of [without, gone, gym]) expect(candidates(ex, o).map((e) => e.id)).not.toContain(first.id);
    }
  });

  it('warns before tiring a muscle the skipped exercise needs, and only then', () => {
    for (const skipped of all) {
      for (const { exercise, preFatigueWarning } of evaluatePullForwardOptions({
        skippedExercise: skipped,
        laterExercises: all.filter((e) => e.id !== skipped.id).map((e) => ({ planDayExerciseId: e.id, exercise: e })),
      })) {
        const needs = [skipped.primaryMuscle, ...skipped.secondaryMuscles];
        const tires = [exercise.primaryMuscle, ...exercise.secondaryMuscles].some((m) => needs.includes(m));
        expect(Boolean(preFatigueWarning)).toBe(skipped.isCompound && tires);
      }
    }
  });

  it('offers to change the plan after the same swap three times in a row', () => {
    const repeated = (done: string[]) => {
      const { sessions } = history(done.map(() => ({ kg: 20, reps: [8] })));
      const logs = done.map((exerciseId, i) => ({ ...log(1, 20, 8, undefined, `s${i}`), exerciseId }));
      const current = logs.filter((l) => l.sessionId === `s${done.length - 1}`);
      return detectRepeatedSwaps({ currentSessionLogs: current, allSetLogs: logs, sessionsById: sessions }).length;
    };
    expect(repeated(['x', 'x'])).toBe(0);
    expect(repeated(['x', 'x', 'x'])).toBe(1);
    expect(repeated(['x', 'x', 'e', 'x'])).toBe(0);
    expect(repeated(['x', 'x', 'y', 'x', 'x'])).toBe(0);
    expect(repeated(['x', 'x', 'x', 'e'])).toBe(0);
  });
});

/** Leg press, three sets a week, reserve 2, 2 and 1 every time. Only what is named differs. */
describe('one set passes ten repetitions: that is no loss', () => {
  type SetOf = [kg: number, reps: number, rir?: number];
  const same: SetOf[] = [[120, 11, 2], [120, 10, 2], [120, 9, 1]];
  const run = (...workouts: SetOf[][]) => {
    const sessions = new Map<string, WorkoutSession>();
    const logs = workouts.flatMap((sets, i) => {
      const id = `w${i}`;
      const dateUtc = new Date(Date.UTC(2026, 11, 22 - (workouts.length - 1 - i) * 7, 17)).toISOString();
      sessions.set(id, { id, type: 'gym', dateUtc, completedAt: dateUtc, isDeload: false, isDeleted: false, updatedAt: '' });
      return sets.map(([kg, reps, rir], k) => log(k + 1, kg, reps, rir, id));
    });
    return analyzeExerciseTrend('e', logs, sessions, new Date(Date.UTC(2026, 11, 29, 12)));
  };

  it('two sets with one more, the last one lighter', () => {
    const t = run(same, same, [[120, 12, 2], [120, 11, 2], [110, 10, 1]]);
    expect(t.status).toBe('progressing');
    // By hand: 120 × (1 + 13 / 30) and 120 × (1 + 14 / 30)
    expect(t.points.map((p) => [p.bestWeightKg, p.bestReps, p.bestE1rm])).toEqual([[120, 11, 172], [120, 11, 172], [120, 12, 176]]);
  });
  it('every set with one more', () => {
    expect(run(same, same, [[120, 12, 2], [120, 11, 2], [120, 10, 1]]).status).toBe('progressing');
  });
  it('a real loss is seen, however much was left', () => {
    const less: SetOf[] = [[120, 9, 1], [120, 8, 1], [120, 7, 1]];
    expect(run(same, same, same, less, less).status).toBe('falling');
    // Fewer repetitions with as many more in reserve: stopped earlier, not weaker
    const easy: SetOf[] = [[120, 9, 3], [120, 8, 3], [120, 7, 3]];
    expect(run([[120, 11, 1]], [[120, 11, 1]], [[120, 11, 1]], easy, easy).status).not.toBe('falling');
  });
  it('the same with less and less in reserve is not called less: people guess that by about one', () => {
    const t = run([[120, 10, 3]], [[120, 10, 3]], [[120, 10, 2]], [[120, 10, 1]], [[120, 10, 0]]);
    expect(t.status).toBe('progressing');
    expect(t.message).toBeUndefined();
  });
  it('the reserve of another set says nothing about the effort', () => {
    // The first set has always more left than the last one
    const once: SetOf[] = [[120, 10, 2], [120, 9], [120, 8]];
    const then: SetOf[] = [[120, 10], [120, 9], [120, 8, 0]];
    expect(run(once, once, once, then, then).status).not.toBe('falling');
  });
});
