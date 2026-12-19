import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Info,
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
  onShowInfo: (title: string, body: string) => void;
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
  onShowInfo,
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

  // Strictly show AT MOST ONE calm nudge on Today (highest priority first)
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
    <div className="flex flex-col pb-10">
      {/* Top Bar: Left edge wordmark + subtle gym switcher on right */}
      <header className="px-4 pt-safe py-4 border-b border-[#27272A] flex items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <span className="text-lg font-bold tracking-tight text-[#F4F4F5]">
            {APP_CONFIG.name}
          </span>
          {activePlan && (
            <span className="text-xs text-[#A1A1AA] truncate">{activePlan.name}</span>
          )}
        </div>

        {gymProfiles.length > 1 ? (
          <select
            aria-label="Gym-Profil wechseln"
            value={activeGymProfile?.id ?? ''}
            onChange={(e) => onSelectGymProfile(e.target.value)}
            className="bg-transparent text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] text-right focus:outline-none min-h-[36px]"
          >
            {gymProfiles.map((g) => (
              <option key={g.id} value={g.id} className="bg-[#18181B] text-[#F4F4F5]">
                {g.name}
              </option>
            ))}
          </select>
        ) : (
          activeGymProfile && (
            <span className="text-xs text-[#A1A1AA] shrink-0">
              {activeGymProfile.name}
            </span>
          )
        )}
      </header>

      {/* "Heute erledigt" calm confirmation strip when today's gym session is already done */}
      {todayGymStatus.completedTodaySession && (
        <div
          role="status"
          aria-label="Heutiges Training erledigt"
          className="px-4 py-3 bg-[#18181B] border-b border-[#27272A] flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-5 h-5 rounded-full bg-[#34D399]/15 flex items-center justify-center shrink-0">
              <Check className="w-3.5 h-3.5 text-[#34D399]" strokeWidth={2.75} />
            </span>
            <p className="text-xs text-[#F4F4F5] truncate tabular-nums">
              <span className="font-semibold">Heute erledigt</span>
              <span className="text-[#A1A1AA]">
                {' '}
                · {todayGymStatus.completedTodaySession.planDayName || 'Gym-Einheit'} ·{' '}
                {todayGymStatus.completedTodayWorkSets} Sätze
              </span>
            </p>
          </div>
          {completedTimeLabel && (
            <span className="text-xs text-[#71717A] tabular-nums shrink-0">
              {completedTimeLabel}
            </span>
          )}
        </div>
      )}

      {/* At most ONE calm monochrome nudge bar with subtle amber icon */}
      {topNudge && (
        <div
          role="note"
          aria-label="Erholungshinweis"
          className="px-4 py-3 bg-[#18181B] border-b border-[#27272A] flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
            <p className="text-xs leading-relaxed text-[#A1A1AA]">
              <span className="font-semibold text-[#F4F4F5]">{topNudge.title}. </span>
              {topNudge.detail}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDismissedNudgeIds((prev) => [...prev, topNudge.id])}
            aria-label="Hinweis ausblenden"
            className="min-w-[32px] min-h-[32px] -mt-1 -mr-1.5 flex items-center justify-center text-[#71717A] hover:text-[#F4F4F5] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Primary Action Block: Above the fold, monochrome, visible 7-day rotation */}
      <section aria-label="Training starten" className="px-4 py-6 border-b border-[#27272A] space-y-5">
        {/* Flat underline day switcher with subtle green checkmarks for completed days in last 7d */}
        {planDays.length > 1 && (
          <div className="flex items-center gap-4 overflow-x-auto pb-1 border-b border-[#27272A]">
            {planDays.map((day) => {
              const isSelected = currentDay?.id === day.id;
              const isDoneThisWeek = todayGymStatus.completedPlanDayIdsLast7Days.has(day.id);
              return (
                <button
                  key={day.id}
                  type="button"
                  onClick={() => setSelectedDayId(day.id)}
                  className={`shrink-0 pb-2.5 text-xs font-semibold tracking-wide transition-colors border-b-2 -mb-[5px] inline-flex items-center gap-1 ${
                    isSelected
                      ? 'border-[#F4F4F5] text-[#F4F4F5]'
                      : 'border-transparent text-[#71717A] hover:text-[#A1A1AA]'
                  }`}
                >
                  <span>{day.name}</span>
                  {isDoneThisWeek && (
                    <Check
                      aria-label="diese Woche absolviert"
                      className="w-3 h-3 text-[#34D399] shrink-0"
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
              <div className="text-[11px] font-semibold uppercase tracking-widest text-[#A1A1AA]">
                {currentDay.id === recommendedDay?.id ? 'Als Nächstes' : 'Gewählt'}
              </div>
              <h1
                className={`font-bold tracking-tight text-[#F4F4F5] leading-tight ${
                  hasTrainedToday ? 'text-2xl' : 'text-3xl'
                }`}
              >
                {currentDay.name}
              </h1>
              <p className="text-sm text-[#A1A1AA] tabular-nums">
                {workingExercises.length} Übungen · {plannedSetsCount} Arbeitssätze
              </p>
            </div>

            {/* Primary CTA: Calm secondary outline if already trained today; clear Off-White otherwise */}
            <button
              type="button"
              onClick={() => onStartWorkout(currentDay, deloadToggle)}
              className={`w-full min-h-[54px] px-4 rounded-md font-bold text-base flex items-center justify-between active:scale-[0.99] transition-all ${
                hasTrainedToday
                  ? 'bg-[#18181B] border border-[#27272A] hover:border-[#F4F4F5] text-[#F4F4F5]'
                  : 'bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#111113]'
              }`}
            >
              <span>
                {deloadToggle
                  ? 'Deload starten'
                  : hasTrainedToday
                    ? 'Weitere Einheit starten'
                    : 'Training starten'}
              </span>
              <ArrowRight className="w-5 h-5" strokeWidth={2.5} />
            </button>

            {/* Secondary inline controls: Deload toggle + Exercise preview toggle */}
            <div className="flex items-center justify-between gap-3 pt-0.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  role="switch"
                  aria-checked={deloadToggle}
                  onClick={() => setDeloadToggle((prev) => !prev)}
                  className={`min-h-[40px] px-3 rounded-md border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    deloadToggle
                      ? 'bg-[#F4F4F5] border-[#F4F4F5] text-[#111113]'
                      : 'bg-transparent border-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5]'
                  }`}
                >
                  {!deloadToggle && deloadRecommended && (
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-[#D97706]"
                    />
                  )}
                  <span>
                    {deloadToggle
                      ? 'Deload: Ein (−50 % Sätze, −10 % kg)'
                      : deloadRecommended
                        ? 'Deload empfohlen'
                        : 'Deload'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onShowInfo(
                      'Deload',
                      'Halbiert die Sätze, senkt das Gewicht um ca. 10 % und lässt 2 Wiederholungen mehr Reserve. Ideal, wenn die Leistung über mehrere Einheiten sinkt.'
                    )
                  }
                  aria-label="Info zu Deload"
                  className="min-w-[36px] min-h-[40px] flex items-center justify-center text-[#71717A] hover:text-[#F4F4F5]"
                >
                  <Info className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowExerciseList((prev) => !prev)}
                aria-expanded={showExerciseList}
                className="min-h-[40px] px-2 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1"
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
              <ul className="pt-2 border-t border-[#27272A] divide-y divide-[#27272A]/60">
                {workingExercises.map((pe) => {
                  const ex = exercisesById.get(pe.exerciseId);
                  if (!ex) return null;
                  const sets = deloadToggle
                    ? Math.max(1, Math.min(2, Math.round(pe.targetSets * 0.5)))
                    : pe.targetSets;
                  return (
                    <li
                      key={pe.id}
                      className="py-2 flex items-baseline justify-between gap-3 text-sm"
                    >
                      <span className="text-[#F4F4F5] truncate">{ex.name}</span>
                      <span className="text-xs text-[#A1A1AA] tabular-nums shrink-0">
                        {sets}× {pe.repMin}–{pe.repMax}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : (
          <p className="text-sm text-[#A1A1AA]">
            Kein Trainingsplan aktiv. Erstelle einen im Tab „Pläne“.
          </p>
        )}
      </section>

      {/* Automatic BJJ Opt-out Bar: ONLY shown on BJJ day (from start time) or day after */}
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
            className="px-4 py-3.5 border-b border-[#27272A] flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#F4F4F5] truncate">
                {settings.externalLoadLabel} ({scheduledExternalBanner.dayLabel}) ·{' '}
                <span className="text-[#A1A1AA] font-normal">{statusLabel}</span>
              </div>
            </div>

            <div className="inline-flex items-center p-0.5 rounded-md bg-[#18181B] border border-[#27272A] shrink-0">
              <button
                type="button"
                aria-pressed={isAltActive}
                onClick={() =>
                  onSetExternalOverrideForDate(
                    scheduledExternalBanner.dateKey,
                    isAltActive ? null : altIntensity
                  )
                }
                className={`min-h-[34px] px-2.5 rounded text-xs font-medium transition-colors ${
                  isAltActive
                    ? 'bg-[#F4F4F5] text-[#111113] font-semibold'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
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
                className={`min-h-[34px] px-2.5 rounded text-xs font-medium transition-colors ${
                  isSkipped
                    ? 'bg-[#F4F4F5] text-[#111113] font-semibold'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}
              >
                Ausgefallen
              </button>
            </div>
          </section>
        );
      })()}

      {/* Flat Monochrome Consistency Strip */}
      <section aria-label="Konsistenz" className="px-4 py-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-[#A1A1AA]">
            Konsistenz
          </h2>

          <div className="flex items-center gap-2.5 text-xs">
            {consistency.isCurrentlyPaused && (
              <span className="font-medium text-[#F4F4F5]">
                {consistency.activePauseReason || 'Pause'} aktiv
              </span>
            )}
            {settings.enableExternalLoad && (
              <span className="text-[#71717A] tabular-nums inline-flex items-center gap-1.5">
                <span>
                  {settings.externalLoadLabel} {consistency.last7DaysExternal}/
                  {consistency.weeklyExternalTarget}
                </span>
                {!scheduledExternalBanner && (
                  <button
                    type="button"
                    onClick={() => setShowAdHocExternal((prev) => !prev)}
                    className="text-[#A1A1AA] hover:text-[#F4F4F5] font-medium inline-flex items-center gap-0.5 py-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{settings.externalLoadLabel}</span>
                  </button>
                )}
              </span>
            )}
          </div>
        </div>

        {/* Optional ad-hoc external load picker (only when user taps "+ BJJ" on an off-day) */}
        {settings.enableExternalLoad && !scheduledExternalBanner && (showAdHocExternal || todayAdHocExternalSession) && (
          <div className="py-2 px-3 rounded-md bg-[#18181B] border border-[#27272A] flex items-center justify-between gap-2">
            <span className="text-xs text-[#A1A1AA]">
              Außerplanmäßiges {settings.externalLoadLabel} heute
            </span>
            <div className="inline-flex items-center gap-1">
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
                    className={`min-h-[32px] px-2.5 rounded text-xs font-medium inline-flex items-center gap-1 transition-colors ${
                      active
                        ? 'bg-[#F4F4F5] text-[#111113] font-semibold'
                        : 'bg-[#111113] text-[#A1A1AA] hover:text-[#F4F4F5]'
                    }`}
                  >
                    {active && <Check className="w-3 h-3" strokeWidth={2.5} />}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-6">
          <div>
            <div className="text-2xl font-bold text-[#F4F4F5] tabular-nums leading-none">
              {consistency.last7DaysGym}
              <span className="text-sm font-normal text-[#71717A]">
                {' '}
                / {consistency.weeklyGymTarget}
              </span>
            </div>
            <div className="text-xs text-[#A1A1AA] mt-1">Letzte 7 Tage</div>
          </div>

          <div>
            <div className="text-2xl font-bold text-[#F4F4F5] tabular-nums leading-none">
              {consistency.consistencyPct} %
              <span className="text-sm font-normal text-[#71717A]">
                {' '}
                ({consistency.last28DaysGym}/{consistency.expected28DaysGym})
              </span>
            </div>
            <div className="text-xs text-[#A1A1AA] mt-1">
              28 Tage
              {consistency.pausedDaysInWindow > 0 &&
                ` · ${consistency.pausedDaysInWindow} T. Pause`}
            </div>
          </div>
        </div>

        <div className="h-1.5 w-full bg-[#18181B] overflow-hidden">
          <div
            className="h-full bg-[#F4F4F5] transition-all duration-300"
            style={{ width: `${consistency.consistencyPct}%` }}
          />
        </div>
      </section>
    </div>
  );
}
