import { createId, db, normalizeMuscleName, normalizePauseRange, nowIso } from '../db/database';
import { SEED_EXERCISE_NAMES, migrateSeedExerciseName } from '../db/exerciseNames';
import type {
  AppSettings,
  Exercise,
  GymProfile,
  Plan,
  PlanDay,
  SetLog,
  WorkoutSession,
} from '../types/domain';
import { checkBackup } from './backupCheck';
import { toLocalDateKey } from './externalLoad';
import { calculateRirAdjustedE1rm } from './plateau';

export interface ParsedFitNotesRow {
  rowIndex: number;
  date: string; // YYYY-MM-DD
  exerciseName: string;
  category: string;
  weightKg: number;
  originalUnit: string;
  reps: number;
  comment: string;
  isSuggestedWarmup: boolean;
}

export interface FitNotesParseResult {
  rows: ParsedFitNotesRow[];
  skippedRows: number;
  uniqueExerciseNames: string[];
  autoMapping: Record<string, string | null>; // csvName -> exerciseId | null
}

const LBS_TO_KG = 0.45359237;

/** A quoted note can span several lines. Only an unquoted newline ends a record. */
function parseCsv(line: string): string[][] {
  const records: string[][] = [];
  let result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if ((ch === ',' || ch === '\n') && !inQuotes) {
      result.push(current.trim());
      current = '';
      if (ch === '\n') {
        if (result.length > 1 || result[0]) records.push(result);
        result = [];
      }
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  if (result.length > 1 || result[0]) records.push(result);
  return records;
}

function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9äöüß]+/g, ' ')
    .trim();
}

const KNOWN_ALIASES: Record<string, string> = {
  'chest press': 'ex-chest-press-machine',
  'machine chest press': 'ex-chest-press-machine',
  'brustpresse': 'ex-chest-press-machine',
  'bench press': 'ex-barbell-bench-press',
  'barbell bench press': 'ex-barbell-bench-press',
  'overhead press': 'ex-overhead-press',
  'military press': 'ex-overhead-press',
  'lat pulldown': 'ex-lat-pulldown',
  'hammer curl': 'ex-db-hammer-curl',
  'dumbbell hammer curl': 'ex-db-hammer-curl',
  'lateral raise': 'ex-db-lateral-raise',
  'cable lateral raise': 'ex-lateral-cable-raise',
  'lateral cable raise': 'ex-lateral-cable-raise',
  'pallof press': 'ex-pallof-press',
  'crunch machine': 'ex-crunch-machine',
  'romanian deadlift': 'ex-romanian-deadlift',
  'rdl': 'ex-romanian-deadlift',
  'leg press': 'ex-leg-press',
  'seated leg curl': 'ex-seated-leg-curl',
  'lying leg curl': 'ex-lying-leg-curl',
  'standing calf raise': 'ex-standing-calf-raise',
  'leg extension': 'ex-leg-extension',
  'hip thrust': 'ex-hip-thrust',
  'seated cable row': 'ex-seated-cable-row',
  'rope pushdown': 'ex-rope-pushdown',
  'rope push down': 'ex-rope-pushdown',
  'triceps pushdown': 'ex-rope-pushdown',
  'face pull': 'ex-single-arm-face-pull',
  'pull up': 'ex-wide-pullup',
  'pullup': 'ex-wide-pullup',
  'wide pull up': 'ex-wide-pullup',
  'one arm pullup': 'ex-one-arm-pullup',
  'hack squat': 'ex-hack-squat',
  'seated machine fly': 'ex-seated-machine-fly',
  'pec deck': 'ex-seated-machine-fly',
};

// Old (often English) seed names keep matching FitNotes exports after the German rename
const LEGACY_SEED_ALIASES: Record<string, string> = Object.fromEntries(
  Object.entries(SEED_EXERCISE_NAMES).map(([id, { legacy }]) => [normalizeName(legacy), id])
);

