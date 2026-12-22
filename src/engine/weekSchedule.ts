import {
  DAY_OF_WEEK_LABELS,
  type AppSettings,
  type Exercise,
  type ExternalScheduleSlot,
  type GymProfile,
  type PlanDay,
  type SetLog,
  type WeekScheduleOverrides,
  type WorkoutSession,
} from '../types/domain';
import { resolveEffectiveExternalEvents, toLocalDateKey } from './externalLoad';
import { calculateRirAdjustedE1rm } from './plateau';
import { buildExerciseProgression, formatKgDe } from './progression';

export const WEEKDAYS_MON_TO_SUN = [1, 2, 3, 4, 5, 6, 0] as const;

export interface WeekDaySlot {
  weekday: number; // 1..6, 0
  weekdayLabel: string; // Mo..So
  dateKey: string; // YYYY-MM-DD (local)
  isToday: boolean;
  isPast: boolean;
  isFuture: boolean;
  planDay?: PlanDay;
  externalSlot?: ExternalScheduleSlot;
  completedGymSession?: WorkoutSession;
  externalOverrideSession?: WorkoutSession;
  effectiveExternalIntensity?: 'light_tech' | 'hard_sparring';
  isGymCompletedOnDate: boolean;
  isPlanDayCompletedThisWeek: boolean;
  isExternalCompleted: boolean;
  isCompleted: boolean;
  shortLabel: string;
}

export interface TodayStatusBanner {
  kind: 'gym' | 'external' | 'rest';
  label: string;
  detail?: string;
}

export interface WeekScheduleSummary {
  weekStartKey: string;
  slots: WeekDaySlot[];
  todaySlot: WeekDaySlot;
  flexiblePlanDays: PlanDay[];
  todayStatus: TodayStatusBanner;
  nextRecommendedPlanDay?: PlanDay;
  /** Weekday of that workout (its regular one if it is next week's) */
  nextRecommendedWeekday?: number;
  /** Past plan days of this week that were not trained anywhere this week (oldest first). */
  missedPlanDaySlots: WeekDaySlot[];
  effectiveWeekdayByPlanDayId: Map<string, number>;
}

export interface CompletedDayExerciseRow {
  exerciseId: string;
  name: string;
  setsCount: number;
  topSetLabel: string;
}

export interface CompletedDayStats {
  session: WorkoutSession;
  workSetsCount: number;
  exercisesCount: number;
  durationMinutes: number;
  progressedCount: number;
  bestPrExercise?: string;
  motivationLine: string;
  exerciseRows: CompletedDayExerciseRow[];
}

export function getMondayOfWeek(now: Date = new Date()): Date {
  const local = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const day = local.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  local.setDate(local.getDate() + diffToMonday);
  return local;
}

export function getWeekStartKey(now: Date = new Date()): string {
  return toLocalDateKey(getMondayOfWeek(now));
}

export function derivePlanDayShortLabel(
  day: Pick<PlanDay, 'name' | 'shortLabel'>
): string {
  if (day.shortLabel?.trim()) return day.shortLabel.trim();

  const name = day.name.trim();
  const okMatch = name.match(/^oberk[öo]rper\s*(\d+|[a-z])$/i);
  if (okMatch) return `OK ${okMatch[1].toUpperCase()}`;
  const ukMatch = name.match(/^unterk[öo]rper\s*(\d+|[a-z])$/i);
  if (ukMatch) return `UK ${ukMatch[1].toUpperCase()}`;
  const gkMatch = name.match(/^ganzk[öo]rper\s*(\d+|[a-z])$/i);
  if (gkMatch) return `GK ${gkMatch[1].toUpperCase()}`;

  if (/^oberk[öo]rper$/i.test(name)) return 'OK';
  if (/^unterk[öo]rper$/i.test(name)) return 'UK';
  if (/^ganzk[öo]rper$/i.test(name)) return 'GK';

  if (name.length <= 6) return name;
  const parts = name.split(/\s+/);
  if (parts.length >= 2 && parts[parts.length - 1].length <= 2) {
    return `${parts[0].slice(0, 3)} ${parts[parts.length - 1]}`;
  }
  return name.slice(0, 5);
}

