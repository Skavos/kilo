import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { SetLog, WorkoutSession } from '../../types/domain';
import {
  comparableLogs,
  dependsOnGym,
  gymsOfExercise,
  isSameGym,
  latestReferenceLogs,
  trainingBreakDays,
  wasLifted,
} from '../lastSession';
import { analyzeExerciseTrend } from '../plateau';
import { baseExercise, log } from './arbitraries';

/** Which sets the next weight builds on. Checked against a slow, obvious version of the same rule. */

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 28, 18);

const session = fc.record({
  daysAgo: fc.integer({ min: 0, max: 200 }),
  gymProfileId: fc.constantFrom(undefined, 'A', 'B'),
  isDeload: fc.boolean(),
  isDeleted: fc.integer({ min: 0, max: 9 }).map((n) => n === 0),
  finished: fc.integer({ min: 0, max: 9 }).map((n) => n > 0),
  external: fc.integer({ min: 0, max: 9 }).map((n) => n === 0),
  sets: fc.array(
    fc.record({
      kg: fc.integer({ min: 1, max: 40 }).map((n) => n * 2.5),
      reps: fc.integer({ min: 0, max: 15 }),
      warmup: fc.integer({ min: 0, max: 4 }).map((n) => n === 0),
      deleted: fc.integer({ min: 0, max: 9 }).map((n) => n === 0),
      other: fc.integer({ min: 0, max: 4 }).map((n) => n === 0),
    }),
    { maxLength: 5 }
  ),
});

const history = fc
  .uniqueArray(session, { maxLength: 14, selector: (s) => s.daysAgo })
  .map((list) => {
    const sessions: WorkoutSession[] = list.map((s) => {
      const dateUtc = new Date(NOW.getTime() - s.daysAgo * DAY - 3_600_000).toISOString();
      return {
        id: `d${s.daysAgo}`, dateUtc, type: s.external ? 'external_load' : 'gym', gymProfileId: s.gymProfileId,
        isDeload: s.isDeload, completedAt: s.finished ? dateUtc : undefined, updatedAt: '', isDeleted: s.isDeleted,
      };
    });
    const setLogs: SetLog[] = list.flatMap((s) =>
      s.sets.map((x, i) => ({
        ...log(i + 1, x.kg, x.reps, undefined, `d${s.daysAgo}`),
        setType: x.warmup ? ('warmup' as const) : ('work' as const),
        isDeleted: x.deleted,
        exerciseId: x.other ? 'other' : 'e',
      }))
    );
    return { sessions, setLogs, sessionsById: new Map(sessions.map((s) => [s.id, s])) };
  });

const counts = (l: SetLog, s: WorkoutSession | undefined) =>
  !l.isDeleted && l.setType === 'work' && l.exerciseId === 'e' &&
  Boolean(s && !s.isDeleted && s.type === 'gym' && s.completedAt);