export function parseFitNotesCsv(
  csvText: string,
  existingExercises: Exercise[]
): FitNotesParseResult {
  const lines = parseCsv(csvText.replace(/\r\n?/g, '\n'));

  if (lines.length < 2) {
    return { rows: [], skippedRows: 0, uniqueExerciseNames: [], autoMapping: {} };
  }

  const header = lines[0].map((h) => h.toLowerCase());
  const colIdx = {
    date: header.indexOf('date'),
    exercise: header.indexOf('exercise'),
    category: header.indexOf('category'),
    weight: header.indexOf('weight'),
    weightUnit: header.indexOf('weight unit'),
    reps: header.indexOf('reps'),
    comment: header.indexOf('comment'),
  };

  if (colIdx.date === -1 || colIdx.exercise === -1 || colIdx.reps === -1) {
    return {
      rows: [],
      skippedRows: lines.length - 1,
      uniqueExerciseNames: [],
      autoMapping: {},
    };
  }

  const rawRows: ParsedFitNotesRow[] = [];
  let skippedRows = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i];
    const date = cols[colIdx.date] ?? '';
    const exerciseName = cols[colIdx.exercise] ?? '';
    const category = colIdx.category >= 0 ? (cols[colIdx.category] ?? '') : '';
    const rawWeight = colIdx.weight >= 0 ? parseFloat((cols[colIdx.weight] ?? '0').replace(',', '.')) : 0;
    const unit = (colIdx.weightUnit >= 0 ? cols[colIdx.weightUnit] ?? 'kgs' : 'kgs').toLowerCase();
    const reps = parseInt(cols[colIdx.reps] ?? '', 10);
    const comment = colIdx.comment >= 0 ? (cols[colIdx.comment] ?? '') : '';

    const day = new Date(`${date}T12:00:00.000Z`);
    if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== date || !exerciseName || !Number.isFinite(reps) || reps <= 0) {
      skippedRows++;
      continue;
    }

    const safeWeight = Number.isFinite(rawWeight) && rawWeight >= 0 ? rawWeight : 0;
    const weightKg =
      unit.startsWith('lb')
        ? Math.round(safeWeight * LBS_TO_KG * 4) / 4
        : Number(safeWeight.toFixed(2));

    rawRows.push({
      rowIndex: i,
      date,
      exerciseName,
      category,
      weightKg,
      originalUnit: unit,
      reps,
      comment,
      isSuggestedWarmup: false,
    });
  }

  // Warm-up heuristic: < 75% of max weight for the same (date, exerciseName) session
  const groupMaxWeight = new Map<string, number>();
  for (const r of rawRows) {
    const key = `${r.date}__${r.exerciseName}`;
    const prev = groupMaxWeight.get(key) ?? 0;
    if (r.weightKg > prev) groupMaxWeight.set(key, r.weightKg);
  }

  for (const r of rawRows) {
    const key = `${r.date}__${r.exerciseName}`;
    const maxW = groupMaxWeight.get(key) ?? 0;
    if (maxW > 0 && r.weightKg > 0 && r.weightKg < maxW * 0.75) {
      r.isSuggestedWarmup = true;
    }
  }

  // Build auto-mapping
  const activeExercises = existingExercises.filter((e) => !e.isDeleted);
  const byNormalized = new Map<string, Exercise>();
  for (const ex of activeExercises) {
    byNormalized.set(normalizeName(ex.name), ex);
  }

  const uniqueExerciseNames = Array.from(new Set(rawRows.map((r) => r.exerciseName))).sort((a, b) =>
    a.localeCompare(b, 'de')
  );

  const autoMapping: Record<string, string | null> = {};
  for (const name of uniqueExerciseNames) {
    const norm = normalizeName(name);
    const direct = byNormalized.get(norm);
    if (direct) {
      autoMapping[name] = direct.id;
      continue;
    }
    const aliasId = KNOWN_ALIASES[norm] ?? LEGACY_SEED_ALIASES[norm];
    if (aliasId && activeExercises.some((e) => e.id === aliasId)) {
      autoMapping[name] = aliasId;
      continue;
    }
    autoMapping[name] = null;
  }

  return {
    rows: rawRows,
    skippedRows,
    uniqueExerciseNames,
    autoMapping,
  };
}