/**
 * Resolves the effective weekday (0..6) for each PlanDay in the current Mon–Sun week,
 * honoring current-week overrides without mutating the permanent base plan.
 */
export function resolveEffectivePlanDayWeekdays(
  planDays: PlanDay[],
  settings: AppSettings,
  weekStartKey: string
): Map<string, number> {
  const activeOverrides =
    settings.weekScheduleOverrides?.weekStartKey === weekStartKey
      ? settings.weekScheduleOverrides.planDayWeekdays
      : {};

  const map = new Map<string, number>();
  for (const day of planDays) {
    const overrideDay = activeOverrides[day.id];
    if (overrideDay !== undefined && overrideDay >= 0 && overrideDay <= 6) {
      map.set(day.id, overrideDay);
    } else if (
      day.defaultWeekday !== undefined &&
      day.defaultWeekday !== null &&
      day.defaultWeekday >= 0 &&
      day.defaultWeekday <= 6
    ) {
      map.set(day.id, day.defaultWeekday);
    }
  }
  return map;
}

/**
 * Where every plan day really lies this week. What was trained counts first, plan and moves second:
 * - A finished plan day lies on the day it was done.
 * - If it took the day of another plan day, that one moves to the day that became free, otherwise to
 *   the next free day of the week. Nothing gets lost and nothing is "open" that was only swapped.
 * Derived from the sessions every time, so discarding or deleting a workout undoes it by itself.
 */
export function resolveWeekPlacement(params: {
  planDays: PlanDay[];
  sessions: WorkoutSession[];
  settings: AppSettings;
  now?: Date;
}): Map<string, number> {
  const { planDays, sessions, settings, now = new Date() } = params;
  const weekStartKey = getWeekStartKey(now);
  const map = resolveEffectivePlanDayWeekdays(planDays, settings, weekStartKey);
  const pos = (weekday: number) => (weekday + 6) % 7; // Mo = 0 .. So = 6

  const trainedWeekdays = new Set<number>();
  const doneOn = new Map<string, number>();
  for (const s of sessions) {
    if (s.isDeleted || s.type !== 'gym' || !s.completedAt) continue;
    const date = new Date(s.dateUtc);
    if (getWeekStartKey(date) !== weekStartKey) continue;
    const weekday = date.getDay();
    trainedWeekdays.add(weekday);
    if (!s.planDayId || !planDays.some((d) => d.id === s.planDayId)) continue;
    const before = doneOn.get(s.planDayId);
    if (before === undefined || pos(weekday) < pos(before)) doneOn.set(s.planDayId, weekday);
  }

  const vacated: number[] = [];
  for (const [id, weekday] of doneOn) {
    const planned = map.get(id);
    if (planned !== undefined && planned !== weekday) vacated.push(planned);
    map.set(id, weekday);
  }

  const taken = new Set(trainedWeekdays);
  const displaced: { id: string; weekday: number }[] = [];
  for (const day of planDays) {
    const weekday = map.get(day.id);
    if (doneOn.has(day.id) || weekday === undefined) continue;
    if (trainedWeekdays.has(weekday)) displaced.push({ id: day.id, weekday });
    else taken.add(weekday);
  }
  const external = new Set(
    settings.enableExternalLoad ? settings.plannedExternalSchedule.map((x) => x.dayOfWeek) : []
  );
  displaced.sort((a, b) => pos(a.weekday) - pos(b.weekday));
  for (const { id, weekday } of displaced) {
    const later = WEEKDAYS_MON_TO_SUN.filter((wd) => pos(wd) > pos(weekday) && !taken.has(wd));
    const next =
      later.find((wd) => vacated.includes(wd)) ?? later.find((wd) => !external.has(wd));
    if (next === undefined) {
      map.delete(id); // week is full: offered without a fixed day
    } else {
      map.set(id, next);
      taken.add(next);
    }
  }
  return map;
}

/**
 * Moves (or swaps if occupied) a PlanDay to targetWeekday for the current week only.
 */
