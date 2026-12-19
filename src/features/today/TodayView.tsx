import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Plus,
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
import type {
  AppSettings,
  Exercise,
  ExternalIntensity,
  GymProfile,
  Plan,
  PlanDay,
  SetLog,
  WorkoutSession,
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
  onSelectGymProfile: (gymProfileId: string) => void;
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
  activePlan,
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
  onSelectGymProfile,
}: TodayViewProps) {
  const [dismissedNudgeIds, setDismissedNudgeIds] = useState<string[]>([]);
  const [selectedDayId, setSelectedDayId] = useState<string | null>(null);
  const [deloadToggle, setDeloadToggle] = useState(false);
  const [showExerciseList, setShowExerciseList] = useState(false);
  const [showAdHocExternal, setShowAdHocExternal] = useState(false);

  const recommendedDay = useMemo(() => {
    if (planDays.length === 0) return undefined;
    const lastCompletedGym = sessions.find(
      (s) =>
        !s.isDeleted &&
        s.type === 'gym' &&
        Boolean(s.completedAt) &&
        Boolean(s.planDayId)
    );
    if (!lastCompletedGym?.planDayId) return planDays[0];
    const lastIdx = planDays.findIndex((d) => d.id === lastCompletedGym.planDayId);
    if (lastIdx === -1) return planDays[0];
    return planDays[(lastIdx + 1) % planDays.length];
  }, [planDays, sessions]);

  const currentDay =
    planDays.find((d) => d.id === selectedDayId) ?? recommendedDay ?? planDays[0];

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

  return (
    <div className="flex flex-col pb-10 bg-[#0D0D0F]">
      {/* Top Bar: Clean white wordmark + subtle gym switcher */}
      <header className="px-4 pt-safe py-4 border-b border-[#26262B] flex items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <span className="text-[24px] font-bold tracking-[-0.02em] text-[#F5F5F7]">
            {APP_CONFIG.name}
          </span>
          {activePlan && (
            <span className="text-[13px] text-[#8E8E93] truncate">{activePlan.name}</span>
          )}
        </div>

        {gymProfiles.length > 1 ? (
          <select
            aria-label="Gym-Profil wechseln"
            value={activeGymProfile?.id ?? ''}
            onChange={(e) => onSelectGymProfile(e.target.value)}
            className="bg-transparent text-[14px] font-medium text-[#8E8E93] hover:text-[#F5F5F7] text-right focus:outline-none min-h-[38px]"
          >
            {gymProfiles.map((g) => (
              <option key={g.id} value={g.id} className="bg-[#1A1A1E] text-[#F5F5F7]">
                {g.name}
              </option>
            ))}
          </select>
        ) : (
          activeGymProfile && (
            <span className="text-[14px] text-[#8E8E93] shrink-0">
              {activeGymProfile.name}
            </span>
          )
        )}
      </header>

      {/* "Heute erledigt" calm confirmation strip */}
      {todayGymStatus.completedTodaySession && (
        <div
          role="status"
          aria-label="Heutiges Training erledigt"
          className="px-4 py-3.5 bg-[#1A1A1E] border-b border-[#26262B] flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-6 h-6 rounded-md bg-[#16261B] flex items-center justify-center shrink-0">
              <Check className="w-3.5 h-3.5 text-[#34C759]" strokeWidth={2.75} />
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

      {/* At most ONE calm nudge bar with subtle amber icon */}
      {topNudge && (
        <div
          role="note"
          aria-label="Erholungshinweis"
          className="px-4 py-3.5 bg-[#1A1A1E] border-b border-[#26262B] flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
            <p className="text-[14px] leading-relaxed text-[#8E8E93]">
              <span className="font-semibold text-[#F5F5F7]">{topNudge.title}. </span>
              {topNudge.detail}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDismissedNudgeIds((prev) => [...prev, topNudge.id])}
            aria-label="Hinweis ausblenden"
            className="min-w-[36px] min-h-[36px] -mt-1 -mr-1.5 flex items-center justify-center text-[#6E6E73] hover:text-[#F5F5F7] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Primary Action Block: Above the fold, consistent pill day selector */}
      <section aria-label="Training starten" className="px-4 py-6 border-b border-[#26262B] space-y-5">
        {planDays.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            {planDays.map((day) => {
              const isSelected = currentDay?.id === day.id;
              const isDoneThisWeek = todayGymStatus.completedPlanDayIdsLast7Days.has(day.id);
              return (
                <button
                  key={day.id}
                  type="button"
                  onClick={() => setSelectedDayId(day.id)}
                  className={`shrink-0 min-h-[38px] px-3.5 rounded-lg text-[14px] font-medium transition-colors inline-flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-[#242429] text-[#F5F5F7] font-semibold'
                      : 'bg-[#1A1A1E] text-[#8E8E93] hover:text-[#F5F5F7]'
                  }`}
                >
                  <span>{day.name}</span>
                  {isDoneThisWeek && (
                    <Check
                      aria-label="diese Woche absolviert"
                      className="w-3.5 h-3.5 text-[#34C759] shrink-0"
                      strokeWidth={2.75}
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {currentDay ? (
          <div className="space-y-4">
            <div className="space-y-1">
              <div className="text-[13px] font-medium text-[#8E8E93]">
                {currentDay.id === recommendedDay?.id ? 'Als Nächstes' : 'Gewählt'}
              </div>
              <h1 className="text-[26px] font-bold tracking-[-0.02em] text-[#F5F5F7] leading-tight">
                {currentDay.name}
              </h1>
              <p className="text-[15px] text-[#8E8E93] tabular-nums">
                {workingExercises.length} Übungen · {plannedSetsCount} Arbeitssätze
              </p>
            </div>

            {/* Primary CTA */}
            <button
              type="button"
              onClick={() => onStartWorkout(currentDay, deloadToggle)}
              className={`w-full min-h-[54px] px-4 rounded-xl font-semibold text-[16px] flex items-center justify-between active:scale-[0.99] transition-all ${
                hasTrainedToday
                  ? 'bg-[#1A1A1E] hover:bg-[#242429] text-[#F5F5F7]'
                  : 'bg-[#F5F5F7] hover:bg-[#E5E5EA] text-[#0D0D0F]'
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

            {/* Secondary inline controls (no (i) button) */}
            <div className="flex items-center justify-between gap-3 pt-0.5">
              <button
                type="button"
                role="switch"
                aria-checked={deloadToggle}
                onClick={() => setDeloadToggle((prev) => !prev)}
                className={`min-h-[40px] px-3.5 rounded-lg text-[14px] font-medium inline-flex items-center gap-2 transition-colors ${
                  deloadToggle
                    ? 'bg-[#242429] text-[#F5F5F7] font-semibold'
                    : 'bg-[#1A1A1E] text-[#8E8E93] hover:text-[#F5F5F7]'
                }`}
              >
                {!deloadToggle && deloadRecommended && (
                  <span
                    aria-hidden="true"
                    className="w-2 h-2 rounded-full bg-[#D97706]"
                  />
                )}
                <span>
                  {deloadToggle
                    ? 'Deload: −50 % Sätze, −10 % kg'
                    : deloadRecommended
                      ? 'Deload empfohlen'
                      : 'Deload'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowExerciseList((prev) => !prev)}
                aria-expanded={showExerciseList}
                className="min-h-[40px] px-2 text-[14px] font-medium text-[#8E8E93] hover:text-[#F5F5F7] inline-flex items-center gap-1"
              >
                <span>Übungen</span>
                {showExerciseList ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            </div>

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
            className="px-4 py-3.5 border-b border-[#26262B] flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <div className="text-[14px] font-medium text-[#F5F5F7] truncate">
                {settings.externalLoadLabel} ({scheduledExternalBanner.dayLabel}) ·{' '}
                <span className="text-[#8E8E93] font-normal">{statusLabel}</span>
              </div>
            </div>

            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#1A1A1E] shrink-0">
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
                    ? 'bg-[#242429] text-[#F5F5F7] font-semibold'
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
                    ? 'bg-[#242429] text-[#F5F5F7] font-semibold'
                    : 'text-[#8E8E93] hover:text-[#F5F5F7]'
                }`}
              >
                Ausgefallen
              </button>
            </div>
          </section>
        );
      })()}

      {/* Activity Strip — numbers only, no redundant progress bar */}
      <section aria-label="Aktivität" className="px-4 py-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[16px] font-semibold text-[#F5F5F7]">
            Aktivität
          </h2>

          <div className="flex items-center gap-3 text-[13px]">
            {consistency.isCurrentlyPaused && (
              <span className="font-medium text-[#F5F5F7]">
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
                    className="text-[#F5F5F7] hover:text-[#E5E5EA] font-medium inline-flex items-center gap-0.5 py-1"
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
          <div className="py-2.5 px-3.5 rounded-xl bg-[#1A1A1E] flex items-center justify-between gap-2">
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
                        ? 'bg-[#F5F5F7] text-[#0D0D0F] font-semibold'
                        : 'bg-[#242429] text-[#8E8E93] hover:text-[#F5F5F7]'
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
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
              <span className="text-[17px] font-normal text-[#6E6E73]">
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
