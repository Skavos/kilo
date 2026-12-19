import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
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
  onToggleExternalLoadToday: (intensity: ExternalIntensity) => void;
  onSelectGymProfile: (gymProfileId: string) => void;
  onShowInfo: (title: string, body: string) => void;
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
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
  onToggleExternalLoadToday,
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

  // Strictly show AT MOST ONE calm nudge on Today (highest priority first)
  const topNudge = recovery.nudges.find((n) => !dismissedNudgeIds.includes(n.id));
  const deloadRecommended =
    suggestDeloadFromTrend || recovery.nudges.some((n) => n.suggestDeload);

  const todayKey = toLocalDateKey(new Date());
  const todayExternalSession = useMemo(
    () =>
      sessions.find(
        (s) =>
          !s.isDeleted &&
          s.type === 'external_load' &&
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

  return (
    <div className="flex flex-col">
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

      {/* Primary Action Block: Above the fold, monochrome, strict left alignment */}
      <section aria-label="Training starten" className="px-4 py-6 border-b border-[#27272A] space-y-5">
        {/* Flat underline day switcher */}
        {planDays.length > 1 && (
          <div className="flex items-center gap-4 overflow-x-auto pb-1 border-b border-[#27272A]">
            {planDays.map((day) => {
              const isSelected = currentDay?.id === day.id;
              return (
                <button
                  key={day.id}
                  type="button"
                  onClick={() => setSelectedDayId(day.id)}
                  className={`shrink-0 pb-2.5 text-xs font-semibold tracking-wide transition-colors border-b-2 -mb-[5px] ${
                    isSelected
                      ? 'border-[#F4F4F5] text-[#F4F4F5]'
                      : 'border-transparent text-[#71717A] hover:text-[#A1A1AA]'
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
              <div className="text-[11px] font-semibold uppercase tracking-widest text-[#A1A1AA]">
                {currentDay.id === recommendedDay?.id ? 'Als Nächstes' : 'Gewählt'}
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-[#F4F4F5] leading-tight">
                {currentDay.name}
              </h1>
              <p className="text-sm text-[#A1A1AA] tabular-nums">
                {workingExercises.length} Übungen · {plannedSetsCount} Arbeitssätze
              </p>
            </div>

            {/* Primary CTA: Clear Off-White (#F4F4F5), Dark Ink (#111113) */}
            <button
              type="button"
              onClick={() => onStartWorkout(currentDay, deloadToggle)}
              className="w-full min-h-[56px] px-4 rounded-md bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#111113] font-bold text-base flex items-center justify-between active:scale-[0.99] transition-all"
            >
              <span>
                {deloadToggle ? 'Deload starten' : 'Training starten'}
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

      {/* Compact 1-Row Daily Toggle for Optional External Load (e.g. BJJ) */}
      {settings.enableExternalLoad && (
        <section
          aria-label={`${settings.externalLoadLabel} heute`}
          className="px-4 py-4 border-b border-[#27272A] flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <div className="text-sm font-medium text-[#F4F4F5] truncate">
              {settings.externalLoadLabel} heute
            </div>
            <div className="text-xs text-[#71717A] tabular-nums">
              {consistency.last7DaysExternal} / {consistency.weeklyExternalTarget} Woche
            </div>
          </div>

          <div
            role="group"
            aria-label={`${settings.externalLoadLabel} Intensität heute`}
            className="inline-flex items-center p-0.5 rounded-md bg-[#18181B] border border-[#27272A] shrink-0"
          >
            {(
              [
                { id: 'light_tech', label: 'Technik' },
                { id: 'hard_sparring', label: 'Sparring' },
              ] as { id: ExternalIntensity; label: string }[]
            ).map((opt) => {
              const isActive = todayExternalSession?.externalIntensity === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => onToggleExternalLoadToday(opt.id)}
                  className={`min-h-[38px] px-3 rounded text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    isActive
                      ? 'bg-[#F4F4F5] text-[#111113]'
                      : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                  }`}
                >
                  {isActive && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Flat Monochrome Consistency Strip */}
      <section aria-label="Konsistenz" className="px-4 py-5 space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-[#A1A1AA]">
            Konsistenz
          </h2>
          {consistency.isCurrentlyPaused && (
            <span className="text-xs font-medium text-[#F4F4F5]">
              {consistency.activePauseReason || 'Pause'} aktiv
            </span>
          )}
        </div>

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