export function movePlanDayForWeek(params: {
  planDayId: string;
  targetWeekday: number;
  planDays: PlanDay[];
  sessions: WorkoutSession[];
  settings: AppSettings;
  now?: Date;
}): WeekScheduleOverrides {
  const { planDayId, targetWeekday, planDays, sessions, settings, now = new Date() } = params;
  const weekStartKey = getWeekStartKey(now);
  const currentMap = resolveWeekPlacement({ planDays, sessions, settings, now });

  // Start from what the person sees on the bar right now
  const nextOverrides: Record<string, number> = Object.fromEntries(currentMap);

  const previousWeekday = currentMap.get(planDayId);

  // If another PlanDay currently occupies targetWeekday, swap them cleanly
  for (const [otherId, wd] of currentMap.entries()) {
    if (otherId !== planDayId && wd === targetWeekday) {
      if (previousWeekday !== undefined) {
        nextOverrides[otherId] = previousWeekday;
      }
      break;
    }
  }

  nextOverrides[planDayId] = targetWeekday;
  return {
    weekStartKey,
    planDayWeekdays: nextOverrides,
  };
}

export function buildWeekSchedule(params: {
  planDays: PlanDay[];
  sessions: WorkoutSession[];
  settings: AppSettings;
  now?: Date;
}): WeekScheduleSummary {
  const { planDays, sessions, settings, now = new Date() } = params;
  const monday = getMondayOfWeek(now);
  const weekStartKey = toLocalDateKey(monday);
  const todayKey = toLocalDateKey(now);

  const effectiveWeekdayByPlanDayId = resolveWeekPlacement({ planDays, sessions, settings, now });

  const planDayByWeekday = new Map<number, PlanDay>();
  const flexiblePlanDays: PlanDay[] = [];
  for (const day of planDays) {
    const wd = effectiveWeekdayByPlanDayId.get(day.id);
    if (wd !== undefined && !planDayByWeekday.has(wd)) {
      planDayByWeekday.set(wd, day);
    } else {
      flexiblePlanDays.push(day);
    }
  }

  // Collect date keys for Mon..Sun of this week
  const weekDates = WEEKDAYS_MON_TO_SUN.map((weekday, idx) => {
    const d = new Date(monday.getTime());
    d.setDate(monday.getDate() + idx);
    return { weekday, dateKey: toLocalDateKey(d) };
  });
  const weekDateSet = new Set(weekDates.map((w) => w.dateKey));

  // Track completed gym sessions in this week by dateKey and by planDayId
  const gymSessionByDate = new Map<string, WorkoutSession>();
  const gymCompletedPlanDaysThisWeek = new Set<string>();
  const externalSessionByDate = new Map<string, WorkoutSession>();

  for (const s of sessions) {
    if (s.isDeleted) continue;
    const dk = toLocalDateKey(new Date(s.dateUtc));
    if (!weekDateSet.has(dk)) continue;

    if (s.type === 'gym' && s.completedAt) {
      if (!gymSessionByDate.has(dk)) {
        gymSessionByDate.set(dk, s);
      }
      if (s.planDayId) gymCompletedPlanDaysThisWeek.add(s.planDayId);
    } else if (s.type === 'external_load') {
      // Latest entry wins (same rule as resolveEffectiveExternalEvents)
      const prev = externalSessionByDate.get(dk);
      if (!prev || s.updatedAt > prev.updatedAt) {
        externalSessionByDate.set(dk, s);
      }
    }
  }

  // Track effective external load events (including auto-counted scheduled BJJ)
  const effectiveExternal = resolveEffectiveExternalEvents(sessions, settings, now, 7);
  const effectiveExternalByDate = new Map<string, 'light_tech' | 'hard_sparring'>();
  for (const e of effectiveExternal) {
    if (weekDateSet.has(e.dateKey)) {
      effectiveExternalByDate.set(e.dateKey, e.intensity);
    }
  }

  const externalScheduleByWeekday = new Map<number, ExternalScheduleSlot>();
  if (settings.enableExternalLoad) {
    for (const slot of settings.plannedExternalSchedule) {
      if (!externalScheduleByWeekday.has(slot.dayOfWeek)) {
        externalScheduleByWeekday.set(slot.dayOfWeek, slot);
      }
    }
  }

  const externalShortLabel =
    (settings.externalLoadLabel.trim() || 'BJJ').slice(0, 5);

  const slots: WeekDaySlot[] = weekDates.map(({ weekday, dateKey }) => {
    const planDay = planDayByWeekday.get(weekday);
    const externalSlot = externalScheduleByWeekday.get(weekday);
    const completedGymSession = gymSessionByDate.get(dateKey);
    const externalOverrideSession = externalSessionByDate.get(dateKey);
    const effectiveExternalIntensity = effectiveExternalByDate.get(dateKey);

    const isToday = dateKey === todayKey;
    const isPast = dateKey < todayKey;
    const isFuture = dateKey > todayKey;
    const isGymCompletedOnDate = Boolean(completedGymSession);
    const isPlanDayCompletedThisWeek = Boolean(
      planDay && gymCompletedPlanDaysThisWeek.has(planDay.id)
    );
    const isExternalCompleted = Boolean(effectiveExternalIntensity);

    let shortLabel = '—';
    if (completedGymSession) {
      // The label names what was done, never what had been planned instead
      const trained = planDays.find((d) => d.id === completedGymSession.planDayId);
      shortLabel = derivePlanDayShortLabel(
        trained ?? { name: completedGymSession.planDayName ?? 'Kraft' }
      );
    } else if (planDay) {
      shortLabel = derivePlanDayShortLabel(planDay);
    } else if (externalSlot || isExternalCompleted) {
      shortLabel = externalShortLabel;
    }

    // ✓ is strictly date-exact: a real completed gym session on THIS local day
    // (or, on non-gym days, the effective external event of this day).
    // Never inferred from "plan day done somewhere else this week" (ghost checks).
    const isCompleted = planDay
      ? isGymCompletedOnDate
      : isGymCompletedOnDate || isExternalCompleted;

    return {
      weekday,
      weekdayLabel: DAY_OF_WEEK_LABELS[weekday],
      dateKey,
      isToday,
      isPast,
      isFuture,
      planDay,
      externalSlot,
      completedGymSession,
      externalOverrideSession,
      effectiveExternalIntensity,
      isGymCompletedOnDate,
      isPlanDayCompletedThisWeek,
      isExternalCompleted,
      isCompleted,
      shortLabel,
    };
  });

  const todaySlot = slots.find((s) => s.isToday) ?? slots[0];

  // Determine calm today status (Gym day vs BJJ day vs Rest day)
  let todayStatus: TodayStatusBanner;
  if (todaySlot.planDay) {
    todayStatus = {
      kind: 'gym',
      label: todaySlot.planDay.name,
    };
  } else if (todaySlot.externalSlot) {
    todayStatus = {
      kind: 'external',
      label: `Heute: ${settings.externalLoadLabel}`,
      detail: todaySlot.externalSlot.timeLabel,
    };
  } else {
    todayStatus = {
      kind: 'rest',
      label: 'Ruhetag',
    };
  }

  // Determine next recommended gym PlanDay
  let nextRecommendedPlanDay: PlanDay | undefined;
  let nextRecommendedWeekday: number | undefined;
  if (todaySlot.planDay && !todaySlot.isCompleted && !todaySlot.isPlanDayCompletedThisWeek) {
    nextRecommendedPlanDay = todaySlot.planDay;
    nextRecommendedWeekday = todaySlot.weekday;
  } else {
    const todayIdx = slots.findIndex((s) => s.isToday);
    // Rest of this week first (skip plan days already done this week), then next week,
    // where the regular weekdays of the plan apply again.
    const laterThisWeek = slots
      .slice(Math.max(0, todayIdx + 1))
      .filter((s) => !s.isCompleted && !s.isPlanDayCompletedThisWeek);
    const upcomingSlot = laterThisWeek.find((s) => s.planDay);
    const nextWeekDay = WEEKDAYS_MON_TO_SUN.map((wd) =>
      planDays.find((d) => d.defaultWeekday === wd)
    ).find(Boolean);
    if (upcomingSlot?.planDay) {
      nextRecommendedPlanDay = upcomingSlot.planDay;
      nextRecommendedWeekday = upcomingSlot.weekday;
    } else if (nextWeekDay) {
      nextRecommendedPlanDay = nextWeekDay;
      nextRecommendedWeekday = nextWeekDay.defaultWeekday ?? undefined;
    } else if (planDays.length > 0) {
      const lastCompletedGym = sessions.find(
        (s) =>
          !s.isDeleted &&
          s.type === 'gym' &&
          Boolean(s.completedAt) &&
          Boolean(s.planDayId)
      );
      const lastIdx = lastCompletedGym?.planDayId
        ? planDays.findIndex((d) => d.id === lastCompletedGym.planDayId)
        : -1;
      nextRecommendedPlanDay =
        lastIdx === -1 ? planDays[0] : planDays[(lastIdx + 1) % planDays.length];
    }
  }

  return {
    weekStartKey,
    slots,
    todaySlot,
    flexiblePlanDays,
    todayStatus,
    nextRecommendedPlanDay,
    nextRecommendedWeekday,
    missedPlanDaySlots: slots.filter(
      (s) => s.isPast && s.planDay && !s.isPlanDayCompletedThisWeek
    ),
    effectiveWeekdayByPlanDayId,
  };
}

