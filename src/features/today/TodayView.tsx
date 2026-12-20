import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import { APP_CONFIG } from '../../config/appConfig';
import {
  getRecentScheduledExternalBanner,
  toLocalDateKey,
} from '../../engine/externalLoad';
import { evaluateRecoveryStatus } from '../../engine/recovery';
import {
  computeRollingConsistency,
  evaluateTodayGymStatus,
} from '../../engine/volume';
import {
  buildWeekSchedule,
  WEEKDAYS_MON_TO_SUN,
} from '../../engine/weekSchedule';
import {
  DAY_OF_WEEK_LABELS,
  type AppSettings,
  type Exercise,
  type ExternalIntensity,
  type GymProfile,
  type Plan,
  type PlanDay,
  type SetLog,
  type WorkoutSession,
} from '../../types/domain';

interface TodayViewProps {
  settings: AppSettings;
  activePlan?: Plan;
  planDays: PlanDay[];
  activeGymProfile?: GymProfile;
  gymProfiles: GymProfile[];
  exercisesById: Map<string, Exercise>;
  sessions: WorkoutSession[];
  setLogs: SetLog[];
  suggestDeloadFromTrend: boolean;
  onStartWorkout: (planDay: PlanDay, isDeload: boolean) => void;
  onToggleExternalLoadToday: (intensity: 'light_tech' | 'hard_sparring') => void;
  onSetExternalOverrideForDate: (
    dateKey: string,
    intensity: ExternalIntensity | null
  ) => void;
  onMovePlanDayForWeek: (planDayId: string, targetWeekday: number) => void;
  onSelectGymProfile: (gymProfileId: string) => void;
  onOpenSettings: () => void;
}

