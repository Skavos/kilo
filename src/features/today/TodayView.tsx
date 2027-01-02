import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Hint } from '../../components/Hint';
import { PageHead } from '../../components/PageHead';
import { Glyph } from '../../design/Glyph';
import { Plate, SportPlate } from '../../design/Plate';
import { useBottomBar } from '../../hooks/useBottomBar';
import {
  dateFromKey,
  formatDayLabelDe,
  getRecentScheduledExternalBanner,
  toLocalDateKey,
} from '../../engine/externalLoad';
import { noteOf } from '../../engine/lastSession';
import { LIGHTER_AFTER_DAYS, isAssisted, minutesLabel } from '../../engine/progression';
import { estimateMinutes, shortenDay, type ShortDay } from '../../engine/dayLength';
import { deloadSetCount, isDeloadDay, startDeloadWeek, type DeloadWeek } from '../../engine/deload';
import { evaluateRecoveryStatus, findSameRegionTrainedRecently } from '../../engine/recovery';
import { RE_ENTRY_GAP_DAYS, daysSinceLastGym, formatGapDe } from '../../engine/volume';
import {
  buildWeekSchedule,
  computeCompletedDayStats,
  type WeekDaySlot,
} from '../../engine/weekSchedule';
import type {
  ActiveWorkoutExerciseDraft,
  AppSettings,
  Exercise,
  ExternalIntensity,
  GymProfile,
  PlanDay,
  SetLog,
  WorkoutSession,
} from '../../types/domain';
import { closeHint, isHintClosed } from '../../services/hints';
import { CloudSign } from '../../components/CloudSign';
import { BackupHint } from './BackupHint';
import { AdjustSheet } from './AdjustSheet';
import { SessionSheet } from '../progress/SessionSheet';
import { DayExercisesSheet } from './DayExercisesSheet';
import { DayExternalControl, ExternalQuestion } from './ExternalControls';
import { WeekDays } from './WeekDays';

interface TodayViewProps {
  settings: AppSettings;
  planDays: PlanDay[];
  setsBySession: Map<string, number>;
  freshSessionId?: string;
  activeGymProfile?: GymProfile;
  gymProfiles: GymProfile[];
  exercisesById: Map<string, Exercise>;
  sessions: WorkoutSession[];
  setLogs: SetLog[];
  /** What got weaker lately, out of how many */
  weaker: { names: string[]; of: number };
  /** Day and hour (useClock): a class at 17:00 is over in the evening */
  clock: string;
  onSetDeloadWeek: (week: DeloadWeek | undefined) => void;
  onStartWorkout: (planDay: PlanDay, isDeload: boolean, dateKey?: string, short?: ShortDay) => void;
  /** The workout as it would begin now */
  onPreview: (planDay: PlanDay, isDeload: boolean, short?: ShortDay) => ActiveWorkoutExerciseDraft[];
  onSetExternalOverrideForDate: (dateKey: string, intensity: ExternalIntensity | null) => void;
  onMovePlanDayForWeek: (fromWeekday: number, targetWeekday: number) => void;
  onSelectGymProfile: (gymProfileId: string) => void;
  onOpenSettings: () => void;
  onShowUndo: (message: string, onUndo: () => void) => void;
  /** A day without exercises cannot be trained yet: opens it in the plan */
  onFillDay: (planDayId: string) => void;
}

const WEEKDAY_NAMES = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

/** Nothing to train yet: a plan of one's own is written down day by day */
const isEmpty = (day: PlanDay) => !day.exercises.some((pe) => pe.targetSets > 0);
const FILL = 'Übungen eintragen';

/** The sets roll in when Kilo opens and when a day is picked, not every time one comes back to this page */
let hasOpened = false;

const onWeekday = (weekday: number) =>
  weekday === (new Date().getDay() + 1) % 7 ? 'morgen' : `am ${WEEKDAY_NAMES[weekday]}`;

function clashHint(clash: { region: string; wasToday: boolean }): string {
  return clash.wasToday
    ? `Heute schon ${clash.region} trainiert. Besser morgen.`
    : `Gestern war ${clash.region} dran. Heute besser Pause.`;
}

