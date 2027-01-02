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
import {
  dependsOnGym,
  isSameGym,
  wasLifted,
} from './lastSession';
import { plannedSets } from './nextSets';
import { calculateRirAdjustedE1rm, gainsByExercise, hardestSet, isHarderSet, isNewBest } from './plateau';
import { formatKgDe, isAssisted } from './progression';
import { planDayRegion } from './recovery';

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
  /** No day left for them this week: they come on this weekday of the next one */
  laterPlanDays: { planDay: PlanDay; weekday: number }[];
  todayStatus: TodayStatusBanner;
  nextRecommendedPlanDay?: PlanDay;
  /** Weekday of that workout (the first of next week if this one is through) */
  nextRecommendedWeekday?: number;
  /** Past days of this week whose workout is still open (oldest first). */
  missedPlanDaySlots: WeekDaySlot[];
  /** Today is free, and one more workout would bring the week back to the weekdays of the plan */
  catchesUpToday: boolean;
}

export interface CompletedDayExerciseRow {
  exerciseId: string;
  name: string;
  setsCount: number;
  /** The best set of the day, in words and as it was */
  topSetLabel: string;
  top: { weightKg: number; reps: number; isHelp: boolean };
  /** What got better since the last time: „+10 kg“, „+2 Wdh.“ */
  gain?: string;
  isRecord?: boolean;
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

const byWeekday = (a: number, b: number) => ((a + 6) % 7) - ((b + 6) % 7); // Mo first, So last

export const hasWeekday = (day: PlanDay) => day.defaultWeekday !== undefined && day.defaultWeekday !== null;

/** As one reads a week: Monday first, flexible days last in the order they were added */
export const inWeekOrder = (days: readonly PlanDay[]): PlanDay[] =>
  [...days].sort((a, b) =>
    hasWeekday(a) && hasWeekday(b)
      ? byWeekday(a.defaultWeekday!, b.defaultWeekday!) || a.orderIndex - b.orderIndex
      : Number(hasWeekday(b)) - Number(hasWeekday(a)) || a.orderIndex - b.orderIndex
  );

const addDays = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);

/** Days of the plan with a weekday of their own, Monday first. Their order is the round. */
function fixedPlanDays(planDays: PlanDay[]): PlanDay[] {
  const byDay = new Map<number, PlanDay>();
  for (const day of planDays) {
    const wd = day.defaultWeekday;
    if (wd !== undefined && wd !== null && wd >= 0 && wd <= 6 && !byDay.has(wd)) byDay.set(wd, day);
  }
  return [...byDay.keys()].sort(byWeekday).map((wd) => byDay.get(wd)!);
}

interface DoneWorkout {
  planDayId?: string;
  weekday: number;
  dateKey: string;
  weekStartKey: string;
}

/** Finished gym workouts, oldest first. The same workout twice on one date counts once. */
function finishedWorkouts(sessions: WorkoutSession[]): DoneWorkout[] {
  const seen = new Set<string>();
  return sessions
    .filter((s) => !s.isDeleted && s.type === 'gym' && s.completedAt)
    .sort((a, b) => new Date(a.dateUtc).getTime() - new Date(b.dateUtc).getTime())
    .flatMap((s) => {
      const date = new Date(s.dateUtc);
      const dateKey = toLocalDateKey(date);
      const key = `${dateKey} ${s.planDayId ?? s.id}`;
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ planDayId: s.planDayId, weekday: date.getDay(), dateKey, weekStartKey: getWeekStartKey(date) }];
    });
}

/** Takes every finished workout off the list once. `extra` = done after the list was finished. */
function takeOff(list: string[], done: DoneWorkout[]): { left: string[]; extra: string[] } {
  const left = [...list];
  const extra: string[] = [];
  for (const { planDayId } of done) {
    if (!planDayId) continue;
    const i = left.indexOf(planDayId);
    if (i >= 0) left.splice(i, 1);
    else if (left.length === 0) extra.push(planDayId);
  }
  return { left, extra };
}

