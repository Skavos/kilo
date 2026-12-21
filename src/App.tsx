import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Layout, type NavTab } from './components/Layout';
import { UndoBanner, type UndoAction } from './components/UndoBanner';
import { APP_CONFIG } from './config/appConfig';
import { createId, db, nowIso } from './db/database';
import { seedDatabaseIfEmpty } from './db/seed';
import {
  analyzeExerciseTrend,
  calculateRirAdjustedE1rm,
  generateSilverLinings,
  type SilverLiningHighlight,
} from './engine/plateau';
import {
  buildExerciseProgression,
  formatKgDe,
} from './engine/progression';
import { toLocalDateKey } from './engine/externalLoad';
import { evaluateRecoveryStatus } from './engine/recovery';
import { detectRepeatedSwaps, type PermanentSwapSuggestion } from './engine/swap';
import {
  RE_ENTRY_GAP_DAYS,
  computeTrailing7DayVolume,
  daysSinceLastGym,
  formatGapDe,
} from './engine/volume';
import {
  buildWeekSchedule,
  derivePlanDayShortLabel,
  findPlannedIncrease,
  getWeekStartKey,
  movePlanDayForWeek,
  resolveEffectivePlanDayWeekdays,
} from './engine/weekSchedule';
import { removeSetFromDraft, toggleSetTypeInDraft } from './engine/workoutDraft';
import { PlansView } from './features/plans/PlansView';
import { ProgressView } from './features/progress/ProgressView';
import { SettingsView } from './features/settings/SettingsView';
import { TodayView } from './features/today/TodayView';
import { ActiveWorkoutView } from './features/workout/ActiveWorkoutView';
import { WorkoutSummaryView } from './features/workout/WorkoutSummaryView';
import { useAppData } from './hooks/useAppData';
import { useRestTimer } from './hooks/useRestTimer';
import { unlockAudio } from './services/audio';
import { vibrateSetConfirmed } from './services/haptics';
import { disableWorkoutWakeLock, enableWorkoutWakeLock } from './services/wakeLock';
import type {
  ActiveWorkoutExerciseDraft,
  ActiveWorkoutSetDraft,
  ActiveWorkoutState,
  Exercise,
  ExternalIntensity,
  PlanDay,
  SetLog,
  WorkoutSession,
} from './types/domain';

const ACTIVE_WORKOUT_STORAGE_KEY = 'kilo_active_workout_v1';

interface SummaryPayload {
  sessionId: string;
  planDayId: string;
  planDayName: string;
  isDeload: boolean;
  completedWorkSets: number;
  exercisesCount: number;
  durationMinutes: number;
  highlights: SilverLiningHighlight[];
  permanentSwapSuggestions: PermanentSwapSuggestion[];
  /** Peak-End + if-then plan: what comes next and one concrete planned increase */
  nextUp?: { planDayName: string; weekday?: number };
  nextIncrease?: { planDayName: string; exerciseName: string; weightKg: number };
}

function getLatestSessionWorkLogsForExercise(
  exerciseId: string,
  allSetLogs: SetLog[],
  sessionsById: Map<string, WorkoutSession>,
  excludeSessionId?: string
): SetLog[] {
  const matching = allSetLogs.filter((l) => {
    if (l.isDeleted || l.setType !== 'work' || l.exerciseId !== exerciseId) return false;
    if (excludeSessionId && l.sessionId === excludeSessionId) return false;
    const sess = sessionsById.get(l.sessionId);
    return Boolean(sess && !sess.isDeleted && sess.type === 'gym' && sess.completedAt);
  });

  if (matching.length === 0) return [];

  let latestSessionId = matching[0].sessionId;
  let latestDate = sessionsById.get(latestSessionId)?.dateUtc ?? '';

  for (const l of matching) {
    const d = sessionsById.get(l.sessionId)?.dateUtc ?? '';
    if (d > latestDate) {
      latestDate = d;
      latestSessionId = l.sessionId;
    }
  }

  return matching
    .filter((l) => l.sessionId === latestSessionId)
    .sort((a, b) => a.setIndex - b.setIndex);
}

function workSetsCountFor(logs: SetLog[]): number {
  return logs.filter((l) => l.setType === 'work').length;
}

function formatNumberInput(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return String(Math.round(value * 100) / 100);
}