export function TodayView({
  settings,
  planDays,
  setsBySession,
  freshSessionId,
  activeGymProfile,
  gymProfiles,
  exercisesById,
  sessions,
  setLogs,
  weaker,
  onSetDeloadWeek,
  onStartWorkout,
  onPreview,
  onSetExternalOverrideForDate,
  onMovePlanDayForWeek,
  onSelectGymProfile,
  onOpenSettings,
  onShowUndo,
  onFillDay,
  clock,
}: TodayViewProps) {
  const [, setHintsClosed] = useState(0);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [selectedFlexibleDayId, setSelectedFlexibleDayId] = useState<string | null>(null);
  /** Only this once, one or the other. Belongs to one workout: whatever comes to lie on its day stays whole */
  const [onlyNow, setOnlyNow] = useState<{ planDayId: string; kind: 'deload' | 'short' }>();
  const [sheet, setSheet] = useState<'exercises' | 'adjust' | null>(null);
  const footRef = useRef<HTMLDivElement | null>(null);
  useBottomBar(footRef);

  const week = useMemo(
    () => buildWeekSchedule({ planDays, sessions, settings, exercisesById }),
    [planDays, sessions, settings, exercisesById]
  );

  const weekGymDone = useMemo(() => {
    const keys = new Set(week.slots.map((s) => s.dateKey));
    return sessions.filter(
      (s) =>
        !s.isDeleted &&
        s.type === 'gym' &&
        Boolean(s.completedAt) &&
        keys.has(toLocalDateKey(new Date(s.dateUtc)))
    ).length;
  }, [sessions, week.slots]);

  const slot: WeekDaySlot =
    week.slots.find((s) => s.dateKey === selectedDateKey) ?? week.todaySlot;
  const laterDay = week.laterPlanDays.find((d) => d.planDay.id === selectedFlexibleDayId);
  const flexibleDay = selectedFlexibleDayId
    ? laterDay?.planDay ?? week.flexiblePlanDays.find((d) => d.id === selectedFlexibleDayId)
    : undefined;
  const isToday = slot.isToday && !flexibleDay;
  const isPast = slot.isPast && !flexibleDay;

  // What is shown is what starts: the lighter week counts for the day you are looking at
  const deloadWeek = settings.deloadWeek;
  const todayKey = week.todaySlot.dateKey;
  const deloadToday = isDeloadDay(deloadWeek, todayKey);
  const inDeloadWeek = isDeloadDay(deloadWeek, flexibleDay ? todayKey : slot.dateKey);

  const nextDay = week.nextRecommendedPlanDay ?? planDays[0];
  const nextWeekday = week.nextRecommendedWeekday;

  const done = useMemo(() => {
    if (flexibleDay || !slot.completedGymSession) return null;
    return computeCompletedDayStats({
      session: slot.completedGymSession,
      allSessions: sessions,
      setLogs,
      exercisesById,
      planDay: planDays.find((d) => d.id === slot.completedGymSession!.planDayId),
      weeklyGymDone: weekGymDone,
      weeklyGymTarget: settings.weeklyGymTarget,
    });
  }, [flexibleDay, slot.completedGymSession, sessions, setLogs, exercisesById, planDays, weekGymDone, settings.weeklyGymTarget]);

  const openDay: PlanDay | undefined = flexibleDay ?? (done ? undefined : slot.planDay);
  const once = onlyNow && onlyNow.planDayId === openDay?.id ? onlyNow.kind : 'normal';
  const setOnce = (kind: 'normal' | 'deload' | 'short') =>
    setOnlyNow(openDay && kind !== 'normal' ? { planDayId: openDay.id, kind } : undefined);
  const deloadOnce = once === 'deload';
  const deload = inDeloadWeek || deloadOnce;

  const recovery = useMemo(() => {
    void clock;
    return evaluateRecoveryStatus({
        sessions,
        settings,
        nextPlanDay: openDay ?? nextDay,
        exercisesById,
        planDays,
        weaker: deloadToday ? undefined : weaker,
      });
  }, [sessions, settings, openDay, nextDay, exercisesById, planDays, weaker, deloadToday, clock]);
  // Pulling forward is only offered when it does not repeat yesterday's muscles
  const findClash = useCallback(
    (planDay: PlanDay | undefined) =>
      planDay
        ? findSameRegionTrainedRecently({ planDay, sessions, setLogs, exercisesById, now: new Date() })
        : null,
    [sessions, setLogs, exercisesById]
  );
  const nextClash = useMemo(() => findClash(nextDay), [findClash, nextDay]);
  const openClash = useMemo(
    () => (laterDay || (slot.isFuture && !flexibleDay) ? findClash(openDay) : null),
    [findClash, slot.isFuture, laterDay, flexibleDay, openDay]
  );
  // Missed = open, not gone: the oldest open workout of this week that fits today's recovery
  const missed = useMemo(() => {
    if (!isToday) return undefined;
    const s = week.missedPlanDaySlots.find((x) => x.planDay && !findClash(x.planDay));
    return s?.planDay ? { weekday: s.weekday, planDay: s.planDay } : undefined;
  }, [isToday, week.missedPlanDaySlots, findClash]);

  const gapDays = useMemo(() => daysSinceLastGym(sessions), [sessions]);
  const backAfter =
    isToday && gapDays !== undefined && gapDays >= RE_ENTRY_GAP_DAYS ? gapDays : undefined;

  const externalQuestion = useMemo(() => {
    void clock;
    return getRecentScheduledExternalBanner(sessions, settings);
  }, [sessions, settings, clock]);
  // On a rest or BJJ day the day itself already shows the same choices
  const askExternal =
    externalQuestion && isToday && !(externalQuestion.isToday && !done && !openDay)
      ? externalQuestion
      : null;

  // One hint at most: a question that is open or a return after a break come first
  const nudge =
    isToday && openDay && !askExternal && backAfter === undefined
      ? recovery.nudges.find((n) => !isHintClosed(n.id))
      : undefined;
  const hint: {
    title: string;
    detail: string;
    action?: { label: string; run: () => void };
    onClose?: () => void;
  } | undefined =
    openDay && backAfter !== undefined
      ? deload
        ? undefined
        : {
            title: `Letztes Training vor ${formatGapDe(backAfter)}`,
            detail: backAfter >= LIGHTER_AFTER_DAYS ? 'Kilo fängt mit etwas weniger Gewicht an.' : 'Heute steigt noch kein Gewicht.',
            action: { label: 'Leichter anfangen, mit Entlastung', run: () => setOnce('deload') },
          }
      : nudge && {
          title: nudge.title,
          detail: nudge.detail,
          action: nudge.offersDeloadWeek
            ? { label: '7 Tage Entlastung', run: () => onSetDeloadWeek(startDeloadWeek()) }
            : undefined,
          onClose: () => {
            closeHint(nudge.id, nudge.quietDays);
            setHintsClosed((n) => n + 1);
          },
        };

  const select = (s: WeekDaySlot) => {
    setSelectedDateKey(s.dateKey);
    setSelectedFlexibleDayId(null);
    setOnce('normal');
  };

  const planned = openDay?.exercises.filter((pe) => pe.targetSets > 0) ?? [];
  const plannedSets = planned.reduce((n, pe) => n + pe.targetSets, 0);
  // Honest expectation: the middle one of the last three times this day was trained, from start to
  // end. Whoever stopped halfway says nothing about the whole day
  const usualMinutes = useMemo(() => {
    if (!openDay) return undefined;
    const minutes = sessions
      .filter((s) => s.planDayId === openDay.id && s.completedAt && !s.isDeload && !s.isDeleted)
      .filter((s) => (setsBySession.get(s.id) ?? 0) >= 0.8 * plannedSets)
      .slice(0, 3)
      .map((s) => (new Date(s.completedAt!).getTime() - new Date(s.dateUtc).getTime()) / 60000)
      .filter((m) => m >= 10 && m <= 240)
      .sort((a, b) => a - b);
    return minutes.length > 0 ? Math.round(minutes[Math.floor(minutes.length / 2)] / 5) * 5 : undefined;
  }, [openDay, plannedSets, sessions, setsBySession]);
  const shorter = openDay && !inDeloadWeek && !isPast ? shortenDay(openDay, exercisesById, usualMinutes) : undefined;
  const short = once === 'short' ? shorter : undefined;
  const setsToday = (pe: PlanDay['exercises'][number]) =>
    deload ? deloadSetCount(pe.targetSets) : short ? short.sets.get(pe.id) ?? 0 : pe.targetSets;
  const exercises = planned.filter((pe) => setsToday(pe) > 0);
  const setCount = exercises.reduce((n, pe) => n + setsToday(pe), 0);
  const minutesToday = short?.minutes ?? usualMinutes ?? (openDay && !isEmpty(openDay) ? estimateMinutes(openDay, exercisesById) : undefined);
  const moveTargets = week.slots.filter((s) => !s.isPast && !s.completedGymSession);
  const canMove = moveTargets.length > 1;
  const catchUpNote = isToday && week.catchesUpToday ? 'Dann passt die Woche wieder zum Plan.' : undefined;

  // Today goes without saying, every other day is named
  const when = laterDay
    ? `Nächste Woche am ${WEEKDAY_NAMES[laterDay.weekday]}`
    : flexibleDay
      ? 'Ohne festen Tag'
      : isToday
        ? null
        : formatDayLabelDe(dateFromKey(slot.dateKey));
  const line = (parts: (string | null | undefined)[]) => {
    const text = parts.filter(Boolean).join(', ');
    return text && text[0].toUpperCase() + text.slice(1);
  };

  // A day shows what lies on it, never the workout of another one. Only today, where it can be started, a day
  // without a workout of its own says what comes next or is still open
  const rest = !done && !openDay;
  const isSport = rest && Boolean(slot.externalSlot || slot.isExternalCompleted);
  const upNext = rest && isToday ? missed?.planDay ?? nextDay : undefined;
  const upNextLine = !upNext
    ? ''
    : missed
      ? `Seit ${WEEKDAY_NAMES[missed.weekday]} offen`
      : nextWeekday !== undefined
        ? `Als Nächstes ${onWeekday(nextWeekday)}`
        : 'Als Nächstes';
  const upNextClash = upNext && !missed ? nextClash : null;
  const rowsOf = (list: PlanDay['exercises'], setsOf: (pe: PlanDay['exercises'][number]) => number) =>
    list
      .map((pe) => ({ name: exercisesById.get(pe.exerciseId)?.name ?? '', sets: setsOf(pe) }))
      .filter((row) => row.sets > 0);
  const upNextRows = rowsOf(upNext?.exercises ?? [], (pe) => (deloadToday ? deloadSetCount(pe.targetSets) : pe.targetSets));
  const [opening] = useState(!hasOpened);
  const isPicked = Boolean(selectedDateKey ?? selectedFlexibleDayId);
  const play = opening || isPicked ? ('quick' as const) : undefined;
  // Another day is another plate
  const plateKey = flexibleDay?.id ?? slot.dateKey;
  useEffect(() => void (hasOpened = true), []);

  const canAdjust = Boolean(openDay);
  const backup = isToday && done ? sessions.filter((s) => s.completedAt).length : 0;

  return (
    <div className="flex-1 flex flex-col">
      <PageHead
        title={
          done
            ? done.session.planDayName || 'Training'
            : openDay
              ? openDay.name
              : slot.externalSlot || slot.isExternalCompleted
                ? settings.externalLoadLabel
                : 'Ruhetag'
        }
        sub={
          done
            ? line([
                when,
                done.workSetsCount === 0
                  ? 'nur aufgewärmt'
                  : done.durationMinutes > 0
                    ? `geschafft in ${minutesLabel(done.durationMinutes)}`
                    : 'geschafft',
                done.session.isDeload ? 'mit Entlastung' : null,
              ])
            : openDay
              ? line([
                  when,
                  exercises.length === 0 ? 'noch keine Übungen' : `${exercises.length} ${exercises.length === 1 ? 'Übung' : 'Übungen'}`,
                  minutesToday && !deload ? `etwa ${minutesToday} Minuten` : null,
                  deload
                    ? inDeloadWeek && deloadWeek
                      ? `Entlastung bis ${formatDayLabelDe(dateFromKey(deloadWeek.end))}`
                      : 'mit Entlastung'
                    : null,
                ])
              : line([
                  when,
                  slot.externalSlot
                    ? slot.externalSlot.timeLabel.replace('–', ' bis ')
                    : backAfter !== undefined
                      ? `letztes Training vor ${formatGapDe(backAfter)}`
                      : null,
                ])
        }
      >
        <CloudSign onOpen={onOpenSettings} className="text-ink-2" />
        <button type="button" onClick={onOpenSettings} aria-label="Einstellungen" className="w-12 h-12 grid place-items-center">
          <Glyph name="gear" size={25} />
        </button>
      </PageHead>

      <section className="px-4 pt-3">
        <WeekDays
          slots={week.slots}
          selectedDateKey={flexibleDay ? null : slot.dateKey}
          externalLabel={settings.externalLoadLabel}
          freshSessionId={freshSessionId}
          onSelect={select}
        />
        {week.flexiblePlanDays.length > 0 && (
          <div role="group" aria-label="Trainings ohne festen Tag" className="choice mt-3">
            {week.flexiblePlanDays.map((day) => (
              <button
                key={day.id}
                type="button"
                aria-pressed={selectedFlexibleDayId === day.id}
                onClick={() => {
                  setSelectedFlexibleDayId(day.id);
                  setOnce('normal');
                }}
                className={selectedFlexibleDayId === day.id ? 'seg-on' : 'seg-off'}
              >
                {day.name}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* The plate of this day: a coloured rim is planned, full colour is done. One part of the rim is one set */}
      <section
        aria-label={done ? 'Erledigtes Training' : openDay ? 'Geplantes Training' : 'Tag ohne Krafttraining'}
        className="flex-1 flex flex-col px-4 pt-4"
      >
        {rest && settings.enableExternalLoad && !slot.isFuture && (
          <DayExternalControl
            key={slot.dateKey}
            label={settings.externalLoadLabel}
            slot={slot}
            defaultIntensity={settings.defaultExternalIntensity ?? 'hard_sparring'}
            onSetOverride={(intensity) => onSetExternalOverrideForDate(slot.dateKey, intensity)}
          />
        )}
        {(done ? done.workSetsCount > 0 : openDay && setCount > 0) ? (
          <div className="stage" role="img" aria-label={sizeLabel(done ? done.exercisesCount : exercises.length, done ? done.workSetsCount : setCount)}>
            {done ? (
              <Plate key={plateKey} rows={done.exerciseRows.map((r) => ({ name: r.name, sets: r.setsCount }))} done play={play} />
            ) : (
              <Plate key={plateKey} rows={rowsOf(exercises, setsToday)} play={play} />
            )}
          </div>
        ) : upNext || isSport ? (
          <div className="flex-1 flex flex-col">
            {isSport ? (
              <div className="stage">
                <SportPlate key={plateKey} done={slot.isExternalCompleted} play={Boolean(play)} />
              </div>
            ) : upNextRows.length > 0 ? (
              <div className="stage">
                <Plate key={plateKey} rows={upNextRows} play={play} />
              </div>
            ) : (
              <div className="flex-1" />
            )}
            {upNext && (
              <>
                <p className="mt-4 text-ink-2">
                  {upNextLine}
                  {deloadToday && ', mit Entlastung'}
                </p>
                <p className="cast text-[1.4rem] leading-tight">{upNext.name}</p>
              </>
            )}
            {(upNextClash || catchUpNote) && (
              <p className="mt-1 text-[0.9375rem] leading-snug text-ink-2">{upNextClash ? clashHint(upNextClash) : catchUpNote}</p>
            )}
          </div>
        ) : (
          <div className="flex-1" />
        )}

        {done?.motivationLine && <p className="mt-2 font-bold leading-snug">{done.motivationLine}</p>}
        {done && isToday && nextDay && (
          <p className="mt-1 leading-snug text-ink-2">
            Als Nächstes {nextDay.name}
            {nextWeekday !== undefined ? ` ${onWeekday(nextWeekday)}` : ''}
          </p>
        )}
        {done && isToday && <BackupHint onOpenSettings={onOpenSettings} completedSessions={backup} />}
        {hint && (
          <div className="mt-3">
            <Hint action={hint.action} onClose={hint.onClose}>
              <strong className="text-ink font-bold">{hint.title}.</strong> {hint.detail}
            </Hint>
          </div>
        )}
        <ExternalQuestion
          label={settings.externalLoadLabel}
          question={askExternal}
          onAnswer={onSetExternalOverrideForDate}
        />
      </section>

      {/* Always at the bottom, always in the same place: on a small phone a hint scrolls below it */}
      <div ref={footRef} className="sticky bottom-[var(--nav-h)] z-10 bg-ground px-4 pt-2.5 pb-2 grid grid-cols-1 gap-2">
        {openClash && <p className="text-[0.9375rem] leading-snug text-ink-2">{clashHint(openClash)}</p>}
        {(done || canAdjust) && (
          <div className="tiles">
            {(done || exercises.length > 0) && (
              <button type="button" onClick={() => setSheet('exercises')}>
                <Glyph name="list" size={21} />
                Übungen
              </button>
            )}
            {canAdjust && (
              <button type="button" onClick={() => setSheet('adjust')}>
                <Glyph name="tune" size={21} />
                Anpassen
              </button>
            )}
          </div>
        )}
        {openDay && isPast && !isEmpty(openDay) && (
          <button
            type="button"
            onClick={() => onStartWorkout(openDay, deloadToday || deloadOnce)}
            className="btn-secondary w-full min-h-[56px]"
          >
            <Glyph name="play" size={20} />
            Heute nachholen
          </button>
        )}
        {openDay && (
          <button
            type="button"
            onClick={() => (isEmpty(openDay) ? onFillDay(openDay.id) : onStartWorkout(openDay, deload, isPast ? slot.dateKey : undefined, short))}
            className={`${openClash ? 'btn-secondary' : 'btn-primary'} w-full min-h-[64px]`}
          >
            <Glyph name={isEmpty(openDay) ? 'plus' : isPast ? 'pen' : 'play'} size={20} />
            {isEmpty(openDay)
              ? FILL
              : isPast
                ? `Für ${WEEKDAY_NAMES[slot.weekday]} nachtragen`
                : isToday || (flexibleDay && !laterDay)
                  ? 'Training starten'
                  : 'Heute schon machen'}
          </button>
        )}
        {upNext && !upNextClash && (
          <button
            type="button"
            onClick={() => (isEmpty(upNext) ? onFillDay(upNext.id) : onStartWorkout(upNext, deloadToday))}
            className="btn-secondary w-full min-h-[64px]"
          >
            <Glyph name={isEmpty(upNext) ? 'plus' : 'play'} size={20} />
            {isEmpty(upNext) ? FILL : missed ? 'Heute nachholen' : 'Heute schon machen'}
          </button>
        )}
      </div>

      {sheet === 'exercises' && done && (
        <SessionSheet
          session={done.session}
          setLogs={setLogs}
          exercisesById={exercisesById}
          planDays={planDays}
          externalLabel={settings.externalLoadLabel}
          gymProfiles={gymProfiles}
          onShowUndo={onShowUndo}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'exercises' && !done && (
        <DayExercisesSheet
          title={openDay?.name ?? ''}
          rows={(openDay ? onPreview(openDay, deload, short) : []).flatMap((draft) => {
            const ex = exercisesById.get(draft.exerciseId);
            return ex && draft.sets.some((s) => s.setType === 'work')
              ? [{ draft, name: ex.name, isHelp: isAssisted(ex), note: noteOf(ex, activeGymProfile) }]
              : [];
          })}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'adjust' && openDay && (
        <AdjustSheet
          days={
            !flexibleDay && !isPast && canMove
              ? {
                  slots: moveTargets,
                  current: slot.weekday,
                  onMove: (target) => {
                    onMovePlanDayForWeek(slot.weekday, target.weekday);
                    setSelectedDateKey(target.dateKey);
                  },
                }
              : undefined
          }
          later={
            isPast
              ? []
              : week.laterPlanDays.map(({ planDay, weekday }) => ({
                  id: planDay.id,
                  label: `${planDay.name} am ${WEEKDAY_NAMES[weekday]}`,
                  on: laterDay?.planDay.id === planDay.id,
                  onPick: () => {
                    setSelectedFlexibleDayId(planDay.id);
                    setOnce('normal');
                  },
                }))
          }
          short={
            shorter && {
              plan: shorter,
              leftOut: shorter.leftOut.map((pe) => exercisesById.get(pe.exerciseId)?.name ?? 'eine Übung'),
              on: once === 'short',
              onChange: (on) => setOnce(on ? 'short' : 'normal'),
            }
          }
          deload={{
            value: inDeloadWeek ? 'week' : deloadOnce ? 'once' : 'off',
            until: inDeloadWeek && deloadWeek ? formatDayLabelDe(dateFromKey(deloadWeek.end)) : undefined,
            onceLabel: isPast ? 'Dieses Mal' : 'Nur jetzt',
            allowsWeek: !isPast || inDeloadWeek,
            onChange: (to) => {
              if (to === 'once') return setOnce('deload');
              setOnce('normal');
              if (to === 'week') {
                if (!inDeloadWeek) onSetDeloadWeek(startDeloadWeek());
              } else if (inDeloadWeek) onSetDeloadWeek(undefined);
            },
          }}
          gym={
            gymProfiles.length > 1
              ? { value: activeGymProfile?.id ?? '', all: gymProfiles, onChange: onSelectGymProfile }
              : undefined
          }
          onClose={() => setSheet(null)}
        />
      )}
    </div>
  );
}

const sizeLabel = (exercises: number, sets: number) =>
  `${exercises} ${exercises === 1 ? 'Übung' : 'Übungen'}, ${sets} ${sets === 1 ? 'Satz' : 'Sätze'}`;