/**
 * What a week takes over from the one before: workouts nobody did, as long as they have waited
 * longest. Whoever skips one on purpose and does the others gets it on its own weekday again.
 */
function takenOver(ids: string[], left: string[], age: (id: string) => number): string[] {
  const wholeRound = ids.every((id) => left.includes(id));
  const open = [...new Set(left)].filter((id) => !wholeRound || left.indexOf(id) !== left.lastIndexOf(id));
  const oldestFirst = [...ids].sort((a, b) => age(a) - age(b));
  const stop = oldestFirst.findIndex((id) => !open.includes(id));
  const waiting = open.filter((id) => stop < 0 || oldestFirst.indexOf(id) < stop);
  // The round that follows brings it back soon enough: not twice in a row
  const nextTime = (id: string, i: number) => waiting.length - i + ids.indexOf(id);
  return waiting.filter((id, i) => nextTime(id, i) >= Math.max(2, ids.length - 1));
}

/**
 * Everything the week starting on `monday` has to offer, in order: first what is left of the round
 * before, then the whole round once. Skipped workouts never fall out, they push the rest back.
 * One more workout on a free day brings the week back to the weekdays of the plan.
 * `roundOf` = what the plan has for a week: less than all of it in the week it was made.
 */
function workoutsOfWeek(ids: string[], done: DoneWorkout[], monday: Date, roundOf: (monday: Date) => string[]): string[] {
  const byWeek = new Map<string, DoneWorkout[]>();
  for (const d of done) byWeek.set(d.weekStartKey, [...(byWeek.get(d.weekStartKey) ?? []), d]);
  const last = new Map<string, number>();
  let count = 0;
  if (done.length === 0) return roundOf(monday);
  const [y, m, d] = done[0].weekStartKey.split('-').map(Number);
  let list = roundOf(new Date(y, m - 1, d));
  for (let week = new Date(y, m - 1, d); week < monday; week = addDays(week, 7)) {
    const trained = byWeek.get(toLocalDateKey(week)) ?? [];
    for (const t of trained) if (t.planDayId) last.set(t.planDayId, count++);
    const { left, extra } = takeOff(list, trained);
    const round = roundOf(addDays(week, 7));
    if (left.length > 0) {
      list = [...takenOver(ids, left, (id) => last.get(id) ?? -1), ...round];
    } else {
      // Round finished: from the top again, without what was already done early
      list = round.filter((id) => !extra.includes(id));
      if (list.length === 0) list = round;
    }
  }
  return list;
}

/**
 * Lays workouts on the free training days, in order. With room to spare (one was done early) each
 * keeps its own weekday, so the day that became free stays free. What would train the same half of
 * the body as the day before lets the next one go first.
 */
function layOnDays(
  list: string[],
  days: number[],
  ownDay: (id: string) => number | undefined,
  tooSoon: (id: string, weekday: number, laid: Map<number, string>) => boolean
): { laid: Map<number, string>; later: string[] } {
  const laid = new Map<number, string>();
  const later = [...list];
  if (list.length >= days.length) {
    for (const wd of days) {
      const fits = later.findIndex((id) => !tooSoon(id, wd, laid));
      laid.set(wd, later.splice(Math.max(0, fits), 1)[0]);
    }
    return { laid, later };
  }
  let end = days.length;
  for (let i = list.length - 1; i >= 0; i--) {
    const own = days.findIndex((wd) => wd === ownDay(list[i]));
    end = own >= i && own < end ? own : end - 1;
    laid.set(days[end], list[i]);
  }
  return { laid, later: [] };
}

interface WeekParams {
  planDays: PlanDay[];
  sessions: WorkoutSession[];
  settings: AppSettings;
  /** Needed to keep the same half of the body off two days in a row */
  exercisesById?: Map<string, Exercise>;
  now?: Date;
}