interface FitNotesImport {
  rows: ParsedFitNotesRow[];
  mapping: Record<string, string | 'CREATE_CUSTOM'>;
  confirmedWarmupRowIndices: Set<number>;
  /** Asked for only if there are several. The numbers of a machine belong to one gym. */
  gymProfileId?: string;
}

export async function commitFitNotesImport(params: FitNotesImport) {
  // Check for existing days under the same lock as the writes, also across two windows.
  return db.transaction('rw', [db.exercises, db.workoutSessions, db.setLogs], () => importDays(params));
}

async function importDays(params: FitNotesImport) {
  const { rows, mapping, confirmedWarmupRowIndices } = params;
  const ts = nowIso();

  const resolvedExerciseIdByName = new Map<string, string>();
  const newExercises: Exercise[] = [];

  for (const [csvName, target] of Object.entries(mapping)) {
    if (target === 'CREATE_CUSTOM') {
      const id = createId();
      const sampleRow = rows.find((r) => r.exerciseName === csvName);
      const isBw = sampleRow ? sampleRow.weightKg === 0 : false;
      newExercises.push({
        id,
        name: csvName,
        movementPattern: 'horizontal_push',
        isCompound: true,
        isBodyweight: isBw,
        primaryMuscle: mapFitNotesCategoryToMuscle(sampleRow?.category ?? '') ?? mapFitNotesCategoryToMuscle(csvName) ?? 'Brust',
        secondaryMuscles: [],
        sfrTier: 'medium',
        gripDemand: 'low',
        defaultRestSec: 120,
        minIncrementKg: isBw ? 0 : 2.5,
        isCustom: true,
        isExcluded: false,
        updatedAt: ts,
        isDeleted: false,
      });
      resolvedExerciseIdByName.set(csvName, id);
    } else if (target) {
      resolvedExerciseIdByName.set(csvName, target);
    }
  }

  // The same file (or a newer export) taken over again: days that are here already stay as they are. Adding only
  // what is new in them would bring back every set that was put right or deleted in Kilo since
  const importedDays = new Set(
    (await db.workoutSessions.toArray())
      .filter((s) => !s.isDeleted && s.planDayName === 'FitNotes Import')
      .map((s) => s.dateUtc.slice(0, 10))
  );

  // Group rows by date to create WorkoutSessions
  const byDate = new Map<string, ParsedFitNotesRow[]>();
  const kept = new Set<string>();
  for (const row of rows) {
    if (!resolvedExerciseIdByName.has(row.exerciseName)) continue;
    if (importedDays.has(row.date)) {
      kept.add(row.date);
      continue;
    }
    const arr = byDate.get(row.date) ?? [];
    arr.push(row);
    byDate.set(row.date, arr);
  }

  const newSessions: WorkoutSession[] = [];
  const newSetLogs: SetLog[] = [];

  for (const [date, dayRows] of byDate.entries()) {
    const sessionId = createId();
    const dateIso = `${date}T12:00:00.000Z`;
    newSessions.push({
      id: sessionId,
      dateUtc: dateIso,
      type: 'gym',
      planDayName: 'FitNotes Import',
      ...(params.gymProfileId ? { gymProfileId: params.gymProfileId } : {}),
      isDeload: false,
      completedAt: dateIso,
      updatedAt: ts,
      isDeleted: false,
    });

    const perExerciseCounter = new Map<string, number>();
    for (const row of dayRows) {
      const exerciseId = resolvedExerciseIdByName.get(row.exerciseName);
      if (!exerciseId) continue;
      const isWarmup = confirmedWarmupRowIndices.has(row.rowIndex);
      const key = `${exerciseId}_${isWarmup ? 'w' : 's'}`;
      const idx = (perExerciseCounter.get(key) ?? 0) + 1;
      perExerciseCounter.set(key, idx);

      newSetLogs.push({
        id: createId(),
        sessionId,
        exerciseId,
        plannedExerciseId: exerciseId,
        setIndex: idx,
        setType: isWarmup ? 'warmup' : 'work',
        weightKg: row.weightKg,
        reps: row.reps,
        e1rmEst: isWarmup ? 0 : calculateRirAdjustedE1rm(row.weightKg, row.reps),
        sessionNote: row.comment || undefined,
        updatedAt: ts,
        isDeleted: false,
      });
    }
  }

  const usedExerciseIds = new Set(newSetLogs.map((l) => l.exerciseId));
  const neededExercises = newExercises.filter((e) => usedExerciseIds.has(e.id));

  if (neededExercises.length > 0) await db.exercises.bulkPut(neededExercises);
  if (newSessions.length > 0) await db.workoutSessions.bulkPut(newSessions);
  if (newSetLogs.length > 0) await db.setLogs.bulkPut(newSetLogs);

  return {
    sessionsCreated: newSessions.length,
    setsCreated: newSetLogs.length,
    exercisesCreated: neededExercises.length,
    daysKept: kept.size,
  };
}

