import { useCallback, useMemo, useState } from 'react';
import { ArrowRight, Settings, X } from 'lucide-react';
import { APP_CONFIG } from '../../config/appConfig';
import { Plate } from '../../design/Plate';
import { revealRef } from '../../design/reveal';
import { tagStyle } from '../../design/tags';
import {
  dateFromKey,
  formatDayLabelDe,
  getRecentScheduledExternalBanner,
  toLocalDateKey,
} from '../../engine/externalLoad';
import { LIGHTER_AFTER_DAYS, minutesLabel, weightGainLabel } from '../../engine/progression';
import { estimateMinutes, shortenDay, type ShortDay } from '../../engine/dayLength';
import { deloadSetCount, isDeloadDay, startDeloadWeek, type DeloadWeek } from '../../engine/deload';
import { listDe } from '../../engine/listDe';
import { evaluateRecoveryStatus, findSameRegionTrainedRecently } from '../../engine/recovery';
import { RE_ENTRY_GAP_DAYS, daysSinceLastGym, formatGapDe } from '../../engine/volume';
import {
  buildWeekSchedule,
  computeCompletedDayStats,
  findPlannedIncreases,
  type WeekDaySlot,
} from '../../engine/weekSchedule';
import type {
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
import { DayExternalControl, EXTERNAL_CHOICES, intensityLabel } from './ExternalControls';
import { WeekBar } from './WeekBar';

interface TodayViewProps {
  settings: AppSettings;
  planDays: PlanDay[];
  dayOrder: Map<string, number>;
  setsBySession: Map<string, number>;
  freshSessionId?: string;
  activeGymProfile?: GymProfile;
  gymProfiles: GymProfile[];
  exercisesById: Map<string, Exercise>;
  sessions: WorkoutSession[];
  setLogs: SetLog[];
  /** Names of the exercises that got weaker lately */
  weakerExercises: string[];
  /** Day and hour (useClock): a class at 17:00 is over in the evening */
  clock: string;
  onSetDeloadWeek: (week: DeloadWeek | undefined) => void;
  onStartWorkout: (planDay: PlanDay, isDeload: boolean, dateKey?: string, short?: ShortDay) => void;
  onSetExternalOverrideForDate: (dateKey: string, intensity: ExternalIntensity | null) => void;
  onMovePlanDayForWeek: (fromWeekday: number, targetWeekday: number) => void;
  onSelectGymProfile: (gymProfileId: string) => void;
  onOpenSettings: () => void;
  /** A day without exercises cannot be trained yet: opens it in the plan */
  onFillDay: (planDayId: string) => void;
}

const WEEKDAY_NAMES = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

/** Nothing to train yet: a plan of one's own is written down day by day */
const isEmpty = (day: PlanDay) => !day.exercises.some((pe) => pe.targetSets > 0);
const FILL = 'Übungen eintragen';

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
  dayOrder,
  setsBySession,
  freshSessionId,
  activeGymProfile,
  gymProfiles,
  exercisesById,
  sessions,
  setLogs,
  weakerExercises,
  onSetDeloadWeek,
  onStartWorkout,
  onSetExternalOverrideForDate,
  onMovePlanDayForWeek,
  onSelectGymProfile,
  onOpenSettings,
  onFillDay,
  clock,
}: TodayViewProps) {
  const [, setHintsClosed] = useState(0);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [selectedFlexibleDayId, setSelectedFlexibleDayId] = useState<string | null>(null);
  /** Only this once, one or the other. Belongs to one workout: whatever comes to lie on its day stays whole */
  const [onlyNow, setOnlyNow] = useState<{ planDayId: string; kind: 'deload' | 'short' }>();
  const [showExercises, setShowExercises] = useState(false);
  const [showAdjust, setShowAdjust] = useState(false);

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
  // Seen from another day of the week, today's open workout is not „am Dienstag“ but due now
  const nextIsToday = !week.todaySlot.completedGymSession && week.todaySlot.planDay?.id === nextDay?.id;

  const done = useMemo(() => {
    if (flexibleDay || !slot.completedGymSession) return null;
    return computeCompletedDayStats({
      session: slot.completedGymSession,
      allSessions: sessions,
      setLogs,
      exercisesById,
      weeklyGymDone: weekGymDone,
      weeklyGymTarget: settings.weeklyGymTarget,
    });
  }, [flexibleDay, slot.completedGymSession, sessions, setLogs, exercisesById, weekGymDone, settings.weeklyGymTarget]);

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
        weakerExercises: deloadToday ? [] : weakerExercises,
      });
  }, [sessions, settings, openDay, nextDay, exercisesById, weakerExercises, deloadToday, clock]);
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

  const increases = useMemo(
    () =>
      openDay && !deload && backAfter === undefined
        ? findPlannedIncreases({ planDay: openDay, exercisesById, sessions, setLogs, gymProfile: activeGymProfile, planDays })
        : [],
    [openDay, deload, backAfter, exercisesById, sessions, setLogs, activeGymProfile, planDays]
  );

  const externalQuestion = useMemo(() => {
    void clock;
    return getRecentScheduledExternalBanner(sessions, settings);
  }, [sessions, settings, clock]);
  // On a rest or BJJ day the day itself already shows the same choices
  const askExternal =
    externalQuestion && isToday && !(externalQuestion.isToday && !done && !openDay)
      ? externalQuestion
      : null;
  const [answered, setAnswered] = useState<string | null>(null);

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
            detail: `Schön, dass du wieder da bist. ${
              backAfter >= LIGHTER_AFTER_DAYS ? 'Kilo fängt mit etwas weniger Gewicht an.' : 'Heute steigt noch kein Gewicht.'
            }`,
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
    setShowAdjust(false);
    setShowExercises(false);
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
  const minutesToday = short?.minutes ?? usualMinutes ?? (openDay && !isEmpty(openDay) ? estimateMinutes(openDay) : undefined);
  const moveTargets = week.slots.filter((s) => !s.isPast && !s.completedGymSession);
  const canMove = moveTargets.length > 1;
  const heroDayId = done?.session.planDayId ?? openDay?.id;
  const catchUpNote = isToday && week.catchesUpToday ? 'Dann passt die Woche wieder zum Plan.' : undefined;

  const when = laterDay
    ? `Nächste Woche am ${WEEKDAY_NAMES[laterDay.weekday]}`
    : flexibleDay
      ? 'Ohne festen Tag'
      : isToday
        ? 'Heute'
        : formatDayLabelDe(dateFromKey(slot.dateKey));

  return (
    <div
      className="flex flex-col pb-8"
      style={tagStyle(heroDayId ? dayOrder.get(heroDayId) : undefined)}
    >
      <header className="px-4 pt-safe flex items-center justify-between gap-2">
        <span className="cast text-[min(1.625rem,8.6vw)] leading-none">{APP_CONFIG.name}</span>
        <div className="flex items-center min-w-0">
          {gymProfiles.length > 1 && (
            <select
              aria-label="Studio wechseln"
              value={activeGymProfile?.id ?? ''}
              onChange={(e) => onSelectGymProfile(e.target.value)}
              className="bg-ground text-[0.9375rem] text-ink-2 text-right min-h-[48px] max-w-[150px]"
            >
              {gymProfiles.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          )}
          <CloudSign onOpen={onOpenSettings} className="-mr-1 text-ink-2" />
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Einstellungen"
            className="w-12 h-12 -mr-3 flex items-center justify-center text-ink-2"
          >
            <Settings className="w-[22px] h-[22px]" />
          </button>
        </div>
      </header>

      <section className="px-4 pt-3">
        <WeekBar
          slots={week.slots}
          selectedDateKey={flexibleDay ? null : slot.dateKey}
          dayOrder={dayOrder}
          setsBySession={setsBySession}
          externalLabel={settings.externalLoadLabel}
          weekGymDone={weekGymDone}
          weeklyTarget={settings.weeklyGymTarget}
          freshSessionId={freshSessionId}
          onSelect={select}
        />
        {week.flexiblePlanDays.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {week.flexiblePlanDays.map((day) => (
              <button
                key={day.id}
                type="button"
                aria-pressed={selectedFlexibleDayId === day.id}
                onClick={() => {
                  setSelectedFlexibleDayId(day.id);
                  setShowAdjust(false);
                  setOnce('normal');
                }}
                className={`min-h-[48px] px-3 rounded-[3px] text-[0.9375rem] font-medium ${
                  selectedFlexibleDayId === day.id ? 'seg-on' : 'seg-off'
                }`}
              >
                {day.name}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* 1. Done: the plate of this day in full colour */}
      {done && (
        <section aria-label="Erledigtes Training" className="px-4 pt-6">
          <DayHead
            when={when}
            name={done.session.planDayName || 'Training'}
            sets={done.workSetsCount}
            exercises={done.exercisesCount}
            extra={[
              done.durationMinutes > 0 ? minutesLabel(done.durationMinutes) : null,
              done.session.isDeload ? 'mit Entlastung' : null,
            ]}
            done
          />
          {done.motivationLine && <p className="mt-4 text-[1.0625rem]">{done.motivationLine}</p>}

          {done.exerciseRows.length > 0 && (
            <>
              <button
                type="button"
                aria-expanded={showExercises}
                onClick={() => setShowExercises((v) => !v)}
                className="btn-text mt-2 min-h-[48px] text-[0.9375rem]"
              >
                {showExercises ? 'Übungen ausblenden' : 'Übungen ansehen'}
              </button>
              {showExercises && (
                <ul ref={revealRef} className="border-t border-line divide-y divide-line">
                  {done.exerciseRows.map((row) => (
                    <li key={row.exerciseId} className="py-3 flex items-baseline justify-between gap-4">
                      <span>{row.name}</span>
                      <span className="text-ink-2 tabular-nums text-right shrink-0">{row.topSetLabel}</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          {isToday && nextDay && (
            <p className="mt-3 pt-4 border-t border-line text-ink-2">
              Als Nächstes{' '}
              <span className="text-ink font-semibold">{nextDay.name}</span>
              {nextWeekday !== undefined ? ` ${onWeekday(nextWeekday)}` : ''}
            </p>
          )}
          {isToday && <BackupHint onOpenSettings={onOpenSettings} completedSessions={sessions.filter((s) => s.completedAt).length} />}
        </section>
      )}

      {/* 2. Open workout: iron with a coloured rim, one main action */}
      {openDay && (
        <section aria-label="Geplantes Training" className="px-4 pt-6">
          <DayHead
            when={when}
            name={openDay.name}
            sets={setCount}
            exercises={exercises.length}
            extra={[
              minutesToday && !deload ? `etwa ${minutesToday} Minuten` : null,
              deload ? (inDeloadWeek && deloadWeek ? `Entlastung bis ${formatDayLabelDe(dateFromKey(deloadWeek.end))}` : 'mit Entlastung') : null,
            ]}
          />

          <button
            type="button"
            onClick={() => (isEmpty(openDay) ? onFillDay(openDay.id) : onStartWorkout(openDay, deload, isPast ? slot.dateKey : undefined, short))}
            className={`${openClash ? 'btn-secondary font-semibold' : 'btn-primary'} mt-6 w-full min-h-[60px] px-4 rounded-[3px] text-[1.1875rem] text-left flex items-center justify-between gap-3`}
          >
            <span>
              {isEmpty(openDay)
                ? FILL
                : isPast
                ? `Für ${WEEKDAY_NAMES[slot.weekday]} nachtragen`
                : isToday || (flexibleDay && !laterDay)
                  ? 'Training starten'
                  : 'Heute schon machen'}
            </span>
            <ArrowRight aria-hidden="true" className="w-6 h-6 shrink-0" />
          </button>

          {openClash && <p className="mt-2 text-[0.9375rem] text-ink-2">{clashHint(openClash)}</p>}
          {isPast && !isEmpty(openDay) && (
            <button
              type="button"
              onClick={() => onStartWorkout(openDay, deloadToday || deloadOnce)}
              className="btn-secondary mt-2 w-full min-h-[52px] px-4 rounded-[3px] font-semibold text-left"
            >
              Heute nachholen
            </button>
          )}

          <div className="mt-1 flex flex-wrap items-center gap-x-6 text-[0.9375rem]">
            <button
              type="button"
              aria-expanded={showExercises}
              onClick={() => {
                setShowExercises((v) => !v);
                setShowAdjust(false);
              }}
              className="btn-text min-h-[48px]"
            >
              Übungen
            </button>
            <button
              type="button"
              aria-expanded={showAdjust}
              onClick={() => {
                setShowAdjust((v) => !v);
                setShowExercises(false);
              }}
              className="btn-text min-h-[48px]"
            >
              Anpassen
            </button>
          </div>

          {/* At most one hint, below the button so that the button never moves */}
          {hint && !showAdjust && !showExercises && (
            <div className="mt-3 pt-3 border-t border-line flex items-start justify-between gap-2">
              <div className="min-w-0 text-[0.9375rem] leading-snug text-ink-2">
                <p>
                  <strong className="text-ink font-semibold">{hint.title}.</strong> {hint.detail}
                </p>
                {hint.action && (
                  <button type="button" onClick={hint.action.run} className="btn-text min-h-[44px]">
                    {hint.action.label}
                  </button>
                )}
              </div>
              {hint.onClose && (
                <button
                  type="button"
                  onClick={hint.onClose}
                  aria-label="Hinweis ausblenden"
                  className="w-12 h-12 -mt-3 -mr-3 shrink-0 flex items-center justify-center text-ink-2"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>
          )}

          {showAdjust && (
            <div ref={revealRef} className="mt-1 mb-2 space-y-5">
              {!flexibleDay && !isPast && canMove && (
                <div>
                  <p className="font-semibold">Tauschen oder verschieben</p>
                  <p className="text-[0.9375rem] text-ink-2">Nur diese Woche. Ist der Tag belegt, tauschen beide.</p>
                  <div className="mt-2 flex gap-1.5">
                    {moveTargets.map((s) => (
                      <button
                        key={s.dateKey}
                        type="button"
                        aria-pressed={slot.weekday === s.weekday}
                        onClick={() => {
                          onMovePlanDayForWeek(slot.weekday, s.weekday);
                          setSelectedDateKey(s.dateKey);
                          setShowAdjust(false);
                        }}
                        className={`flex-1 min-w-0 min-h-[56px] rounded-[3px] flex flex-col items-center justify-center ${
                          slot.weekday === s.weekday ? 'seg-on' : 'seg-off'
                        }`}
                      >
                        <span className="font-bold leading-tight">{s.weekdayLabel}</span>
                        <span className="text-[0.8125rem] leading-tight">{s.planDay ? s.shortLabel : 'frei'}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {!isPast && week.laterPlanDays.length > 0 && (
                <div>
                  <p className="font-semibold">Kommt erst nächste Woche</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {week.laterPlanDays.map(({ planDay, weekday }) => (
                      <button
                        key={planDay.id}
                        type="button"
                        aria-pressed={laterDay?.planDay.id === planDay.id}
                        onClick={() => {
                          setSelectedFlexibleDayId(planDay.id);
                          setShowAdjust(false);
                          setOnce('normal');
                        }}
                        className={`min-h-[48px] px-3 rounded-[3px] text-[0.9375rem] font-medium ${
                          laterDay?.planDay.id === planDay.id ? 'seg-on' : 'seg-off'
                        }`}
                      >
                        {planDay.name} am {WEEKDAY_NAMES[weekday]}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {shorter && (
                <div>
                  <p id="short-title" className="font-semibold">Wenig Zeit</p>
                  <p className="text-[0.9375rem] text-ink-2">
                    Etwa {shorter.minutes} statt {shorter.fullMinutes} Minuten,{' '}
                    {[
                      shorter.leftOut.length > 0 &&
                        `ohne ${listDe(shorter.leftOut.map((pe) => exercisesById.get(pe.exerciseId)?.name ?? 'eine Übung'))}`,
                      shorter.fewerSets && 'mit weniger Sätzen',
                    ]
                      .filter(Boolean)
                      .join(' und ')}
                    .
                  </p>
                  <div role="group" aria-labelledby="short-title" className="mt-2 flex gap-1.5">
                    {([['Aus', 'normal'], ['Nur jetzt', 'short']] as const).map(([label, to]) => (
                      <button
                        key={to}
                        type="button"
                        aria-pressed={(once === 'short') === (to === 'short')}
                        onClick={() => setOnce(to)}
                        className={`flex-1 min-h-[48px] px-1 rounded-[3px] text-[0.9375rem] font-medium ${
                          (once === 'short') === (to === 'short') ? 'seg-on' : 'seg-off'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <p id="deload-title" className="font-semibold">Entlastung</p>
                <p className="text-[0.9375rem] text-ink-2">
                  {inDeloadWeek && deloadWeek
                    ? `Bis ${formatDayLabelDe(dateFromKey(deloadWeek.end))}, danach geht es normal weiter.`
                    : 'Etwa halb so viele Sätze und etwas weniger Gewicht.'}
                </p>
                <div role="group" aria-labelledby="deload-title" className="mt-2 flex gap-1.5">
                  {[
                    {
                      label: 'Aus',
                      on: !deload,
                      run: () => {
                        if (deloadOnce) setOnce('normal');
                        if (inDeloadWeek) onSetDeloadWeek(undefined);
                      },
                    },
                    ...(inDeloadWeek
                      ? []
                      : [{ label: isPast ? 'Dieses Mal' : 'Nur jetzt', on: deloadOnce, run: () => setOnce('deload') }]),
                    ...(isPast && !inDeloadWeek
                      ? []
                      : [
                          {
                            label: '7 Tage',
                            on: inDeloadWeek,
                            run: () => {
                              if (inDeloadWeek) return;
                              setOnce('normal');
                              onSetDeloadWeek(startDeloadWeek());
                            },
                          },
                        ]),
                  ].map((c) => (
                    <button
                      key={c.label}
                      type="button"
                      aria-pressed={c.on}
                      onClick={c.run}
                      className={`flex-1 min-h-[48px] px-1 rounded-[3px] text-[0.9375rem] font-medium ${c.on ? 'seg-on' : 'seg-off'}`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {showExercises && (
            <ul ref={revealRef} className="mt-1 border-t border-line divide-y divide-line">
              {exercises.map((pe) => {
                const ex = exercisesById.get(pe.exerciseId);
                if (!ex) return null;
                const up = increases.find((i) => i.exerciseId === pe.exerciseId);
                return (
                  <li key={pe.id} className="py-3 flex items-baseline justify-between gap-4">
                    <span>{ex.name}</span>
                    <span className="text-ink-2 tabular-nums shrink-0 text-right">
                      {up && (
                        <strong className="mr-2 font-bold text-ink">
                          {weightGainLabel(up.weightKg, up.previousKg)}
                        </strong>
                      )}
                      <span className="inline-block min-w-[5.25rem]">
                        {setsToday(pe)} × {pe.repMin}–{pe.repMax}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* 3. Rest day or BJJ day */}
      {!done && !openDay && (
        <section aria-label="Tag ohne Krafttraining" className="px-4 pt-8 space-y-5">
          <div>
            <p className="text-ink-2">{when}</p>
            <h1 className="cast mt-1 text-[min(1.875rem,8.6vw)] leading-[1.1]">
              {slot.externalSlot || slot.isExternalCompleted ? settings.externalLoadLabel : 'Ruhetag'}
            </h1>
            {(slot.externalSlot || backAfter !== undefined) && (
              <p className="mt-2 text-[1.0625rem] text-ink-2">
                {slot.externalSlot
                  ? slot.externalSlot.timeLabel.replace('–', ' bis ')
                  : 'Schön, dass du wieder da bist.'}
              </p>
            )}
          </div>

          {settings.enableExternalLoad && !slot.isFuture && (
            <DayExternalControl
              key={slot.dateKey}
              label={settings.externalLoadLabel}
              slot={slot}
              defaultIntensity={settings.defaultExternalIntensity ?? 'hard_sparring'}
              onSetOverride={(intensity) => onSetExternalOverrideForDate(slot.dateKey, intensity)}
            />
          )}

          {missed ? (
            <NextWorkout
              day={missed.planDay}
              order={dayOrder.get(missed.planDay.id)}
              line={`Seit ${WEEKDAY_NAMES[missed.weekday]} offen`}
              note={catchUpNote}
              action={isEmpty(missed.planDay) ? FILL : 'Heute nachholen'}
              deload={deloadToday}
              onStart={() => (isEmpty(missed.planDay) ? onFillDay(missed.planDay.id) : onStartWorkout(missed.planDay, deloadToday))}
            />
          ) : (
            nextDay &&
            !isPast && (
              <NextWorkout
                day={nextDay}
                order={dayOrder.get(nextDay.id)}
                line={
                  nextIsToday
                    ? 'Heute dran'
                    : nextWeekday !== undefined
                      ? `Als Nächstes ${onWeekday(nextWeekday)}`
                      : 'Als Nächstes'
                }
                note={nextClash ? clashHint(nextClash) : catchUpNote}
                action={isEmpty(nextDay) ? FILL : nextClash ? undefined : nextIsToday ? 'Training starten' : 'Heute schon machen'}
                deload={deloadToday}
                onStart={() => (isEmpty(nextDay) ? onFillDay(nextDay.id) : onStartWorkout(nextDay, deloadToday))}
              />
            )
          )}
        </section>
      )}

      {/* Asked once per date, gone as soon as it is answered */}
      {answered && (
        <p role="status" className="mx-4 mt-6 pt-4 border-t border-line">
          {answered}
        </p>
      )}
      {askExternal && !answered && (
        <section
          aria-label={`${settings.externalLoadLabel} eintragen`}
          className="mx-4 mt-6 pt-4 border-t border-line"
        >
          <p className="font-semibold">
            Wie war {settings.externalLoadLabel} {askExternal.isToday ? 'heute' : 'gestern'}?
          </p>
          <div className="mt-2 flex gap-2">
            {EXTERNAL_CHOICES.map((choice) => (
              <button
                key={choice.id}
                type="button"
                onClick={() => {
                  onSetExternalOverrideForDate(askExternal.dateKey, choice.id);
                  const text = `${settings.externalLoadLabel} ${askExternal.isToday ? 'heute' : 'gestern'}: ${choice.label}`;
                  setAnswered(text);
                  window.setTimeout(() => setAnswered((cur) => (cur === text ? null : cur)), 2500);
                }}
                className="seg-off flex-1 min-h-[48px] px-1 rounded-[3px] text-[0.9375rem] font-medium"
              >
                {choice.label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[0.875rem] text-ink-2">
            Ohne Antwort zählt {intensityLabel(askExternal.defaultIntensity)}.
          </p>
        </section>
      )}
    </div>
  );
}

/** Plate on the left, next to it the day, its name and its size: the same picture as „Als Nächstes“. */
function DayHead({
  when,
  name,
  sets,
  exercises,
  extra,
  done = false,
}: {
  when: string;
  name: string;
  sets: number;
  exercises: number;
  extra: (string | null)[];
  done?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <Plate size={92} sets={sets} done={done} className="shrink-0" />
      <div className="min-w-[min(9rem,100%)] flex-1">
        <p className="text-[0.9375rem] text-ink-2">{when}</p>
        <h1 className="cast mt-0.5 text-[min(1.5rem,7vw)] leading-[1.1] break-words hyphens-auto">{name}</h1>
        <p className="mt-1.5 text-[0.9375rem] leading-snug text-ink-2">
          {exercises === 0
            ? 'Noch keine Übungen'
            : `${exercises} ${exercises === 1 ? 'Übung' : 'Übungen'}, ${sets} ${sets === 1 ? 'Satz' : 'Sätze'}`}
          {extra.filter(Boolean).map((x) => (
            <span key={x} className="block">
              {x}
            </span>
          ))}
        </p>
      </div>
    </div>
  );
}

function NextWorkout({
  day,
  order,
  line,
  note,
  action,
  deload,
  onStart,
}: {
  day: PlanDay;
  order: number | undefined;
  line: string;
  note?: string;
  action?: string;
  deload: boolean;
  onStart: () => void;
}) {
  const sets = day.exercises.reduce((n, pe) => n + (deload ? deloadSetCount(pe.targetSets) : pe.targetSets), 0);
  return (
    <div style={tagStyle(order)} className="pt-5 border-t border-line">
      <div className="flex items-center gap-4">
        <Plate size={76} sets={sets} className="shrink-0" />
        <div className="min-w-0">
          <p className="text-[0.9375rem] text-ink-2">
            {line}
            {deload && ', mit Entlastung'}
          </p>
          <p className="mt-0.5 text-[1.1875rem] font-bold leading-tight">{day.name}</p>
          {note && <p className="mt-1 text-[0.9375rem] text-ink-2">{note}</p>}
        </div>
      </div>
      {action && (
        <button
          type="button"
          onClick={onStart}
          className="btn-secondary mt-4 w-full min-h-[52px] px-4 rounded-[3px] font-semibold text-left"
        >
          {action}
        </button>
      )}
    </div>
  );
}