describe('the sets the next weight builds on', () => {
  it('come from one finished workout and nothing that counts is left out', () =>
    fc.assert(
      fc.property(history, fc.constantFrom(undefined, 'A', 'B'), ({ setLogs, sessionsById }, gymProfileId) => {
        const logs = latestReferenceLogs({ exerciseId: 'e', setLogs, sessionsById, gymProfileId }).filter(wasLifted);
        const usable = setLogs.filter((l) => l.reps > 0 && counts(l, sessionsById.get(l.sessionId)));
        if (usable.length === 0) {
          expect(logs).toEqual([]);
          return;
        }
        expect(new Set(logs.map((l) => l.sessionId)).size).toBe(1);
        const from = sessionsById.get(logs[0].sessionId)!;
        expect(logs.length).toBe(usable.filter((l) => l.sessionId === from.id).length);
        expect(logs.map((l) => l.setIndex)).toEqual(logs.map((l) => l.setIndex).sort((a, b) => a - b));

        // The obvious rule: this gym if it was ever trained there, no deload unless there is nothing else
        const here = usable.filter((l) => isSameGym(sessionsById.get(l.sessionId), gymProfileId));
        const pool = (here.length > 0 ? here : usable).map((l) => sessionsById.get(l.sessionId)!);
        if (here.length > 0) expect(isSameGym(from, gymProfileId)).toBe(true);
        const newest = (list: WorkoutSession[]) => list.map((s) => s.dateUtc).sort().pop() ?? '';
        const normal = newest(pool.filter((s) => !s.isDeload));
        const deload = newest(pool.filter((s) => s.isDeload));
        if (!from.isDeload) expect(from.dateUtc).toBe(normal);
        else {
          expect(from.dateUtc).toBe(deload);
          if (normal) expect(new Date(deload).getTime() - new Date(normal).getTime()).toBeGreaterThan(27 * DAY);
        }
      })
    ));

  it('a failed attempt counts until that weight or more was lifted, or a later workout took its place', () =>
    fc.assert(
      fc.property(history, ({ setLogs, sessionsById }) => {
        const got = latestReferenceLogs({ exerciseId: 'e', setLogs, sessionsById });
        const firstFailed = got.findIndex((l) => !wasLifted(l));
        if (firstFailed >= 0) expect(got.slice(firstFailed).some(wasLifted)).toBe(false); // always behind
        const all = setLogs.filter((l) => counts(l, sessionsById.get(l.sessionId)));
        const at = (l: SetLog) => new Date(sessionsById.get(l.sessionId)!.dateUtc).getTime() + l.setIndex;
        const base = got.find(wasLifted);
        const since = base ? new Date(sessionsById.get(base.sessionId)!.dateUtc).getTime() : 0;
        const expected = all.filter(
          (f) => !wasLifted(f) && !sessionsById.get(f.sessionId)!.isDeload && at(f) > since &&
            !all.some((l) => wasLifted(l) && !sessionsById.get(l.sessionId)!.isDeload && l.weightKg >= f.weightKg && at(l) > at(f))
        );
        expect(got.filter((l) => !wasLifted(l)).map((l) => l.id).sort()).toEqual(expected.map((l) => l.id).sort());
      })
    ));

  it('do not depend on the order in which the sets are stored', () =>
    fc.assert(
      fc.property(history, ({ setLogs, sessionsById }) => {
        const get = (list: SetLog[]) => latestReferenceLogs({ exerciseId: 'e', setLogs: list, sessionsById }).map((l) => l.id);
        expect(get([...setLogs].reverse())).toEqual(get(setLogs));
      })
    ));

  it('a break is the longest stretch without any workout since then', () =>
    fc.assert(
      fc.property(history, ({ sessions, setLogs, sessionsById }) => {
        const logs = latestReferenceLogs({ exerciseId: 'e', setLogs, sessionsById });
        const days = trainingBreakDays(logs, sessionsById, NOW);
        if (logs.length === 0) {
          expect(days).toBe(0);
          return;
        }
        const since = Number(logs[0].sessionId.slice(1));
        const trained = new Set(
          sessions.filter((s) => !s.isDeleted && s.type === 'gym' && s.completedAt).map((s) => Number(s.id.slice(1)))
        );
        let longest = 0;
        let run = 0;
        for (let d = since - 1; d >= 0; d--) {
          run += 1;
          longest = Math.max(longest, run);
          if (trained.has(d)) run = 0;
        }
        expect(days).toBe(longest);
      })
    ));
});

describe('strength over time stays in one gym', () => {
  const machine = { ...baseExercise, name: 'Brustpresse (Maschine)' };
  const barbell = { ...baseExercise, name: 'Bankdrücken (Langhantel)' };

  it('a machine is compared with itself, a barbell with every barbell', () =>
    fc.assert(
      fc.property(history, ({ setLogs, sessionsById }) => {
        const gyms = gymsOfExercise(machine, setLogs, sessionsById);
        const used = new Set(
          comparableLogs(machine, setLogs, sessionsById).map((l) => sessionsById.get(l.sessionId)?.gymProfileId).filter(Boolean)
        );
        expect(gyms.length === 0 || used.size <= 1).toBe(true);
        expect(comparableLogs(barbell, setLogs, sessionsById)).toBe(setLogs);
        expect(gymsOfExercise(barbell, setLogs, sessionsById)).toEqual([]);
      })
    ));

  it('a gym whose machine shows less never looks like losing strength', () => {
    // Steady at home, then another gym now and then, where the same strength is a smaller number
    const kg: Record<number, number> = { 42: 80, 35: 80, 28: 82.5, 21: 82.5, 14: 85, 4: 60, 2: 57.5 };
    const days = Object.keys(kg).map(Number).sort((a, b) => b - a);
    const sessions = days.map((d): WorkoutSession => {
      const dateUtc = new Date(NOW.getTime() - d * DAY).toISOString();
      return {
        id: `s${d}`, dateUtc, type: 'gym', gymProfileId: d < 7 ? 'other' : 'home', isDeload: false,
        completedAt: dateUtc, updatedAt: '', isDeleted: false,
      };
    });
    const setLogs = days.flatMap((d) => [1, 2, 3].map((n) => log(n, kg[d], 10, undefined, `s${d}`)));
    const sessionsById = new Map(sessions.map((s) => [s.id, s]));
    expect(dependsOnGym(machine)).toBe(true);
    const status = (logs: SetLog[]) => analyzeExerciseTrend('e', logs, sessionsById, NOW).status;
    expect(status(setLogs)).toBe('fatigue_regression'); // all gyms in one pot: a false alarm
    expect(status(comparableLogs(machine, setLogs, sessionsById))).not.toBe('fatigue_regression');
    expect(gymsOfExercise(machine, setLogs, sessionsById)).toEqual(['other', 'home']);
    expect(status(comparableLogs(machine, setLogs, sessionsById, 'home'))).not.toBe('fatigue_regression');
  });
});
