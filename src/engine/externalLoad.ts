import type { AppSettings, ExternalIntensity, ExternalScheduleSlot, WorkoutSession } from '../types/domain';
import { DAY_OF_WEEK_LABELS } from '../types/domain';

export interface EffectiveExternalEvent {
  dateKey: string; // Local YYYY-MM-DD
  dayOfWeek: number;
  occurredAt: Date;
  intensity: 'light_tech' | 'hard_sparring';
  source: 'manual' | 'scheduled';
  timeLabel?: string;
  sessionId?: string;
}

export interface ScheduledExternalBannerState {
  dateKey: string;
  dayLabel: string;
  isToday: boolean;
  timeLabel: string;
  /** What counts automatically until the user says otherwise. */
  defaultIntensity: 'light_tech' | 'hard_sparring';
}

/**
 * The entry the user made for a local date: the latest non-deleted external session.
 * Older duplicates (e.g. from a fast double tap) are ignored everywhere the same way.
 */
export function latestExternalForDate(
  sessions: WorkoutSession[],
  dateKey: string
): WorkoutSession | undefined {
  let best: WorkoutSession | undefined;
  for (const s of sessions) {
    if (s.isDeleted || s.type !== 'external_load') continue;
    if (toLocalDateKey(new Date(s.dateUtc)) !== dateKey) continue;
    if (!best || s.updatedAt > best.updatedAt) best = s;
  }
  return best;
}

export type ExternalWritePlan =
  | { kind: 'none' }
  | { kind: 'create'; deleteIds: string[] }
  | { kind: 'update'; id: string; deleteIds: string[] }
  | { kind: 'delete'; deleteIds: string[] };

/**
 * How to store one answer for a date: keep exactly one entry (the latest), mark all older
 * duplicates deleted. `null` removes the entry (back to the automatic default / nothing).
 */
export function planExternalWrite(
  sessions: WorkoutSession[],
  dateKey: string,
  intensity: ExternalIntensity | null
): ExternalWritePlan {
  const same = sessions
    .filter(
      (s) =>
        !s.isDeleted && s.type === 'external_load' && toLocalDateKey(new Date(s.dateUtc)) === dateKey
    )
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
  const [keep, ...dupes] = same;
  const deleteIds = dupes.map((s) => s.id);
  if (intensity === null) {
    return keep ? { kind: 'delete', deleteIds: [keep.id, ...deleteIds] } : { kind: 'none' };
  }
  if (keep) return { kind: 'update', id: keep.id, deleteIds };
  return { kind: 'create', deleteIds };
}