/**
 * Computes rich, honest stats and a motivating 1-line insight for a completed gym session.
 * Used as the high-value SEEV hero on "Heute" once today's workout is done (or when reviewing past days).
 */
export function computeCompletedDayStats(params: {
  session: WorkoutSession;
  allSessions: WorkoutSession[];
  setLogs: SetLog[];
  exercisesById: Map<string, Exercise>;
  weeklyGymDone: number;
  weeklyGymTarget: number;
}): CompletedDayStats {
  const {
    session,
    allSessions,
    setLogs,
    exercisesById,
    weeklyGymDone,
    weeklyGymTarget,
  } = params;

  const sessionWorkLogs = setLogs.filter(
    (l) => !l.isDeleted && l.sessionId === session.id && l.setType === 'work'
  );

  // Group sets by exercise preserving order
  const byExercise = new Map<string, SetLog[]>();
  for (const l of sessionWorkLogs) {
    const arr = byExercise.get(l.exerciseId) ?? [];
    arr.push(l);
    byExercise.set(l.exerciseId, arr);
  }

  const sessionsById = new Map(allSessions.map((s) => [s.id, s]));
  const sessionDateMs = new Date(session.dateUtc).getTime();

  let progressedCount = 0;
  let bestPrExercise: string | undefined;
  const exerciseRows: CompletedDayExerciseRow[] = [];

  for (const [exId, logs] of byExercise.entries()) {
    const ex = exercisesById.get(exId);
    const exName = ex?.name ?? exId;

    // Top set in this session
    let topLog = logs[0];
    let curBestE1rm = 0;
    for (const l of logs) {
      const e1rm = l.e1rmEst > 0 ? l.e1rmEst : calculateRirAdjustedE1rm(l.weightKg, l.reps, l.rir);
      if (e1rm > curBestE1rm) curBestE1rm = e1rm;
      if (
        l.weightKg > topLog.weightKg ||
        (l.weightKg === topLog.weightKg && l.reps > topLog.reps)
      ) {
        topLog = l;
      }
    }

    const topSetLabel =
      topLog.weightKg > 0
        ? `${formatKgDe(topLog.weightKg)} kg × ${topLog.reps}`
        : `${topLog.reps} Wdh.`;

    exerciseRows.push({
      exerciseId: exId,
      name: exName,
      setsCount: logs.length,
      topSetLabel,
    });

    // Compare against prior completed gym logs for this exercise
    const priorLogs = setLogs.filter((l) => {
      if (l.isDeleted || l.setType !== 'work' || l.exerciseId !== exId) return false;
      if (l.sessionId === session.id) return false;
      const s = sessionsById.get(l.sessionId);
      if (!s || s.isDeleted || s.type !== 'gym' || !s.completedAt) return false;
      return new Date(s.dateUtc).getTime() < sessionDateMs;
    });

    if (priorLogs.length > 0) {
      const histBestE1rm = Math.max(
        ...priorLogs.map((l) =>
          l.e1rmEst > 0 ? l.e1rmEst : calculateRirAdjustedE1rm(l.weightKg, l.reps, l.rir)
        )
      );
      if (curBestE1rm > histBestE1rm + 0.25) {
        progressedCount += 1;
        if (!bestPrExercise) bestPrExercise = exName;
      } else {
        const priorMaxReps = Math.max(...priorLogs.map((l) => l.reps));
        const priorMaxWeight = Math.max(...priorLogs.map((l) => l.weightKg));
        const curMaxReps = Math.max(...logs.map((l) => l.reps));
        const curMaxWeight = Math.max(...logs.map((l) => l.weightKg));
        if (curMaxWeight > priorMaxWeight || (curMaxWeight === priorMaxWeight && curMaxReps > priorMaxReps)) {
          progressedCount += 1;
        }
      }
    }
  }

  let durationMinutes = 0;
  if (session.completedAt && session.dateUtc) {
    const diffMin = Math.round(
      (new Date(session.completedAt).getTime() - new Date(session.dateUtc).getTime()) /
        60000
    );
    if (diffMin > 0 && diffMin < 360) durationMinutes = diffMin;
  }

  let motivationLine: string;
  if (session.isDeload) {
    motivationLine = 'Entlastung geschafft. Gut für die Erholung.';
  } else if (bestPrExercise) {
    motivationLine = `Neuer Bestwert bei ${bestPrExercise}.`;
  } else if (weeklyGymDone >= weeklyGymTarget) {
    motivationLine = `Wochenziel erreicht: ${weeklyGymDone} von ${weeklyGymTarget} Trainings.`;
  } else if (progressedCount > 0) {
    motivationLine =
      progressedCount === 1
        ? '1 Übung gesteigert.'
        : `${progressedCount} Übungen gesteigert.`;
  } else {
    motivationLine = `${weeklyGymDone} von ${weeklyGymTarget} Trainings diese Woche.`;
  }

  return {
    session,
    workSetsCount: sessionWorkLogs.length,
    exercisesCount: byExercise.size,
    durationMinutes,
    progressedCount,
    bestPrExercise,
    motivationLine,
    exerciseRows,
  };
}