interface WeekPlacement {
  /** All workouts of this week in order, done ones included */
  list: string[];
  /** Not done yet, in order */
  left: string[];
  /** Weekday → workout, today and later */
  upcoming: Map<number, string>;
  /** Weekday → workout that was due on a past day and is still not done */
  open: Map<number, string>;
  /** No day left this week */
  later: string[];
}

/**
 * What lies on which day of this week. The training days come from the plan, their content from what
 * was really trained. Derived from the sessions every time, so discarding or deleting a workout
 * undoes it by itself. Only „Verschieben“ is stored (`weekScheduleOverrides`).
 */
function placeWeek({ planDays, sessions, settings, exercisesById, now = new Date() }: WeekParams): WeekPlacement {
  const weekStartKey = getWeekStartKey(now);
  const fixed = fixedPlanDays(planDays);
  const ids = fixed.map((d) => d.id);
  const all = finishedWorkouts(sessions);
  const done = all.filter((d) => d.weekStartKey === weekStartKey);

  const stored = settings.weekScheduleOverrides;
  const moved = stored?.weekStartKey === weekStartKey ? stored : undefined;
  const ownDay = (id: string) =>
    moved?.planDayWeekdays[id] ?? fixed.find((d) => d.id === id)?.defaultWeekday ?? undefined;
  const arranged = moved?.arrangement?.list.every((id) => ids.includes(id)) ? moved.arrangement : undefined;
  let list: string[];
  let days: number[];
  if (arranged) {
    list = arranged.list;
    days = arranged.weekdays;
  } else if (moved) {
    // Moved with an earlier version, or a weekday of the plan was changed since
    list = [...ids].sort((a, b) => byWeekday(ownDay(a)!, ownDay(b)!));
    days = [...new Set(list.map((id) => ownDay(id)!))];
  } else {
    // A plan made on Wednesday had no Monday yet: nothing was missed there
    const there = (monday: Date) =>
      fixed.filter((d) => !d.since || d.since <= toLocalDateKey(addDays(monday, (d.defaultWeekday! + 6) % 7)));
    const monday = getMondayOfWeek(now);
    list = workoutsOfWeek(ids, all, monday, (week) => there(week).map((d) => d.id));
    days = there(monday).map((d) => d.defaultWeekday!);
  }

  const { left } = takeOff(list, done);
  const isPast = (wd: number) => byWeekday(wd, now.getDay()) < 0;
  const trainedOn = new Set(done.map((d) => d.weekday));
  const free = days.filter((wd) => !isPast(wd) && !(wd === now.getDay() && trainedOn.has(wd)));

  // Same rule as the plan builder, unless the plan or the user wants it that way
  const region = new Map(fixed.map((d) => [d.id, exercisesById && planDayRegion(d, exercisesById)]));
  const sameRegion = (a?: string, b?: string) => Boolean(a && b && region.get(a) && region.get(a) === region.get(b));
  const wanted = fixed.some((d) =>
    fixed.some((e) => e !== d && e.defaultWeekday === (d.defaultWeekday! + 1) % 7 && sameRegion(d.id, e.id))
  );
  const sundayKey = toLocalDateKey(addDays(getMondayOfWeek(now), -1));
  const tooSoon = (id: string, wd: number, laid: Map<number, string>) => {
    if (moved || wanted) return false;
    const before = wd === 1 ? all.filter((d) => d.dateKey === sundayKey) : done.filter((d) => d.weekday === (wd + 6) % 7);
    return sameRegion(laid.get((wd + 6) % 7), id) || before.some((d) => sameRegion(d.planDayId, id));
  };
  const { laid: upcoming, later } = layOnDays(left, free, ownDay, tooSoon);

  // A past day without training keeps what lay there after the last workout before it, until that is
  // done: two days skipped are two different workouts that are open
  const open = new Map<number, string>();
  for (const wd of WEEKDAYS_MON_TO_SUN) {
    if (!isPast(wd) || trainedOn.has(wd)) continue;
    const before = done.filter((d) => byWeekday(d.weekday, wd) < 0);
    const since = days.filter((x) => before.every((d) => byWeekday(d.weekday, x) < 0));
    const due = arranged?.open[wd] ?? layOnDays(takeOff(list, before).left, since, ownDay, tooSoon).laid.get(wd);
    if (due && left.includes(due)) open.set(wd, due);
  }
  return { list, left, upcoming, open, later };
}

