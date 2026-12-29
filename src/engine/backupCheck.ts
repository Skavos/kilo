import type { FullBackupPayload } from './fitnotesImport';

/** other: not from Kilo. newer: from a later version. damaged: something in it is missing or doubled */
export type BackupProblem = 'other' | 'newer' | 'damaged';

export class BackupError extends Error {
  constructor(readonly problem: BackupProblem, detail: string) {
    super(`Ungültige Sicherung: ${detail}`);
  }
}

const VERSION = 1;
const TABLES = ['exercises', 'gymProfiles', 'plans', 'planDays', 'workoutSessions', 'setLogs', 'settings'] as const;
type Row = Record<string, unknown>;

const isText = (v: unknown) => typeof v === 'string' && v !== '';
const isAmount = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** What a row needs so that Kilo can show it and calculate with it. Everything else may be missing in old files */
const NEEDS: Partial<Record<(typeof TABLES)[number], (row: Row) => boolean>> = {
  exercises: (r) => isText(r.name),
  planDays: (r) =>
    isText(r.planId) && Array.isArray(r.exercises) && r.exercises.every((e: Row | null) => isText(e?.id) && isText(e?.exerciseId)),
  workoutSessions: (r) => isText(r.type) && Number.isFinite(Date.parse(String(r.dateUtc))),
  setLogs: (r) => isText(r.sessionId) && isText(r.exerciseId) && isAmount(r.weightKg) && isAmount(r.reps),
};

/** Looks at everything before anything is replaced. Throws, and then nothing on the phone has changed. */
export function checkBackup(file: Partial<FullBackupPayload> | undefined): FullBackupPayload {
  if (!file || typeof file !== 'object' || !TABLES.some((t) => Array.isArray(file[t]))) {
    throw new BackupError('other', 'keine Tabellen');
  }
  // Every file ever written has a number, the common ones from Klarheit too. Without one: read as the first
  if (typeof file.schemaVersion === 'number' && file.schemaVersion > VERSION) {
    throw new BackupError('newer', `Version ${file.schemaVersion}`);
  }
  for (const table of TABLES) {
    const rows = file[table] as unknown;
    if (!Array.isArray(rows)) throw new BackupError('damaged', `${table} fehlt`);
    const ids = new Set<unknown>();
    for (const row of rows as (Row | null)[]) {
      if (!row || typeof row !== 'object' || !isText(row.id)) throw new BackupError('damaged', `${table} ohne Kennung`);
      // Stored one over the other, all but the last would be lost without a word
      if (ids.has(row.id)) throw new BackupError('damaged', `${table} doppelt`);
      ids.add(row.id);
      if (NEEDS[table]?.(row) === false) throw new BackupError('damaged', `${table} unvollständig`);
    }
    // Rows are only ever marked as deleted, so these two are never empty
    if (rows.length === 0 && ['exercises', 'gymProfiles'].includes(table)) throw new BackupError('damaged', `${table} leer`);
    if (table === 'settings' && !ids.has('default')) throw new BackupError('damaged', 'keine Einstellungen');
  }
  return file as FullBackupPayload;
}

/**
 * Entries that point to something the file does not hold. They are harmless and may be all that is
 * left of a history, so the file still loads, but nobody should believe that it is complete.
 */
export function countLooseEnds(file: FullBackupPayload): number {
  const ids = (rows: readonly { id: string }[]) => new Set(rows.map((r) => r.id));
  const [exercises, gyms, plans, sessions] = [file.exercises, file.gymProfiles, file.plans, file.workoutSessions].map(ids);
  return (
    file.setLogs.filter((l) => !sessions.has(l.sessionId) || !exercises.has(l.exerciseId)).length +
    file.workoutSessions.filter((s) => s.gymProfileId !== undefined && !gyms.has(s.gymProfileId)).length +
    file.planDays.filter((d) => !plans.has(d.planId) || d.exercises.some((e) => !exercises.has(e.exerciseId))).length
  );
}
