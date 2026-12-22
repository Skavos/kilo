import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import type {
  AppSettings,
  Exercise,
  GymProfile,
  Plan,
  PlanDay,
  SetLog,
  WorkoutSession,
} from '../types/domain';

export interface AppDataSnapshot {
  isReady: boolean;
  exercises: Exercise[];
  exercisesById: Map<string, Exercise>;
  gymProfiles: GymProfile[];
  activeGymProfile?: GymProfile;
  plans: Plan[];
  activePlan?: Plan;
  planDays: PlanDay[];
  activePlanDays: PlanDay[];
  sessions: WorkoutSession[];
  sessionsById: Map<string, WorkoutSession>;
  setLogs: SetLog[];
  settings?: AppSettings;
  /** Position of every plan day (also of deleted plans) in its plan: decides its plate colour */
  dayOrder: Map<string, number>;
  /** Completed working sets per session: decides the size of its plate */
  setsBySession: Map<string, number>;
}

export function useAppData(): AppDataSnapshot {
  const data = useLiveQuery(async () => {
    const [exercises, gymProfiles, plans, planDays, sessions, setLogs, settings] =
      await Promise.all([
        db.exercises.toArray(),
        db.gymProfiles.toArray(),
        db.plans.toArray(),
        db.planDays.toArray(),
        db.workoutSessions.toArray(),
        db.setLogs.toArray(),
        db.settings.get('default'),
      ]);

    // One alphabetical order (German collation) for every exercise list in the app
    const activeExercises = exercises
      .filter((e) => !e.isDeleted)
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
    const activeGyms = gymProfiles.filter((g) => !g.isDeleted);
    const activePlans = plans.filter((p) => !p.isDeleted);
    const activePlanDaysAll = planDays
      .filter((d) => !d.isDeleted)
      .sort((a, b) => a.orderIndex - b.orderIndex);
    const activeSessions = sessions
      .filter((s) => !s.isDeleted)
      .sort((a, b) => b.dateUtc.localeCompare(a.dateUtc));
    const activeSetLogs = setLogs.filter((l) => !l.isDeleted);

    const activePlan =
      activePlans.find((p) => p.id === settings?.activePlanId) ??
      activePlans.find((p) => p.isActive) ??
      activePlans[0];

    const activeGymProfile =
      activeGyms.find((g) => g.id === settings?.activeGymProfileId) ?? activeGyms[0];

    const activePlanDays = activePlan
      ? activePlanDaysAll.filter((d) => d.planId === activePlan.id)
      : [];

    // Rank inside the plan, not the raw orderIndex: stays 0, 1, 2 … even after a day was removed
    const dayOrder = new Map<string, number>();
    const byPlan = new Map<string, PlanDay[]>();
    for (const d of planDays) byPlan.set(d.planId, [...(byPlan.get(d.planId) ?? []), d]);
    for (const days of byPlan.values()) {
      days.sort((a, b) => a.orderIndex - b.orderIndex).forEach((d, i) => dayOrder.set(d.id, i));
    }

    const setsBySession = new Map<string, number>();
    for (const l of activeSetLogs) {
      if (l.setType !== 'work') continue;
      setsBySession.set(l.sessionId, (setsBySession.get(l.sessionId) ?? 0) + 1);
    }

    return {
      dayOrder,
      setsBySession,
      exercises: activeExercises,
      exercisesById: new Map(activeExercises.map((e) => [e.id, e])),
      gymProfiles: activeGyms,
      activeGymProfile,
      plans: activePlans,
      activePlan,
      planDays: activePlanDaysAll,
      activePlanDays,
      sessions: activeSessions,
      sessionsById: new Map(activeSessions.map((s) => [s.id, s])),
      setLogs: activeSetLogs,
      settings,
    };
  }, []);

  if (!data) {
    return {
      isReady: false,
      exercises: [],
      exercisesById: new Map(),
      gymProfiles: [],
      plans: [],
      planDays: [],
      activePlanDays: [],
      sessions: [],
      sessionsById: new Map(),
      setLogs: [],
      dayOrder: new Map(),
      setsBySession: new Map(),
    };
  }

  return {
    isReady: true,
    ...data,
  };
}