function formatTimeDe(iso?: string): string {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('de-DE', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export function TodayView({
  settings,
  planDays,
  activeGymProfile,
  gymProfiles,
  exercisesById,
  sessions,
  setLogs,
  suggestDeloadFromTrend,
  onStartWorkout,
  onToggleExternalLoadToday,
  onSetExternalOverrideForDate,
  onMovePlanDayForWeek,
  onSelectGymProfile,
  onOpenSettings,
}: TodayViewProps) {
  const [dismissedNudgeIds, setDismissedNudgeIds] = useState<string[]>([]);
  const [selectedDayId, setSelectedDayId] = useState<string | null>(null);
  const [deloadToggle, setDeloadToggle] = useState(false);
  const [showExerciseList, setShowExerciseList] = useState(false);
  const [showMovePicker, setShowMovePicker] = useState(false);
  const [showAdHocExternal, setShowAdHocExternal] = useState(false);

  const weekSchedule = useMemo(
    () => buildWeekSchedule({ planDays, sessions, settings }),
    [planDays, sessions, settings]
  );

  const recommendedDay = weekSchedule.nextRecommendedPlanDay ?? planDays[0];
  const currentDay =
    planDays.find((d) => d.id === selectedDayId) ?? recommendedDay ?? planDays[0];

  const currentDayWeekday = currentDay
    ? weekSchedule.effectiveWeekdayByPlanDayId.get(currentDay.id)
    : undefined;

  const todayGymStatus = useMemo(
    () => evaluateTodayGymStatus(sessions, setLogs),
    [sessions, setLogs]
  );

  const consistency = useMemo(
    () => computeRollingConsistency(sessions, settings),
    [sessions, settings]
  );

  const recovery = useMemo(
    () =>
      evaluateRecoveryStatus({
        sessions,
        settings,
        nextPlanDay: currentDay,
        exercisesById,
      }),
    [sessions, settings, currentDay, exercisesById]
  );

  const scheduledExternalBanner = useMemo(
    () => getRecentScheduledExternalBanner(sessions, settings),
    [sessions, settings]
  );

  // Strictly show AT MOST ONE calm nudge on Today
  const topNudge = recovery.nudges.find((n) => !dismissedNudgeIds.includes(n.id));
  const deloadRecommended =
    suggestDeloadFromTrend || recovery.nudges.some((n) => n.suggestDeload);

  const todayKey = toLocalDateKey(new Date());
  const todayAdHocExternalSession = useMemo(
    () =>
      sessions.find(
        (s) =>
          !s.isDeleted &&
          s.type === 'external_load' &&
          s.externalIntensity !== 'skipped' &&
          toLocalDateKey(new Date(s.dateUtc)) === todayKey
      ),
    [sessions, todayKey]
  );

  const workingExercises = currentDay
    ? currentDay.exercises.filter((pe) => pe.targetSets > 0)
    : [];

  const plannedSetsCount = deloadToggle
    ? workingExercises.reduce(
        (s, pe) => s + Math.max(1, Math.min(2, Math.round(pe.targetSets * 0.5))),
        0
      )
    : workingExercises.reduce((s, pe) => s + pe.targetSets, 0);

  const hasTrainedToday = Boolean(todayGymStatus.completedTodaySession);
  const completedTimeLabel = formatTimeDe(
    todayGymStatus.completedTodaySession?.completedAt ??
      todayGymStatus.completedTodaySession?.dateUtc
  );

  const isRestOrBjjToday =
    !hasTrainedToday && weekSchedule.todayStatus.kind !== 'gym';

  const contextEyebrow = (() => {
    if (!currentDay) return '';
    if (currentDay.id === weekSchedule.todaySlot.planDay?.id && !hasTrainedToday) {
      return 'Heute geplant';
    }
    if (currentDayWeekday !== undefined) {
      const prefix = currentDay.id === recommendedDay?.id ? 'Als Nächstes' : 'Geplant';
      return `${prefix} · ${DAY_OF_WEEK_LABELS[currentDayWeekday]}`;
    }
    return currentDay.id === recommendedDay?.id ? 'Als Nächstes' : 'Gewählt';
  })();

  return (
    <div className="flex flex-col pb-10 bg-[#0D0D0F]">
      {/* Top Bar: Clean white wordmark + optional gym switcher + Settings gear top-right */}
      <header className="px-4 pt-safe py-3.5 border-b border-[#26262B] flex items-center justify-between gap-2">
        <span className="text-[24px] font-bold tracking-[-0.02em] text-[#F5F5F7]">
          {APP_CONFIG.name}
        </span>

        <div className="flex items-center gap-1 min-w-0">
          {gymProfiles.length > 1 ? (
            <select
              aria-label="Gym-Profil wechseln"
              value={activeGymProfile?.id ?? ''}
              onChange={(e) => onSelectGymProfile(e.target.value)}
              className="bg-transparent text-[14px] font-medium text-[#8E8E93] hover:text-[#F5F5F7] text-right focus:outline-none min-h-[40px] max-w-[140px] truncate"
            >
              {gymProfiles.map((g) => (
                <option key={g.id} value={g.id} className="bg-[#18181B] text-[#F5F5F7]">
                  {g.name}
                </option>
              ))}
            </select>
          ) : (
            activeGymProfile && (
              <span className="text-[14px] text-[#8E8E93] truncate max-w-[130px] mr-1">
                {activeGymProfile.name}
              </span>
            )
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Einstellungen öffnen"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-lg text-[#8E8E93] hover:text-[#F5F5F7] active:scale-95 transition-colors shrink-0"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* "Heute erledigt" calm confirmation strip */}
      {todayGymStatus.completedTodaySession && (
        <div
          role="status"
          aria-label="Heutiges Training erledigt"
          className="px-4 py-3.5 bg-[#18181B] border-b border-[#26262B] flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-6 h-6 rounded-md bg-[#22C55E]/[0.14] flex items-center justify-center shrink-0">
              <Check className="w-3.5 h-3.5 text-[#22C55E]" strokeWidth={2.75} />
            </span>
            <p className="text-[14px] text-[#F5F5F7] truncate tabular-nums">
              <span className="font-semibold">Heute erledigt</span>
              <span className="text-[#8E8E93]">
                {' '}
                · {todayGymStatus.completedTodaySession.planDayName || 'Einheit'} ·{' '}
                {todayGymStatus.completedTodayWorkSets} Sätze
              </span>
            </p>
          </div>
          {completedTimeLabel && (
            <span className="text-[13px] text-[#8E8E93] tabular-nums shrink-0">
              {completedTimeLabel}
            </span>
          )}
        </div>
      )}

      {/* Calm Rest Day / BJJ Day Status when today is not a scheduled gym day */}
      {isRestOrBjjToday && (
        <div className="px-4 py-3 bg-[#18181B] border-b border-[#26262B] flex items-center justify-between gap-2 text-[14px]">
          <span className="font-medium text-[#F5F5F7]">
            {weekSchedule.todayStatus.label}
          </span>
          {weekSchedule.todayStatus.detail && (
            <span className="text-[13px] text-[#8E8E93] tabular-nums">
              {weekSchedule.todayStatus.detail}
            </span>
          )}
        </div>
      )}

      {/* At most ONE calm nudge bar with subtle amber icon */}
      {topNudge && (
        <div
          role="note"
          aria-label="Erholungshinweis"
          className="px-4 py-3.5 bg-[#18181B] border-b border-[#26262B] flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
            <p className="text-[14px] leading-relaxed text-[#8E8E93]">
              <span className="font-semibold text-[#F5F5F7]">{topNudge.title}. </span>
              {topNudge.detail}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDismissedNudgeIds((prev) => [...prev, topNudge.id])}
            aria-label="Hinweis ausblenden"
            className="min-w-[36px] min-h-[36px] -mt-1 -mr-1.5 flex items-center justify-center text-[#71717A] hover:text-[#F5F5F7] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Primary Action Block: 7-Column Mo–So Week Strip (zero horizontal overflow) + Start CTA */}
      <section aria-label="Training starten" className="px-4 py-5 border-b border-[#26262B] space-y-5">
        {/* Compact 7-column Mo–So week strip */}
        <div className="space-y-2">
          <div
            role="list"
            aria-label="Wochenplan Montag bis Sonntag"
            className="grid grid-cols-7 gap-1"
          >
            {weekSchedule.slots.map((slot) => {
              const isSelected = Boolean(
                slot.planDay && currentDay && slot.planDay.id === currentDay.id
              );
              const isClickable = Boolean(slot.planDay);

              return (
                <button
                  key={slot.dateKey}
                  type="button"
                  disabled={!isClickable}
                  onClick={() => {
                    if (slot.planDay) {
                      setSelectedDayId(slot.planDay.id);
                      setShowMovePicker(false);
                    }
                  }}
                  aria-current={slot.isToday ? 'date' : undefined}
                  aria-pressed={isSelected}
                  className={`min-h-[60px] py-2 px-0.5 rounded-xl flex flex-col items-center justify-center gap-1 transition-colors ${
                    isSelected
                      ? 'bg-[#22C55E]/[0.14] ring-1 ring-[#22C55E]'
                      : slot.isToday
                        ? 'bg-[#242429]'
                        : 'bg-[#18181B]'
                  } ${isClickable ? 'active:scale-95' : 'cursor-default'}`}
                >
                  <span className="inline-flex items-center gap-0.5 text-[12px] leading-none">
                    <span
                      className={
                        slot.isToday
                          ? 'text-[#22C55E] font-semibold'
                          : isSelected
                            ? 'text-[#F5F5F7] font-medium'
                            : 'text-[#8E8E93]'
                      }
                    >
                      {slot.weekdayLabel}
                    </span>
                    {slot.isCompleted && (
                      <Check
                        aria-label="absolviert"
                        className="w-3 h-3 text-[#22C55E] shrink-0"
                        strokeWidth={3}
                      />
                    )}
                  </span>

                  <span
                    className={`text-[12px] leading-none truncate max-w-full px-0.5 tabular-nums ${
                      isSelected
                        ? 'text-[#F5F5F7] font-semibold'
                        : slot.planDay
                          ? 'text-[#F5F5F7] font-medium'
                          : slot.externalSlot
                            ? 'text-[#8E8E93] font-medium'
                            : 'text-[#71717A]'
                    }`}
                  >
                    {slot.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Flexible plan days (if user set days to "Flexibel" without weekday) */}
          {weekSchedule.flexiblePlanDays.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {weekSchedule.flexiblePlanDays.map((day) => {
                const isSelected = currentDay?.id === day.id;
                const isDoneThisWeek = todayGymStatus.completedPlanDayIdsLast7Days.has(
                  day.id
                );
                return (
                  <button
                    key={day.id}
                    type="button"
                    onClick={() => {
                      setSelectedDayId(day.id);
                      setShowMovePicker(false);
                    }}
                    className={`min-h-[36px] px-3 rounded-lg text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                      isSelected
                        ? 'bg-[#22C55E] text-[#090D0A] font-semibold'
                        : 'bg-[#18181B] text-[#8E8E93] hover:text-[#F5F5F7]'
                    }`}
                  >
                    <span>{day.name}</span>
                    {isDoneThisWeek && (
                      <Check
                        className={`w-3.5 h-3.5 ${
                          isSelected ? 'text-[#090D0A]' : 'text-[#22C55E]'
                        }`}
                        strokeWidth={2.75}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {currentDay ? (
          <div className="space-y-4">
            <div className="space-y-1">
              <div className="text-[13px] font-medium text-[#8E8E93]">
                {contextEyebrow}
              </div>
              <h1 className="text-[26px] font-bold tracking-[-0.02em] text-[#F5F5F7] leading-tight">
                {currentDay.name}
              </h1>
              <p className="text-[15px] text-[#8E8E93] tabular-nums">
                {workingExercises.length} Übungen · {plannedSetsCount} Arbeitssätze
              </p>
            </div>

            {/* Primary CTA: Confident #22C55E green when ready; calm dark secondary when already trained today */}
            <button
              type="button"
              onClick={() => onStartWorkout(currentDay, deloadToggle)}
              className={`w-full min-h-[54px] px-4 rounded-xl font-semibold text-[16px] flex items-center justify-between active:scale-[0.99] transition-all ${
                hasTrainedToday
                  ? 'bg-[#18181B] hover:bg-[#242429] text-[#F5F5F7]'
                  : 'bg-[#22C55E] hover:bg-[#16A34A] text-[#090D0A]'
              }`}
            >
              <span>
                {deloadToggle
                  ? 'Deload starten'
                  : hasTrainedToday
                    ? 'Weitere Einheit starten'
                    : 'Training starten'}
              </span>
              <ArrowRight className="w-5 h-5" strokeWidth={2.25} />
            </button>

            {/* Secondary inline controls: wrapped cleanly, never clipped on 360px */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={deloadToggle}
                  onClick={() => setDeloadToggle((prev) => !prev)}
                  className={`min-h-[38px] px-3 rounded-lg text-[14px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                    deloadToggle
                      ? 'bg-[#22C55E] text-[#090D0A] font-semibold'
                      : 'bg-[#18181B] text-[#8E8E93] hover:text-[#F5F5F7]'
                  }`}
                >
                  {!deloadToggle && deloadRecommended && (
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-full bg-[#F59E0B]"
                    />
                  )}
                  <span>
                    {deloadToggle
                      ? 'Deload aktiv'
                      : deloadRecommended
                        ? 'Deload empfohlen'
                        : 'Deload'}
                  </span>
                </button>

                <button
                  type="button"
                  aria-expanded={showMovePicker}
                  onClick={() => setShowMovePicker((prev) => !prev)}
                  className={`min-h-[38px] px-3 rounded-lg text-[14px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                    showMovePicker
                      ? 'bg-[#242429] text-[#F5F5F7]'
                      : 'bg-[#18181B] text-[#8E8E93] hover:text-[#F5F5F7]'
                  }`}
                >
                  <CalendarClock className="w-4 h-4" />
                  <span>Verschieben</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowExerciseList((prev) => !prev)}
                aria-expanded={showExerciseList}
                className="min-h-[38px] px-2 text-[14px] font-medium text-[#8E8E93] hover:text-[#F5F5F7] inline-flex items-center gap-1"
              >
                <span>Übungen</span>
                {showExerciseList ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* 1-Tap Weekly Reschedule Picker (current week only, base plan untouched) */}
            {showMovePicker && (
              <div className="p-3 rounded-xl bg-[#18181B] space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-[13px] text-[#8E8E93]">
                  <span>{currentDay.name} diese Woche verschieben auf:</span>
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {WEEKDAYS_MON_TO_SUN.map((wd) => {
                    const isCurrent = currentDayWeekday === wd;
                    return (
                      <button
                        key={wd}
                        type="button"
                        onClick={() => {
                          onMovePlanDayForWeek(currentDay.id, wd);
                          setShowMovePicker(false);
                        }}
                        className={`min-h-[40px] rounded-lg text-[13px] font-semibold transition-colors ${
                          isCurrent
                            ? 'bg-[#22C55E] text-[#090D0A]'
                            : 'bg-[#242429] text-[#F5F5F7] hover:bg-[#2E2E35]'
                        }`}
                      >
                        {DAY_OF_WEEK_LABELS[wd]}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {showExerciseList && (
              <ul className="pt-2 border-t border-[#26262B] divide-y divide-[#26262B]">
                {workingExercises.map((pe) => {
                  const ex = exercisesById.get(pe.exerciseId);
                  if (!ex) return null;
                  const sets = deloadToggle
                    ? Math.max(1, Math.min(2, Math.round(pe.targetSets * 0.5)))
                    : pe.targetSets;
                  return (
                    <li
                      key={pe.id}
                      className="py-2.5 flex items-baseline justify-between gap-3 text-[15px]"
                    >
                      <span className="text-[#F5F5F7] truncate">{ex.name}</span>
                      <span className="text-[14px] text-[#8E8E93] tabular-nums shrink-0">
                        {sets}× {pe.repMin}–{pe.repMax}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : (
          <p className="text-[15px] text-[#8E8E93]">
            Kein Trainingsplan aktiv. Erstelle einen im Tab „Pläne“.
          </p>
        )}
      </section>

      {/* Automatic BJJ Exception Bar: ONLY shown on BJJ day (from start time) or day after */}
      {scheduledExternalBanner && (() => {
        const altIntensity: 'light_tech' | 'hard_sparring' =
          scheduledExternalBanner.defaultIntensity === 'hard_sparring'
            ? 'light_tech'
            : 'hard_sparring';
        const altLabel = altIntensity === 'light_tech' ? 'Leicht' : 'Sparring';
        const isAltActive = scheduledExternalBanner.overrideIntensity === altIntensity;
        const isSkipped = scheduledExternalBanner.overrideIntensity === 'skipped';

        const statusLabel = isSkipped
          ? 'Ausgefallen'
          : isAltActive
            ? altLabel
            : 'Standard eingeplant';

        return (
          <section
            aria-label={`${settings.externalLoadLabel} Status`}
            className="px-4 py-3.5 border-b border-[#26262B] flex flex-wrap items-center justify-between gap-2.5"
          >
            <div className="min-w-0">
              <div className="text-[14px] font-medium text-[#F5F5F7]">
                {settings.externalLoadLabel} ({scheduledExternalBanner.dayLabel}) ·{' '}
                <span className="text-[#8E8E93] font-normal">{statusLabel}</span>
              </div>
            </div>

            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#18181B] shrink-0">
              <button
                type="button"
                aria-pressed={isAltActive}
                onClick={() =>
                  onSetExternalOverrideForDate(
                    scheduledExternalBanner.dateKey,
                    isAltActive ? null : altIntensity
                  )
                }
                className={`min-h-[36px] px-3 rounded-md text-[13px] font-medium transition-colors ${
                  isAltActive
                    ? 'bg-[#22C55E] text-[#090D0A] font-semibold'
                    : 'text-[#8E8E93] hover:text-[#F5F5F7]'
                }`}
              >
                {altLabel}
              </button>
              <button
                type="button"
                aria-pressed={isSkipped}
                onClick={() =>
                  onSetExternalOverrideForDate(
                    scheduledExternalBanner.dateKey,
                    isSkipped ? null : 'skipped'
                  )
                }
                className={`min-h-[36px] px-3 rounded-md text-[13px] font-medium transition-colors ${
                  isSkipped
                    ? 'bg-[#22C55E] text-[#090D0A] font-semibold'
                    : 'text-[#8E8E93] hover:text-[#F5F5F7]'
                }`}
              >
                Ausgefallen
              </button>
            </div>
          </section>
        );
      })()}

      {/* Activity Strip — clean numbers only */}
      <section aria-label="Aktivität" className="px-4 py-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[16px] font-semibold text-[#F5F5F7]">
            Aktivität
          </h2>

          <div className="flex items-center gap-3 text-[13px]">
            {consistency.isCurrentlyPaused && (
              <span className="font-medium text-[#22C55E]">
                {consistency.activePauseReason || 'Pause'} aktiv
              </span>
            )}
            {settings.enableExternalLoad && (
              <span className="text-[#8E8E93] tabular-nums inline-flex items-center gap-2">
                <span>
                  {settings.externalLoadLabel} {consistency.last7DaysExternal}/
                  {consistency.weeklyExternalTarget}
                </span>
                {!scheduledExternalBanner && (
                  <button
                    type="button"
                    onClick={() => setShowAdHocExternal((prev) => !prev)}
                    className="text-[#F5F5F7] hover:text-[#22C55E] font-medium inline-flex items-center gap-0.5 py-1 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{settings.externalLoadLabel}</span>
                  </button>
                )}
              </span>
            )}
          </div>
        </div>

        {/* Optional ad-hoc external load picker */}
        {settings.enableExternalLoad && !scheduledExternalBanner && (showAdHocExternal || todayAdHocExternalSession) && (
          <div className="py-2.5 px-3.5 rounded-xl bg-[#18181B] flex flex-wrap items-center justify-between gap-2">
            <span className="text-[14px] text-[#8E8E93]">
              Zusätzliches {settings.externalLoadLabel} heute
            </span>
            <div className="inline-flex items-center gap-1.5">
              {(
                [
                  { id: 'light_tech', label: 'Technik' },
                  { id: 'hard_sparring', label: 'Sparring' },
                ] as { id: 'light_tech' | 'hard_sparring'; label: string }[]
              ).map((opt) => {
                const active = todayAdHocExternalSession?.externalIntensity === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onToggleExternalLoadToday(opt.id)}
                    className={`min-h-[36px] px-3 rounded-lg text-[13px] font-medium inline-flex items-center gap-1 transition-colors ${
                      active
                        ? 'bg-[#22C55E] text-[#090D0A] font-semibold'
                        : 'bg-[#242429] text-[#8E8E93] hover:text-[#F5F5F7]'
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5" strokeWidth={2.75} />}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-6">
          <div>
            <div className="text-[28px] font-bold text-[#F5F5F7] tabular-nums leading-none">
              {consistency.last7DaysGym}
              <span className="text-[17px] font-normal text-[#71717A]">
                {' '}
                / {consistency.weeklyGymTarget}
              </span>
            </div>
            <div className="text-[14px] text-[#8E8E93] mt-1.5">Diese Woche</div>
          </div>

          <div>
            <div className="text-[28px] font-bold text-[#F5F5F7] tabular-nums leading-none">
              {consistency.consistencyPct} %
            </div>
            <div className="text-[14px] text-[#8E8E93] tabular-nums mt-1.5">
              28 Tage · {consistency.last28DaysGym}/{consistency.expected28DaysGym}
              {consistency.pausedDaysInWindow > 0 &&
                ` · ${consistency.pausedDaysInWindow} T. Pause`}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
