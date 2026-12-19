import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  Info,
  PauseCircle,
  Play,
  ShieldCheck,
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

  // Determine next logical day in rotation from last completed gym session
  const recommendedDay = useMemo(() => {
    if (planDays.length === 0) return undefined;
    const lastCompletedGym = sessions.find(
      (s) => !s.isDeleted && s.type === 'gym' && Boolean(s.completedAt) && Boolean(s.planDayId)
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

  const visibleNudges = recovery.nudges.filter((n) => !dismissedNudgeIds.includes(n.id));
  const deloadRecommended =
    suggestDeloadFromTrend || recovery.nudges.some((n) => n.suggestDeload);

  const workingExercisesPreview = currentDay
    ? currentDay.exercises.filter((pe) => pe.targetSets > 0)
    : [];
  const totalPlannedWorkSets = workingExercisesPreview.reduce(
    (sum, pe) => sum + pe.targetSets,
    0
  );

  return (
    <div className="px-4 pt-safe py-5 space-y-6">
      {/* Clean Minimal Header */}
      <header className="flex items-center justify-between gap-3">
        <div>
          <span className="text-xl font-bold tracking-tight text-[#F8FAFC]">
            {APP_CONFIG.name}
          </span>
          {activePlan && (
            <p className="text-xs text-[#94A3B8] mt-0.5">{activePlan.name}</p>
          )}
        </div>

        {gymProfiles.length > 1 ? (
          <label className="inline-flex items-center gap-1.5 px-2.5 min-h-[40px] rounded-md bg-[#1E293B] border border-[#334155] text-xs text-[#F8FAFC]">
            <Building2 className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
            <select
              aria-label="Aktives Gym-Profil wählen"
              value={activeGymProfile?.id ?? ''}
              onChange={(e) => onSelectGymProfile(e.target.value)}
              className="bg-transparent text-xs font-medium text-[#F8FAFC] focus:outline-none"
            >
              {gymProfiles.map((g) => (
                <option key={g.id} value={g.id} className="bg-[#1E293B] text-[#F8FAFC]">
                  {g.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          activeGymProfile && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#1E293B] border border-[#334155] text-xs text-[#94A3B8]">
              <Building2 className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>{activeGymProfile.name}</span>
            </div>
          )
        )}
      </header>

      {/* Dismissible Recovery / Rest-Day Nudges (only when triggered by state transitions) */}
      {visibleNudges.length > 0 && (
        <section aria-label="Erholungshinweise" className="space-y-2.5">
          {visibleNudges.map((nudge) => (
            <div
              key={nudge.id}
              className="rounded-lg bg-[#1E293B] border border-[#334155] border-l-[3px] border-l-[#F59E0B] p-3.5 flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-[#F8FAFC]">
                    {nudge.title}
                  </div>
                  <p className="text-xs leading-relaxed text-[#94A3B8]">
                    {nudge.detail}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDismissedNudgeIds((prev) => [...prev, nudge.id])}
                aria-label="Hinweis ausblenden"
                className="min-w-[36px] min-h-[36px] -mt-1 -mr-1 flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </section>
      )}

      {/* Primary Action: Next Planned Workout (1-Tap Start) */}
      <section aria-label="Nächste geplante Einheit" className="space-y-3">
        {/* Flexible Day Selector Strip (SDT Autonomy) */}
        {planDays.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
            {planDays.map((day) => {
              const isSelected = currentDay?.id === day.id;
              const isNext = recommendedDay?.id === day.id;
              return (
                <button
                  key={day.id}
                  type="button"
                  onClick={() => setSelectedDayId(day.id)}
                  className={`shrink-0 min-h-[40px] px-3 rounded-md border text-xs font-medium transition-colors ${
                    isSelected
                      ? 'bg-[#1E293B] border-[#38BDF8] text-[#F8FAFC]'
                      : 'bg-[#0F172A] border-[#334155] text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  {day.name}
                  {isNext && !isSelected ? ' · Nächster' : ''}
                </button>
              );
            })}
          </div>
        )}

        {currentDay ? (
          <div className="rounded-lg bg-[#1E293B] border border-[#334155] p-4 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                  {currentDay.id === recommendedDay?.id
                    ? 'Nächste Einheit'
                    : 'Gewählte Einheit'}
                </span>
                <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC] mt-0.5">
                  {currentDay.name}
                </h1>
                <p className="text-xs text-[#94A3B8] tabular-nums mt-1">
                  {workingExercisesPreview.length} Übungen ·{' '}
                  {deloadToggle
                    ? `${workingExercisesPreview.reduce((s, pe) => s + Math.max(1, Math.min(2, Math.round(pe.targetSets * 0.5))), 0)} Deload-Sätze`
                    : `${totalPlannedWorkSets} Arbeitssätze`}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onShowInfo(
                    'Gezielter Deload',
                    'Der 1-Tap-Deload halbiert die Arbeitssätze (mind. 1–2 Sätze), senkt das Gewicht um ca. 10 % (gerundet auf reale Geräteschritte) und hebt die Ziel-RIR um +2 an. Übungen und Trainingsfrequenz bleiben stabil.'
                  )
                }
                aria-label="Info zum Deload-Modus"
                className="min-w-[44px] min-h-[44px] -mt-1 -mr-1 flex items-center justify-center text-[#94A3B8] hover:text-[#38BDF8]"
              >
                <Info className="w-4 h-4" />
              </button>
            </div>

            {/* Compact Exercise List Preview */}
            <ul className="divide-y divide-[#334155]/60 border-y border-[#334155]/80">
              {workingExercisesPreview.slice(0, 6).map((pe) => {
                const ex = exercisesById.get(pe.exerciseId);
                if (!ex) return null;
                return (
                  <li
                    key={pe.id}
                    className="py-2 flex items-center justify-between gap-2 text-sm"
                  >
                    <span className="text-[#F8FAFC] truncate">{ex.name}</span>
                    <span className="text-xs text-[#94A3B8] tabular-nums shrink-0">
                      {deloadToggle
                        ? Math.max(1, Math.min(2, Math.round(pe.targetSets * 0.5)))
                        : pe.targetSets}
                      × {pe.repMin}–{pe.repMax}
                    </span>
                  </li>
                );
              })}
              {workingExercisesPreview.length > 6 && (
                <li className="py-2 text-xs text-[#94A3B8] tabular-nums">
                  + {workingExercisesPreview.length - 6} weitere Übungen
                </li>
              )}
            </ul>

            {/* 1-Tap Deload Option */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                role="switch"
                aria-checked={deloadToggle}
                onClick={() => setDeloadToggle((prev) => !prev)}
                className={`min-h-[44px] px-3 rounded-md border text-xs font-medium inline-flex items-center gap-2 transition-colors ${
                  deloadToggle
                    ? 'bg-[#38BDF8]/15 border-[#38BDF8] text-[#38BDF8]'
                    : deloadRecommended
                      ? 'bg-[#F59E0B]/10 border-[#F59E0B]/50 text-[#F59E0B]'
                      : 'bg-[#0F172A] border-[#334155] text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {deloadToggle
                    ? '1-Tap-Deload aktiv (−50 % Sätze, −10 % Last)'
                    : deloadRecommended
                      ? 'Deload empfohlen · Aktivieren'
                      : 'Als Deload starten'}
                </span>
              </button>
            </div>

            {/* 1-Tap Workout Start CTA */}
            <button
              type="button"
              onClick={() => onStartWorkout(currentDay, deloadToggle)}
              className="w-full min-h-[56px] rounded-lg bg-[#38BDF8] text-[#0F172A] font-bold text-base inline-flex items-center justify-center gap-2 active:scale-[0.99] transition-transform"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>
                {deloadToggle ? 'Deload-Einheit starten' : 'Einheit starten'}
              </span>
            </button>
          </div>
        ) : (
          <div className="rounded-lg bg-[#1E293B] border border-[#334155] p-5 text-sm text-[#94A3B8]">
            Kein aktiver Trainingsplan vorhanden. Erstelle im Tab „Pläne“ einen Plan.
          </div>
        )}
      </section>

      {/* Optional External Load 1-Tap Log (OFF by default) */}
      {settings.enableExternalLoad && (
        <section
          aria-label={`Externe Belastung (${settings.externalLoadLabel})`}
          className="rounded-lg bg-[#1E293B] border border-[#334155] p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="inline-flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#38BDF8]" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#F8FAFC]">
                {settings.externalLoadLabel} protokollieren
              </h2>
            </div>
            <span className="text-xs text-[#94A3B8] tabular-nums">
              {consistency.last7DaysExternal} / {consistency.weeklyExternalTarget} diese Woche
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onLogExternalLoad('light_tech')}
              className="min-h-[48px] px-3 rounded-md bg-[#0F172A] border border-[#334155] hover:border-[#38BDF8] text-xs font-semibold text-[#F8FAFC] active:scale-95 transition-transform"
            >
              Leicht / Technik
            </button>
            <button
              type="button"
              onClick={() => onLogExternalLoad('hard_sparring')}
              className="min-h-[48px] px-3 rounded-md bg-[#0F172A] border border-[#F59E0B]/50 hover:border-[#F59E0B] text-xs font-semibold text-[#F59E0B] active:scale-95 transition-transform"
            >
              Hartes Sparring
            </button>
          </div>
        </section>
      )}

      {/* Anti-Streak: Flexible Weekly & Rolling 28-Day Consistency */}
      <section
        aria-label="Konsistenz"
        className="rounded-lg bg-[#1E293B] border border-[#334155] p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
            Rollierende Konsistenz
          </h2>
          {consistency.isCurrentlyPaused && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0F172A] border border-[#38BDF8]/50 text-[11px] font-medium text-[#38BDF8]">
              <PauseCircle className="w-3.5 h-3.5" />
              {consistency.activePauseReason || 'Pause'} aktiv
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-md bg-[#0F172A] border border-[#334155] p-3">
            <div className="text-[11px] text-[#94A3B8]">Letzte 7 Tage</div>
            <div className="text-xl font-bold text-[#F8FAFC] tabular-nums mt-0.5">
              {consistency.last7DaysGym}{' '}
              <span className="text-sm font-normal text-[#94A3B8]">
                / {consistency.weeklyGymTarget} Gym
              </span>
            </div>
          </div>

          <div className="rounded-md bg-[#0F172A] border border-[#334155] p-3">
            <div className="text-[11px] text-[#94A3B8]">28 Tage</div>
            <div className="text-xl font-bold text-[#F8FAFC] tabular-nums mt-0.5">
              {consistency.consistencyPct} %{' '}
              <span className="text-sm font-normal text-[#94A3B8]">
                ({consistency.last28DaysGym}/{consistency.expected28DaysGym})
              </span>
            </div>
          </div>
        </div>

        <div className="h-1.5 w-full rounded-full bg-[#0F172A] overflow-hidden">
          <div
            className="h-full bg-[#22C55E] transition-all duration-300"
            style={{ width: `${consistency.consistencyPct}%` }}
          />
        </div>

        {consistency.pausedDaysInWindow > 0 && (
          <p className="text-[11px] text-[#94A3B8] tabular-nums">
            {consistency.pausedDaysInWindow} Pausentage in den letzten 28 Tagen sauber aus der Quote ausgeklammert.
          </p>
        )}
      </section>
    </div>
  );
}