export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** "Di, 15.12." — short German day label for the week UI. */
export function formatDayLabelDe(date: Date): string {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${DAY_OF_WEEK_LABELS[date.getDay()]}, ${d}.${m}.`;
}

/** "YYYY-MM-DD" → "TT.MM.JJJJ" (never show raw ISO dates in the UI). */
export function formatDateKeyDe(dateKey: string): string {
  const [y, m, d] = dateKey.split('-');
  if (!y || !m || !d) return dateKey;
  return `${d}.${m}.${y}`;
}

/** Local Date from "YYYY-MM-DD" (noon, DST-safe). */
export function dateFromKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function parseSlotStartTime(timeLabel: string): { hour: number; minute: number } {
  const match = timeLabel.match(/(\d{1,2})(?::(\d{2}))?/);
  if (!match) return { hour: 18, minute: 0 };
  const hour = Math.max(0, Math.min(23, parseInt(match[1], 10)));
  const minute = match[2] ? Math.max(0, Math.min(59, parseInt(match[2], 10))) : 0;
  return { hour, minute };
}

function buildLocalDateTime(baseDay: Date, hour: number, minute: number): Date {
  return new Date(
    baseDay.getFullYear(),
    baseDay.getMonth(),
    baseDay.getDate(),
    hour,
    minute,
    0,
    0
  );
}

/**
 * Resolves effective external load events (e.g. BJJ) over a lookback window.
 * - Scheduled slots whose start time has passed automatically count with
 *   `settings.defaultExternalIntensity ?? 'hard_sparring'`, unless overridden
 *   by a manual/exception session on that local date (`light_tech`, `hard_sparring`, or `skipped`).
 * - Manual sessions on unscheduled days also count normally (unless `skipped`).
 */
export function resolveEffectiveExternalEvents(
  sessions: WorkoutSession[],
  settings: AppSettings,
  now: Date = new Date(),
  lookbackDays = 14
): EffectiveExternalEvent[] {
  if (!settings.enableExternalLoad) return [];

  const defaultIntensity = settings.defaultExternalIntensity ?? 'hard_sparring';
  const cutoffMs = now.getTime() - lookbackDays * 24 * 60 * 60 * 1000;

  // Map latest non-deleted external session per local dateKey
  const manualByDate = new Map<string, WorkoutSession>();
  for (const s of sessions) {
    if (s.isDeleted || s.type !== 'external_load') continue;
    const d = new Date(s.dateUtc);
    if (d.getTime() < cutoffMs - 24 * 60 * 60 * 1000) continue;
    const key = toLocalDateKey(d);
    const existing = manualByDate.get(key);
    if (!existing || s.updatedAt > existing.updatedAt) {
      manualByDate.set(key, s);
    }
  }

  const slotsByDow = new Map<number, ExternalScheduleSlot[]>();
  for (const slot of settings.plannedExternalSchedule) {
    const arr = slotsByDow.get(slot.dayOfWeek) ?? [];
    arr.push(slot);
    slotsByDow.set(slot.dayOfWeek, arr);
  }

  const events: EffectiveExternalEvent[] = [];
  const handledDates = new Set<string>();

  for (let offset = 0; offset <= lookbackDays; offset++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    const dateKey = toLocalDateKey(day);
    const dow = day.getDay();
    const manual = manualByDate.get(dateKey);

    if (manual) {
      handledDates.add(dateKey);
      if (manual.externalIntensity === 'skipped') {
        // Opted out: neither counts nor triggers fatigue
        continue;
      }
      events.push({
        dateKey,
        dayOfWeek: dow,
        occurredAt: new Date(manual.dateUtc),
        intensity: manual.externalIntensity ?? defaultIntensity,
        source: 'manual',
        sessionId: manual.id,
      });
      continue;
    }

    const slots = slotsByDow.get(dow);
    if (!slots || slots.length === 0) continue;

    // Pick first started slot on this day
    const startedSlot = slots.find((slot) => {
      const { hour, minute } = parseSlotStartTime(slot.timeLabel);
      const startDt = buildLocalDateTime(day, hour, minute);
      return startDt.getTime() <= now.getTime();
    });

    if (startedSlot) {
      handledDates.add(dateKey);
      const { hour, minute } = parseSlotStartTime(startedSlot.timeLabel);
      const startDt = buildLocalDateTime(day, hour, minute);
      if (startDt.getTime() >= cutoffMs) {
        events.push({
          dateKey,
          dayOfWeek: dow,
          occurredAt: startDt,
          intensity: defaultIntensity,
          source: 'scheduled',
          timeLabel: startedSlot.timeLabel,
        });
      }
    }
  }

  // Include any manual external sessions in range not yet captured
  for (const [dateKey, manual] of manualByDate.entries()) {
    if (handledDates.has(dateKey)) continue;
    if (manual.externalIntensity === 'skipped') continue;
    const d = new Date(manual.dateUtc);
    if (d.getTime() < cutoffMs) continue;
    events.push({
      dateKey,
      dayOfWeek: d.getDay(),
      occurredAt: d,
      intensity: manual.externalIntensity ?? defaultIntensity,
      source: 'manual',
      sessionId: manual.id,
    });
  }

  return events.sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime());
}

/**
 * The quiet question on "Heute" ("BJJ gestern – wie war's?") ONLY when:
 * - today's scheduled slot has started (<= now), or yesterday had a scheduled slot, AND
 * - the user has not answered for that date yet.
 * Once answered (Sparring, Technik or Ausgefallen) it never asks again for that date.
 * On all other days returns null so "Heute" stays uncluttered.
 */
export function getRecentScheduledExternalBanner(
  sessions: WorkoutSession[],
  settings: AppSettings,
  now: Date = new Date()
): ScheduledExternalBannerState | null {
  if (!settings.enableExternalLoad || settings.plannedExternalSchedule.length === 0) {
    return null;
  }

  const defaultIntensity = settings.defaultExternalIntensity ?? 'hard_sparring';

  // Check offset 0 (today, only if start time <= now) then offset 1 (yesterday)
  for (const offset of [0, 1]) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    const dow = day.getDay();
    const slot = settings.plannedExternalSchedule.find((s) => s.dayOfWeek === dow);
    if (!slot) continue;

    if (offset === 0) {
      const { hour, minute } = parseSlotStartTime(slot.timeLabel);
      const startDt = buildLocalDateTime(day, hour, minute);
      if (startDt.getTime() > now.getTime()) {
        continue; // Today's slot hasn't started yet
      }
    }

    const dateKey = toLocalDateKey(day);
    // Already answered for this date → nothing to ask (also not "im Nachhinein").
    if (latestExternalForDate(sessions, dateKey)) continue;

    return {
      dateKey,
      dayLabel: DAY_OF_WEEK_LABELS[dow] ?? '',
      isToday: offset === 0,
      timeLabel: slot.timeLabel,
      defaultIntensity,
    };
  }

  return null;
}
