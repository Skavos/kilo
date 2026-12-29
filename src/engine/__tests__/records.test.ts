import { describe, expect, it } from 'vitest';
import type { Exercise, SetLog, WorkoutSession } from '../../types/domain';
import { generateSilverLinings } from '../plateau';
import { gainOf, recordSet, standingRecord, weightToBeat } from '../records';
import { baseExercise, log } from './arbitraries';

type SetOf = [kg: number, reps: number];
type Day = { sets: SetOf[]; gym?: string; deload?: boolean; deleted?: boolean };

/** One workout every three days, the first on the 1st of June */
function diary(exercise: Exercise, days: (SetOf[] | Day)[]) {
  const sessionsById = new Map<string, WorkoutSession>();
  const setLogs: SetLog[] = [];
  days.forEach((d, n) => {
    const day: Day = Array.isArray(d) ? { sets: d } : d;
    const id = `s${n}`;
    const dateUtc = new Date(2026, 5, 1 + n * 3, 18).toISOString();
    sessionsById.set(id, {
      id, dateUtc, type: 'gym', isDeload: Boolean(day.deload), completedAt: dateUtc, updatedAt: '', isDeleted: Boolean(day.deleted),
      gymProfileId: day.gym ?? 'gym-default',
    });
    day.sets.forEach(([kg, reps], i) => setLogs.push({ ...log(i + 1, kg, reps, undefined, id), exerciseId: exercise.id }));
  });
  return { exercise, sessionsById, setLogs };
}
const barbell: Exercise = { ...baseExercise, id: 'bench', name: 'Bankdrücken (Langhantel)' };
const machine: Exercise = { ...baseExercise, id: 'press', name: 'Brustpresse (Maschine)' };
const helped: Exercise = { ...baseExercise, id: 'ex-assisted-pullup', name: 'Klimmzug unterstützt' };

describe('a record', () => {
  it('needs three workouts before it, and is heavier than all of them', () => {
    expect(weightToBeat(diary(barbell, [[[60, 8]], [[65, 8]]]))).toBeUndefined();
    const toBeat = weightToBeat(diary(barbell, [[[60, 8]], [[70, 5]], [[65, 8]]]));
    expect(toBeat).toBe(70);
    expect(recordSet(barbell, [{ weightKg: 70, reps: 12 }], toBeat)).toBeUndefined();
    expect(recordSet(barbell, [{ weightKg: 72.5, reps: 1 }], toBeat)).toEqual({ weightKg: 72.5, reps: 1 });
    expect(recordSet(barbell, [{ weightKg: 72.5, reps: 1 }], undefined)).toBeUndefined();
  });
  it('is one set, the first with the heaviest weight', () => {
    const sets = [{ n: 1, weightKg: 72.5, reps: 8 }, { n: 2, weightKg: 75, reps: 6 }, { n: 3, weightKg: 75, reps: 7 }];
    expect(recordSet(barbell, sets, 70)!.n).toBe(2);
  });
  it('is never a weight that did not move, neither now nor before', () => {
    const d = diary(barbell, [[[60, 8]], [[60, 8], [90, 0]], [[60, 9]]]);
    expect(weightToBeat(d)).toBe(60);
    expect(recordSet(barbell, [{ weightKg: 90, reps: 0 }], 60)).toBeUndefined();
  });
  it('deleted workouts, warm-ups and deloads are not in it', () => {
    const d = diary(barbell, [[[60, 8]], [[60, 8]], { sets: [[100, 8]], deleted: true }, { sets: [[40, 8]], deload: true }]);
    expect(weightToBeat(d)).toBeUndefined();
    const e = diary(barbell, [[[60, 8]], [[60, 8]], [[60, 8]]]);
    e.setLogs.push({ ...log(9, 200, 5, undefined, 's0'), exerciseId: 'bench', setType: 'warmup' });
    expect(weightToBeat(e)).toBe(60);
  });
  it('a machine belongs to its gym, a barbell weighs the same everywhere', () => {
    const days: Day[] = [
      { sets: [[60, 8]] }, { sets: [[60, 8]] }, { sets: [[60, 8]] },
      { sets: [[100, 8]], gym: 'other' }, { sets: [[100, 8]], gym: 'other' },
    ];
    expect(weightToBeat({ ...diary(machine, days), gymProfileId: 'gym-default' })).toBe(60);
    expect(weightToBeat({ ...diary(machine, days), gymProfileId: 'other' })).toBeUndefined();
    expect(weightToBeat({ ...diary(barbell, days), gymProfileId: 'gym-default' })).toBe(100);
  });
  it('with a machine that helps it is the least help, and none at all is the best', () => {
    const toBeat = weightToBeat(diary(helped, [[[40, 8]], [[35, 8]], [[45, 8]]]));
    expect(toBeat).toBe(35);
    expect(recordSet(helped, [{ weightKg: 40, reps: 12 }], toBeat)).toBeUndefined();
    expect(recordSet(helped, [{ weightKg: 5, reps: 3 }, { weightKg: 0, reps: 1 }], toBeat)).toEqual({ weightKg: 0, reps: 1 });
  });
  it('a day entered afterwards is compared with what was before it', () => {
    const d = diary(barbell, [[[60, 8]], [[60, 8]], [[60, 8]], [[80, 8]]]);
    expect(weightToBeat({ ...d, before: d.sessionsById.get('s3')!.dateUtc })).toBe(60);
    expect(weightToBeat(d)).toBe(80);
  });
  it('the one that stands is the last one set, not a weight from the first weeks', () => {
    expect(standingRecord(diary(barbell, [[[60, 8]], [[80, 8]], [[60, 8]], [[70, 8]]]))).toBeUndefined();
    const d = diary(barbell, [[[60, 8]], [[60, 8]], [[60, 8]], [[70, 8], [72.5, 6]], [[72.5, 9]], [[65, 8]]]);
    const r = standingRecord(d)!;
    expect([r.set.weightKg, r.set.reps, r.dateUtc]).toEqual([72.5, 6, d.sessionsById.get('s3')!.dateUtc]);
  });
});