/**
 * Moves what lies on one day to another, for this week only. Is that day taken, both swap.
 */
export function movePlanDayForWeek(
  params: WeekParams & { fromWeekday: number; targetWeekday: number }
): WeekScheduleOverrides | undefined {
  const { fromWeekday, targetWeekday, settings, now = new Date() } = params;
  const week = placeWeek(params);
  const moving = week.upcoming.get(fromWeekday);
  if (!moving || fromWeekday === targetWeekday) return settings.weekScheduleOverrides;

  const days = new Map(week.upcoming);
  const other = days.get(targetWeekday);
  days.set(targetWeekday, moving);
  if (other) days.set(fromWeekday, other);
  else days.delete(fromWeekday);

  const weekdays = [...days.keys()].sort(byWeekday);
  const order = weekdays.map((wd) => days.get(wd)!);
  const without = (list: string[], taken: string[]) => takeOff(list, taken.map((planDayId) => ({ planDayId }) as DoneWorkout)).left;
  return {
    weekStartKey: getWeekStartKey(now),
    planDayWeekdays: Object.fromEntries(weekdays.map((wd) => [days.get(wd)!, wd])),
    arrangement: {
      weekdays,
      list: [...without(week.list, week.left), ...order, ...without(week.left, order)],
      open: Object.fromEntries(week.open),
    },
  };
}

