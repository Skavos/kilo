import 'fake-indexeddb/auto';
import * as fc from 'fast-check';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  commitFitNotesImport,
  describeBackup,
  exportDatabaseAsJson,
  exportSetLogsAsCsv,
  parseFitNotesCsv,
  restoreDatabaseFromJson,
} from '../../engine/fitnotesImport';
import { countLooseEnds } from '../../engine/backupCheck';
import '../../engine/__tests__/arbitraries';
import type { SetLog, WorkoutSession } from '../../types/domain';
import { db } from '../database';
import { seedDatabaseIfEmpty } from '../seed';

/** Nothing gets lost: into a file and back, from a damaged file, from the very first version. */

const RUNS = { numRuns: Math.min(40, Number(process.env.CASES ?? 40)) };
const TABLES = ['exercises', 'gymProfiles', 'plans', 'planDays', 'workoutSessions', 'setLogs', 'settings'] as const;
const everything = async () =>
  Object.fromEntries(
    await Promise.all(TABLES.map(async (t) => [t, (await db.table(t).toArray()).sort((a, b) => a.id.localeCompare(b.id))]))
  );
/** The time of the backup itself is noted in the file, everything else has to be the same */
const withoutStamp = (all: Record<string, { lastBackupAt?: string }[]>) => ({
  ...all,
  settings: all.settings.map((s) => ({ ...s, lastBackupAt: undefined })),
});

const text = fc.string({ unit: 'grapheme', maxLength: 30 });
const history = fc.array(
  fc.record({
    session: fc.record({
      id: fc.uuid(), dateUtc: fc.date({ min: new Date(2020, 0), max: new Date(2030, 0), noInvalidDate: true }).map((d) => d.toISOString()),
      type: fc.constantFrom('gym' as const, 'external_load' as const), planDayName: text, isDeload: fc.boolean(),
      updatedAt: fc.constant(''), isDeleted: fc.boolean(), completedAt: fc.option(fc.constant('2026-01-01T10:00:00.000Z'), { nil: undefined }),
    }),
    sets: fc.array(
      fc.record({
        id: fc.uuid(), exerciseId: fc.constantFrom('ex-lat-pulldown', 'ex-leg-press'), setIndex: fc.nat(5),
        setType: fc.constantFrom('work' as const, 'warmup' as const), weightKg: fc.nat(800).map((n) => n / 4), reps: fc.nat(30),
        rir: fc.option(fc.nat(3), { nil: undefined }), e1rmEst: fc.nat(300), sessionNote: fc.option(text, { nil: undefined }),
        updatedAt: fc.constant(''), isDeleted: fc.boolean(),
      }),
      { maxLength: 6 }
    ),
  }),
  { maxLength: 8 }
);
const fill = async (list: { session: WorkoutSession; sets: Omit<SetLog, 'sessionId' | 'plannedExerciseId'>[] }[]) => {
  await Promise.all(TABLES.map((t) => db.table(t).clear()));
  await seedDatabaseIfEmpty();
  await db.workoutSessions.bulkPut(list.map((x) => x.session));
  await db.setLogs.bulkPut(
    list.flatMap((x) => x.sets.map((s) => ({ ...s, sessionId: x.session.id, plannedExerciseId: s.exerciseId })))
  );
};

