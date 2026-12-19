import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Info,
  X,
} from 'lucide-react';
import { APP_CONFIG } from '../../config/appConfig';
import { evaluateRecoveryStatus } from '../../engine/recovery';
import { computeRollingConsistency } from '../../engine/volume';
import type {
  AppSettings,
  Exercise,
  ExternalIntensity,
  GymProfile,
  Plan,
  PlanDay,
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
  suggestDeloadFromTrend: boolean;
  onStartWorkout: (planDay: PlanDay, isDeload: boolean) => void;
  onLogExternalLoad: (intensity: ExternalIntensity) => void;
  onSelectGymProfile: (gymProfileId: string) => void;
  onShowInfo: (title: string, body: string) => void;
}

export function TodayView({
  settings,
  activePlan,
  planDays,
  activeGymProfile,
  gymProfiles,
  exercisesById,
  sessions,
  suggestDeloadFromTrend,
  onStartWorkout,
  onLogExternalLoad,
  onSelectGymProfile,
  onShowInfo,
}: TodayViewProps) {
  const [dismissedNudgeIds, setDismissedNudgeIds] = useState<string[]>([]);
  const [selectedDayId, setSelectedDayId] = useState<string | null>(null);
  const [deloadToggle, setDeloadToggle] = useState(false);
  const [showExerciseList, setShowExerciseList] = useState(false);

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

  const visibleNudges = recovery.nudges.filter(
    (n) => !dismissedNudgeIds.includes(n.id)
  );
  const deloadRecommended =
    suggestDeloadFromTrend || recovery.nudges.some((n) => n.suggestDeload);

  const workingExercises = currentDay
    ? currentDay.exercises.filter((pe) => pe.targetSets > 0)
    : [];

  const plannedSetsCount = deloadToggle
    ? workingExercises.reduce(
        (s, pe) => s + Math.max(1, Math.min(2, Math.round(pe.targetSets * 0.5))),
        0
      )
    : workingExercises.reduce((s, pe) => s + pe.targetSets, 0);

  return (
    <div className="flex flex-col">
      {/* Top Bar: Left edge wordmark + subtle gym switcher on right */}
      <header className="px-4 pt-safe py-4 border-b border-[#2E2E36]/80 flex items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <span className="text-lg font-bold tracking-tight text-[#F4F4F5]">
            {APP_CONFIG.name}
          </span>
          {activePlan && (
            <span className="text-xs text-[#9A9AA6] truncate">{activePlan.name}</span>
          )}
        </div>

        {gymProfiles.length > 1 ? (
          <select
            aria-label="Gym-Profil wechseln"
            value={activeGymProfile?.id ?? ''}
            onChange={(e) => onSelectGymProfile(e.target.value)}
            className="bg-transparent text-xs font-medium text-[#9A9AA6] hover:text-[#F4F4F5] text-right focus:outline-none min-h-[36px]"
          >
            {gymProfiles.map((g) => (
              <option key={g.id} value={g.id} className="bg-[#1A1A1E] text-[#F4F4F5]">
                {g.name}
              </option>
            ))}
          </select>
        ) : (
          activeGymProfile && (
            <span className="text-xs text-[#9A9AA6] shrink-0">
              {activeGymProfile.name}
            </span>
          )
        )}
      </header>

      {/* Recovery Nudges (only rendered on real state transitions) */}
      {visibleNudges.length > 0 && (
        <section
          aria-label="Erholungshinweise"
          className="border-b border-[#2E2E36]/80 divide-y divide-[#2E2E36]/50"
        >
          {visibleNudges.map((nudge) => (
            <div
              key={nudge.id}
              className="px-4 py-3.5 bg-[#F59E0B]/[0.06] border-l-[3px] border-l-[#F59E0B] flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-[#F4F4F5]">
                    {nudge.title}
                  </div>
                  <p className="text-xs leading-relaxed text-[#9A9AA6]">
                    {nudge.detail}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDismissedNudgeIds((prev) => [...prev, nudge.id])}
                aria-label="Hinweis ausblenden"
                className="min-w-[36px] min-h-[36px] -mt-1 -mr-2 flex items-center justify-center text-[#9A9AA6] hover:text-[#F4F4F5]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </section>
      )}

      {/* Primary Action Block: Above the fold, zero card-in-card nesting, strict left alignment */}
      <section aria-label="Training starten" className="px-4 py-6 border-b border-[#2E2E36]/80 space-y-5">
        {/* Flat underline day switcher */}
        {planDays.length > 1 && (
          <div className="flex items-center gap-4 overflow-x-auto pb-1 border-b border-[#2E2E36]/60">
            {planDays.map((day) => {
              const isSelected = currentDay?.id === day.id;
              return (
                <button
                  key={day.id}
                  type="button"
                  onClick={() => setSelectedDayId(day.id)}
                  className={`shrink-0 pb-2.5 text-xs font-semibold tracking-wide transition-colors border-b-2 -mb-[5px] ${
                    isSelected
                      ? 'border-[#84A98C] text-[#F4F4F5]'
                      : 'border-transparent text-[#9A9AA6] hover:text-[#F4F4F5]'
                  }`}
                >
                  {day.name}
                </button>
              );
            })}
          </div>
        )}

        {currentDay ? (
          <div className="space-y-4">
            <div className="space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-widest text-[#84A98C]">
                {currentDay.id === recommendedDay?.id ? 'Als Nächstes' : 'Gewählt'}
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-[#F4F4F5] leading-tight">
                {currentDay.name}
              </h1>
              <p className="text-sm text-[#9A9AA6] tabular-nums">
                {workingExercises.length} Übungen · {plannedSetsCount} Arbeitssätze
              </p>
            </div>

            {/* Primary CTA: Left-aligned label, right-aligned arrow (strict C.R.A.P. alignment) */}
            <button
              type="button"
              onClick={() => onStartWorkout(currentDay, deloadToggle)}
              className="w-full min-h-[56px] px-4 rounded-md bg-[#84A98C] hover:bg-[#95B89C] text-[#111113] font-bold text-base flex items-center justify-between active:scale-[0.99] transition-all"
            >
              <span>
                {deloadToggle ? 'Deload starten' : 'Training starten'}
              </span>
              <ArrowRight className="w-5 h-5" strokeWidth={2.5} />
            </button>

            {/* Secondary inline controls: Deload toggle + Exercise preview toggle */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  role="switch"
                  aria-checked={deloadToggle}
                  onClick={() => setDeloadToggle((prev) => !prev)}
                  className={`min-h-[44px] px-3 rounded-md border text-xs font-semibold transition-colors ${
                    deloadToggle
                      ? 'bg-[#84A98C]/15 border-[#84A98C] text-[#84A98C]'
                      : deloadRecommended
                        ? 'bg-[#F59E0B]/10 border-[#F59E0B]/60 text-[#F59E0B]'
                        : 'bg-transparent border-[#2E2E36] text-[#9A9AA6] hover:text-[#F4F4F5]'
                  }`}
                >
                  {deloadToggle
                    ? 'Deload: Ein (−50 % Sätze, −10 % kg)'
                    : deloadRecommended
                      ? 'Deload empfohlen'
                      : 'Deload'}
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
                  className="min-w-[40px] min-h-[44px] flex items-center justify-center text-[#9A9AA6] hover:text-[#84A98C]"
                >
                  <Info className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowExerciseList((prev) => !prev)}
                aria-expanded={showExerciseList}
                className="min-h-[44px] px-2 text-xs font-medium text-[#9A9AA6] hover:text-[#F4F4F5] inline-flex items-center gap-1"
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
              <ul className="pt-2 border-t border-[#2E2E36]/70 divide-y divide-[#2E2E36]/40">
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
                      <span className="text-xs text-[#9A9AA6] tabular-nums shrink-0">
                        {sets}× {pe.repMin}–{pe.repMax}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : (
          <p className="text-sm text-[#9A9AA6]">
            Kein Trainingsplan aktiv. Erstelle einen im Tab „Pläne“.
          </p>
        )}
      </section>

      {/* Optional External Load 1-Tap Log (OFF by default) */}
      {settings.enableExternalLoad && (
        <section
          aria-label={settings.externalLoadLabel}
          className="px-4 py-5 border-b border-[#2E2E36]/80 space-y-3"
        >
          <div className="flex items-baseline justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-widest text-[#9A9AA6]">
              {settings.externalLoadLabel} loggen
            </h2>
            <span className="text-xs text-[#9A9AA6] tabular-nums">
              {consistency.last7DaysExternal} / {consistency.weeklyExternalTarget} diese Woche
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onLogExternalLoad('light_tech')}
              className="min-h-[48px] px-3.5 rounded-md bg-[#1A1A1E] border border-[#2E2E36] hover:border-[#84A98C] text-left text-xs font-semibold text-[#F4F4F5] active:scale-[0.98] transition-all"
            >
              Leicht / Technik
            </button>
            <button
              type="button"
              onClick={() => onLogExternalLoad('hard_sparring')}
              className="min-h-[48px] px-3.5 rounded-md bg-[#1A1A1E] border border-[#F59E0B]/50 hover:border-[#F59E0B] text-left text-xs font-semibold text-[#F59E0B] active:scale-[0.98] transition-all"
            >
              Hartes Sparring
            </button>
          </div>
        </section>
      )}

      {/* Flat Consistency Strip (no nested boxes inside boxes) */}
      <section aria-label="Konsistenz" className="px-4 py-5 space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-[#9A9AA6]">
            Konsistenz
          </h2>
          {consistency.isCurrentlyPaused && (
            <span className="text-xs font-medium text-[#84A98C]">
              {consistency.activePauseReason || 'Pause'} aktiv
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-6">
          <div>
            <div className="text-2xl font-bold text-[#F4F4F5] tabular-nums leading-none">
              {consistency.last7DaysGym}
              <span className="text-sm font-normal text-[#9A9AA6]">
                {' '}
                / {consistency.weeklyGymTarget}
              </span>
            </div>
            <div className="text-xs text-[#9A9AA6] mt-1">Letzte 7 Tage</div>
          </div>

          <div>
            <div className="text-2xl font-bold text-[#F4F4F5] tabular-nums leading-none">
              {consistency.consistencyPct} %
              <span className="text-sm font-normal text-[#9A9AA6]">
                {' '}
                ({consistency.last28DaysGym}/{consistency.expected28DaysGym})
              </span>
            </div>
            <div className="text-xs text-[#9A9AA6] mt-1">
              28 Tage
              {consistency.pausedDaysInWindow > 0 &&
                ` · ${consistency.pausedDaysInWindow} T. Pause`}
            </div>
          </div>
        </div>

        <div className="h-1.5 w-full bg-[#1A1A1E] overflow-hidden">
          <div
            className="h-full bg-[#52B788] transition-all duration-300"
            style={{ width: `${consistency.consistencyPct}%` }}
          />
        </div>
      </section>
    </div>
  );
}
