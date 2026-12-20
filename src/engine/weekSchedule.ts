import {
  DAY_OF_WEEK_LABELS,
  type AppSettings,
  type ExternalScheduleSlot,
  type PlanDay,
  type WeekScheduleOverrides,
  type WorkoutSession,
} from '../types/domain';
import { resolveEffectiveExternalEvents, toLocalDateKey } from './externalLoad';

export const WEEKDAYS_MON_TO_SUN = [1, 2, 3, 4, 5, 6, 0] as const;

export interface WeekDaySlot {
  weekday: number; // 1..6, 0
  weekdayLabel: string; // Mo..So
  dateKey: string; // YYYY-MM-DD (local)
  isToday: boolean;
  isPast: boolean;
  planDay?: PlanDay;
  externalSlot?: ExternalScheduleSlot;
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
  effectiveWeekdayByPlanDayId: Map<string, number>;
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
 * Moves (or swaps if occupied) a PlanDay to targetWeekday for the current week only.
 */
export function movePlanDayForWeek(params: {
  planDayId: string;
  targetWeekday: number;
  planDays: PlanDay[];
  settings: AppSettings;
  now?: Date;
}): WeekScheduleOverrides {
  const { planDayId, targetWeekday, planDays, settings, now = new Date() } = params;
  const weekStartKey = getWeekStartKey(now);
  const currentMap = resolveEffectivePlanDayWeekdays(planDays, settings, weekStartKey);

  const nextOverrides: Record<string, number> =
    settings.weekScheduleOverrides?.weekStartKey === weekStartKey
      ? { ...settings.weekScheduleOverrides.planDayWeekdays }
      : {};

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

  const effectiveWeekdayByPlanDayId = resolveEffectivePlanDayWeekdays(
    planDays,
    settings,
    weekStartKey
  );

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
  const gymCompletedDates = new Set<string>();
  const gymCompletedPlanDaysThisWeek = new Set<string>();
  for (const s of sessions) {
    if (s.isDeleted || s.type !== 'gym' || !s.completedAt) continue;
    const dk = toLocalDateKey(new Date(s.dateUtc));
    if (weekDateSet.has(dk)) {
      gymCompletedDates.add(dk);
      if (s.planDayId) gymCompletedPlanDaysThisWeek.add(s.planDayId);
    }
  }

  // Track effective external load events (including auto-counted scheduled BJJ)
  const effectiveExternal = resolveEffectiveExternalEvents(sessions, settings, now, 7);
  const externalCompletedDates = new Set(
    effectiveExternal
      .filter((e) => weekDateSet.has(e.dateKey))
      .map((e) => e.dateKey)
  );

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
    const isToday = dateKey === todayKey;
    const isPast = dateKey < todayKey;
    const isGymCompletedOnDate = gymCompletedDates.has(dateKey);
    const isPlanDayCompletedThisWeek = Boolean(
      planDay && gymCompletedPlanDaysThisWeek.has(planDay.id)
    );
    const isExternalCompleted = externalCompletedDates.has(dateKey);

    let shortLabel = '—';
    if (planDay) {
      shortLabel = derivePlanDayShortLabel(planDay);
    } else if (externalSlot) {
      shortLabel = externalShortLabel;
    }

    const isCompleted = planDay
      ? isGymCompletedOnDate || isPlanDayCompletedThisWeek
      : externalSlot
        ? isExternalCompleted || isGymCompletedOnDate
        : isGymCompletedOnDate || isExternalCompleted;

    return {
      weekday,
      weekdayLabel: DAY_OF_WEEK_LABELS[weekday],
      dateKey,
      isToday,
      isPast,
      planDay,
      externalSlot,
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

  // Determine next recommended gym PlanDay:
  // 1) Today's assigned gym day if not completed yet
  // 2) Next upcoming uncompleted assigned gym day from today onwards in this week
  // 3) Any remaining uncompleted gym day in this week (earlier missed day)
  // 4) Fallback to classic rotation after last completed gym session
  let nextRecommendedPlanDay: PlanDay | undefined;
  if (todaySlot.planDay && !todaySlot.isCompleted) {
    nextRecommendedPlanDay = todaySlot.planDay;
  } else {
    const todayIdx = slots.findIndex((s) => s.isToday);
    const orderedFromToday = [
      ...slots.slice(Math.max(0, todayIdx + 1)),
      ...slots.slice(0, Math.max(0, todayIdx)),
    ];
    const upcomingSlot = orderedFromToday.find(
      (s) => s.planDay && !s.isCompleted
    );
    if (upcomingSlot?.planDay) {
      nextRecommendedPlanDay = upcomingSlot.planDay;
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
    effectiveWeekdayByPlanDayId,
  };
}