describe('a backup', () => {
  beforeEach(async () => {
    await db.open();
  });

  it('brings back every workout, every set, every note, word for word', () =>
    fc.assert(
      fc.asyncProperty(history, async (list) => {
        await fill(list);
        const before = await everything();
        const file = await exportDatabaseAsJson();
        expect(describeBackup(file)?.workouts).toBe(
          list.filter((x) => x.session.type === 'gym' && x.session.completedAt && !x.session.isDeleted).length
        );
        await fill([]);
        await restoreDatabaseFromJson(file);
        expect(withoutStamp(await everything())).toEqual(withoutStamp(before));
      }),
      RUNS
    ));

  it('that is damaged changes nothing', () =>
    fc.assert(
      fc.asyncProperty(history, fc.constantFrom(...TABLES), fc.nat(5), async (list, table, kind) => {
        await fill(list);
        const file = await exportDatabaseAsJson();
        const before = await everything();
        const broken = [
          () => file.slice(0, Math.floor(file.length / 2)),
          () => JSON.stringify({ ...JSON.parse(file), [table === 'gymProfiles' ? 'plans' : table]: undefined }),
          () => JSON.stringify({ ...JSON.parse(file), settings: [] }),
          () => 'null',
          () => '',
          () => JSON.stringify({ ...JSON.parse(file), workoutSessions: 'x' }),
        ][kind]();
        await expect(restoreDatabaseFromJson(broken)).rejects.toThrow();
        expect(await everything()).toEqual(before);
      }),
      RUNS
    ));

  it('with a row that cannot be stored changes nothing either', async () => {
    await fill([]);
    const before = await everything();
    const file = JSON.parse(await exportDatabaseAsJson());
    file.setLogs = [{ weightKg: 60 }]; // no id
    await expect(restoreDatabaseFromJson(JSON.stringify(file))).rejects.toThrow();
    expect(await everything()).toEqual(before);
  });

  /** Files that can be read but would quietly cost something. Each one alone, and nothing may change */
  it('with something missing or doubled is refused, and says what kind of file it is', async () => {
    await fill([]);
    const gym = (await db.gymProfiles.toArray())[0].id;
    const session = { id: 's', dateUtc: '2026-01-05T17:00:00.000Z', type: 'gym' as const, gymProfileId: gym, isDeload: false, updatedAt: '', isDeleted: false };
    const log = (id: string) => ({
      id, sessionId: 's', exerciseId: 'ex-leg-press', plannedExerciseId: 'ex-leg-press', setIndex: 1, setType: 'work' as const,
      weightKg: 60, reps: 8, e1rmEst: 76, updatedAt: '', isDeleted: false,
    });
    await db.workoutSessions.put(session);
    await db.setLogs.bulkPut(['a', 'b', 'c'].map(log));
    const good = JSON.parse(await exportDatabaseAsJson());
    const before = await everything();
    const cases: [string, object, string][] = [
      ['three sets with one id', { setLogs: [log('a'), log('a'), log('a')] }, 'damaged'],
      ['no gyms', { gymProfiles: undefined }, 'damaged'],
      ['an empty list of gyms', { gymProfiles: [] }, 'damaged'],
      ['a set without a weight', { setLogs: [{ ...log('a'), weightKg: null }] }, 'damaged'],
      ['a weight as text', { setLogs: [{ ...log('a'), weightKg: '60' }] }, 'damaged'],
      ['a workout without a date', { workoutSessions: [{ ...session, dateUtc: undefined }] }, 'damaged'],
      ['a day without its exercises', { planDays: [{ ...good.planDays[0], exercises: undefined }] }, 'damaged'],
      ['a hole in a list', { plans: [null] }, 'damaged'],
      ['a later version', { schemaVersion: 2 }, 'newer'],
    ];
    for (const [name, change, problem] of cases) {
      await expect(restoreDatabaseFromJson(JSON.stringify({ ...good, ...change })), name).rejects.toMatchObject({ problem });
      expect(await everything(), name).toEqual(before);
    }
    await expect(restoreDatabaseFromJson('{"format":"tresor-sicherung","apps":{}}')).rejects.toMatchObject({ problem: 'other' });

    // Old files without a number, a common file, and one with a set whose workout is lost: all still load
    const common = { format: 'tresor-sicherung', version: 1, apps: { kilo: { ...good, schemaVersion: undefined } } };
    await restoreDatabaseFromJson(JSON.stringify(common));
    expect(withoutStamp(await everything())).toEqual(withoutStamp(before));
    expect(countLooseEnds(good)).toBe(0);
    const lost = { ...good, workoutSessions: [] };
    expect(countLooseEnds(lost)).toBe(3);
    await restoreDatabaseFromJson(JSON.stringify(lost));
    expect(await db.setLogs.count()).toBe(3);
  });

  it('starting the app again never changes the plan or the history', async () => {
    await fill([]);
    const before = await everything();
    await seedDatabaseIfEmpty();
    await seedDatabaseIfEmpty();
    expect(await everything()).toEqual(before);
  });
});

describe('the list as CSV', () => {
  it('has one line for each set, whatever is written in the notes', () =>
    fc.assert(
      fc.asyncProperty(history, async (list) => {
        await fill(list);
        const sets = list.flatMap((x) => x.sets).filter((s) => !s.isDeleted).length;
        // A line break inside quotes belongs to the note
        const lines = (await exportSetLogsAsCsv()).replace(/"(?:[^"]|"")*"/g, 'x').split('\n');
        expect(lines).toHaveLength(sets + 1);
        for (const l of lines) expect(l.split(',')).toHaveLength(12);
      }),
      RUNS
    ));
});

