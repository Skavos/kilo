import { useCallback, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Settings,
  X,
} from 'lucide-react';
import { APP_CONFIG } from '../../config/appConfig';
import {
  dateFromKey,
  formatDayLabelDe,
  getRecentScheduledExternalBanner,
  toLocalDateKey,
} from '../../engine/externalLoad';
import { evaluateRecoveryStatus, findSameRegionTrainedRecently } from '../../engine/recovery';
import { computeRollingConsistency } from '../../engine/volume';
import {
  buildWeekSchedule,
  computeCompletedDayStats,
  computePreWorkoutNudge,
  WEEKDAYS_MON_TO_SUN,
  type WeekDaySlot,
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
  onStartWorkout: (planDay: PlanDay, isDeload: boolean, dateKey?: string) => void;
  onToggleExternalLoadToday: (intensity: 'light_tech' | 'hard_sparring') => void;
  onSetExternalOverrideForDate: (
    dateKey: string,
    intensity: ExternalIntensity | null
  ) => void;
  onMovePlanDayForWeek: (planDayId: string, targetWeekday: number) => void;
  onSelectGymProfile: (gymProfileId: string) => void;
  onOpenSettings: () => void;
}

interface DragState {
  planDayId: string;
  sourceWeekday: number;
  shortLabel: string;
  hoverWeekday: number | null;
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

function formatSlotDateDe(dateKey: string): string {
  return formatDayLabelDe(dateFromKey(dateKey));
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
  onSetExternalOverrideForDate,
  onMovePlanDayForWeek,
  onSelectGymProfile,
  onOpenSettings,
}: TodayViewProps) {
  const [dismissedNudgeIds, setDismissedNudgeIds] = useState<string[]>([]);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [selectedFlexibleDayId, setSelectedFlexibleDayId] = useState<string | null>(null);
  const [deloadToggle, setDeloadToggle] = useState(false);
  const [showExerciseList, setShowExerciseList] = useState(false);
  const [showCompletedExercises, setShowCompletedExercises] = useState(false);
  const [showMovePicker, setShowMovePicker] = useState(false);

  // Pointer-based Drag & Drop state for moving workouts inside the Mo–So strip (works on Touch + Mouse)
  const [dragState, setDragState] = useState<DragState | null>(null);
  const dragMetaRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    planDayId: string;
    sourceWeekday: number;
    shortLabel: string;
    holdTimer: number | null;
    isDragging: boolean;
    justDropped: boolean;
  } | null>(null);

  const weekSchedule = useMemo(
    () => buildWeekSchedule({ planDays, sessions, settings }),
    [planDays, sessions, settings]
  );

  const consistency = useMemo(
    () => computeRollingConsistency(sessions, settings),
    [sessions, settings]
  );

  // "Diese Woche" counts real completed gym sessions of the Mon–Sun week shown in the strip
  const weekGymDone = useMemo(() => {
    const keys = new Set(weekSchedule.slots.map((s) => s.dateKey));
    return sessions.filter(
      (s) =>
        !s.isDeleted &&
        s.type === 'gym' &&
        Boolean(s.completedAt) &&
        keys.has(toLocalDateKey(new Date(s.dateUtc)))
    ).length;
  }, [sessions, weekSchedule.slots]);

  // Currently selected day slot (defaults to Today; all 7 days are freely selectable)
  const activeSlot: WeekDaySlot =
    weekSchedule.slots.find((s) => s.dateKey === selectedDateKey) ??
    weekSchedule.todaySlot;

  const isViewingToday = activeSlot.isToday && !selectedFlexibleDayId;
  const isViewingPast = activeSlot.isPast && !selectedFlexibleDayId;

  const selectedFlexibleDay = selectedFlexibleDayId
    ? weekSchedule.flexiblePlanDays.find((d) => d.id === selectedFlexibleDayId)
    : undefined;

  const nextGymDay = weekSchedule.nextRecommendedPlanDay ?? planDays[0];
  const nextGymWeekday = nextGymDay
    ? weekSchedule.effectiveWeekdayByPlanDayId.get(nextGymDay.id)
    : undefined;

  // Completed workout stats for the selected day (if a gym workout was completed on that date)
  const completedStats = useMemo(() => {
    if (selectedFlexibleDay || !activeSlot.completedGymSession) return null;
    return computeCompletedDayStats({
      session: activeSlot.completedGymSession,
      allSessions: sessions,
      setLogs,
      exercisesById,
      weeklyGymDone: weekGymDone,
      weeklyGymTarget: consistency.weeklyGymTarget,
    });
  }, [
    selectedFlexibleDay,
    activeSlot.completedGymSession,
    sessions,
    setLogs,
    exercisesById,
    weekGymDone,
    consistency.weeklyGymTarget,
  ]);

  // Open workout on the selected slot (or selected flexible day)
  const openPlanDay: PlanDay | undefined = selectedFlexibleDay
    ? selectedFlexibleDay
    : !completedStats
      ? activeSlot.planDay
      : undefined;

  const openPlanDayWeekday = openPlanDay
    ? weekSchedule.effectiveWeekdayByPlanDayId.get(openPlanDay.id)
    : undefined;

  const recovery = useMemo(
    () =>
      evaluateRecoveryStatus({
        sessions,
        settings,
        nextPlanDay: openPlanDay ?? nextGymDay,
        exercisesById,
      }),
    [sessions, settings, openPlanDay, nextGymDay, exercisesById]
  );

  // Pulling forward is only offered when it does not repeat yesterday's muscles
  const findClash = useCallback(
    (planDay: PlanDay | undefined) =>
      planDay
        ? findSameRegionTrainedRecently({ planDay, sessions, setLogs, exercisesById, now: new Date() })
        : null,
    [sessions, setLogs, exercisesById]
  );
  const pullForwardClash = useMemo(() => findClash(nextGymDay), [findClash, nextGymDay]);
  const heroPullForwardClash = useMemo(
    () => (activeSlot.isFuture && !selectedFlexibleDay ? findClash(openPlanDay) : null),
    [findClash, activeSlot.isFuture, selectedFlexibleDay, openPlanDay]
  );

  const scheduledExternalBanner = useMemo(
    () => getRecentScheduledExternalBanner(sessions, settings),
    [sessions, settings]
  );

  const topNudge = recovery.nudges.find((n) => !dismissedNudgeIds.includes(n.id));
  const deloadRecommended =
    suggestDeloadFromTrend || recovery.nudges.some((n) => n.suggestDeload);

  // Honest 1-line pre-workout nudge (Goal Gradient or concrete weight progression)
  const preWorkoutNudge = useMemo(() => {
    if (!openPlanDay || deloadToggle) return null;
    return computePreWorkoutNudge({
      planDay: openPlanDay,
      exercisesById,
      sessions,
      setLogs,
      gymProfile: activeGymProfile,
      weeklyGymDone: weekGymDone,
      weeklyGymTarget: consistency.weeklyGymTarget,
    });
  }, [
    openPlanDay,
    deloadToggle,
    exercisesById,
    sessions,
    setLogs,
    activeGymProfile,
    weekGymDone,
    consistency.weeklyGymTarget,
  ]);

  // Pointer Drag & Drop handlers on the 7-column Mo–So strip
  const clearHoldTimer = () => {
    if (dragMetaRef.current?.holdTimer !== null && dragMetaRef.current?.holdTimer !== undefined) {
      window.clearTimeout(dragMetaRef.current.holdTimer);
      dragMetaRef.current.holdTimer = null;
    }
  };

  const handleSlotPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    slot: WeekDaySlot
  ) => {
    // Only uncompleted scheduled gym days can be dragged to another weekday
    if (!slot.planDay || slot.isGymCompletedOnDate) return;
    if (weekSchedule.slots.every((s) => s.isPast)) return;
    const planDay = slot.planDay;
    const isTouch = e.pointerType === 'touch';

    const meta = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      planDayId: planDay.id,
      sourceWeekday: slot.weekday,
      shortLabel: slot.shortLabel,
      holdTimer: null as number | null,
      isDragging: false,
      justDropped: false,
    };

    if (isTouch) {
      meta.holdTimer = window.setTimeout(() => {
        if (!dragMetaRef.current || dragMetaRef.current.pointerId !== e.pointerId) return;
        dragMetaRef.current.isDragging = true;
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try {
            navigator.vibrate(15);
          } catch {
            // ignore
          }
        }
        setDragState({
          planDayId: planDay.id,
          sourceWeekday: slot.weekday,
          shortLabel: slot.shortLabel,
          hoverWeekday: slot.weekday,
        });
      }, 220);
    }

    dragMetaRef.current = meta;
  };

  const handleStripPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const meta = dragMetaRef.current;
    if (!meta || meta.pointerId !== e.pointerId) return;

    const dx = Math.abs(e.clientX - meta.startX);
    const dy = Math.abs(e.clientY - meta.startY);

    if (!meta.isDragging) {
      // Cancel touch hold if user started scrolling
      if (dy > 12) {
        clearHoldTimer();
        dragMetaRef.current = null;
        return;
      }
      // On mouse/pen, initiate drag once moved horizontally > 10px
      if (e.pointerType !== 'touch' && dx > 10) {
        meta.isDragging = true;
        setDragState({
          planDayId: meta.planDayId,
          sourceWeekday: meta.sourceWeekday,
          shortLabel: meta.shortLabel,
          hoverWeekday: meta.sourceWeekday,
        });
      } else {
        return;
      }
    }

    // Identify weekday cell under pointer
    const targetEl = document.elementFromPoint(e.clientX, e.clientY);
    const cell = targetEl?.closest<HTMLElement>('[data-weekday]');
    const wdAttr = cell?.dataset.weekday;
    const hoverWd = wdAttr !== undefined ? Number(wdAttr) : null;

    setDragState((prev) =>
      prev && prev.hoverWeekday !== hoverWd
        ? { ...prev, hoverWeekday: hoverWd }
        : prev
    );
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const meta = dragMetaRef.current;
    if (!meta || meta.pointerId !== e.pointerId) return;

    clearHoldTimer();

    if (!cancelled && meta.isDragging) {
      const targetEl = document.elementFromPoint(e.clientX, e.clientY);
      const cell = targetEl?.closest<HTMLElement>('[data-weekday]');
      const wdAttr = cell?.dataset.weekday;
      const dropWd = wdAttr !== undefined ? Number(wdAttr) : dragState?.hoverWeekday ?? null;

      const destSlot =
        dropWd !== null ? weekSchedule.slots.find((s) => s.weekday === dropWd) : undefined;
      // Moving a workout into the past (or between two past days) is meaningless → blocked
      if (dropWd !== null && dropWd !== meta.sourceWeekday && destSlot && !destSlot.isPast) {
        onMovePlanDayForWeek(meta.planDayId, dropWd);
        if (destSlot) {
          setSelectedDateKey(destSlot.dateKey);
          setSelectedFlexibleDayId(null);
        }
      }
      meta.justDropped = true;
      window.setTimeout(() => {
        if (dragMetaRef.current) dragMetaRef.current.justDropped = false;
      }, 60);
    }

    setDragState(null);
    if (!meta.justDropped) {
      dragMetaRef.current = null;
    }
  };

  const handleSelectSlot = (slot: WeekDaySlot) => {
    if (dragMetaRef.current?.justDropped) {
      dragMetaRef.current = null;
      return;
    }
    setSelectedDateKey(slot.dateKey);
    setSelectedFlexibleDayId(null);
    setShowMovePicker(false);
    setShowExerciseList(false);
    setShowCompletedExercises(false);
  };

  const workingExercises = openPlanDay
    ? openPlanDay.exercises.filter((pe) => pe.targetSets > 0)
    : [];

  const plannedSetsCount = deloadToggle
    ? workingExercises.reduce(
        (s, pe) => s + Math.max(1, Math.min(2, Math.round(pe.targetSets * 0.5))),
        0
      )
    : workingExercises.reduce((s, pe) => s + pe.targetSets, 0);

  // Show contextual BJJ exception banner on Today only when viewing Today AND not already showing the day's own BJJ controls
  const showFloatingExternalBanner =
    Boolean(scheduledExternalBanner) &&
    isViewingToday &&
    (Boolean(openPlanDay) || Boolean(completedStats));

  // Weekly goal-gradient segment count
  const weekSegments = Array.from(
    { length: Math.max(1, consistency.weeklyGymTarget) },
    (_, i) => i < weekGymDone
  );

  return (
    <div className="flex flex-col pb-10 bg-[#0D0D0F]">
      {/* Top Bar: Clean logo; gym selector ONLY if >1 profile; Settings gear top-right */}
      <header className="px-4 pt-safe py-3.5 border-b border-[#26262B] flex items-center justify-between gap-2">
        <span className="text-[24px] font-bold tracking-[-0.02em] text-[#F5F5F7]">
          {APP_CONFIG.name}
        </span>

        <div className="flex items-center gap-1 min-w-0">
          {gymProfiles.length > 1 && (
            <select
              aria-label="Gym-Profil wechseln"
              value={activeGymProfile?.id ?? ''}
              onChange={(e) => onSelectGymProfile(e.target.value)}
              className="bg-transparent text-[14px] font-medium text-[#A1A1AA] hover:text-[#F5F5F7] text-right focus:outline-none min-h-[40px] max-w-[140px] truncate"
            >
              {gymProfiles.map((g) => (
                <option key={g.id} value={g.id} className="bg-[#18181B] text-[#F5F5F7]">
                  {g.name}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Einstellungen öffnen"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-lg text-[#A1A1AA] hover:text-[#F5F5F7] active:scale-95 transition-colors shrink-0"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* At most ONE calm recovery nudge (only when an open workout is queued today) */}
      {topNudge && isViewingToday && Boolean(openPlanDay) && (
        <div
          role="note"
          aria-label="Erholungshinweis"
          className="px-4 py-3.5 bg-[#18181B] border-b border-[#26262B] flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
            <p className="text-[14px] leading-relaxed text-[#A1A1AA]">
              <span className="font-semibold text-[#F5F5F7]">{topNudge.title}. </span>
              {topNudge.detail}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDismissedNudgeIds((prev) => [...prev, topNudge.id])}
            aria-label="Hinweis ausblenden"
            className="min-w-[36px] min-h-[36px] -mt-1 -mr-1.5 flex items-center justify-center text-[#A1A1AA] hover:text-[#F5F5F7] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Interactive 7-Column Mo–So Week Strip + Hero Section */}
      <section aria-label="Wochenplan und Tagesansicht" className="px-4 py-5 border-b border-[#26262B] space-y-5">
        {/* Week Strip Header: Drag hint OR quick "Heute" jump-back pill */}
        <div className="space-y-2">
          {(dragState || !isViewingToday) && (
            <div className="flex items-center justify-between gap-2 min-h-[44px]">
              {dragState ? (
                <span className="text-[13px] text-[#F5F5F7] font-medium">
                  {dragState.hoverWeekday !== null &&
                  dragState.hoverWeekday !== dragState.sourceWeekday
                    ? weekSchedule.slots.find((x) => x.weekday === dragState.hoverWeekday)?.isPast
                      ? 'Nicht in die Vergangenheit verschiebbar'
                      : `${dragState.shortLabel} auf ${DAY_OF_WEEK_LABELS[dragState.hoverWeekday]} loslassen`
                    : `${dragState.shortLabel} auf anderen Tag ziehen…`}
                </span>
              ) : (
                <span />
              )}

              {!isViewingToday && !dragState && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDateKey(weekSchedule.todaySlot.dateKey);
                    setSelectedFlexibleDayId(null);
                    setShowMovePicker(false);
                  }}
                  className="min-h-[44px] px-3 rounded-lg bg-[#18181B] hover:bg-[#242429] text-[14px] font-medium text-[#F5F5F7] inline-flex items-center gap-1.5 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Heute</span>
                </button>
              )}
            </div>
          )}

          {/* 7-Column Mo–So Strip: ALL 7 days tappable; open gym days draggable */}
          <div
            role="list"
            aria-label="Wochenplan Montag bis Sonntag"
            onPointerMove={handleStripPointerMove}
            onPointerUp={(e) => finishDrag(e, false)}
            onPointerCancel={(e) => finishDrag(e, true)}
            className={`grid grid-cols-7 gap-1 select-none ${
              dragState ? 'touch-none' : ''
            }`}
          >
            {weekSchedule.slots.map((slot) => {
              const isSelected = !selectedFlexibleDay && activeSlot.dateKey === slot.dateKey;
              const isDragSource =
                dragState?.sourceWeekday === slot.weekday;
              const isDropTarget =
                dragState !== null &&
                !slot.isPast &&
                dragState.hoverWeekday === slot.weekday &&
                dragState.sourceWeekday !== slot.weekday;

              return (
                <button
                  key={slot.dateKey}
                  type="button"
                  data-weekday={slot.weekday}
                  onPointerDown={(e) => handleSlotPointerDown(e, slot)}
                  onClick={() => handleSelectSlot(slot)}
                  aria-current={slot.isToday ? 'date' : undefined}
                  aria-pressed={isSelected}
                  className={`min-h-[66px] py-2 px-0.5 rounded-xl flex flex-col items-center justify-center gap-1.5 transition-all active:scale-95 ${
                    isDropTarget
                      ? 'bg-[#22C55E]/[0.20] ring-2 ring-[#22C55E] scale-[1.03]'
                      : isDragSource
                        ? 'bg-[#18181B] opacity-45'
                        : isSelected
                          ? 'bg-[#22C55E]/[0.14] ring-1 ring-[#22C55E]'
                          : slot.isToday
                            ? 'bg-[#242429]'
                            : 'bg-[#18181B]'
                  }`}
                >
                  <span className="inline-flex items-center gap-0.5 text-[12px] leading-none">
                    <span
                      className={
                        slot.isToday
                          ? 'text-[#22C55E] font-semibold'
                          : isSelected
                            ? 'text-[#F5F5F7] font-medium'
                            : 'text-[#A1A1AA]'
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
                          : slot.externalSlot || slot.isExternalCompleted
                            ? 'text-[#A1A1AA] font-medium'
                            : 'text-[#A1A1AA]'
                    }`}
                  >
                    {slot.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Flexible plan days (if plan has unassigned days) */}
          {weekSchedule.flexiblePlanDays.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {weekSchedule.flexiblePlanDays.map((day) => {
                const isSelected = selectedFlexibleDayId === day.id;
                return (
                  <button
                    key={day.id}
                    type="button"
                    onClick={() => {
                      setSelectedFlexibleDayId(day.id);
                      setShowMovePicker(false);
                    }}
                    className={`min-h-[44px] px-3 rounded-lg text-[14px] font-medium transition-colors ${
                      isSelected ? 'seg-on' : 'seg-off'
                    }`}
                  >
                    {day.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* ============================================================
            CASE 1: GYM COMPLETED ON SELECTED DAY (SEEV Hero = Stats & Motivation)
           ============================================================ */}
        {completedStats ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#22C55E] tabular-nums">
                <Check className="w-4 h-4" strokeWidth={2.75} />
                <span>
                  {activeSlot.isToday
                    ? 'Heute erledigt'
                    : `Erledigt · ${activeSlot.weekdayLabel}`}
                  {formatTimeDe(
                    completedStats.session.completedAt ??
                      completedStats.session.dateUtc
                  )
                    ? ` · ${formatTimeDe(
                        completedStats.session.completedAt ??
                          completedStats.session.dateUtc
                      )}`
                    : ''}
                </span>
              </div>
              <h1 className="text-[26px] font-bold tracking-[-0.02em] text-[#F5F5F7] leading-tight">
                {completedStats.session.planDayName || 'Einheit'}
              </h1>
            </div>

            {/* 3-Column Real Workout Stats */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-[#18181B] px-3 py-3">
                <div className="text-[22px] font-bold text-[#F5F5F7] tabular-nums leading-none">
                  {completedStats.workSetsCount}
                </div>
                <div className="text-[13px] text-[#A1A1AA] mt-1">Sätze</div>
              </div>
              <div className="rounded-xl bg-[#18181B] px-3 py-3">
                <div className="text-[22px] font-bold text-[#F5F5F7] tabular-nums leading-none">
                  {completedStats.exercisesCount}
                </div>
                <div className="text-[13px] text-[#A1A1AA] mt-1">Übungen</div>
              </div>
              <div className="rounded-xl bg-[#18181B] px-3 py-3">
                {completedStats.progressedCount > 0 ? (
                  <>
                    <div className="text-[22px] font-bold text-[#22C55E] tabular-nums leading-none">
                      {completedStats.progressedCount}
                    </div>
                    <div className="text-[13px] text-[#A1A1AA] mt-1">
                      {completedStats.progressedCount === 1 ? 'Steigerung' : 'Steigerungen'}
                    </div>
                  </>
                ) : completedStats.durationMinutes > 0 ? (
                  <>
                    <div className="text-[22px] font-bold text-[#F5F5F7] tabular-nums leading-none">
                      {completedStats.durationMinutes}
                    </div>
                    <div className="text-[13px] text-[#A1A1AA] mt-1">Minuten</div>
                  </>
                ) : (
                  <>
                    <div className="text-[22px] font-bold text-[#22C55E] leading-none">
                      ✓
                    </div>
                    <div className="text-[13px] text-[#A1A1AA] mt-1">Geschafft</div>
                  </>
                )}
              </div>
            </div>

            {/* Honest, data-backed motivating line */}
            <p className="text-[15px] leading-relaxed text-[#F5F5F7]">
              {completedStats.motivationLine}
            </p>

            {/* Expandable completed exercises */}
            {completedStats.exerciseRows.length > 0 && (
              <div>
                <button
                  type="button"
                  aria-expanded={showCompletedExercises}
                  onClick={() => setShowCompletedExercises((prev) => !prev)}
                  className="min-h-[44px] text-[14px] font-medium text-[#A1A1AA] hover:text-[#F5F5F7] inline-flex items-center gap-1"
                >
                  <span>Absolvierte Übungen</span>
                  {showCompletedExercises ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>

                {showCompletedExercises && (
                  <ul className="mt-1 pt-2 border-t border-[#26262B] divide-y divide-[#26262B]">
                    {completedStats.exerciseRows.map((row) => (
                      <li
                        key={row.exerciseId}
                        className="py-2 flex items-baseline justify-between gap-3 text-[14px]"
                      >
                        <span className="text-[#F5F5F7] truncate">{row.name}</span>
                        <span className="text-[#A1A1AA] tabular-nums shrink-0">
                          {row.setsCount}× · {row.topSetLabel}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Quiet, low-salience next-up outlook (never screams "train again today") */}
            {activeSlot.isToday && nextGymDay && (
              <div className="pt-3 border-t border-[#26262B] flex items-center justify-between gap-3">
                <div className="text-[14px] text-[#A1A1AA] truncate">
                  Als Nächstes:{' '}
                  <span className="text-[#F5F5F7] font-medium">{nextGymDay.name}</span>
                  {nextGymWeekday !== undefined
                    ? ` (${DAY_OF_WEEK_LABELS[nextGymWeekday]})`
                    : ''}
                </div>
                <button
                  type="button"
                  onClick={() => onStartWorkout(nextGymDay, false)}
                  className="min-h-[44px] px-1 text-[14px] font-medium text-[#A1A1AA] hover:text-[#F5F5F7] shrink-0 transition-colors"
                >
                  Starten
                </button>
              </div>
            )}
          </div>
        ) : openPlanDay ? (
          /* ============================================================
             CASE 2: OPEN GYM WORKOUT ON SELECTED DAY (High SEEV Salience)
             ============================================================ */
          <div className="space-y-4">
            <div className="space-y-1">
              <div className="text-[13px] font-medium text-[#A1A1AA] tabular-nums">
                {selectedFlexibleDay
                  ? 'Flexibel'
                  : activeSlot.isToday
                    ? 'Heute geplant'
                    : isViewingPast
                      ? `Offen · ${formatSlotDateDe(activeSlot.dateKey)}`
                      : `Geplant · ${formatSlotDateDe(activeSlot.dateKey)}`}
              </div>
              <h1 className="text-[26px] font-bold tracking-[-0.02em] text-[#F5F5F7] leading-tight">
                {openPlanDay.name}
              </h1>
              <p className="text-[15px] text-[#A1A1AA] tabular-nums">
                {workingExercises.length} Übungen · {plannedSetsCount} Arbeitssätze
              </p>
            </div>

            {/* Honest 1-line positive nudge before starting (Goal Gradient / Progression) */}
            {preWorkoutNudge && (
              <div className="flex items-center gap-2 text-[14px] text-[#F5F5F7]">
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full bg-[#22C55E] shrink-0"
                />
                <span>{preWorkoutNudge}</span>
              </div>
            )}

            {/* Primary Green CTA (exactly one per screen) */}
            <button
              type="button"
              onClick={() =>
                onStartWorkout(
                  openPlanDay,
                  deloadToggle,
                  isViewingPast ? activeSlot.dateKey : undefined
                )
              }
              className="w-full min-h-[54px] px-4 rounded-xl btn-primary text-[16px] flex items-center justify-between active:scale-[0.99] transition-all"
            >
              <span>
                {isViewingPast
                  ? `Für ${activeSlot.weekdayLabel} nachtragen`
                  : deloadToggle
                    ? 'Entlastung starten'
                    : activeSlot.isToday || selectedFlexibleDay
                      ? 'Training starten'
                      : 'Vorziehen & starten'}
              </span>
              <ArrowRight className="w-5 h-5" strokeWidth={2.25} />
            </button>

            {heroPullForwardClash && (
              <p className="text-[13px] text-[#A1A1AA]">
                {clashHint(heroPullForwardClash)}
              </p>
            )}

            {isViewingPast && (
              <button
                type="button"
                onClick={() => onStartWorkout(openPlanDay, deloadToggle)}
                className="w-full min-h-[48px] px-4 rounded-xl btn-secondary text-[15px] font-medium flex items-center justify-between transition-colors"
              >
                <span>Heute nachholen</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}

            {/* Right-sized secondary controls: quiet text actions unless Deload is active/recommended */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  role="switch"
                  aria-checked={deloadToggle}
                  onClick={() => setDeloadToggle((prev) => !prev)}
                  className={`min-h-[44px] text-[14px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                    deloadToggle
                      ? 'px-3 rounded-lg seg-on'
                      : deloadRecommended
                        ? 'px-3 rounded-lg bg-[#18181B] text-[#F5F5F7]'
                        : 'text-[#A1A1AA] hover:text-[#F5F5F7]'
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
                      ? 'Entlastung aktiv'
                      : deloadRecommended
                        ? 'Entlastung empfohlen'
                        : 'Entlastung'}
                  </span>
                </button>

                {!selectedFlexibleDay && !isViewingPast && (
                  <button
                    type="button"
                    aria-expanded={showMovePicker}
                    onClick={() => setShowMovePicker((prev) => !prev)}
                    className={`min-h-[44px] text-[14px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                      showMovePicker
                        ? 'text-[#F5F5F7]'
                        : 'text-[#A1A1AA] hover:text-[#F5F5F7]'
                    }`}
                  >
                    <CalendarClock className="w-4 h-4" />
                    <span>Verschieben</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowExerciseList((prev) => !prev)}
                aria-expanded={showExerciseList}
                className="min-h-[44px] text-[14px] font-medium text-[#A1A1AA] hover:text-[#F5F5F7] inline-flex items-center gap-1"
              >
                <span>Übungen</span>
                {showExerciseList ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* 1-Tap Weekly Reschedule Picker (accessible fallback to Drag & Drop) */}
            {showMovePicker && !isViewingPast && (
              <div className="p-3 rounded-xl bg-[#18181B] space-y-2.5">
                <div className="text-[13px] text-[#A1A1AA]">
                  Verschieben auf:
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {WEEKDAYS_MON_TO_SUN.map((wd) => {
                    const isCurrent = openPlanDayWeekday === wd;
                    const isPastDay = Boolean(
                      weekSchedule.slots.find((x) => x.weekday === wd)?.isPast
                    );
                    return (
                      <button
                        key={wd}
                        type="button"
                        disabled={isPastDay}
                        onClick={() => {
                          onMovePlanDayForWeek(openPlanDay.id, wd);
                          const dest = weekSchedule.slots.find((s) => s.weekday === wd);
                          if (dest) setSelectedDateKey(dest.dateKey);
                          setShowMovePicker(false);
                        }}
                        className={`min-h-[44px] rounded-lg text-[13px] font-semibold transition-colors disabled:opacity-35 ${
                          isCurrent ? 'seg-on' : 'bg-[#242429] text-[#F5F5F7] hover:bg-[#2E2E35]'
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
                      <span className="text-[14px] text-[#A1A1AA] tabular-nums shrink-0">
                        {sets}× {pe.repMin}–{pe.repMax}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : (
          /* ============================================================
             CASE 3: REST DAY OR BJJ DAY (Supports 1-Tap BJJ Backfill & Pull-Forward)
             ============================================================ */
          <div className="space-y-4">
            <div className="space-y-1">
              <div className="text-[13px] font-medium text-[#A1A1AA] tabular-nums">
                {activeSlot.isToday ? 'Heute' : formatSlotDateDe(activeSlot.dateKey)}
              </div>
              <h1 className="text-[26px] font-bold tracking-[-0.02em] text-[#F5F5F7] leading-tight">
                {activeSlot.externalSlot
                  ? settings.externalLoadLabel
                  : activeSlot.isExternalCompleted
                    ? `${settings.externalLoadLabel} absolviert`
                    : 'Ruhetag'}
              </h1>
              {activeSlot.externalSlot && (
                <p className="text-[15px] text-[#A1A1AA] tabular-nums">
                  {activeSlot.externalSlot.timeLabel}
                  {activeSlot.externalOverrideSession?.externalIntensity === 'skipped'
                    ? ' · Ausgefallen'
                    : activeSlot.isFuture
                      ? ''
                      : activeSlot.effectiveExternalIntensity === 'light_tech'
                        ? ' · Technik'
                        : ' · Sparring'}
                </p>
              )}
              {!activeSlot.externalSlot && !activeSlot.isExternalCompleted && (
                <p className="text-[15px] text-[#A1A1AA]">
                  Regeneration gehört zum Fortschritt.
                </p>
              )}
            </div>

            {/* Direct 1-Tap BJJ Log / Backfill / Override for THIS exact date */}
            {settings.enableExternalLoad && !activeSlot.isFuture && (
              <DayExternalControl
                label={settings.externalLoadLabel}
                slot={activeSlot}
                defaultIntensity={settings.defaultExternalIntensity ?? 'hard_sparring'}
                onSetOverride={(intensity) =>
                  onSetExternalOverrideForDate(activeSlot.dateKey, intensity)
                }
              />
            )}

            {/* Next upcoming Gym session ready to pull forward calmly (never on past days) */}
            {nextGymDay && !isViewingPast && (
              <div className="rounded-xl bg-[#18181B] p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[13px] text-[#A1A1AA]">
                    Nächstes Training
                    {nextGymWeekday !== undefined
                      ? ` · ${DAY_OF_WEEK_LABELS[nextGymWeekday]}`
                      : ''}
                  </div>
                  <div className="text-[16px] font-semibold text-[#F5F5F7] truncate mt-0.5">
                    {nextGymDay.name}
                  </div>
                  {pullForwardClash && (
                    <div className="text-[13px] text-[#A1A1AA] mt-1">
                      {clashHint(pullForwardClash)}
                    </div>
                  )}
                </div>
                {!pullForwardClash && (
                  <button
                    type="button"
                    onClick={() => onStartWorkout(nextGymDay, false)}
                    className="min-h-[44px] px-3.5 rounded-lg btn-secondary text-[14px] font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors"
                  >
                    <span>Vorziehen</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Automatic BJJ Exception Bar on Today (only when viewing Today with a Gym hero, e.g. day after BJJ) */}
      {showFloatingExternalBanner && scheduledExternalBanner && (() => {
        const altIntensity: 'light_tech' | 'hard_sparring' =
          scheduledExternalBanner.defaultIntensity === 'hard_sparring'
            ? 'light_tech'
            : 'hard_sparring';
        const altLabel = altIntensity === 'light_tech' ? 'Technik' : 'Sparring';
        const isAltActive = scheduledExternalBanner.overrideIntensity === altIntensity;
        const isSkipped = scheduledExternalBanner.overrideIntensity === 'skipped';

        const statusLabel = isSkipped
          ? 'Ausgefallen'
          : isAltActive
            ? altLabel
            : 'Eingeplant';

        return (
          <section
            aria-label={`${settings.externalLoadLabel} Status`}
            className="px-4 py-3.5 border-b border-[#26262B] flex flex-wrap items-center justify-between gap-2.5"
          >
            <div className="min-w-0">
              <div className="text-[14px] font-medium text-[#F5F5F7]">
                {settings.externalLoadLabel} ({scheduledExternalBanner.dayLabel}) ·{' '}
                <span className="text-[#A1A1AA] font-normal">{statusLabel}</span>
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
                className={`min-h-[44px] px-3 rounded-md text-[14px] font-medium transition-colors ${
                  isAltActive ? 'seg-on' : 'text-[#A1A1AA] hover:text-[#F5F5F7]'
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
                className={`min-h-[44px] px-3 rounded-md text-[14px] font-medium transition-colors ${
                  isSkipped ? 'seg-on' : 'text-[#A1A1AA] hover:text-[#F5F5F7]'
                }`}
              >
                Ausgefallen
              </button>
            </div>
          </section>
        );
      })()}

      {/* Activity Strip — Goal-Gradient Weekly Segments + 28-Day Rolling Rate */}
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
              <span className="text-[#A1A1AA] tabular-nums">
                {settings.externalLoadLabel} {consistency.last7DaysExternal}/
                {consistency.weeklyExternalTarget}
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6">
          <div className="space-y-2">
            <div className="text-[28px] font-bold text-[#F5F5F7] tabular-nums leading-none">
              {weekGymDone}
              <span className="text-[17px] font-normal text-[#A1A1AA]">
                {' '}
                / {consistency.weeklyGymTarget}
              </span>
            </div>
            <div className="flex items-center gap-1" aria-hidden="true">
              {weekSegments.map((filled, idx) => (
                <span
                  key={idx}
                  className={`h-1.5 flex-1 rounded-full transition-colors ${
                    filled ? 'bg-[#22C55E]' : 'bg-[#242429]'
                  }`}
                />
              ))}
            </div>
            <div className="text-[14px] text-[#A1A1AA]">Diese Woche</div>
          </div>

          {/* In the first week the rolling quote only repeats "Diese Woche" (and opens with 0 %) → hide it */}
          {consistency.windowLabel !== '7 Tage' && (
          <div className="space-y-2">
            <div className="text-[28px] font-bold text-[#F5F5F7] tabular-nums leading-none">
              {consistency.consistencyPct} %
            </div>
            {/* Same row structure as the left column → identical baselines */}
            <div className="h-1.5" aria-hidden="true" />
            <div className="text-[14px] text-[#A1A1AA] tabular-nums">
              {consistency.windowLabel} · {consistency.last28DaysGym}/{consistency.expected28DaysGym}
              {consistency.pausedDaysInWindow > 0 &&
                ` · ${consistency.pausedDaysInWindow} Tage Pause`}
            </div>
          </div>
          )}
        </div>
      </section>
    </div>
  );
}

function clashHint(clash: { region: string; wasToday: boolean }): string {
  return clash.wasToday
    ? `Heute schon ${clash.region} trainiert – besser morgen.`
    : `Gestern schon ${clash.region} trainiert – heute besser Pause.`;
}

function DayExternalControl({
  label,
  slot,
  defaultIntensity,
  onSetOverride,
}: {
  label: string;
  slot: WeekDaySlot;
  defaultIntensity: 'light_tech' | 'hard_sparring';
  onSetOverride: (intensity: ExternalIntensity | null) => void;
}) {
  const override = slot.externalOverrideSession?.externalIntensity;
  const segClass = (active: boolean) =>
    `flex-1 min-h-[44px] px-3 rounded-lg text-[14px] font-medium inline-flex items-center justify-center gap-1 transition-colors ${
      active ? 'seg-on' : 'seg-off'
    }`;

  if (slot.externalSlot) {
    // Scheduled day: the automatic default counts unless overridden (Sparring | Technik | Ausgefallen)
    const effective = override ?? defaultIntensity;
    return (
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-pressed={effective === 'hard_sparring'}
          onClick={() => onSetOverride(defaultIntensity === 'hard_sparring' ? null : 'hard_sparring')}
          className={segClass(effective === 'hard_sparring')}
        >
          Sparring
        </button>
        <button
          type="button"
          aria-pressed={effective === 'light_tech'}
          onClick={() => onSetOverride(defaultIntensity === 'light_tech' ? null : 'light_tech')}
          className={segClass(effective === 'light_tech')}
        >
          Technik
        </button>
        <button
          type="button"
          aria-pressed={effective === 'skipped'}
          onClick={() => onSetOverride(effective === 'skipped' ? null : 'skipped')}
          className={segClass(effective === 'skipped')}
        >
          Ausgefallen
        </button>
      </div>
    );
  }

  // Non-scheduled day (past rest day or today): 1-tap backfill/toggle
  const isTech = override === 'light_tech';
  const isSparring = override === 'hard_sparring';

  return (
    <div className="space-y-2">
      <div className="text-[14px] text-[#A1A1AA]">
        {slot.isPast ? `${label} nachtragen` : `${label} heute`}
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-pressed={isSparring}
          onClick={() => onSetOverride(isSparring ? null : 'hard_sparring')}
          className={segClass(isSparring)}
        >
          {isSparring && <Check className="w-3.5 h-3.5" strokeWidth={2.75} />}
          <span>Sparring</span>
        </button>
        <button
          type="button"
          aria-pressed={isTech}
          onClick={() => onSetOverride(isTech ? null : 'light_tech')}
          className={segClass(isTech)}
        >
          {isTech && <Check className="w-3.5 h-3.5" strokeWidth={2.75} />}
          <span>Technik</span>
        </button>
      </div>
    </div>
  );
}
