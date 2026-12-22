import { useCallback, useMemo, useState } from 'react';
import { ArrowRight, Settings } from 'lucide-react';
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
import { formatKgDe, minutesLabel, weightGainLabel } from '../../engine/progression';
import { deloadSetCount, isDeloadDay, startDeloadWeek, type DeloadWeek } from '../../engine/deload';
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
  onSetDeloadWeek: (week: DeloadWeek | undefined) => void;
  onStartWorkout: (planDay: PlanDay, isDeload: boolean, dateKey?: string) => void;
  onSetExternalOverrideForDate: (dateKey: string, intensity: ExternalIntensity | null) => void;
  onMovePlanDayForWeek: (planDayId: string, targetWeekday: number) => void;
  onSelectGymProfile: (gymProfileId: string) => void;
  onOpenSettings: () => void;
}

const WEEKDAY_NAMES = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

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
}: TodayViewProps) {
  const [, setHintsClosed] = useState(0);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [selectedFlexibleDayId, setSelectedFlexibleDayId] = useState<string | null>(null);
  const [deloadOnce, setDeloadOnce] = useState(false);
  const [showDeload, setShowDeload] = useState(false);
  const [showExercises, setShowExercises] = useState(false);
  const [showMovePicker, setShowMovePicker] = useState(false);

  const week = useMemo(
    () => buildWeekSchedule({ planDays, sessions, settings }),
    [planDays, sessions, settings]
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
  const flexibleDay = selectedFlexibleDayId
    ? week.flexiblePlanDays.find((d) => d.id === selectedFlexibleDayId)
    : undefined;
  const isToday = slot.isToday && !flexibleDay;
  const isPast = slot.isPast && !flexibleDay;

  // What is shown is what starts: the lighter week counts for the day you are looking at
  const deloadWeek = settings.deloadWeek;
  const todayKey = week.todaySlot.dateKey;
  const deloadToday = isDeloadDay(deloadWeek, todayKey);
  const inDeloadWeek = isDeloadDay(deloadWeek, flexibleDay ? todayKey : slot.dateKey);
  const deload = inDeloadWeek || deloadOnce;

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
  const openDayWeekday = openDay ? week.effectiveWeekdayByPlanDayId.get(openDay.id) : undefined;

  const recovery = useMemo(
    () =>
      evaluateRecoveryStatus({
        sessions,
        settings,
        nextPlanDay: openDay ?? nextDay,
        exercisesById,
        weakerExercises: deloadToday ? [] : weakerExercises,
      }),
    [sessions, settings, openDay, nextDay, exercisesById, weakerExercises, deloadToday]
  );
  const nudge = isToday && openDay
    ? recovery.nudges.find((n) => !isHintClosed(n.id))
    : undefined;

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
    () => (slot.isFuture && !flexibleDay ? findClash(openDay) : null),
    [findClash, slot.isFuture, flexibleDay, openDay]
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

  const increase = increases.at(0);

  const externalQuestion = useMemo(
    () => getRecentScheduledExternalBanner(sessions, settings),
    [sessions, settings]
  );
  // On a rest or BJJ day the day itself already shows the same choices
  const askExternal =
    externalQuestion && isToday && !(externalQuestion.isToday && !done && !openDay)
      ? externalQuestion
      : null;
  const [answered, setAnswered] = useState<string | null>(null);

  const select = (s: WeekDaySlot) => {
    setSelectedDateKey(s.dateKey);
    setSelectedFlexibleDayId(null);
    setShowMovePicker(false);
    setShowExercises(false);
    setShowDeload(false);
    setDeloadOnce(false);
  };

  const exercises = openDay?.exercises.filter((pe) => pe.targetSets > 0) ?? [];
  const setCount = exercises.reduce(
    (n, pe) => n + (deload ? deloadSetCount(pe.targetSets) : pe.targetSets),
    0
  );
  // Honest expectation: the middle one of the last three times this day was trained
  const usualMinutes = useMemo(() => {
    if (!openDay || deload) return undefined;
    const minutes = sessions
      .filter((s) => s.planDayId === openDay.id && s.completedAt && !s.isDeload && !s.isDeleted)
      .slice(0, 3)
      .map((s) => (new Date(s.completedAt!).getTime() - new Date(s.dateUtc).getTime()) / 60000)
      .filter((m) => m >= 10 && m <= 240)
      .sort((a, b) => a - b);
    return minutes.length > 0 ? Math.round(minutes[Math.floor(minutes.length / 2)] / 5) * 5 : undefined;
  }, [openDay, deload, sessions]);
  const moveTargets = week.slots.filter((s) => !s.isPast && !s.completedGymSession);
  const canMove = moveTargets.length > 1;
  const heroDayId = done?.session.planDayId ?? openDay?.id;

  const when = flexibleDay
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
        {deloadWeek && deloadToday && (
          <p className="mt-3 pl-3 border-l-[3px] border-ink flex flex-wrap items-center justify-between gap-x-4 text-[0.9375rem]">
            <span>Entlastung bis {formatDayLabelDe(dateFromKey(deloadWeek.end))}</span>
            <button type="button" onClick={() => onSetDeloadWeek(undefined)} className="btn-text min-h-[44px]">
              Beenden
            </button>
          </p>
        )}
        {week.flexiblePlanDays.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {week.flexiblePlanDays.map((day) => (
              <button
                key={day.id}
                type="button"
                aria-pressed={selectedFlexibleDayId === day.id}
                onClick={() => {
                  setSelectedFlexibleDayId(day.id);
                  setShowMovePicker(false);
                  setShowDeload(false);
                  setDeloadOnce(false);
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
          <Hero
            when={when}
            sets={done.workSetsCount}
            exercises={done.exercisesCount}
            done
            facts={[
              done.durationMinutes > 0 ? minutesLabel(done.durationMinutes) : null,
              done.progressedCount > 0
                ? `${done.progressedCount} ${done.progressedCount === 1 ? 'Übung' : 'Übungen'} gesteigert`
                : null,
            ]}
          />
          <h1 className="cast mt-4 text-[min(1.875rem,8.6vw)] leading-[1.1] break-words hyphens-auto">
            {done.session.planDayName || 'Training'}
          </h1>
          <p className="mt-2 text-[1.0625rem]">{done.motivationLine}</p>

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
          {isToday && <BackupHint completedSessions={sessions.filter((s) => s.completedAt).length} />}
        </section>
      )}

      {/* 2. Open workout: iron with a coloured rim, one main action */}
      {openDay && (
        <section aria-label="Geplantes Training" className="px-4 pt-6">
          <Hero
            when={when}
            sets={setCount}
            exercises={exercises.length}
            facts={[usualMinutes ? `etwa ${usualMinutes} Minuten` : null, deload ? 'mit Entlastung' : null]}
          />
          <h1 className="cast mt-4 text-[min(1.875rem,8.6vw)] leading-[1.1] break-words hyphens-auto">
            {openDay.name}
          </h1>

          {increase && (
            <p className="mt-2 text-[1.0625rem]">
              {increase.exerciseName} {isPast || slot.isFuture ? 'diesmal' : 'heute'} mit{' '}
              <strong className="font-bold tabular-nums">{formatKgDe(increase.weightKg)} kg</strong>
              <span className="text-ink-2">
                {' '}
                statt {formatKgDe(increase.previousKg)}
                {increases.length === 2 && '. Dazu steigt noch eine Übung.'}
                {increases.length > 2 && `. Dazu steigen ${increases.length - 1} weitere Übungen.`}
              </span>
            </p>
          )}

          {backAfter !== undefined && (
            <p className="mt-2 text-[1.0625rem] leading-snug">
              Schön, dass du wieder da bist. Das letzte Training war vor{' '}
              {formatGapDe(backAfter)}.{!deload && ' Mit „Entlastung“ wird der Einstieg leichter.'}
            </p>
          )}

          {nudge && (
            <div className="mt-3 pl-3 border-l-[3px] border-ink">
              <p className="text-[0.9375rem] leading-snug text-ink-2">
                <strong className="text-ink font-semibold">{nudge.title}.</strong> {nudge.detail}
              </p>
              <div className="flex flex-wrap gap-x-6 text-[0.9375rem]">
                {nudge.offersDeloadWeek && (
                  <button
                    type="button"
                    onClick={() => onSetDeloadWeek(startDeloadWeek())}
                    className="btn-text min-h-[44px]"
                  >
                    7 Tage Entlastung
                  </button>
                )}
                {nudge.offersMove && canMove && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMovePicker(true);
                      setShowDeload(false);
                    }}
                    className="btn-text min-h-[44px]"
                  >
                    Verschieben
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    closeHint(nudge.id, nudge.quietDays);
                    setHintsClosed((n) => n + 1);
                  }}
                  className="btn-text min-h-[44px]"
                >
                  Hinweis ausblenden
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => onStartWorkout(openDay, deload, isPast ? slot.dateKey : undefined)}
            className="btn-primary mt-5 w-full min-h-[60px] px-4 rounded-[3px] text-[1.1875rem] text-left flex items-center justify-between gap-3"
          >
            <span>
              {isPast
                ? `Für ${WEEKDAY_NAMES[slot.weekday]} nachtragen`
                : deload
                  ? 'Mit Entlastung starten'
                  : isToday || flexibleDay
                    ? 'Training starten'
                    : 'Heute schon machen'}
            </span>
            <ArrowRight aria-hidden="true" className="w-6 h-6 shrink-0" />
          </button>

          {openClash && <p className="mt-2 text-[0.9375rem] text-ink-2">{clashHint(openClash)}</p>}
          {isPast && (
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
              onClick={() => setShowExercises((v) => !v)}
              className="btn-text min-h-[48px]"
            >
              Übungen
            </button>
            {!flexibleDay && !isPast && canMove && !nudge?.offersMove && (
              <button
                type="button"
                aria-expanded={showMovePicker}
                onClick={() => {
                  setShowMovePicker((v) => !v);
                  setShowDeload(false);
                }}
                className="btn-text min-h-[48px]"
              >
                Verschieben
              </button>
            )}
            {!inDeloadWeek && (
              <button
                type="button"
                aria-expanded={showDeload}
                onClick={() => {
                  setShowDeload((v) => !v);
                  setShowMovePicker(false);
                }}
                className="btn-text min-h-[48px]"
              >
                Entlastung
              </button>
            )}
          </div>

          {showDeload && !inDeloadWeek && (
            <div ref={revealRef} className="mt-1 mb-2">
              <p id="deload-hint" className="text-[0.9375rem] text-ink-2">
                Etwa halb so viele Sätze, etwas weniger Gewicht. Danach geht es normal weiter.
              </p>
              <div role="group" aria-labelledby="deload-hint" className="mt-2 grid grid-cols-3 gap-1.5">
                {[
                  { label: 'Aus', on: !deloadOnce, run: () => setDeloadOnce(false) },
                  { label: isPast ? 'Dieses Mal' : 'Nur jetzt', on: deloadOnce, run: () => setDeloadOnce(true) },
                  ...(isPast
                    ? []
                    : [
                        {
                          label: '7 Tage',
                          on: false,
                          run: () => {
                            setDeloadOnce(false);
                            setShowDeload(false);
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
                    className={`min-h-[48px] px-1 rounded-[3px] text-[0.9375rem] font-medium ${c.on ? 'seg-on' : 'seg-off'}`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {showMovePicker && !isPast && (
            <div ref={revealRef} className="mt-1 mb-2">
              <p className="text-[0.9375rem] text-ink-2">
                Nur diese Woche. Ist der Tag belegt, tauschen beide.
              </p>
              <div className="mt-2 flex gap-1.5">
                {moveTargets.map((s) => (
                    <button
                      key={s.dateKey}
                      type="button"
                      aria-pressed={openDayWeekday === s.weekday}
                      onClick={() => {
                        onMovePlanDayForWeek(openDay.id, s.weekday);
                        setSelectedDateKey(s.dateKey);
                        setShowMovePicker(false);
                      }}
                      className={`flex-1 min-w-0 min-h-[56px] rounded-[3px] flex flex-col items-center justify-center ${
                        openDayWeekday === s.weekday ? 'seg-on' : 'seg-off'
                      }`}
                    >
                      <span className="font-bold leading-tight">{s.weekdayLabel}</span>
                      <span className="text-[0.8125rem] leading-tight">{s.planDay ? s.shortLabel : 'frei'}</span>
                    </button>
                  ))}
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
                        {deload ? deloadSetCount(pe.targetSets) : pe.targetSets} × {pe.repMin}–{pe.repMax}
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
              action="Heute nachholen"
              deload={deloadToday}
              onStart={() => onStartWorkout(missed.planDay, deloadToday)}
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
                note={nextClash ? clashHint(nextClash) : undefined}
                action={nextClash ? undefined : nextIsToday ? (deloadToday ? 'Mit Entlastung starten' : 'Training starten') : 'Heute schon machen'}
                deload={deloadToday}
                onStart={() => onStartWorkout(nextDay, deloadToday)}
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

/** The plate stands on the floor line; next to it the day and a few plain facts. */
function Hero({
  when,
  sets,
  exercises,
  done = false,
  facts,
}: {
  when: string;
  sets: number;
  exercises: number;
  done?: boolean;
  facts: (string | null)[];
}) {
  return (
    <div className="flex items-end justify-between gap-3 border-b-[3px] border-line">
      <div className="pb-4 min-w-0">
        <p className="font-bold text-[1.0625rem]">{when}</p>
        <p className="sr-only">
          {sets} {sets === 1 ? 'Satz' : 'Sätze'}
        </p>
        <p className="text-ink-2 leading-snug mt-1">
          {exercises} {exercises === 1 ? 'Übung' : 'Übungen'}
        </p>
        {facts.filter(Boolean).map((f) => (
          <p key={f} className="text-ink-2 leading-snug mt-1">
            {f}
          </p>
        ))}
      </div>
      <Plate
        size={140}
        sets={sets}
        done={done}
        labelled
        className="shrink-0 max-w-[45%] h-auto"
      />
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
          <p className="text-[0.9375rem] text-ink-2">{line}</p>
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