describe('better than last time', () => {
  it.each([
    // [exercise, now, last time, what is said]
    [barbell, [70, 8], [60, 8], '+10 kg'],
    [barbell, [62.5, 5], [60, 12], '+2,5 kg'],
    [barbell, [60, 9], [60, 8], '+1 Wdh.'],
    [barbell, [60, 8], [60, 8], undefined],
    [barbell, [60, 7], [60, 8], undefined],
    [barbell, [55, 15], [60, 8], undefined],
    [barbell, [70, 0], [60, 8], undefined],
    [helped, [35, 8], [40, 8], '5 kg weniger Hilfe'],
    [helped, [45, 12], [40, 8], undefined],
    [helped, [40, 10], [40, 8], '+2 Wdh.'],
    [{ ...baseExercise, isBodyweight: true }, [0, 12], [0, 10], '+2 Wdh.'],
  ] as [Exercise, SetOf, SetOf, string | undefined][])('%#', (ex, [kg, reps], [kgBefore, repsBefore], said) =>
    expect(gainOf(ex, { weightKg: kg, reps }, { weightKg: kgBefore, reps: repsBefore })?.replace(/\u00a0/g, ' ')).toBe(said)
  );
  it('without a last time there is nothing to say', () => {
    expect(gainOf(barbell, { weightKg: 60, reps: 8 }, {})).toBeUndefined();
  });
});

describe('at the end of a workout', () => {
  const praise = (days: (SetOf[] | Day)[]) => {
    const { exercise, setLogs, sessionsById } = diary(barbell, days);
    const session = sessionsById.get(`s${days.length - 1}`)!;
    return generateSilverLinings({
      session, sessionLogs: setLogs.filter((l) => l.sessionId === session.id), historicalLogs: setLogs,
      exercisesById: new Map([[exercise.id, exercise]]), weeklyMuscleVolumes: [], sessionsById,
    }).map((h) => [h.gain?.replace(/\u00a0/g, ' '), Boolean(h.isRecord), h.detail]);
  };
  const three: SetOf[][] = [[[60, 8]], [[60, 9]], [[60, 10]]];
  it('a record is a record, and only the first time', () => {
    expect(praise([...three, [[70, 6]]])).toEqual([['70 kg', true, 'Rekord: 70 kg, vorher 60 kg']]);
    expect(praise([...three, [[70, 6]], [[70, 8]]])).toEqual([['+2 Wdh.', false, '2 Wiederholungen mehr als letztes Mal, mit 70 kg']]);
    expect(praise([...three, [[70, 6]], [[70, 6]]])).toEqual([]);
  });
  it('early on more weight is simply more weight', () => {
    expect(praise([[[60, 8]], [[70, 8]]])).toEqual([['+10 kg', false, '10 kg mehr als letztes Mal, jetzt 70 kg']]);
  });
  it('back at a weight from before a break is more than last time, but no record', () => {
    expect(praise([[[80, 8]], ...three, [[70, 8]]])[0]).toEqual(['+10 kg', false, '10 kg mehr als letztes Mal, jetzt 70 kg']);
  });
});
