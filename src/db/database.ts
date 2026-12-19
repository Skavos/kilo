import Dexie, { type Table } from 'dexie';
import type {
  AppSettings,
  Exercise,
  GymProfile,
  Plan,
  PlanDay,
  SetLog,
  WorkoutSession,
} from '../types/domain';

export class KiloDatabase extends Dexie {
  exercises!: Table<Exercise, string>;
  gymProfiles!: Table<GymProfile, string>;
  plans!: Table<Plan, string>;
  planDays!: Table<PlanDay, string>;
  workoutSessions!: Table<WorkoutSession, string>;
  setLogs!: Table<SetLog, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super('kilo-strength-db');
    this.version(1).stores({
      exercises: 'id, name, movementPattern, primaryMuscle, isExcluded, isDeleted, updatedAt',
      gymProfiles: 'id, name, isDeleted, updatedAt',
      plans: 'id, name, isActive, isDeleted, updatedAt',
      planDays: 'id, planId, orderIndex, isDeleted, updatedAt',
      workoutSessions: 'id, dateUtc, type, planDayId, completedAt, isDeleted, updatedAt',
      setLogs: 'id, sessionId, exerciseId, plannedExerciseId, setType, isDeleted, updatedAt',
      settings: 'id, updatedAt',
    });
  }
}

export const db = new KiloDatabase();

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function nowIso(): string {
  return new Date().toISOString();
}