export function buildWeekSchedule(params: WeekParams): WeekScheduleSummary {
  const { planDays, sessions, settings, now = new Date() } = params;
  const monday = getMondayOfWeek(now);
  const weekStartKey = toLocalDateKey(monday);
  const todayKey = toLocalDateKey(now);

  const byId = new Map(planDays.map((d) => [d.id, d]));
  const placed = placeWeek({ ...params, now });

  // Collect date keys for Mon..Sun of this week
  const weekDates = WEEKDAYS_MON_TO_SUN.map((weekday, idx) => {
    const d = new Date(monday.getTime());
    d.setDate(monday.getDate() + idx);
    return { weekday, dateKey: toLocalDateKey(d) };
  });
  const weekDateSet = new Set(weekDates.map((w) => w.dateKey));

  // Track completed gym sessions in this week by dateKey and by planDayId
  const gymSessionByDate = new Map<string, WorkoutSession>();
  const doneThisWeek = new Set<string>();
  const externalSessionByDate = new Map<string, WorkoutSession>();

  for (const s of sessions) {
    if (s.isDeleted) continue;
    const dk = toLocalDateKey(new Date(s.dateUtc));
    if (!weekDateSet.has(dk)) continue;

    if (s.type === 'gym' && s.completedAt) {
      if (!gymSessionByDate.has(dk)) {
        gymSessionByDate.set(dk, s);
      }
      if (s.planDayId) doneThisWeek.add(s.planDayId);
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
    const externalSlot = externalScheduleByWeekday.get(weekday);
    const completedGymSession = gymSessionByDate.get(dateKey);
    const planDay = byId.get(
      (completedGymSession
        ? completedGymSession.planDayId
        : placed.upcoming.get(weekday) ?? placed.open.get(weekday)) ?? ''
    );
    const externalOverrideSession = externalSessionByDate.get(dateKey);
    const effectiveExternalIntensity = effectiveExternalByDate.get(dateKey);

    const isToday = dateKey === todayKey;
    const isPast = dateKey < todayKey;
    const isFuture = dateKey > todayKey;
    const isGymCompletedOnDate = Boolean(completedGymSession);
    const isExternalCompleted = Boolean(effectiveExternalIntensity);

    let shortLabel = '—';
    if (completedGymSession) {
      // The label names what was done, never what had been planned instead
      shortLabel = derivePlanDayShortLabel(
        planDay ?? { name: completedGymSession.planDayName ?? 'Kraft' }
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

  // What comes next: the next one laid on a day, otherwise the first of next week
  const fixed = fixedPlanDays(planDays);
  const firstOf = (days: Map<number, string>) => [...days].sort((a, b) => byWeekday(a[0], b[0]))[0];
  const next = firstOf(placed.upcoming) ?? firstOf(placeWeek({ ...params, now: addDays(monday, 7) }).upcoming);
  let nextRecommendedPlanDay = byId.get(next?.[1] ?? '');
  if (!nextRecommendedPlanDay && planDays.length > 0) {
    // No day of the plan has a weekday: simply the one after the last
    const last = finishedWorkouts(sessions).filter((d) => byId.has(d.planDayId ?? '')).pop();
    nextRecommendedPlanDay = planDays[(planDays.findIndex((d) => d.id === last?.planDayId) + 1) % planDays.length];
  }

  const shown = new Set([...placed.upcoming.values(), ...doneThisWeek]);
  return {
    weekStartKey,
    slots,
    todaySlot,
    flexiblePlanDays: planDays.filter((d) => !fixed.includes(d) && !doneThisWeek.has(d.id)),
    laterPlanDays: placed.later.flatMap((id, i) => {
      const planDay = byId.get(id);
      const weekday = fixed[i]?.defaultWeekday;
      if (!planDay || typeof weekday !== 'number' || shown.has(id)) return [];
      shown.add(id);
      return [{ planDay, weekday }];
    }),
    todayStatus,
    nextRecommendedPlanDay,
    nextRecommendedWeekday: next?.[0],
    missedPlanDaySlots: slots.filter((s) => s.isPast && s.planDay && !s.completedGymSession),
    catchesUpToday:
      placed.later.length === 1 && !todaySlot.completedGymSession && !placed.upcoming.has(todaySlot.weekday),
  };
}

/**
 * The workout an exercise comes up in the next time, as „Heute“ lays them on the days: this week as it is, the
 * following ones as if nothing were left out. Without a day of its own, a workout comes after the last one done.
 */
export function nextWorkoutWith(exerciseId: string, params: WeekParams): { planDay: PlanDay; dateKey?: string } | undefined {
  const { planDays, now = new Date() } = params;
  const has = (d?: PlanDay) => Boolean(d?.exercises.some((pe) => pe.exerciseId === exerciseId && pe.targetSets > 0));
  if (!planDays.some(has)) return undefined;

  const fixed = fixedPlanDays(planDays);
  if (fixed.some(has)) {
    let sessions = params.sessions;
    // Two weeks are enough for any round. What was pushed back can take one more
    for (let week = 0; week < 4; week++) {
      const monday = addDays(getMondayOfWeek(now), 7 * week);
      const laid = [...placeWeek({ ...params, sessions, now: week === 0 ? now : monday }).upcoming].sort((a, b) => byWeekday(a[0], b[0]));
      for (const [weekday, id] of laid) {
        const planDay = fixed.find((d) => d.id === id)!;
        const date = addDays(monday, (weekday + 6) % 7);
        if (has(planDay)) return { planDay, dateKey: toLocalDateKey(date) };
        const dateUtc = new Date(date.getTime() + 12 * 3_600_000).toISOString();
        sessions = [...sessions, { id: `${week}-${weekday}`, type: 'gym', planDayId: id, dateUtc, completedAt: dateUtc, isDeload: false, updatedAt: dateUtc, isDeleted: false }];
      }
    }
  }
  const last = finishedWorkouts(params.sessions).filter((d) => planDays.some((p) => p.id === d.planDayId)).pop();
  const after = planDays.findIndex((d) => d.id === last?.planDayId) + 1;
  const planDay = [...planDays.slice(after), ...planDays.slice(0, after)].find(has);
  return planDay && { planDay };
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
  /** The day as it is planned: its order is the order of the rows */
  planDay?: PlanDay;
  weeklyGymDone: number;
  weeklyGymTarget: number;
}): CompletedDayStats {
  const {
    session,
    allSessions,
    setLogs,
    exercisesById,
    planDay,
    weeklyGymDone,
    weeklyGymTarget,
  } = params;

  const sessionWorkLogs = setLogs.filter(
    (l) => !l.isDeleted && l.sessionId === session.id && l.setType === 'work'
  );

  const byExercise = new Map(
    setsByExercise(sessionWorkLogs, planDay, exercisesById).map(({ exerciseId, logs }) => [exerciseId, logs])
  );

  const sessionsById = new Map(allSessions.map((s) => [s.id, s]));
  const sessionDateMs = new Date(session.dateUtc).getTime();

  let progressedCount = 0;
  let bestPrExercise: string | undefined;
  const gains = gainsByExercise({ session, sessionLogs: sessionWorkLogs, historicalLogs: setLogs, exercisesById, sessionsById });
  const exerciseRows: CompletedDayExerciseRow[] = [];

  for (const [exId, logs] of byExercise.entries()) {
    const ex = exercisesById.get(exId);
    const exName = ex?.name ?? exId;

    const assisted = isAssisted({ id: exId });
    // Only failed attempts: then the first of them stands there as it was
    const hardest = hardestSet({ id: exId }, logs);
    const topLog = hardest ?? logs[0];
    const curBestE1rm = Math.max(
      ...logs.map((l) => (l.e1rmEst > 0 ? l.e1rmEst : calculateRirAdjustedE1rm(l.weightKg, l.reps, l.rir)))
    );

    const topSetLabel =
      topLog.weightKg > 0
        ? `${formatKgDe(topLog.weightKg)} kg${assisted ? ' Hilfe' : ''} × ${topLog.reps}`
        : `${topLog.reps} Wdh.`;

    exerciseRows.push({
      exerciseId: exId,
      name: exName,
      setsCount: logs.length,
      topSetLabel,
      top: { weightKg: topLog.weightKg, reps: topLog.reps, isHelp: assisted },
      gain: gains.get(exId)?.gain,
      isRecord: gains.get(exId)?.isRecord,
    });

    // Compare against prior completed gym logs for this exercise
    const priorLogs = setLogs.filter((l) => {
      if (l.isDeleted || l.setType !== 'work' || l.exerciseId !== exId || !wasLifted(l)) return false;
      if (l.sessionId === session.id) return false;
      const s = sessionsById.get(l.sessionId);
      if (!s || s.isDeleted || s.type !== 'gym' || !s.completedAt) return false;
      if (ex && dependsOnGym(ex) && !isSameGym(s, session.gymProfileId)) return false;
      return new Date(s.dateUtc).getTime() < sessionDateMs;
    });

    const priorHardest = hardestSet({ id: exId }, priorLogs);
    if (hardest && priorHardest) {
      const histBestE1rm = Math.max(
        ...priorLogs.map((l) =>
          l.e1rmEst > 0 ? l.e1rmEst : calculateRirAdjustedE1rm(l.weightKg, l.reps, l.rir)
        )
      );
      if (!assisted && isNewBest(curBestE1rm, histBestE1rm)) {
        progressedCount += 1;
        if (!bestPrExercise) bestPrExercise = exName;
      } else if (isHarderSet({ id: exId }, hardest, priorHardest)) {
        progressedCount += 1;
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

  // What stands at an exercise is not said a second time below the list
  const silentBest = bestPrExercise && !exerciseRows.some((r) => r.name === bestPrExercise && r.gain) ? bestPrExercise : undefined;
  let motivationLine = '';
  if (!session.isDeload) {
    if (silentBest) motivationLine = `Neuer Bestwert: ${silentBest}.`;
    else if (weeklyGymDone >= weeklyGymTarget) motivationLine = 'Wochenziel erreicht.';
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

export interface PlannedIncrease {
  exerciseId: string;
  exerciseName: string;
  weightKg: number;
  previousKg: number;
}

/**
 * The working sets of one workout by exercise, in the order of the plan. In which order they were really done is not
 * stored; what is not in the plan comes last, by name. `warmups`: those as well.
 */
export function setsByExercise(
  logs: readonly SetLog[],
  planDay: PlanDay | undefined,
  exercisesById: ReadonlyMap<string, Exercise>,
  warmups = false
): { exerciseId: string; name: string; logs: SetLog[] }[] {
  const place = (l: SetLog) => {
    const own = planDay?.exercises.findIndex((pe) => pe.exerciseId === l.exerciseId) ?? -1;
    const instead = own >= 0 ? own : planDay?.exercises.findIndex((pe) => pe.exerciseId === l.plannedExerciseId) ?? -1;
    return instead >= 0 ? instead : Infinity;
  };
  const rows = new Map<string, { exerciseId: string; name: string; logs: SetLog[]; at: number }>();
  for (const l of logs) {
    if (l.isDeleted || (l.setType !== 'work' && !warmups)) continue;
    const row = rows.get(l.exerciseId);
    if (row) {
      row.logs.push(l);
      row.at = Math.min(row.at, place(l));
    } else {
      rows.set(l.exerciseId, { exerciseId: l.exerciseId, name: exercisesById.get(l.exerciseId)?.name ?? l.exerciseId, logs: [l], at: place(l) });
    }
  }
  return [...rows.values()]
    .sort((a, b) => (a.at === b.at ? a.name.localeCompare(b.name, 'de') : a.at - b.at))
    .map(({ exerciseId, name, logs: own }) => ({ exerciseId, name, logs: own }));
}

/**
 * Exercises of a plan day whose next progression step raises the weight (compared with
 * the last workout that counts), in plan order. Used on „Heute“ and on the summary.
 */
export function findPlannedIncreases(params: {
  planDay: PlanDay;
  exercisesById: Map<string, Exercise>;
  sessions: WorkoutSession[];
  setLogs: SetLog[];
  gymProfile?: GymProfile;
  /** All days of the plan: the same exercise can have its own range on another day */
  planDays?: PlanDay[];
  now?: Date;
}): PlannedIncrease[] {
  const { planDay, exercisesById, sessions, setLogs, gymProfile, planDays, now } = params;
  const sessionsById = new Map(sessions.map((s) => [s.id, s]));

  const increases: PlannedIncrease[] = [];
  for (const pe of planDay.exercises) {
    if (pe.targetSets <= 0) continue;
    const ex = exercisesById.get(pe.exerciseId);
    // With assistance more kilos are more help, never an increase
    if (!ex || ex.isBodyweight || isAssisted(ex)) continue;

    const { lastLogs, progression: plan } = plannedSets({
      exercise: ex,
      planExercise: pe,
      planDayId: planDay.id,
      planDays: planDays ?? [planDay],
      setLogs,
      sessionsById,
      gymProfile,
      isDeload: false,
      now,
    });
    const lifted = lastLogs.filter(wasLifted);
    if (lifted.length === 0) continue;

    const prevMaxWeight = Math.max(...lifted.map((l) => l.weightKg));
    const nextMaxWeight = Math.max(...plan.sets.map((s) => s.weightKg));
    if (nextMaxWeight > prevMaxWeight + 1e-6) {
      increases.push({
        exerciseId: ex.id,
        exerciseName: ex.name,
        weightKg: nextMaxWeight,
        previousKg: prevMaxWeight,
      });
    }
  }

  return increases;
}

/** The first of them, for places with room for one. */
export function findPlannedIncrease(
  params: Parameters<typeof findPlannedIncreases>[0]
): PlannedIncrease | null {
  return findPlannedIncreases(params)[0] ?? null;
}