/** FitNotes lets people name their categories: English, German or not at all. Then the name of the exercise tells */
function mapFitNotesCategoryToMuscle(cat: string): string | undefined {
  const c = cat.toLowerCase();
  if (c.includes('chest') || c.includes('brust')) return 'Brust';
  if (c.includes('back') || c.includes('rücken')) return 'Rücken (Lat)';
  if (c.includes('shoulder') || c.includes('schulter')) return 'Seitliche Schulter';
  if (/bi[cz]ep/.test(c)) return 'Bizeps';
  if (/tri[cz]ep/.test(c)) return 'Trizeps';
  if (/cal(f|ves)|wade/.test(c)) return 'Waden';
  if (/glute|gesäß/.test(c)) return 'Gesäß';
  if (c.includes('leg') || c.includes('quad') || c.includes('bein')) return 'Oberschenkel vorn';
  if (c.includes('abs') || c.includes('core') || c.includes('bauch')) return 'Rumpf';
  return undefined;
}

export interface FullBackupPayload {
  schemaVersion: number;
  exportedAt: string;
  exercises: Exercise[];
  gymProfiles: GymProfile[];
  plans: Plan[];
  planDays: PlanDay[];
  workoutSessions: WorkoutSession[];
  setLogs: SetLog[];
  settings: AppSettings[];
}

export async function exportDatabaseAsJson(): Promise<string> {
  const [exercises, gymProfiles, plans, planDays, workoutSessions, setLogs, settings] =
    await Promise.all([
      db.exercises.toArray(),
      db.gymProfiles.toArray(),
      db.plans.toArray(),
      db.planDays.toArray(),
      db.workoutSessions.toArray(),
      db.setLogs.toArray(),
      db.settings.toArray(),
    ]);

  const payload: FullBackupPayload = {
    schemaVersion: 1,
    exportedAt: nowIso(),
    exercises,
    gymProfiles,
    plans,
    planDays,
    workoutSessions,
    setLogs,
    settings: settings.map((s) => ({ ...s, lastBackupAt: nowIso() })),
  };

  return JSON.stringify(payload, null, 2);
}

/** The file's content: Kilo's own backup, or Kilo's part of a common one from Tresor. */
export function readBackupFile(jsonText: string): Partial<FullBackupPayload> | undefined {
  const file = JSON.parse(jsonText) as
    | (Partial<FullBackupPayload> & { format?: string; apps?: { kilo?: Partial<FullBackupPayload> } })
    | null;
  return file?.format === 'tresor-sicherung' ? file.apps?.kilo : (file ?? undefined);
}

/** What a backup holds, to decide before it replaces everything. Undefined: not a backup. */
export function describeBackup(jsonText: string): { exportedAt?: string; workouts: number } | undefined {
  try {
    const file = readBackupFile(jsonText);
    if (!Array.isArray(file?.workoutSessions)) return undefined;
    return {
      exportedAt: typeof file.exportedAt === 'string' ? file.exportedAt : undefined,
      workouts: countWorkouts(file.workoutSessions),
    };
  } catch {
    return undefined;
  }
}

