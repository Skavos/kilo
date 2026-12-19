import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { InfoPopover } from './components/InfoPopover';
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
} from './engine/progression';
import { evaluateRecoveryStatus } from './engine/recovery';
import { detectRepeatedSwaps, type PermanentSwapSuggestion } from './engine/swap';
import { computeTrailing7DayVolume } from './engine/volume';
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

function formatNumberInput(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return String(Math.round(value * 100) / 100);
}

function parseDecimalInput(raw: string): number {
  const num = parseFloat(raw.replace(',', '.'));
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function App() {
  const [seeded, setSeeded] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [activeWorkout, setActiveWorkout] = useState<ActiveWorkoutState | null>(() => {
    try {
      const saved = localStorage.getItem(ACTIVE_WORKOUT_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as ActiveWorkoutState) : null;
    } catch {
      return null;
    }
  });
  const [summary, setSummary] = useState<SummaryPayload | null>(null);
  const [infoModal, setInfoModal] = useState<{ title: string; body: string } | null>(null);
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
          previousLabel: 'Warm-up',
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

  const handleStartWorkout = useCallback(
    async (planDay: PlanDay, isDeload: boolean) => {
      unlockAudio();
      const sessionId = createId();
      const startedAt = nowIso();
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
        dateUtc: startedAt,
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
        exercises: exerciseDrafts,
      });

      void db.workoutSessions.put(newSession);
    },
    [appData.activeGymProfile, appData.exercisesById, buildExerciseDraft]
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

        // Start set-type-specific rest timer
        const warmupRest = appData.settings?.defaultWarmupRestSec ?? 45;
        const restToStart = setDraft.setType === 'warmup' ? warmupRest : exDraft.restSec;
        if (restToStart > 0) {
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
          previousLabel: setType === 'warmup' ? 'Warm-up' : 'Zusatzsatz',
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
      const nextExercises = activeWorkout.exercises.map((ed) => {
        if (ed.planDayExerciseId !== planDayExerciseId) return ed;
        const remaining = ed.sets.filter((s) => s.id !== setId);
        let wIdx = 0;
        let sIdx = 0;
        const reindexed = remaining.map((s) => ({
          ...s,
          setIndex: s.setType === 'warmup' ? ++wIdx : ++sIdx,
        }));
        return { ...ed, sets: reindexed };
      });
      setActiveWorkout({ ...activeWorkout, exercises: nextExercises });
      showUndo('Satz gelöscht', () => setActiveWorkout(prevSnapshot));
    },
    [activeWorkout, showUndo]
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
    const completedAt = nowIso();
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
      dateUtc: activeWorkout.startedAt,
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

    const highlights = generateSilverLinings({
      session: finishedSession,
      sessionLogs: completedLogs,
      historicalLogs: appData.setLogs,
      exercisesById: appData.exercisesById,
      weeklyMuscleVolumes: weeklyVol,
    });

    const swapSuggestions = detectRepeatedSwaps({
      currentSessionLogs: completedLogs,
      allSetLogs: allLogsWithCurrent,
      sessionsById: sessionsByIdWithCurrent,
    });

    const workSetsCount = completedLogs.filter((l) => l.setType === 'work').length;
    const distinctExercises = new Set(
      completedLogs.filter((l) => l.setType === 'work').map((l) => l.exerciseId)
    ).size;
    const durationMinutes = Math.max(
      1,
      Math.round(
        (new Date(completedAt).getTime() -
          new Date(activeWorkout.startedAt).getTime()) /
          60000
      )
    );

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
    });
  }, [activeWorkout, appData.sessions, appData.setLogs, appData.exercisesById, skipTimer]);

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

    showUndo('Workout verworfen', () => {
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
    async (intensity: ExternalIntensity) => {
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
          // Toggle OFF
          await db.workoutSessions.update(existingToday.id, {
            isDeleted: true,
            updatedAt: ts,
          });
        } else {
          // Switch intensity on the single entry for today
          await db.workoutSessions.update(existingToday.id, {
            externalIntensity: intensity,
            updatedAt: ts,
          });
        }
        return;
      }

      // Create exactly one entry for today (no Undo toast needed since 1-tap toggleable)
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

  if (!seeded || !appData.isReady || !appData.settings) {
    return (
      <div className="min-h-dvh bg-[#111113] text-[#A1A1AA] flex items-center justify-center text-sm">
        Lade {APP_CONFIG.name}…
      </div>
    );
  }

  return (
    <Layout
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      hideBottomNav={Boolean(activeWorkout || summary)}
      ambientPulse={timer.justFinished}
    >
      {activeWorkout ? (
        <ActiveWorkoutView
          workout={activeWorkout}
          exercises={appData.exercises}
          exercisesById={appData.exercisesById}
          gymProfile={appData.activeGymProfile}
          historicalExerciseIds={historicalExerciseIds}
          preferLowGrip={recoveryOverview.recentHardExternalLoad}
          wakeLockEnabled={appData.settings.wakeLockEnabled}
          timer={timer}
          defaultRestSec={appData.settings.defaultCompoundRestSec}
          onStartTimer={startTimer}
          onAdjustTimer={adjustTimer}
          onSkipTimer={skipTimer}
          onToggleWakeLock={handleToggleWakeLockSetting}
          onUpdateSetField={handleUpdateSetField}
          onToggleSetComplete={handleToggleSetComplete}
          onAddSet={handleAddSet}
          onRemoveSet={handleRemoveSet}
          onAddAdHocExercise={handleAddAdHocExercise}
          onRemoveWorkoutExercise={handleRemoveWorkoutExercise}
          onSwapExercise={handleSwapExercise}
          onPullForward={handlePullForward}
          onSavePinnedNote={handleSavePinnedNote}
          onFinishWorkout={handleFinishWorkout}
          onDiscardWorkout={handleDiscardWorkout}
          onShowInfo={(title, body) => setInfoModal({ title, body })}
        />
      ) : summary ? (
        <WorkoutSummaryView
          planDayName={summary.planDayName}
          isDeload={summary.isDeload}
          completedWorkSets={summary.completedWorkSets}
          exercisesCount={summary.exercisesCount}
          durationMinutes={summary.durationMinutes}
          highlights={summary.highlights}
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
      ) : activeTab === 'today' ? (
        <TodayView
          settings={appData.settings}
          activePlan={appData.activePlan}
          planDays={appData.activePlanDays}
          activeGymProfile={appData.activeGymProfile}
          gymProfiles={appData.gymProfiles}
          exercisesById={appData.exercisesById}
          sessions={appData.sessions}
          suggestDeloadFromTrend={suggestDeloadFromTrend}
          onStartWorkout={handleStartWorkout}
          onToggleExternalLoadToday={handleToggleExternalLoadToday}
          onSelectGymProfile={handleSelectGymProfile}
          onShowInfo={(title, body) => setInfoModal({ title, body })}
        />
      ) : activeTab === 'plans' ? (
        <PlansView
          plans={appData.plans}
          activePlan={appData.activePlan}
          planDays={appData.activePlanDays}
          exercises={appData.exercises}
          exercisesById={appData.exercisesById}
          gymProfiles={appData.gymProfiles}
          activeGymProfile={appData.activeGymProfile}
          settings={appData.settings}
          onSelectPlan={handleSelectPlan}
          onSelectGymProfile={handleSelectGymProfile}
          onShowInfo={(title, body) => setInfoModal({ title, body })}
          onShowUndo={showUndo}
        />
      ) : activeTab === 'progress' ? (
        <ProgressView
          exercises={appData.exercises}
          exercisesById={appData.exercisesById}
          sessions={appData.sessions}
          sessionsById={appData.sessionsById}
          setLogs={appData.setLogs}
          settings={appData.settings}
          onShowInfo={(title, body) => setInfoModal({ title, body })}
          onShowUndo={showUndo}
        />
      ) : (
        <SettingsView
          settings={appData.settings}
          exercises={appData.exercises}
          onShowUndo={showUndo}
        />
      )}

      <UndoBanner action={undoAction} aboveTimer={Boolean(activeWorkout)} />

      {infoModal && (
        <InfoPopover
          title={infoModal.title}
          body={infoModal.body}
          onClose={() => setInfoModal(null)}
        />
      )}
    </Layout>
  );
}