describe('taking over from FitNotes', () => {
  const csv = [
    'Date,Exercise,Category,Weight,Weight Unit,Reps,Distance,Distance Unit,Time,Comment',
    '2026-01-05,Lat Pulldown,Back,60,kgs,10,,,,"schwer, aber gut"',
    '2026-01-05,Lat Pulldown,Back,60,kgs,8,,,,',
    '2026-01-07,Leg Press,Legs,220.5,lbs,12,,,,',
    '2026-01-07,Leg Press,Legs,100,kgs,0,,,,',
    'kaputt',
  ].join('\n');

  it('the same file twice counts once', async () => {
    await fill([]);
    const parsed = parseFitNotesCsv(csv, await db.exercises.toArray());
    expect(parsed.rows).toHaveLength(3);
    expect(parsed.skippedRows).toBe(2);
    expect(parsed.rows[2].weightKg).toBe(100);
    const mapping = Object.fromEntries(parsed.uniqueExerciseNames.map((n) => [n, parsed.autoMapping[n] ?? ('CREATE_CUSTOM' as const)]));
    const commit = () => commitFitNotesImport({ rows: parsed.rows, mapping, confirmedWarmupRowIndices: new Set() });
    expect(await commit()).toMatchObject({ sessionsCreated: 2, setsCreated: 3 });
    const before = await everything();
    expect(await commit()).toMatchObject({ sessionsCreated: 0, setsCreated: 0 });
    expect(await everything()).toEqual(before);
    expect((await db.setLogs.toArray()).some((l) => l.sessionNote === 'schwer, aber gut')).toBe(true);
  });

  const take = async (rows: string[]) => {
    const parsed = parseFitNotesCsv([csv.split('\n')[0], ...rows].join('\n'), await db.exercises.toArray());
    const mapping = Object.fromEntries(parsed.uniqueExerciseNames.map((n) => [n, parsed.autoMapping[n] ?? ('CREATE_CUSTOM' as const)]));
    return commitFitNotesImport({ rows: parsed.rows, mapping, confirmedWarmupRowIndices: new Set() });
  };

  it('keeps a quoted note across line breaks without reading it as another set', async () => {
    await fill([]);
    await take(['2026-01-05,Lat Pulldown,Back,60,kgs,10,,,,"Sitz 3\nGriff ""breit"", langsam"']);
    expect((await db.setLogs.toArray()).map((l) => l.sessionNote)).toEqual(['Sitz 3\nGriff "breit", langsam']);
  });

  it('rejects impossible dates before they can make a backup unreadable', () => {
    const dates = ['2026-13-01', '2026-02-29', '2024-02-29'];
    const parsed = parseFitNotesCsv([csv.split('\n')[0], ...dates.map((d) => `${d},Lat Pulldown,Back,60,kgs,10,,,,`)].join('\n'), []);
    expect(parsed.rows.map((r) => r.date)).toEqual(['2024-02-29']);
    expect(parsed.skippedRows).toBe(2);
  });

  it('two windows taking over the same day store it just once', async () => {
    await fill([]);
    const rows = ['2026-01-05,Spider Curls,Bizeps,20,kgs,10,,,,'];
    const results = await Promise.all([take(rows), take(rows)]);
    expect(results.map((r) => r.daysKept).sort()).toEqual([0, 1]);
    expect(await db.workoutSessions.count()).toBe(1);
    expect(await db.setLogs.count()).toBe(1);
    expect(await db.exercises.filter((e) => e.name === 'Spider Curls').count()).toBe(1);
  });

  it('a day that has grown since stays as it is, and that is said: what was deleted in Kilo must not come back', async () => {
    await fill([]);
    const lat = (reps: number) => `2026-01-05,Lat Pulldown,Back,60,kgs,${reps},,,,`;
    expect(await take([lat(10), lat(8)])).toMatchObject({ sessionsCreated: 1, daysKept: 0 });
    const wrong = (await db.setLogs.toArray()).find((l) => l.reps === 8)!;
    await db.setLogs.update(wrong.id, { isDeleted: true });
    expect(await take([lat(10), lat(8), lat(7), '2026-01-08,Lat Pulldown,Back,60,kgs,9,,,,'])).toMatchObject({
      sessionsCreated: 1, setsCreated: 1, daysKept: 1,
    });
    expect((await db.setLogs.toArray()).filter((l) => !l.isDeleted).map((l) => l.reps).sort()).toEqual([10, 9]);
  });

  it('an unknown exercise becomes one of its own, once, with its muscle', async () => {
    await fill([]);
    const rows = [
      '2026-01-05,Spider Curls,Bizeps,20,kgs,10,,,,', '2026-01-05,Donkey Calf Raise,Meine,80,kgs,12,,,,', '2026-01-05,Zirkel,,10,kgs,12,,,,',
    ];
    expect(await take(rows)).toMatchObject({ sessionsCreated: 1, setsCreated: 3, exercisesCreated: 3 });
    const own = async () => Object.fromEntries((await db.exercises.toArray()).filter((e) => e.isCustom).map((e) => [e.name, e.primaryMuscle]));
    expect(await own()).toMatchObject({ 'Spider Curls': 'Bizeps', 'Donkey Calf Raise': 'Waden' });
    // The next export knows them already
    expect(await take(rows.map((r) => r.replace('01-05', '01-06')))).toMatchObject({ setsCreated: 3, exercisesCreated: 0 });
    expect(Object.keys(await own())).toHaveLength(3);
  });
});