export function countWorkouts(sessions: readonly WorkoutSession[]): number {
  return sessions.filter((s) => !s.isDeleted && s.type === 'gym' && s.completedAt).length;
}

export async function restoreDatabaseFromJson(jsonText: string): Promise<void> {
  const parsed = checkBackup(readBackupFile(jsonText));

  await db.transaction(
    'rw',
    [
      db.exercises,
      db.gymProfiles,
      db.plans,
      db.planDays,
      db.workoutSessions,
      db.setLogs,
      db.settings,
    ],
    async () => {
      await Promise.all([
        db.exercises.clear(),
        db.gymProfiles.clear(),
        db.plans.clear(),
        db.planDays.clear(),
        db.workoutSessions.clear(),
        db.setLogs.clear(),
        db.settings.clear(),
      ]);

      if (parsed.exercises?.length)
        await db.exercises.bulkPut(
          parsed.exercises.map((ex) => ({
            ...ex,
            name: ex.isCustom ? ex.name : migrateSeedExerciseName(ex.id, ex.name),
            primaryMuscle: normalizeMuscleName(ex.primaryMuscle),
            secondaryMuscles: (ex.secondaryMuscles ?? []).map(normalizeMuscleName),
          }))
        );
      if (parsed.gymProfiles?.length) await db.gymProfiles.bulkPut(parsed.gymProfiles);
      if (parsed.plans?.length) await db.plans.bulkPut(parsed.plans);
      if (parsed.planDays?.length) await db.planDays.bulkPut(parsed.planDays);
      if (parsed.workoutSessions?.length) await db.workoutSessions.bulkPut(parsed.workoutSessions);
      if (parsed.setLogs?.length) await db.setLogs.bulkPut(parsed.setLogs);
      if (parsed.settings?.length)
        await db.settings.bulkPut(
          parsed.settings.map((st) => ({
            ...st,
            pauseRanges: (st.pauseRanges ?? []).map(normalizePauseRange),
          }))
        );
    }
  );
}

function escapeCsvField(val: string | number | undefined): string {
  const s = val === undefined ? '' : String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function exportSetLogsAsCsv(): Promise<string> {
  const [sessions, setLogs, exercises] = await Promise.all([
    db.workoutSessions.toArray(),
    db.setLogs.toArray(),
    db.exercises.toArray(),
  ]);

  const sessById = new Map(sessions.map((s) => [s.id, s]));
  const exById = new Map(exercises.map((e) => [e.id, e]));

  const header = [
    'Date',
    'Session',
    'IsDeload',
    'Exercise',
    'PlannedExercise',
    'SetType',
    'SetIndex',
    'WeightKg',
    'Reps',
    'RIR',
    'e1RM',
    'Note',
  ].join(',');

  const activeLogs = setLogs
    .filter((l) => !l.isDeleted)
    .sort((a, b) => {
      const sa = sessById.get(a.sessionId)?.dateUtc ?? '';
      const sb = sessById.get(b.sessionId)?.dateUtc ?? '';
      return sa.localeCompare(sb) || a.setIndex - b.setIndex;
    });

  const rows = activeLogs.map((l) => {
    const sess = sessById.get(l.sessionId);
    const ex = exById.get(l.exerciseId);
    const plannedEx = exById.get(l.plannedExerciseId);
    return [
      escapeCsvField(sess?.dateUtc ? toLocalDateKey(new Date(sess.dateUtc)) : ''),
      escapeCsvField(sess?.planDayName ?? ''),
      escapeCsvField(sess?.isDeload ? 'true' : 'false'),
      escapeCsvField(ex?.name ?? l.exerciseId),
      escapeCsvField(plannedEx?.name ?? l.plannedExerciseId),
      escapeCsvField(l.setType),
      escapeCsvField(l.setIndex),
      escapeCsvField(l.weightKg),
      escapeCsvField(l.reps),
      escapeCsvField(l.rir),
      escapeCsvField(l.e1rmEst),
      escapeCsvField(l.sessionNote),
    ].join(',');
  });

  return [header, ...rows].join('\n');
}