/**
 * First exercise of a plan day whose next progression step raises the weight
 * (compared with the latest completed session). Used before a workout ("Steigerung
 * eingeplant") and on the summary ("Nächstes Mal …").
 */
export function findPlannedIncrease(params: {
  planDay: PlanDay;
  exercisesById: Map<string, Exercise>;
  sessions: WorkoutSession[];
  setLogs: SetLog[];
  gymProfile?: GymProfile;
}): { exerciseId: string; exerciseName: string; weightKg: number; previousKg: number } | null {
  const { planDay, exercisesById, sessions, setLogs, gymProfile } = params;
  const sessionsById = new Map(sessions.map((s) => [s.id, s]));

  for (const pe of planDay.exercises) {
    if (pe.targetSets <= 0) continue;
    const ex = exercisesById.get(pe.exerciseId);
    if (!ex || ex.isBodyweight) continue;

    // Find latest completed session logs for this exercise
    const matching = setLogs.filter((l) => {
      if (l.isDeleted || l.setType !== 'work' || l.exerciseId !== ex.id) return false;
      const s = sessionsById.get(l.sessionId);
      return Boolean(s && !s.isDeleted && s.type === 'gym' && s.completedAt);
    });
    if (matching.length === 0) continue;

    let latestSessionId = matching[0].sessionId;
    let latestDate = sessionsById.get(latestSessionId)?.dateUtc ?? '';
    for (const l of matching) {
      const d = sessionsById.get(l.sessionId)?.dateUtc ?? '';
      if (d > latestDate) {
        latestDate = d;
        latestSessionId = l.sessionId;
      }
    }
    const lastLogs = matching
      .filter((l) => l.sessionId === latestSessionId)
      .sort((a, b) => a.setIndex - b.setIndex);

    const prevMaxWeight = Math.max(...lastLogs.map((l) => l.weightKg));
    const plan = buildExerciseProgression({
      planExercise: pe,
      exercise: ex,
      lastSessionWorkLogs: lastLogs,
      gymProfile,
      isDeload: false,
    });
    const nextMaxWeight = Math.max(...plan.sets.map((s) => s.weightKg));
    if (nextMaxWeight > prevMaxWeight + 1e-6) {
      return {
        exerciseId: ex.id,
        exerciseName: ex.name,
        weightKg: nextMaxWeight,
        previousKg: prevMaxWeight,
      };
    }
  }

  return null;
}