describe('from the first version of the database', () => {
  it('nothing is lost, only names become German', async () => {
    db.close();
    await Dexie.delete('kilo-strength-db');
    const old = new Dexie('kilo-strength-db');
    old.version(1).stores({
      exercises: 'id, name, movementPattern, primaryMuscle, isExcluded, isDeleted, updatedAt',
      gymProfiles: 'id, name, isDeleted, updatedAt',
      plans: 'id, name, isActive, isDeleted, updatedAt',
      planDays: 'id, planId, orderIndex, isDeleted, updatedAt',
      workoutSessions: 'id, dateUtc, type, planDayId, completedAt, isDeleted, updatedAt',
      setLogs: 'id, sessionId, exerciseId, plannedExerciseId, setType, isDeleted, updatedAt',
      settings: 'id, updatedAt',
    });
    await old.table('exercises').bulkPut([
      { id: 'ex-lat-pulldown', name: 'Lat Pulldown', primaryMuscle: 'Rücken (Lat)', secondaryMuscles: ['Bizeps'], isCustom: false },
      { id: 'mine', name: 'Meine Übung', primaryMuscle: 'Quads', secondaryMuscles: ['Glutes'], isCustom: true },
    ]);
    await old.table('setLogs').bulkPut([{ id: 'l1', sessionId: 's1', exerciseId: 'mine', weightKg: 62.5, reps: 9 }]);
    await old.table('workoutSessions').put({ id: 's1', dateUtc: '2025-05-05T10:00:00.000Z', type: 'gym' });
    await old.table('settings').put({ id: 'default', pauseRanges: [{ id: 'p', reason: 'Deload' }] });
    old.close();

    await db.open();
    expect(await db.setLogs.toArray()).toEqual([{ id: 'l1', sessionId: 's1', exerciseId: 'mine', weightKg: 62.5, reps: 9 }]);
    expect(await db.workoutSessions.count()).toBe(1);
    expect(await db.exercises.get('mine')).toMatchObject({ name: 'Meine Übung', primaryMuscle: 'Oberschenkel vorn', secondaryMuscles: ['Gesäß'] });
    expect((await db.exercises.get('ex-lat-pulldown'))?.name).toBe('Latzug');
    expect((await db.settings.get('default'))?.pauseRanges[0].reason).toBe('Entlastung');
  });
});

describe('the plain pull-up, for whoever has Kilo already', () => {
  const pullup = () => db.exercises.get('ex-pullup');
  beforeEach(async () => {
    await db.open();
    await fill([]);
  });

  it('comes once, and after a restored older file', async () => {
    await db.exercises.delete('ex-pullup');
    const old = await exportDatabaseAsJson();
    await seedDatabaseIfEmpty();
    expect(await pullup()).toMatchObject({ name: 'Klimmzug', isBodyweight: true, isDeleted: false });
    await restoreDatabaseFromJson(old);
    expect(await pullup()).toBeUndefined();
    await seedDatabaseIfEmpty();
    expect(await pullup()).toBeDefined();
  });

  it('not again once it was deleted, and not next to an own one', async () => {
    await db.exercises.update('ex-pullup', { isDeleted: true, name: 'x' });
    await seedDatabaseIfEmpty();
    expect(await pullup()).toMatchObject({ isDeleted: true, name: 'x' });
    await db.exercises.delete('ex-pullup');
    await db.exercises.update('ex-ab-wheel', { name: 'Pull Up' });
    await seedDatabaseIfEmpty();
    expect(await pullup()).toBeUndefined();
  });
});