function parseDecimalInput(raw: string): number {
  const num = parseFloat(raw.replace(',', '.'));
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

export default function App() {
  const [seeded, setSeeded] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeWorkout, setActiveWorkout] = useState<ActiveWorkoutState | null>(() => {
    try {
      const saved = localStorage.getItem(ACTIVE_WORKOUT_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as ActiveWorkoutState) : null;
    } catch {
      return null;
    }
  });
  const [summary, setSummary] = useState<SummaryPayload | null>(null);
  const [undoAction, setUndoAction] = useState<UndoAction | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    document.title = APP_CONFIG.name;
    void seedDatabaseIfEmpty().then(() => setSeeded(true));
  }, []);

  const appData = useAppData();

  const { timer, start: startTimer, adjust: adjustTimer, skip: skipTimer } = useRestTimer({
    soundEnabled: appData.settings?.soundEnabled ?? true,
    hapticsEnabled: appData.settings?.hapticsEnabled ?? true,
    notificationsEnabled: appData.settings?.notificationsEnabled ?? false,
  });

  // Persist active workout draft locally so reload in gym never loses progress
  useEffect(() => {
    try {
      if (activeWorkout) {
        localStorage.setItem(ACTIVE_WORKOUT_STORAGE_KEY, JSON.stringify(activeWorkout));
      } else {
        localStorage.removeItem(ACTIVE_WORKOUT_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [activeWorkout]);

  // Manage Screen Wake Lock cleanly during active workouts
  useEffect(() => {
    if (activeWorkout && appData.settings?.wakeLockEnabled) {
      void enableWorkoutWakeLock();
    } else {
      void disableWorkoutWakeLock();
    }
    return () => {
      void disableWorkoutWakeLock();
    };
  }, [activeWorkout, appData.settings?.wakeLockEnabled]);

  const showUndo = useCallback((message: string, onUndo: () => void) => {
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    const id = createId();
    setUndoAction({
      id,
      message,
      onUndo: () => {
        if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
        setUndoAction(null);
        onUndo();
      },
    });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoAction(null);
    }, 4000);
  }, []);

  const historicalExerciseIds = useMemo(() => {
    const set = new Set<string>();
    for (const l of appData.setLogs) {
      if (!l.isDeleted && l.setType === 'work') set.add(l.exerciseId);
    }
    return set;
  }, [appData.setLogs]);

  const lastPerformanceByExerciseId = useMemo(() => {
    const bestByEx = new Map<string, { dateUtc: string; log: SetLog }>();
    for (const l of appData.setLogs) {
      if (l.isDeleted || l.setType !== 'work') continue;
      const sess = appData.sessionsById.get(l.sessionId);
      if (!sess || sess.isDeleted || sess.type !== 'gym' || !sess.completedAt) continue;
      const existing = bestByEx.get(l.exerciseId);
      if (
        !existing ||
        sess.dateUtc > existing.dateUtc ||
        (sess.dateUtc === existing.dateUtc &&
          (l.weightKg > existing.log.weightKg ||
            (l.weightKg === existing.log.weightKg && l.reps > existing.log.reps)))
      ) {
        bestByEx.set(l.exerciseId, { dateUtc: sess.dateUtc, log: l });
      }
    }
    const labels = new Map<string, string>();
    for (const [exId, { log }] of bestByEx.entries()) {
      const ex = appData.exercisesById.get(exId);
      const label =
        ex?.isBodyweight && log.weightKg === 0
          ? `zuletzt ${log.reps} Wdh.`
          : `zuletzt ${formatKgDe(log.weightKg)} kg × ${log.reps}`;
      labels.set(exId, label);
    }
    return labels;
  }, [appData.setLogs, appData.sessionsById, appData.exercisesById]);

  const recoveryOverview = useMemo(() => {
    if (!appData.settings) {
      return { recentHardExternalLoad: false };
    }
    return evaluateRecoveryStatus({
      sessions: appData.sessions,
      settings: appData.settings,
      exercisesById: appData.exercisesById,
    });
  }, [appData.sessions, appData.settings, appData.exercisesById]);

  const suggestDeloadFromTrend = useMemo(() => {
    for (const exId of historicalExerciseIds) {
      const trend = analyzeExerciseTrend(exId, appData.setLogs, appData.sessionsById);
      if (trend.suggestDeload) return true;
    }
    return false;
  }, [historicalExerciseIds, appData.setLogs, appData.sessionsById]);

  const buildExerciseDraft = useCallback(
    (
      planExercise: PlanDay['exercises'][number],
      exercise: Exercise,
      plannedExerciseId: string,
      isDeload: boolean,
      sessionId: string
    ): ActiveWorkoutExerciseDraft => {
      const lastLogs = getLatestSessionWorkLogsForExercise(
        exercise.id,
        appData.setLogs,
        appData.sessionsById,
        sessionId
      );

      const progression = buildExerciseProgression({
        exercise,
        planExercise,
        lastSessionWorkLogs: lastLogs,
        gymProfile: appData.activeGymProfile,
        isDeload,
      });

      const warmupDrafts: ActiveWorkoutSetDraft[] = planExercise.warmupSets.map(
        (wu, idx) => ({
          id: createId(),
          setIndex: idx + 1,
          setType: 'warmup',
          weightKg: formatNumberInput(wu.weightKg),
          reps: String(wu.reps),
          targetWeightKg: wu.weightKg,
          targetReps: wu.reps,
          targetRir: 4,
          previousLabel: 'Aufwärmen',
          completed: false,
        })
      );

      const workDrafts: ActiveWorkoutSetDraft[] = progression.sets.map((s) => ({
        id: createId(),
        setIndex: s.setIndex,
        setType: 'work',
        weightKg: formatNumberInput(s.weightKg),
        reps: String(s.reps),
        targetWeightKg: s.weightKg,
        targetReps: s.reps,
        targetRir: s.targetRir,
        previousLabel: s.previousLabel,
        reason: s.reason,
        completed: false,
      }));

      const restSec =
        planExercise.defaultRestSec ??
        exercise.defaultRestSec ??
        (exercise.isCompound
          ? appData.settings?.defaultCompoundRestSec ?? 150
          : appData.settings?.defaultIsolationRestSec ?? 75);

      return {
        planDayExerciseId: planExercise.id,
        plannedExerciseId,
        exerciseId: exercise.id,
        orderIndex: planExercise.orderIndex,
        targetSets: planExercise.targetSets,
        repMin: planExercise.repMin,
        repMax: planExercise.repMax,
        targetRir: isDeload ? planExercise.targetRir + 2 : planExercise.targetRir,
        progressionMode: planExercise.progressionMode,
        restSec,
        sets: [...warmupDrafts, ...workDrafts],
        progressionExplanation: progression.summaryExplanation,
        gripWarning:
          recoveryOverview.recentHardExternalLoad && exercise.gripDemand === 'high',
      };
    },
    [
      appData.setLogs,
      appData.sessionsById,
      appData.activeGymProfile,
      appData.settings,
      recoveryOverview.recentHardExternalLoad,
    ]
  );

  /**
   * Keeps the week strip truthful: a workout trained on another day than planned is moved
   * to that day for the current week (silently, no permanent plan change).
   */
  const placePlanDayOnDate = useCallback(
    async (planDayId: string, dateKey: string) => {
      const settings = appData.settings;
      if (!settings) return;
      const [y, m, d] = dateKey.split('-').map(Number);
      const date = new Date(y, m - 1, d, 12, 0, 0, 0);
      const weekStartKey = getWeekStartKey(new Date());
      if (getWeekStartKey(date) !== weekStartKey) return;
      const current = resolveEffectivePlanDayWeekdays(
        appData.activePlanDays,
        settings,
        weekStartKey
      ).get(planDayId);
      if (current === date.getDay()) return;
      const overrides = movePlanDayForWeek({
        planDayId,
        targetWeekday: date.getDay(),
        planDays: appData.activePlanDays,
        settings,
      });
      await db.settings.update('default', {
        weekScheduleOverrides: overrides,
        updatedAt: nowIso(),
      });
    },
    [appData.settings, appData.activePlanDays]
  );

  const handleStartWorkout = useCallback(
    async (planDay: PlanDay, isDeload: boolean, dateKey?: string) => {
      unlockAudio();
      const sessionId = createId();
      const startedAt = nowIso();
      const todayKey = toLocalDateKey(new Date());
      const targetDateKey = dateKey ?? todayKey;
      let sessionDateUtc: string | undefined;
      if (targetDateKey < todayKey) {
        const [y, m, d] = targetDateKey.split('-').map(Number);
        sessionDateUtc = new Date(y, m - 1, d, 18, 0, 0, 0).toISOString();
      }
      void placePlanDayOnDate(planDay.id, targetDateKey);
      const gymProfileId = appData.activeGymProfile?.id ?? 'gym-default';

      const exerciseDrafts: ActiveWorkoutExerciseDraft[] = [];
      for (const pe of [...planDay.exercises].sort((a, b) => a.orderIndex - b.orderIndex)) {
        const ex = appData.exercisesById.get(pe.exerciseId);
        if (!ex) continue;
        exerciseDrafts.push(
          buildExerciseDraft(pe, ex, pe.exerciseId, isDeload, sessionId)
        );
      }

      const newSession: WorkoutSession = {
        id: sessionId,
        dateUtc: sessionDateUtc ?? startedAt,
        type: 'gym',
        planDayId: planDay.id,
        planDayName: planDay.name,
        gymProfileId,
        isDeload,
        updatedAt: startedAt,
        isDeleted: false,
      };

      // Optimistic start (< 100ms)
      setSummary(null);
      setActiveWorkout({
        sessionId,
        planDayId: planDay.id,
        planDayName: planDay.name,
        gymProfileId,
        isDeload,
        startedAt,
        sessionDateUtc,
        exercises: exerciseDrafts,
      });

      void db.workoutSessions.put(newSession);
    },
    [appData.activeGymProfile, appData.exercisesById, buildExerciseDraft, placePlanDayOnDate]
  );

  const persistSetLog = useCallback(
    (
      sessionId: string,
      exDraft: ActiveWorkoutExerciseDraft,
      setDraft: ActiveWorkoutSetDraft
    ) => {
      const weightKg = parseDecimalInput(setDraft.weightKg);
      const reps = Math.max(0, parseInt(setDraft.reps, 10) || 0);
      const logId = setDraft.setLogId ?? createId();
      const log: SetLog = {
        id: logId,
        sessionId,
        exerciseId: exDraft.exerciseId,
        plannedExerciseId: exDraft.plannedExerciseId,
        setIndex: setDraft.setIndex,
        setType: setDraft.setType,
        weightKg,
        reps,
        rir: setDraft.rir,
        e1rmEst:
          setDraft.setType === 'work'
            ? calculateRirAdjustedE1rm(weightKg, reps, setDraft.rir)
            : 0,
        sessionNote: setDraft.sessionNote?.trim() || undefined,
        updatedAt: nowIso(),
        isDeleted: false,
      };
      void db.setLogs.put(log);
      return logId;
    },
    []
  );

  const handleUpdateSetField = useCallback(
    (
      planDayExerciseId: string,
      setId: string,
      field: 'weightKg' | 'reps' | 'rir' | 'sessionNote',
      value: string | number | undefined
    ) => {
      setActiveWorkout((prev) => {
        if (!prev) return prev;

        const nextExercises = prev.exercises.map((exDraft) => {
          if (exDraft.planDayExerciseId !== planDayExerciseId) return exDraft;

          const updatedSets = exDraft.sets.map((s) => {
            if (s.id !== setId) return s;
            return { ...s, [field]: value };
          });

          const targetSet = updatedSets.find((s) => s.id === setId);

          // If set was already completed, sync edit to IndexedDB immediately
          if (targetSet?.completed) {
            persistSetLog(prev.sessionId, exDraft, targetSet);
          }

          return {
            ...exDraft,
            sets: updatedSets,
          };
        });

        return { ...prev, exercises: nextExercises };
      });
    },
    [persistSetLog]
  );

  const handleToggleSetComplete = useCallback(
    (planDayExerciseId: string, setId: string) => {
      if (!activeWorkout) return;
      unlockAudio();

      const exDraft = activeWorkout.exercises.find(
        (e) => e.planDayExerciseId === planDayExerciseId
      );
      const setDraft = exDraft?.sets.find((s) => s.id === setId);
      if (!exDraft || !setDraft) return;

      const exMeta = appData.exercisesById.get(exDraft.exerciseId);
      const willComplete = !setDraft.completed;
      const logId = setDraft.setLogId ?? createId();

      if (willComplete) {
        if (appData.settings?.hapticsEnabled) vibrateSetConfirmed();

        // Start set-type-specific rest timer — unless this tap completes the whole workout
        const warmupRest = appData.settings?.defaultWarmupRestSec ?? 45;
        const restToStart = setDraft.setType === 'warmup' ? warmupRest : exDraft.restSec;
        const openWorkAfter = activeWorkout.exercises.some((ed) =>
          ed.sets.some((s) => s.setType === 'work' && !s.completed && s.id !== setId)
        );
        if (restToStart > 0 && openWorkAfter) {
          startTimer(restToStart, exMeta?.name);
        }
      }

      // Compute updated workout optimistically (< 100ms), never auto-mutating open set weights
      const nextExercises = activeWorkout.exercises.map((ed) => {
        if (ed.planDayExerciseId !== planDayExerciseId) return ed;
        const updatedSets = ed.sets.map((s) =>
          s.id === setId ? { ...s, completed: willComplete, setLogId: logId } : s
        );
        return { ...ed, sets: updatedSets };
      });

      setActiveWorkout({ ...activeWorkout, exercises: nextExercises });

      if (willComplete) {
        persistSetLog(activeWorkout.sessionId, exDraft, {
          ...setDraft,
          completed: true,
          setLogId: logId,
        });
      } else {
        void db.setLogs.update(logId, { isDeleted: true, updatedAt: nowIso() });
      }
    },
    [
      activeWorkout,
      appData.exercisesById,
      appData.settings,
      persistSetLog,
      startTimer,
    ]
  );

  const handleAddSet = useCallback(
    (planDayExerciseId: string, setType: 'work' | 'warmup') => {
      if (!activeWorkout) return;
      const nextExercises = activeWorkout.exercises.map((ed) => {
        if (ed.planDayExerciseId !== planDayExerciseId) return ed;
        const sameType = ed.sets.filter((s) => s.setType === setType);
        const last = sameType[sameType.length - 1];
        const newSet: ActiveWorkoutSetDraft = {
          id: createId(),
          setIndex: sameType.length + 1,
          setType,
          weightKg: last?.weightKg ?? '0',
          reps: last?.reps ?? String(ed.repMin),
          targetWeightKg: last?.targetWeightKg ?? 0,
          targetReps: last?.targetReps ?? ed.repMin,
          targetRir: setType === 'warmup' ? 4 : ed.targetRir,
          previousLabel: setType === 'warmup' ? 'Aufwärmen' : 'Zusatzsatz',
          completed: false,
          isExtra: true,
        };
        const warmups = ed.sets.filter((s) => s.setType === 'warmup');
        const works = ed.sets.filter((s) => s.setType === 'work');
        return {
          ...ed,
          sets:
            setType === 'warmup'
              ? [...warmups, newSet, ...works]
              : [...warmups, ...works, newSet],
        };
      });

      setActiveWorkout({ ...activeWorkout, exercises: nextExercises });
    },
    [activeWorkout]
  );

  const handleRemoveSet = useCallback(
    (planDayExerciseId: string, setId: string) => {
      if (!activeWorkout) return;
      const prevSnapshot = activeWorkout;
      const targetEx = activeWorkout.exercises.find(
        (ed) => ed.planDayExerciseId === planDayExerciseId
      );
      const targetSet = targetEx?.sets.find((s) => s.id === setId);
      const persistedLogId = targetSet?.completed ? targetSet.setLogId : undefined;

      const nextExercises = activeWorkout.exercises.map((ed) =>
        ed.planDayExerciseId === planDayExerciseId
          ? { ...ed, sets: removeSetFromDraft(ed.sets, setId) }
          : ed
      );
      setActiveWorkout({ ...activeWorkout, exercises: nextExercises });

      if (persistedLogId) {
        void db.setLogs.update(persistedLogId, {
          isDeleted: true,
          updatedAt: nowIso(),
        });
      }

      showUndo('Satz gelöscht', () => {
        setActiveWorkout(prevSnapshot);
        if (persistedLogId) {
          void db.setLogs.update(persistedLogId, {
            isDeleted: false,
            updatedAt: nowIso(),
          });
        }
      });
    },
    [activeWorkout, showUndo]
  );

  const handleToggleSetType = useCallback(
    (planDayExerciseId: string, setId: string) => {
      setActiveWorkout((prev) => {
        if (!prev) return prev;
        const nextExercises = prev.exercises.map((ed) => {
          if (ed.planDayExerciseId !== planDayExerciseId) return ed;
          const updatedSets = toggleSetTypeInDraft(ed.sets, setId, ed.targetRir);
          const updatedTarget = updatedSets.find((s) => s.id === setId);
          if (updatedTarget?.completed) {
            persistSetLog(prev.sessionId, ed, updatedTarget);
          }
          return { ...ed, sets: updatedSets };
        });
        return { ...prev, exercises: nextExercises };
      });
    },
    [persistSetLog]
  );

  const handleAddAdHocExercise = useCallback(
    (exercise: Exercise) => {
      if (!activeWorkout) return;
      const adHocPlanExercise: PlanDay['exercises'][number] = {
        id: `adhoc-${createId()}`,
        exerciseId: exercise.id,
        warmupSets: [],
        targetSets: 3,
        repMin: exercise.isCompound ? 8 : 10,
        repMax: exercise.isCompound ? 12 : 15,
        targetRir: exercise.isCompound ? 2 : 1,
        progressionMode: exercise.isCompound ? 'dynamic_dp' : 'standard_dp',
        orderIndex: activeWorkout.exercises.length,
        defaultRestSec: exercise.defaultRestSec,
        initialWeightKg: exercise.isBodyweight
          ? 0
          : exercise.weightStepsKg?.[0] ?? 20,
      };
      const draft: ActiveWorkoutExerciseDraft = {
        ...buildExerciseDraft(
          adHocPlanExercise,
          exercise,
          exercise.id,
          activeWorkout.isDeload,
          activeWorkout.sessionId
        ),
        isAdHoc: true,
      };
      setActiveWorkout({
        ...activeWorkout,
        exercises: [...activeWorkout.exercises, draft],
      });
    },
    [activeWorkout, buildExerciseDraft]
  );

  const handleRemoveWorkoutExercise = useCallback(
    (planDayExerciseId: string) => {
      if (!activeWorkout) return;
      const prevSnapshot = activeWorkout;
      const target = activeWorkout.exercises.find(
        (e) => e.planDayExerciseId === planDayExerciseId
      );
      if (!target) return;
      const exName = appData.exercisesById.get(target.exerciseId)?.name ?? 'Übung';
      const remaining = activeWorkout.exercises
        .filter((e) => e.planDayExerciseId !== planDayExerciseId)
        .map((e, idx) => ({ ...e, orderIndex: idx }));
      setActiveWorkout({ ...activeWorkout, exercises: remaining });
      showUndo(`${exName} entfernt`, () => setActiveWorkout(prevSnapshot));
    },
    [activeWorkout, appData.exercisesById, showUndo]
  );

  const handleSwapExercise = useCallback(
    (planDayExerciseId: string, replacementExerciseId: string) => {
      if (!activeWorkout) return;
      const replacementEx = appData.exercisesById.get(replacementExerciseId);
      const currentDraft = activeWorkout.exercises.find(
        (e) => e.planDayExerciseId === planDayExerciseId
      );
      if (!replacementEx || !currentDraft) return;

      const fakePlanEx = {
        id: currentDraft.planDayExerciseId,
        exerciseId: replacementEx.id,
        warmupSets: currentDraft.sets
          .filter((s) => s.setType === 'warmup')
          .map((s) => ({
            weightKg: parseDecimalInput(s.weightKg),
            reps: parseInt(s.reps, 10) || 6,
          })),
        targetSets: currentDraft.sets.filter((s) => s.setType === 'work').length || 3,
        repMin: currentDraft.repMin,
        repMax: currentDraft.repMax,
        targetRir: activeWorkout.isDeload
          ? Math.max(0, currentDraft.targetRir - 2)
          : currentDraft.targetRir,
        progressionMode: currentDraft.progressionMode,
        orderIndex: currentDraft.orderIndex,
        defaultRestSec: replacementEx.defaultRestSec,
        initialWeightKg: replacementEx.isBodyweight
          ? 0
          : replacementEx.weightStepsKg?.[0] ?? 20,
      };

      const swappedDraft = buildExerciseDraft(
        fakePlanEx,
        replacementEx,
        currentDraft.plannedExerciseId, // keeps plannedExerciseId cleanly separated!
        activeWorkout.isDeload,
        activeWorkout.sessionId
      );

      setActiveWorkout({
        ...activeWorkout,
        exercises: activeWorkout.exercises.map((ed) =>
          ed.planDayExerciseId === planDayExerciseId ? swappedDraft : ed
        ),
      });
    },
    [activeWorkout, appData.exercisesById, buildExerciseDraft]
  );

  const handlePullForward = useCallback(
    (targetPlanDayExerciseId: string, beforePlanDayExerciseId: string) => {
      if (!activeWorkout) return;
      const list = [...activeWorkout.exercises];
      const targetIdx = list.findIndex(
        (e) => e.planDayExerciseId === targetPlanDayExerciseId
      );
      const beforeIdx = list.findIndex(
        (e) => e.planDayExerciseId === beforePlanDayExerciseId
      );
      if (targetIdx === -1 || beforeIdx === -1 || targetIdx <= beforeIdx) return;

      const [moved] = list.splice(targetIdx, 1);
      list.splice(beforeIdx, 0, moved);
      const reordered = list.map((e, i) => ({ ...e, orderIndex: i }));

      setActiveWorkout({ ...activeWorkout, exercises: reordered });
    },
    [activeWorkout]
  );

  const handleSavePinnedNote = useCallback((exerciseId: string, note: string) => {
    void db.exercises.update(exerciseId, {
      pinnedNote: note || undefined,
      updatedAt: nowIso(),
    });
  }, []);

  const handleFinishWorkout = useCallback(async () => {
    if (!activeWorkout) return;
    const finishedAtIso = nowIso();
    const durationMs = Math.max(
      60000,
      new Date(finishedAtIso).getTime() - new Date(activeWorkout.startedAt).getTime()
    );
    // Backfilled sessions are completed on their own day (date-exact week strip & stats)
    const sessionDateUtc = activeWorkout.sessionDateUtc ?? activeWorkout.startedAt;
    const completedAt = activeWorkout.sessionDateUtc
      ? new Date(new Date(sessionDateUtc).getTime() + durationMs).toISOString()
      : finishedAtIso;
    skipTimer();

    const completedLogs: SetLog[] = [];
    for (const exDraft of activeWorkout.exercises) {
      for (const s of exDraft.sets) {
        if (!s.completed) continue;
        const weightKg = parseDecimalInput(s.weightKg);
        const reps = Math.max(0, parseInt(s.reps, 10) || 0);
        const id = s.setLogId ?? createId();
        completedLogs.push({
          id,
          sessionId: activeWorkout.sessionId,
          exerciseId: exDraft.exerciseId,
          plannedExerciseId: exDraft.plannedExerciseId,
          setIndex: s.setIndex,
          setType: s.setType,
          weightKg,
          reps,
          rir: s.rir,
          e1rmEst:
            s.setType === 'work'
              ? calculateRirAdjustedE1rm(weightKg, reps, s.rir)
              : 0,
          sessionNote: s.sessionNote?.trim() || undefined,
          updatedAt: completedAt,
          isDeleted: false,
        });
      }
    }

    const finishedSession: WorkoutSession = {
      id: activeWorkout.sessionId,
      dateUtc: sessionDateUtc,
      type: 'gym',
      planDayId: activeWorkout.planDayId,
      planDayName: activeWorkout.planDayName,
      gymProfileId: activeWorkout.gymProfileId,
      isDeload: activeWorkout.isDeload,
      completedAt,
      updatedAt: completedAt,
      isDeleted: false,
    };

    await db.transaction('rw', [db.workoutSessions, db.setLogs], async () => {
      await db.workoutSessions.put(finishedSession);
      if (completedLogs.length > 0) {
        await db.setLogs.bulkPut(completedLogs);
      }
    });

    const allSessionsWithCurrent = [
      finishedSession,
      ...appData.sessions.filter((s) => s.id !== finishedSession.id),
    ];
    const allLogsWithCurrent = [
      ...appData.setLogs.filter((l) => l.sessionId !== finishedSession.id),
      ...completedLogs,
    ];
    const sessionsByIdWithCurrent = new Map(
      allSessionsWithCurrent.map((s) => [s.id, s])
    );

    const weeklyVol = computeTrailing7DayVolume(
      allSessionsWithCurrent,
      allLogsWithCurrent,
      appData.exercisesById
    );

    let highlights = generateSilverLinings({
      session: finishedSession,
      sessionLogs: completedLogs,
      historicalLogs: appData.setLogs,
      exercisesById: appData.exercisesById,
      weeklyMuscleVolumes: weeklyVol,
    });

    // Coming back after a break is the hardest step → acknowledge it first (Milkman et al. 2021)
    const gapBefore = daysSinceLastGym(
      appData.sessions.filter((s) => s.id !== finishedSession.id),
      new Date(sessionDateUtc)
    );
    const isReEntry = gapBefore !== undefined && gapBefore >= RE_ENTRY_GAP_DAYS;
    if (isReEntry && workSetsCountFor(completedLogs) > 0) {
      highlights = [
        {
          headline: 'Zurück im Training',
          detail: `Erste Einheit nach ${formatGapDe(gapBefore)}.`,
        },
        ...highlights.filter((h) => h.headline !== 'Entlastung abgeschlossen'),
      ].slice(0, 3);
    }

    // "Nächstes Mal": the next plan day and one concrete increase for this plan day
    const week = appData.settings
      ? buildWeekSchedule({
          planDays: appData.activePlanDays,
          sessions: allSessionsWithCurrent,
          settings: appData.settings,
        })
      : undefined;
    const nextPlanDay = week?.nextRecommendedPlanDay;
    const finishedPlanDay = appData.planDays.find((d) => d.id === activeWorkout.planDayId);
    const increase =
      finishedPlanDay && !activeWorkout.isDeload
        ? findPlannedIncrease({
            planDay: finishedPlanDay,
            exercisesById: appData.exercisesById,
            sessions: allSessionsWithCurrent,
            setLogs: allLogsWithCurrent,
            gymProfile: appData.activeGymProfile,
          })
        : null;

    const swapSuggestions = detectRepeatedSwaps({
      currentSessionLogs: completedLogs,
      allSetLogs: allLogsWithCurrent,
      sessionsById: sessionsByIdWithCurrent,
    });

    const workSetsCount = completedLogs.filter((l) => l.setType === 'work').length;
    const distinctExercises = new Set(
      completedLogs.filter((l) => l.setType === 'work').map((l) => l.exerciseId)
    ).size;
    const durationMinutes = Math.max(1, Math.round(durationMs / 60000));

    setActiveWorkout(null);
    setSummary({
      sessionId: finishedSession.id,
      planDayId: activeWorkout.planDayId,
      planDayName: activeWorkout.planDayName,
      isDeload: activeWorkout.isDeload,
      completedWorkSets: workSetsCount,
      exercisesCount: distinctExercises,
      durationMinutes,
      highlights,
      permanentSwapSuggestions: swapSuggestions,
      nextUp: nextPlanDay
        ? {
            planDayName: nextPlanDay.name,
            weekday: week?.effectiveWeekdayByPlanDayId.get(nextPlanDay.id),
          }
        : undefined,
      nextIncrease:
        increase && finishedPlanDay
          ? { planDayName: finishedPlanDay.name, ...increase }
          : undefined,
    });
  }, [
    activeWorkout,
    appData.sessions,
    appData.setLogs,
    appData.exercisesById,
    appData.activePlanDays,
    appData.planDays,
    appData.settings,
    appData.activeGymProfile,
    skipTimer,
  ]);

  const handleDiscardWorkout = useCallback(async () => {
    if (!activeWorkout) return;
    const prevSnapshot = activeWorkout;
    const sessionId = activeWorkout.sessionId;
    skipTimer();
    setActiveWorkout(null);
    const ts = nowIso();
    const logs = await db.setLogs.where('sessionId').equals(sessionId).toArray();
    const activeLogIds = logs.filter((l) => !l.isDeleted).map((l) => l.id);

    await db.transaction('rw', [db.workoutSessions, db.setLogs], async () => {
      await db.workoutSessions.update(sessionId, { isDeleted: true, updatedAt: ts });
      for (const id of activeLogIds) {
        await db.setLogs.update(id, { isDeleted: true, updatedAt: ts });
      }
    });

    showUndo('Training verworfen', () => {
      const restoreTs = nowIso();
      setActiveWorkout(prevSnapshot);
      void db.transaction('rw', [db.workoutSessions, db.setLogs], async () => {
        await db.workoutSessions.update(sessionId, {
          isDeleted: false,
          updatedAt: restoreTs,
        });
        for (const id of activeLogIds) {
          await db.setLogs.update(id, { isDeleted: false, updatedAt: restoreTs });
        }
      });
    });
  }, [activeWorkout, skipTimer, showUndo]);

  const handleToggleExternalLoadToday = useCallback(
    async (intensity: 'light_tech' | 'hard_sparring') => {
      const todayKey = toLocalDateKey(new Date());
      const existingToday = appData.sessions.find(
        (s) =>
          !s.isDeleted &&
          s.type === 'external_load' &&
          toLocalDateKey(new Date(s.dateUtc)) === todayKey
      );
      const ts = nowIso();

      if (existingToday) {
        if (existingToday.externalIntensity === intensity) {
          await db.workoutSessions.update(existingToday.id, {
            isDeleted: true,
            updatedAt: ts,
          });
        } else {
          await db.workoutSessions.update(existingToday.id, {
            externalIntensity: intensity,
            updatedAt: ts,
          });
        }
        return;
      }

      await db.workoutSessions.put({
        id: createId(),
        dateUtc: ts,
        type: 'external_load',
        externalIntensity: intensity,
        isDeload: false,
        completedAt: ts,
        updatedAt: ts,
        isDeleted: false,
      });
    },
    [appData.sessions]
  );

  const handleSetExternalOverrideForDate = useCallback(
    async (dateKey: string, intensity: ExternalIntensity | null) => {
      const existing = appData.sessions.find(
        (s) =>
          !s.isDeleted &&
          s.type === 'external_load' &&
          toLocalDateKey(new Date(s.dateUtc)) === dateKey
      );
      const ts = nowIso();

      if (intensity === null) {
        if (existing) {
          await db.workoutSessions.update(existing.id, {
            isDeleted: true,
            updatedAt: ts,
          });
        }
        return;
      }

      if (existing) {
        await db.workoutSessions.update(existing.id, {
          externalIntensity: intensity,
          updatedAt: ts,
        });
        return;
      }

      const [y, m, d] = dateKey.split('-').map(Number);
      const localNoon = new Date(y, (m || 1) - 1, d || 1, 18, 0, 0, 0);
      const dateIso =
        dateKey === toLocalDateKey(new Date()) ? ts : localNoon.toISOString();

      await db.workoutSessions.put({
        id: createId(),
        dateUtc: dateIso,
        type: 'external_load',
        externalIntensity: intensity,
        isDeload: false,
        completedAt: dateIso,
        updatedAt: ts,
        isDeleted: false,
      });
    },
    [appData.sessions]
  );

  const handleAcceptPermanentSwap = useCallback(
    async (plannedExerciseId: string, replacementExerciseId: string) => {
      if (!summary) return;
      const day = await db.planDays.get(summary.planDayId);
      if (day) {
        const updated = day.exercises.map((pe) =>
          pe.exerciseId === plannedExerciseId
            ? { ...pe, exerciseId: replacementExerciseId }
            : pe
        );
        await db.planDays.update(day.id, { exercises: updated, updatedAt: nowIso() });
      }
      setSummary((prev) =>
        prev
          ? {
              ...prev,
              permanentSwapSuggestions: prev.permanentSwapSuggestions.filter(
                (s) => s.plannedExerciseId !== plannedExerciseId
              ),
            }
          : null
      );
    },
    [summary]
  );

  const handleSelectGymProfile = useCallback(async (gymProfileId: string) => {
    await db.settings.update('default', {
      activeGymProfileId: gymProfileId,
      updatedAt: nowIso(),
    });
  }, []);

  const handleSelectPlan = useCallback(async (planId: string) => {
    const ts = nowIso();
    await db.transaction('rw', [db.plans, db.settings], async () => {
      const all = await db.plans.toArray();
      for (const p of all) {
        await db.plans.update(p.id, { isActive: p.id === planId, updatedAt: ts });
      }
      await db.settings.update('default', { activePlanId: planId, updatedAt: ts });
    });
  }, []);

  const handleToggleWakeLockSetting = useCallback(async () => {
    if (!appData.settings) return;
    await db.settings.update('default', {
      wakeLockEnabled: !appData.settings.wakeLockEnabled,
      updatedAt: nowIso(),
    });
  }, [appData.settings]);

  const handleMovePlanDayForWeek = useCallback(
    async (planDayId: string, targetWeekday: number) => {
      if (!appData.settings) return;
      const previousOverrides = appData.settings.weekScheduleOverrides;
      const movedDay = appData.activePlanDays.find((d) => d.id === planDayId);
      const overrides = movePlanDayForWeek({
        planDayId,
        targetWeekday,
        planDays: appData.activePlanDays,
        settings: appData.settings,
      });
      await db.settings.update('default', {
        weekScheduleOverrides: overrides,
        updatedAt: nowIso(),
      });
      if (movedDay) {
        const wdLabel = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][targetWeekday] ?? '';
        const weekStartKey = getWeekStartKey(new Date());
        const before = resolveEffectivePlanDayWeekdays(
          appData.activePlanDays,
          appData.settings,
          weekStartKey
        );
        const occupant = appData.activePlanDays.find(
          (d) => d.id !== planDayId && before.get(d.id) === targetWeekday
        );
        const message =
          occupant && before.get(planDayId) !== undefined
            ? `${derivePlanDayShortLabel(movedDay)} und ${derivePlanDayShortLabel(occupant)} getauscht`
            : `${movedDay.name} auf ${wdLabel} verschoben`;
        showUndo(message, () => {
          void db.settings.update('default', {
            weekScheduleOverrides: previousOverrides,
            updatedAt: nowIso(),
          });
        });
      }
    },
    [appData.settings, appData.activePlanDays, showUndo]
  );

  if (!seeded || !appData.isReady || !appData.settings) {
    return (
      <div className="min-h-dvh bg-[#0D0D0F] text-[#A1A1AA] flex items-center justify-center text-[15px]">
        Lade {APP_CONFIG.name}…
      </div>
    );
  }

  return (
    <Layout
      activeTab={activeTab}
      onSelectTab={(tab) => {
        setSettingsOpen(false);
        setActiveTab(tab);
      }}
      hideBottomNav={Boolean(activeWorkout || summary || settingsOpen)}
      ambientPulse={timer.justFinished}
    >
      {activeWorkout ? (
        <ActiveWorkoutView
          workout={activeWorkout}
          exercises={appData.exercises}
          exercisesById={appData.exercisesById}
          gymProfile={appData.activeGymProfile}
          historicalExerciseIds={historicalExerciseIds}
          lastPerformanceByExerciseId={lastPerformanceByExerciseId}
          preferLowGrip={recoveryOverview.recentHardExternalLoad}
          wakeLockEnabled={appData.settings.wakeLockEnabled}
          timer={timer}
          onStartTimer={startTimer}
          onAdjustTimer={adjustTimer}
          onSkipTimer={skipTimer}
          onToggleWakeLock={handleToggleWakeLockSetting}
          onUpdateSetField={handleUpdateSetField}
          onToggleSetComplete={handleToggleSetComplete}
          onAddSet={handleAddSet}
          onRemoveSet={handleRemoveSet}
          onToggleSetType={handleToggleSetType}
          onAddAdHocExercise={handleAddAdHocExercise}
          onRemoveWorkoutExercise={handleRemoveWorkoutExercise}
          onSwapExercise={handleSwapExercise}
          onPullForward={handlePullForward}
          onSavePinnedNote={handleSavePinnedNote}
          onFinishWorkout={handleFinishWorkout}
          onDiscardWorkout={handleDiscardWorkout}
        />
      ) : summary ? (
        <WorkoutSummaryView
          planDayName={summary.planDayName}
          isDeload={summary.isDeload}
          completedWorkSets={summary.completedWorkSets}
          exercisesCount={summary.exercisesCount}
          durationMinutes={summary.durationMinutes}
          highlights={summary.highlights}
          nextUp={summary.nextUp}
          nextIncrease={summary.nextIncrease}
          permanentSwapSuggestions={summary.permanentSwapSuggestions}
          exercisesById={appData.exercisesById}
          onAcceptPermanentSwap={handleAcceptPermanentSwap}
          onDismissPermanentSwap={(plannedId) =>
            setSummary((prev) =>
              prev
                ? {
                    ...prev,
                    permanentSwapSuggestions: prev.permanentSwapSuggestions.filter(
                      (s) => s.plannedExerciseId !== plannedId
                    ),
                  }
                : null
            )
          }
          onDone={() => {
            setSummary(null);
            setActiveTab('today');
          }}
        />
      ) : settingsOpen ? (
        <SettingsView
          settings={appData.settings}
          exercises={appData.exercises}
          onBack={() => setSettingsOpen(false)}
          onShowUndo={showUndo}
        />
      ) : activeTab === 'today' ? (
        <TodayView
          settings={appData.settings}
          activePlan={appData.activePlan}
          planDays={appData.activePlanDays}
          activeGymProfile={appData.activeGymProfile}
          gymProfiles={appData.gymProfiles}
          exercisesById={appData.exercisesById}
          sessions={appData.sessions}
          setLogs={appData.setLogs}
          suggestDeloadFromTrend={suggestDeloadFromTrend}
          onStartWorkout={handleStartWorkout}
          onToggleExternalLoadToday={handleToggleExternalLoadToday}
          onSetExternalOverrideForDate={handleSetExternalOverrideForDate}
          onMovePlanDayForWeek={handleMovePlanDayForWeek}
          onSelectGymProfile={handleSelectGymProfile}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      ) : activeTab === 'plans' ? (
        <PlansView
          plans={appData.plans}
          activePlan={appData.activePlan}
          planDays={appData.activePlanDays}
          allPlanDays={appData.planDays}
          exercises={appData.exercises}
          exercisesById={appData.exercisesById}
          gymProfiles={appData.gymProfiles}
          activeGymProfile={appData.activeGymProfile}
          settings={appData.settings}
          onSelectPlan={handleSelectPlan}
          onSelectGymProfile={handleSelectGymProfile}
          onOpenSettings={() => setSettingsOpen(true)}
          onShowUndo={showUndo}
        />
      ) : (
        <ProgressView
          exercises={appData.exercises}
          exercisesById={appData.exercisesById}
          sessions={appData.sessions}
          sessionsById={appData.sessionsById}
          setLogs={appData.setLogs}
          settings={appData.settings}
          onOpenSettings={() => setSettingsOpen(true)}
          onShowUndo={showUndo}
        />
      )}

      <UndoBanner action={undoAction} aboveTimer={Boolean(activeWorkout)} />
    </Layout>
  );
}
