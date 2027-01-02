import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { saveDeviceNote, saveDeviceOverride } from './components/DeviceSheet';
import { createGym } from './components/NewGymSheet';
import { Layout, type NavTab } from './components/Layout';
import { UNDO_MS, UndoBanner, type UndoAction } from './components/UndoBanner';
import { APP_CONFIG } from './config/appConfig';
import { createId, db, nowIso } from './db/database';
import { seedDatabaseIfEmpty } from './db/seed';
import {
  findWeakerExercises,
  generateSilverLinings,
  isHarderSet,
  type SilverLiningHighlight,
} from './engine/plateau';
import {
  FIRST_GYM_ID,
  dependsOnGym,
  isSameGym,
  latestReferenceLogs,
  wasLifted,
} from './engine/lastSession';
import {
  isAssisted,
  sharedWeight,
} from './engine/progression';
import type { DeloadWeek } from './engine/deload';
import type { ShortDay } from './engine/dayLength';
import { undoCarryOver, type CarryOver } from './engine/carryOver';
import { dateFromKey, formatDayLabelDe, toLocalDateKey } from './engine/externalLoad';
import { DraftKeeper, type SavedWorkout } from './db/activeWorkoutRepo';
import { setExternalForDate } from './db/externalLoadRepo';
import { WriteQueue } from './db/writeQueue';
import { plannedSets } from './engine/nextSets';
import { evaluateRecoveryStatus } from './engine/recovery';
import { weightToBeat } from './engine/records';
import { newPlanExercise, planAdditions, withAddition, withoutAddition, type PlanAddition } from './engine/planEdit';
import { doneSetText } from './engine/setText';
import { oneMoreWarmup, startWeightKg, warmupsAfterSwap, warmupsForToday, warmupCount, warmupsOf, type PlannedWarmups } from './engine/startWeight';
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
  movePlanDayForWeek,
  computeCompletedDayStats,
  type CompletedDayExerciseRow,
} from './engine/weekSchedule';
import {
  asShown,
  changeSet,
  enteredValues,
  formatNumberInput,
  looksLikeTypo,
  type EntryField,
  type SetChange,
} from './engine/entry';
import {
  refreshOpenSets,
  reindexSets,
  restoreOpenSets,
  removeSetFromDraft,
  reorderExercises,
  restoreExerciseInDraft,
  restoreSetInDraft,
  splitForSwap,
  toSetLog,
  undoSwapInDraft,
  currentExercise,
  isOpenSet,
  workoutEnd,
} from './engine/workoutDraft';
import { PlansView } from './features/plans/PlansView';
import { ProgressView } from './features/progress/ProgressView';
import { SettingsView } from './features/settings/SettingsView';
import { StartView } from './features/start/StartView';
import { TodayView } from './features/today/TodayView';
import { ActiveWorkoutView } from './features/workout/ActiveWorkoutView';
import { WorkoutSummaryView } from './features/workout/WorkoutSummaryView';
import { setValue } from './features/workout/labels';
import { useBack } from './hooks/useBack';
import { useClock } from './hooks/useClock';
import { useAppData } from './hooks/useAppData';
import { useRestTimer } from './hooks/useRestTimer';
import { setBusy } from './services/appUpdate';
import { unlockAudio } from './services/audio';
import { vibrateSetConfirmed } from './services/haptics';
import { disableWorkoutWakeLock, enableWorkoutWakeLock } from './services/wakeLock';
import type {
  ActiveWorkoutExerciseDraft,
  ActiveWorkoutSetDraft,
  ActiveWorkoutState,
  WorkoutPlace,
  Exercise,
  ExternalIntensity,
  GymExerciseOverride,
  GymProfile,
  PlanDay,
  PlanDayExercise,
  SetLog,
  WorkoutSession,
} from './types/domain';


interface SummaryPayload {
  sessionId: string;
  planDayId: string;
  planDayName: string;
  isDeload: boolean;
  rows: CompletedDayExerciseRow[];
  durationMinutes: number;
  highlights: SilverLiningHighlight[];
  permanentSwapSuggestions: PermanentSwapSuggestion[];
  planAdditions: PlanAddition[];
  /** Peak-End + if-then plan: what comes next and one concrete planned increase */
  nextUp?: { planDayName: string; weekday?: number };
  nextIncrease?: { exerciseName: string; weightKg: number; previousKg: number };
}

function completedLogIds(draft: ActiveWorkoutExerciseDraft): string[] {
  return draft.sets.flatMap((s) => (s.completed && s.setLogId ? [s.setLogId] : []));
}

function workSetsCountFor(logs: SetLog[]): number {
  return logs.filter((l) => l.setType === 'work').length;
}

export default function App() {
  const [seeded, setSeeded] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [settingsOpen, setSettingsOpen] = useState(false);
  /** Day of the plan that was sent here for its exercises */
  const [dayToFill, setDayToFill] = useState<string>();
  const [activeWorkout, setActiveWorkout] = useState<ActiveWorkoutState | null>(null);
  const [place, setPlace] = useState<WorkoutPlace>({});
  const [workoutLoaded, setWorkoutLoaded] = useState(false);
  /** The phone does not let Kilo read. Nothing is written then: unknown is not the same as empty */
  const [unreadable, setUnreadable] = useState(false);
  const [summary, setSummary] = useState<SummaryPayload | null>(null);
  // A running workout is left like any app: it is saved and open again on return.
  useBack(!activeWorkout && (Boolean(summary) || settingsOpen || activeTab !== 'today'), () => {
    if (summary) {
      setSummary(null);
      setActiveTab('today');
    } else if (settingsOpen) setSettingsOpen(false);
    else setActiveTab('today');
  });
  const [undoAction, setUndoAction] = useState<UndoAction | null>(null);
  // Everything about the running workout is stored one after the other. If the phone refuses, it says so
  const [notStored, setNotStored] = useState(false);
  const [draftNotStored, setDraftNotStored] = useState(false);
  const writes = useMemo(() => new WriteQueue(setNotStored), []);
  const undoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    document.title = APP_CONFIG.name;
    // All data lives on this device only: ask the browser not to clear it when space runs low
    void navigator.storage?.persist?.().catch(() => false);
    void seedDatabaseIfEmpty().then(() => setSeeded(true), () => setUnreadable(true));
  }, []);

  const appData = useAppData();
  const clock = useClock();

  const upNext = activeWorkout && currentExercise(activeWorkout.exercises, place.exerciseId);
  const {
    timer,
    running: runningRest,
    start: startTimer,
    resume: resumeTimer,
    adjust: adjustTimer,
    skip: skipTimer,
  } = useRestTimer({
    soundEnabled: appData.settings?.soundEnabled ?? true,
    hapticsEnabled: appData.settings?.hapticsEnabled ?? true,
    notificationsEnabled: appData.settings?.notificationsEnabled ?? false,
    nextExercise: upNext ? appData.exercisesById.get(upNext.exerciseId)?.name : undefined,
  });

  const changePlace = useCallback((change: WorkoutPlace) => setPlace((now) => ({ ...now, ...change })), []);

  /** Shows a stored workout: after opening the app, or because another window has gone on with it */
  const adopt = useCallback(
    (saved: SavedWorkout | null) => {
      setActiveWorkout(saved?.workout ?? null);
      setPlace(saved?.workout.place ?? {});
      if (saved) setSummary(null);
      skipTimer();
      if (saved?.rest) resumeTimer(saved.rest);
    },
    [resumeTimer, skipTimer]
  );

  // A window in the background waits until it is looked at: two of them would both ring
  const lookAgain = useRef<() => void>(() => undefined);
  const draft = useMemo(() => new DraftKeeper(setDraftNotStored, () => lookAgain.current()), []);
  const looking = useRef<Promise<void> | undefined>(undefined);
  const toldAgain = useRef(false);
  lookAgain.current = () => {
    if (!workoutLoaded || document.visibilityState === 'hidden') return;
    // Told while still reading what came before: read once more, or this window stays behind
    if (looking.current) return void (toldAgain.current = true);
    toldAgain.current = false;
    looking.current = writes
      .flush()
      .then(async (stored) => {
        const news = stored ? await draft.news() : undefined;
        if (news === undefined) return;
        dismissUndo(); // it would bring back a state that is over
        adopt(news);
      })
      .catch(() => undefined)
      .finally(() => {
        looking.current = undefined;
        if (toldAgain.current) lookAgain.current();
      });
  };
  useEffect(() => {
    const look = () => lookAgain.current();
    document.addEventListener('visibilitychange', look);
    window.addEventListener('focus', look);
    return () => {
      document.removeEventListener('visibilitychange', look);
      window.removeEventListener('focus', look);
    };
  }, []);

  useEffect(() => {
    let gone = false;
    const open = async (waits: number[]): Promise<void> => {
      try {
        const saved = await draft.load();
        if (gone) return;
        adopt(saved);
        setWorkoutLoaded(true);
      } catch {
        if (gone) return;
        const [wait, ...rest] = waits;
        if (wait === undefined) return setUnreadable(true);
        await new Promise((r) => window.setTimeout(r, wait));
        return open(rest);
      }
    };
    void open([100, 400, 1000]);
    return () => {
      gone = true;
    };
  }, [draft, adopt]);

  // Every change of the running workout is saved at once, so closing the app never loses progress.
  // The rest as well: Android closes apps in the background while somebody looks at something else
  useEffect(() => {
    if (workoutLoaded) void draft.save(activeWorkout && { ...activeWorkout, place }, runningRest);
  }, [draft, activeWorkout, place, workoutLoaded, runningRest]);

  useEffect(() => setBusy(!workoutLoaded || Boolean(activeWorkout || summary)), [workoutLoaded, activeWorkout, summary]);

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
    }, UNDO_MS);
  }, []);

  // An undo belongs to the screen it was offered on: it must not reach into the next workout
  const dismissUndo = useCallback(() => {
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setUndoAction(null);
  }, []);

  const historicalExerciseIds = useMemo(() => {
    const set = new Set<string>();
    for (const l of appData.setLogs) {
      if (!l.isDeleted && l.setType === 'work') set.add(l.exerciseId);
    }
    return set;
  }, [appData.setLogs]);

  // While training, the gym of the workout counts, not the one chosen for the next time
  const workoutGym =
    appData.gymProfiles.find((g) => g.id === activeWorkout?.gymProfileId) ?? appData.activeGymProfile;

  /** What a set has to beat today to be a record, by exercise. Nothing on a deload */
  const recordsToBeat = useMemo(() => {
    const kg = new Map<string, number>();
    if (!activeWorkout || activeWorkout.isDeload) return kg;
    for (const { exerciseId } of activeWorkout.exercises) {
      const exercise = appData.exercisesById.get(exerciseId);
      if (!exercise || kg.has(exerciseId)) continue;
      const toBeat = weightToBeat({
        exercise, setLogs: appData.setLogs, sessionsById: appData.sessionsById,
        gymProfileId: activeWorkout.gymProfileId, before: activeWorkout.sessionDateUtc,
      });
      if (toBeat !== undefined) kg.set(exerciseId, toBeat);
    }
    return kg;
  }, [activeWorkout, appData.exercisesById, appData.setLogs, appData.sessionsById]);

  const lastPerformanceByExerciseId = useMemo(() => {
    const bestByEx = new Map<string, { dateUtc: string; log: SetLog }>();
    for (const l of appData.setLogs) {
      if (l.isDeleted || l.setType !== 'work') continue;
      const sess = appData.sessionsById.get(l.sessionId);
      if (!sess || sess.isDeleted || sess.type !== 'gym' || !sess.completedAt) continue;
      const ex = appData.exercisesById.get(l.exerciseId);
      if (ex && dependsOnGym(ex) && !isSameGym(sess, workoutGym?.id)) continue;
      const existing = bestByEx.get(l.exerciseId);
      if (
        !existing ||
        sess.dateUtc > existing.dateUtc ||
        (sess.dateUtc === existing.dateUtc && isHarderSet({ id: l.exerciseId }, l, existing.log))
      ) {
        bestByEx.set(l.exerciseId, { dateUtc: sess.dateUtc, log: l });
      }
    }
    const labels = new Map<string, string>();
    for (const [exId, { log }] of bestByEx.entries()) {
      const ex = appData.exercisesById.get(exId);
      labels.set(exId, `zuletzt ${doneSetText({ weightKg: log.weightKg, reps: log.reps }, ex?.isBodyweight, ex && isAssisted(ex))}`);
    }
    return labels;
  }, [appData.setLogs, appData.sessionsById, appData.exercisesById, workoutGym?.id]);

  // „clock“ in the lists below: what depends on today is worked out again when the day or hour changes
  const recoveryOverview = useMemo(() => {
    void clock;
    if (!appData.settings) {
      return { recentHardExternalLoad: false };
    }
    return evaluateRecoveryStatus({
      sessions: appData.sessions,
      settings: appData.settings,
      exercisesById: appData.exercisesById,
    });
  }, [appData.sessions, appData.settings, appData.exercisesById, clock]);

  const weaker = useMemo(() => {
    void clock;
    const trained = [...historicalExerciseIds].flatMap((id) => appData.exercisesById.get(id) ?? []);
    return findWeakerExercises(trained, appData.setLogs, appData.sessionsById, new Date());
  }, [historicalExerciseIds, appData.setLogs, appData.sessionsById, appData.exercisesById, clock]);

  const buildExerciseDraft = useCallback(
    (
      planExercise: PlanDay['exercises'][number],
      exercise: Exercise,
      plannedExerciseId: string,
      isDeload: boolean,
      sessionId: string,
      planDayId: string,
      warmUp: PlannedWarmups,
      gymProfile: GymProfile | undefined = workoutGym
    ): ActiveWorkoutExerciseDraft => {
      const { lastLogs, progression } = plannedSets({
        exercise,
        planExercise,
        planDayId,
        planDays: appData.planDays,
        setLogs: appData.setLogs,
        sessionsById: appData.sessionsById,
        excludeSessionId: sessionId,
        gymProfile,
        isDeload,
      });

      const warmupDrafts: ActiveWorkoutSetDraft[] = warmupsForToday({
        ...warmUp,
        todayKg: progression.sets[0]?.weightKg ?? planExercise.initialWeightKg ?? 0,
        exercise,
        gymProfile,
      }).map((wu, idx) => ({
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
        }));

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
        previousWeightKg: s.previousWeightKg,
        previousReps: s.previousReps,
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
        hasReason: progression.isReason,
        startIsGuess: Boolean(planExercise.startIsGuess && lastLogs.length === 0 && (progression.sets[0]?.weightKg ?? 0) > 0),
        gripWarning:
          recoveryOverview.recentHardExternalLoad && exercise.gripDemand === 'high',
      };
    },
    [
      appData.setLogs,
      appData.sessionsById,
      appData.planDays,
      workoutGym,
      appData.settings,
      recoveryOverview.recentHardExternalLoad,
    ]
  );

  /** All exercises of a day as the workout starts with them. „Übungen“ on „Heute“ shows exactly these */
  const draftsOf = useCallback(
    (planDay: PlanDay, isDeload: boolean, sessionId: string, short?: ShortDay): ActiveWorkoutExerciseDraft[] =>
      [...planDay.exercises]
        .sort((a, b) => a.orderIndex - b.orderIndex)
        .filter((pe) => !short || pe.targetSets === 0 || short.sets.has(pe.id))
        .flatMap((pe, i, all) => {
          const ex = appData.exercisesById.get(pe.exerciseId);
          if (!ex) return [];
          const warmUp = warmupsOf(pe, ex, all.slice(0, i), appData.exercisesById);
          const draft = buildExerciseDraft(pe, ex, pe.exerciseId, isDeload, sessionId, planDay.id, warmUp);
          // Only left out today, exactly as if somebody had deleted the last sets: the next time goes by the plan
          const most = short?.sets.get(pe.id) ?? Infinity;
          return [{ ...draft, sets: draft.sets.filter((s) => s.setType !== 'work' || s.setIndex <= most) }];
        }),
    [appData.exercisesById, buildExerciseDraft]
  );

  /** The workout as it would begin now, for „Heute“ */
  const previewOf = useCallback(
    (planDay: PlanDay, isDeload: boolean, short?: ShortDay) => draftsOf(planDay, isDeload, '', short),
    [draftsOf]
  );

  const handleStartWorkout = useCallback(
    async (planDay: PlanDay, isDeload: boolean, dateKey?: string, short?: ShortDay) => {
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
      const gymProfileId = workoutGym?.id ?? FIRST_GYM_ID;

      const exerciseDrafts = draftsOf(planDay, isDeload, sessionId, short);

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
      dismissUndo();
      setPlace({});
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

      void writes.add(() => db.workoutSessions.put(newSession));
    },
    [workoutGym?.id, draftsOf, dismissUndo, writes]
  );

  const persistSetLog = useCallback(
    (
      sessionId: string,
      exDraft: ActiveWorkoutExerciseDraft,
      setDraft: ActiveWorkoutSetDraft
    ) => {
      const log = toSetLog(sessionId, exDraft, setDraft, setDraft.setLogId ?? setDraft.id, nowIso());
      void writes.add(() => db.setLogs.put(log));
    },
    [writes]
  );

  const setLogsDeleted = useCallback(
    (logIds: string[], isDeleted: boolean) => {
      if (logIds.length === 0) return;
      const updatedAt = nowIso();
      void writes.add(() =>
        db.transaction('rw', db.setLogs, async () => {
          for (const id of logIds) await db.setLogs.update(id, { isDeleted, updatedAt });
        })
      );
    },
    [writes]
  );

  /** New numbers for one set, all at once: weight, repetitions and reserve belong together */
  const handleUpdateSet = useCallback(
    (
      planDayExerciseId: string,
      setId: string,
      change: SetChange,
      /** Surprising numbers that were asked about and are meant */
      confirmed: EntryField[] = []
    ) => {
      if (!activeWorkout) return;
      const exDraft = activeWorkout.exercises.find((e) => e.planDayExerciseId === planDayExerciseId);
      const found = exDraft?.sets.find((s) => s.id === setId);
      if (!exDraft || !found) return;

      const sets = changeSet(exDraft.sets, setId, change, confirmed);
      const changed = sets.find((s) => s.id === setId)!;
      if (changed.completed) persistSetLog(activeWorkout.sessionId, exDraft, changed);
      setActiveWorkout({
        ...activeWorkout,
        exercises: activeWorkout.exercises.map((e) => (e === exDraft ? { ...e, sets } : e)),
      });
    },
    [activeWorkout, persistSetLog]
  );

  /** Left out on purpose, one set or the rest of an exercise. Nothing of it was stored, so nothing is deleted */
  const handleSkipSets = useCallback(
    (planDayExerciseId: string, setIds: string[], skipped: boolean, message?: string) => {
      const change = (to: boolean) =>
        setActiveWorkout(
          (cur) =>
            cur && {
              ...cur,
              exercises: cur.exercises.map((ed) =>
                ed.planDayExerciseId !== planDayExerciseId
                  ? ed
                  : {
                      ...ed,
                      sets: ed.sets.map((s) =>
                        setIds.includes(s.id) && !s.completed ? { ...s, skipped: to || undefined } : s
                      ),
                    }
              ),
            }
        );
      change(skipped);
      if (message) showUndo(message, () => change(!skipped));
    },
    [showUndo]
  );

  const handleToggleSetComplete = useCallback(
    (planDayExerciseId: string, setId: string, startsRest = true) => {
      if (!activeWorkout) return;
      unlockAudio();

      const exDraft = activeWorkout.exercises.find(
        (e) => e.planDayExerciseId === planDayExerciseId
      );
      const found = exDraft?.sets.find((s) => s.id === setId);
      if (!exDraft || !found) return;
      // From now on the fields show exactly what is saved, also for an empty one
      const values = enteredValues(found);
      const setDraft = { ...found, ...asShown(values) };

      const willComplete = !setDraft.completed;
      // The same set has the same place in the training data, whichever window it is ticked in
      const logId = setDraft.setLogId ?? setDraft.id;

      if (willComplete) {
        if (appData.settings?.hapticsEnabled) vibrateSetConfirmed();

        // Start set-type-specific rest timer — unless this tap completes the whole workout
        const warmupRest = appData.settings?.defaultWarmupRestSec ?? 45;
        const restToStart = setDraft.setType === 'warmup' ? warmupRest : exDraft.restSec;
        const openWorkAfter = activeWorkout.exercises.some((ed) =>
          ed.sets.some((s) => s.setType === 'work' && isOpenSet(s) && s.id !== setId)
        );
        if (startsRest && restToStart > 0 && openWorkAfter) {
          startTimer(restToStart);
        }
      }

      // Compute updated workout optimistically (< 100ms), never auto-mutating open set weights
      const nextExercises = activeWorkout.exercises.map((ed) => {
        if (ed.planDayExerciseId !== planDayExerciseId) return ed;
        const updatedSets = ed.sets.map((s) =>
          s.id === setId ? { ...setDraft, completed: willComplete, skipped: undefined, setLogId: logId } : s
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
        // Saved like any other set, only said out loud: a wrong number would decide the next workout
        if (looksLikeTypo(setDraft, exDraft.sets)) {
          const { previousWeightKg, previousReps } = setDraft;
          const last =
            previousWeightKg === undefined || previousReps === undefined
              ? ''
              : `, letztes Mal ${setValue({ weightKg: previousWeightKg, reps: previousReps })}`;
          showUndo(`${setValue(values, true)} gespeichert${last}`, () => {
            setActiveWorkout(
              (cur) =>
                cur && {
                  ...cur,
                  exercises: cur.exercises.map((ed) => ({
                    ...ed,
                    sets: ed.sets.map((s) => (s.id === setId ? { ...s, completed: false } : s)),
                  })),
                }
            );
            setLogsDeleted([logId], true);
          });
        }
      } else {
        setLogsDeleted([logId], true);
      }
    },
    [
      activeWorkout,
      appData.exercisesById,
      appData.settings,
      persistSetLog,
      setLogsDeleted,
      showUndo,
      startTimer,
    ]
  );

  /**
   * Another weight for the open sets as well. Nothing of them is stored before they are done. `offer` was
   * worked out for this exercise with `change` already in it.
   */
  const handleCarryOver = useCallback(
    (planDayExerciseId: string, setId: string, change: SetChange, confirmed: EntryField[], offer: CarryOver) => {
      const draft = activeWorkout?.exercises.find((e) => e.planDayExerciseId === planDayExerciseId);
      const found = draft?.sets.find((s) => s.id === setId);
      if (!draft || !found) return;
      handleUpdateSet(planDayExerciseId, setId, change, confirmed);
      const put = (to: (sets: ActiveWorkoutSetDraft[]) => ActiveWorkoutSetDraft[]) =>
        setActiveWorkout(
          (cur) =>
            cur && {
              ...cur,
              exercises: cur.exercises.map((ed) =>
                ed.planDayExerciseId === planDayExerciseId ? { ...ed, sets: to(ed.sets) } : ed
              ),
            }
        );
      put(() => offer.sets);
      // What was lifted stays corrected, only the open sets go back
      const before = found.completed ? changeSet(draft.sets, setId, change, confirmed) : draft.sets;
      showUndo('Gewicht übernommen', () => put((now) => undoCarryOver(now, before, offer.sets)));
    },
    [activeWorkout, handleUpdateSet, showUndo]
  );

  const handleAddSet = useCallback(
    (planDayExerciseId: string, setType: 'work' | 'warmup') => {
      if (!activeWorkout) return;
      const nextExercises = activeWorkout.exercises.map((ed) => {
        if (ed.planDayExerciseId !== planDayExerciseId) return ed;
        const sameType = ed.sets.filter((s) => s.setType === setType);
        const exercise = appData.exercisesById.get(ed.exerciseId);
        const last = sameType[sameType.length - 1];
        const work = ed.sets.find((s) => s.setType === 'work' && isOpenSet(s)) ?? ed.sets.find((s) => s.setType === 'work');
        const warmup =
          setType === 'warmup' && exercise && work
            ? oneMoreWarmup({
                exercise,
                workKg: enteredValues(work).weightKg,
                warmups: sameType.map((s) => ({ ...enteredValues(s), done: s.completed })),
                gymProfile: workoutGym,
              })
            : undefined;
        const newSet: ActiveWorkoutSetDraft = {
          id: createId(),
          setIndex: sameType.length + 1,
          setType,
          weightKg: warmup ? formatNumberInput(warmup.weightKg) : last?.weightKg ?? '0',
          reps: warmup ? String(warmup.reps) : last?.reps ?? String(ed.repMin),
          targetWeightKg: warmup?.weightKg ?? last?.targetWeightKg ?? 0,
          targetReps: warmup?.reps ?? last?.targetReps ?? ed.repMin,
          targetRir: setType === 'warmup' ? 4 : ed.targetRir,
          previousLabel: setType === 'warmup' ? 'Aufwärmen' : 'Zusatzsatz',
          completed: false,
          isExtra: true,
        };
        const warmups = ed.sets.filter((s) => s.setType === 'warmup');
        const works = ed.sets.filter((s) => s.setType === 'work');
        if (setType === 'work') return { ...ed, sets: [...warmups, ...works, newSet] };
        // A lighter one comes before the heavier ones that are still open
        const at = warmups.findIndex((s) => !s.completed && enteredValues(s).weightKg > newSet.targetWeightKg + 1e-6);
        warmups.splice(at < 0 ? warmups.length : at, 0, newSet);
        return { ...ed, sets: reindexSets([...warmups, ...works]) };
      });

      setActiveWorkout({ ...activeWorkout, exercises: nextExercises });
    },
    [activeWorkout]
  );

  const handleRemoveSet = useCallback(
    (planDayExerciseId: string, setId: string) => {
      if (!activeWorkout) return;
      const targetEx = activeWorkout.exercises.find(
        (ed) => ed.planDayExerciseId === planDayExerciseId
      );
      const setPosition = targetEx?.sets.findIndex((s) => s.id === setId) ?? -1;
      const targetSet = targetEx?.sets[setPosition];
      if (!targetSet) return;
      const logIds = targetSet.completed && targetSet.setLogId ? [targetSet.setLogId] : [];

      const nextExercises = activeWorkout.exercises.map((ed) =>
        ed.planDayExerciseId === planDayExerciseId
          ? { ...ed, sets: removeSetFromDraft(ed.sets, setId) }
          : ed
      );
      setActiveWorkout({ ...activeWorkout, exercises: nextExercises });

      setLogsDeleted(logIds, true);
      showUndo('Satz gelöscht', () => {
        setActiveWorkout(
          (cur) =>
            cur && {
              ...cur,
              exercises: cur.exercises.map((ed) =>
                ed.planDayExerciseId === planDayExerciseId
                  ? { ...ed, sets: restoreSetInDraft(ed.sets, targetSet, setPosition) }
                  : ed
              ),
            }
        );
        setLogsDeleted(logIds, false);
      });
    },
    [activeWorkout, setLogsDeleted, showUndo]
  );

  const handleAddAdHocExercise = useCallback(
    (exercise: Exercise) => {
      if (!activeWorkout) return;
      const adHocPlanExercise: PlanDayExercise = {
        ...newPlanExercise(exercise, activeWorkout.exercises.length),
        id: `adhoc-${createId()}`,
        initialWeightKg: startWeightKg(exercise, workoutGym),
      };
      const draft: ActiveWorkoutExerciseDraft = {
        ...buildExerciseDraft(
          adHocPlanExercise,
          exercise,
          exercise.id,
          activeWorkout.isDeload,
          activeWorkout.sessionId,
          activeWorkout.planDayId,
          warmupsOf(adHocPlanExercise, exercise, activeWorkout.exercises, appData.exercisesById)
        ),
        isAdHoc: true,
      };
      setActiveWorkout({
        ...activeWorkout,
        exercises: [...activeWorkout.exercises, draft],
      });
    },
    [activeWorkout, appData.exercisesById, workoutGym, buildExerciseDraft]
  );

  const handleRemoveWorkoutExercise = useCallback(
    (planDayExerciseId: string) => {
      if (!activeWorkout) return;
      const position = activeWorkout.exercises.findIndex(
        (e) => e.planDayExerciseId === planDayExerciseId
      );
      const target = activeWorkout.exercises[position];
      if (!target) return;
      const exName = appData.exercisesById.get(target.exerciseId)?.name ?? 'Übung';
      const remaining = activeWorkout.exercises
        .filter((e) => e.planDayExerciseId !== planDayExerciseId)
        .map((e, idx) => ({ ...e, orderIndex: idx }));
      setActiveWorkout({ ...activeWorkout, exercises: remaining });

      // Its finished sets are saved already: they go with it and come back with it
      const logIds = completedLogIds(target);
      setLogsDeleted(logIds, true);
      showUndo(`${exName} entfernt`, () => {
        setActiveWorkout(
          (cur) => cur && { ...cur, exercises: restoreExerciseInDraft(cur.exercises, target, position) }
        );
        setLogsDeleted(logIds, false);
      });
    },
    [activeWorkout, appData.exercisesById, setLogsDeleted, showUndo]
  );

  const handleSwapExercise = useCallback(
    (planDayExerciseId: string, replacementExerciseId: string) => {
      if (!activeWorkout) return;
      const replacementEx = appData.exercisesById.get(replacementExerciseId);
      const currentDraft = activeWorkout.exercises.find(
        (e) => e.planDayExerciseId === planDayExerciseId
      );
      if (!replacementEx || !currentDraft) return;

      const { isDeload } = activeWorkout;
      const { kept, openWorkSets } = splitForSwap(currentDraft);
      const currentEx = appData.exercisesById.get(currentDraft.exerciseId);
      // Back to the exercise of the plan: then its own warm-ups count again
      const day = appData.planDays.find((d) => d.id === activeWorkout.planDayId)?.exercises ?? [];
      const planned = day.find((pe) => pe.id === planDayExerciseId && pe.exerciseId === replacementEx.id);
      const warmUp = kept
        ? { warmups: [], plannedForKg: 0 }
        : planned
          ? warmupsOf(planned, replacementEx, day.filter((pe) => pe.orderIndex < planned.orderIndex), appData.exercisesById)
          : warmupsAfterSwap({
              from: currentEx ?? replacementEx,
              old: {
                warmups: currentDraft.sets
                  .filter((s) => s.setType === 'warmup')
                  .map((s) => ({ weightKg: enteredValues(s).weightKg, reps: enteredValues(s).reps || 6 })),
                plannedForKg: currentDraft.sets.find((s) => s.setType === 'work')?.targetWeightKg ?? 0,
              },
              to: replacementEx,
              count: warmupCount(
                replacementEx,
                activeWorkout.exercises
                  .slice(0, activeWorkout.exercises.indexOf(currentDraft))
                  .flatMap((e) => appData.exercisesById.get(e.exerciseId) ?? [])
              ),
            });

      const built = buildExerciseDraft(
        {
          id: kept ? `${currentDraft.planDayExerciseId}-${createId()}` : currentDraft.planDayExerciseId,
          exerciseId: replacementEx.id,
          warmupSets: [],
          // A deload is halved from the planned sets, the open ones are halved already
          targetSets: isDeload && openWorkSets > 0 ? currentDraft.targetSets : openWorkSets,
          repMin: currentDraft.repMin,
          repMax: currentDraft.repMax,
          targetRir: isDeload ? Math.max(0, currentDraft.targetRir - 2) : currentDraft.targetRir,
          progressionMode: currentDraft.progressionMode,
          orderIndex: currentDraft.orderIndex,
          defaultRestSec: planned?.defaultRestSec ?? replacementEx.defaultRestSec,
          initialWeightKg: planned ? planned.initialWeightKg : startWeightKg(replacementEx, workoutGym),
          startIsGuess: planned ? planned.startIsGuess : true,
        },
        replacementEx,
        // keeps plannedExerciseId cleanly separated; an added exercise was never planned
        currentDraft.isAdHoc ? replacementEx.id : currentDraft.plannedExerciseId,
        isDeload,
        activeWorkout.sessionId,
        activeWorkout.planDayId,
        warmUp
      );

      const swappedDraft: ActiveWorkoutExerciseDraft = {
        ...built,
        targetSets: currentDraft.targetSets,
        isAdHoc: currentDraft.isAdHoc,
        sets: [
          ...built.sets.filter((s) => s.setType === 'warmup'),
          ...built.sets.filter((s) => s.setType === 'work').slice(0, openWorkSets),
        ],
      };

      // Warm-ups done for an exercise that is then not trained are not kept
      const droppedLogIds = kept ? [] : completedLogIds(currentDraft);
      setLogsDeleted(droppedLogIds, true);

      setActiveWorkout({
        ...activeWorkout,
        exercises: activeWorkout.exercises
          .flatMap((ed) =>
            ed.planDayExerciseId !== planDayExerciseId ? [ed] : kept ? [kept, swappedDraft] : [swappedDraft]
          )
          .map((e, i) => ({ ...e, orderIndex: i })),
      });
      showUndo(`${replacementEx.name} statt ${appData.exercisesById.get(currentDraft.exerciseId)?.name ?? 'Übung'}`, () => {
        setActiveWorkout(
          (cur) =>
            cur && { ...cur, exercises: undoSwapInDraft(cur.exercises, currentDraft, swappedDraft.planDayExerciseId) }
        );
        setLogsDeleted(droppedLogIds, false);
      });
    },
    [activeWorkout, appData.exercisesById, appData.planDays, workoutGym, buildExerciseDraft, setLogsDeleted, showUndo]
  );

  /** The numbers of today for another gym, or for other steps of one machine */
  const refreshWorkout = useCallback(
    (workout: ActiveWorkoutState, gym: GymProfile, onlyExerciseId?: string): ActiveWorkoutExerciseDraft[] => {
      const planned = appData.planDays.find((d) => d.id === workout.planDayId)?.exercises ?? [];
      return workout.exercises.map((ed) => {
        const exercise = appData.exercisesById.get(ed.exerciseId);
        if (!exercise || (onlyExerciseId && ed.exerciseId !== onlyExerciseId)) return ed;
        const own = planned.find((pe) => pe.id === ed.planDayExerciseId && pe.exerciseId === ed.exerciseId);
        const warmUp = own
          ? warmupsOf(own, exercise, planned.filter((pe) => pe.orderIndex < own.orderIndex), appData.exercisesById)
          : {
              warmups: ed.sets
                .filter((s) => s.setType === 'warmup')
                .map((s) => ({ weightKg: s.targetWeightKg, reps: s.targetReps })),
              plannedForKg: ed.sets.find((s) => s.setType === 'work')?.targetWeightKg ?? 0,
            };
        const fresh = buildExerciseDraft(
          own ?? {
            id: ed.planDayExerciseId,
            exerciseId: ed.exerciseId,
            warmupSets: [],
            targetSets: ed.targetSets,
            repMin: ed.repMin,
            repMax: ed.repMax,
            targetRir: workout.isDeload ? Math.max(0, ed.targetRir - 2) : ed.targetRir,
            progressionMode: ed.progressionMode,
            orderIndex: ed.orderIndex,
            defaultRestSec: ed.restSec,
            initialWeightKg: startWeightKg(exercise, gym),
            startIsGuess: true,
          },
          exercise,
          ed.plannedExerciseId,
          workout.isDeload,
          workout.sessionId,
          workout.planDayId,
          warmUp,
          gym
        );
        return refreshOpenSets(ed, fresh);
      });
    },
    [appData.exercisesById, appData.planDays, buildExerciseDraft]
  );

  /** Puts back the numbers from before, but nothing that was ticked in the meantime */
  const restoreNumbers = useCallback(
    (before: ActiveWorkoutState) => (cur: ActiveWorkoutState | null) =>
      cur && {
        ...cur,
        gymProfileId: before.gymProfileId,
        exercises: cur.exercises.map((e) =>
          restoreOpenSets(e, before.exercises.find((b) => b.planDayExerciseId === e.planDayExerciseId) ?? e)
        ),
      },
    []
  );

  const handleChangeGym = useCallback(
    (gym: GymProfile, isNew = false) => {
      if (!activeWorkout || gym.id === activeWorkout.gymProfileId) return;
      const before = activeWorkout;
      const store = (id: string) => {
        const updatedAt = nowIso();
        void writes.add(() => db.workoutSessions.update(before.sessionId, { gymProfileId: id, updatedAt }));
        void writes.add(() => db.settings.update('default', { activeGymProfileId: id, updatedAt }));
      };
      setActiveWorkout({ ...before, gymProfileId: gym.id, exercises: refreshWorkout(before, gym) });
      store(gym.id);
      // A workout has one gym. What is done belongs to it as well, and that must not happen in silence
      const done = before.exercises.flatMap((e) => e.sets).filter((s) => s.setType === 'work' && s.completed).length;
      const too = done === 0 ? '' : `, auch ${done === 1 ? 'der fertige Satz' : `die ${done} fertigen Sätze`}`;
      showUndo(`Dieses Training ist in ${gym.name}${too}. Offene Gewichte neu berechnet`, () => {
        setActiveWorkout(restoreNumbers(before));
        store(before.gymProfileId);
        if (isNew) void db.gymProfiles.update(gym.id, { isDeleted: true, updatedAt: nowIso() });
      });
    },
    [activeWorkout, refreshWorkout, restoreNumbers, showUndo, writes]
  );

  const handleSaveDevice = useCallback(
    async (exercise: Exercise, override: GymExerciseOverride) => {
      const gym = workoutGym;
      if (!activeWorkout || !gym) return;
      const before = activeWorkout;
      const now = await saveDeviceOverride(gym, exercise.id, override);
      setActiveWorkout((cur) => cur && { ...cur, exercises: refreshWorkout(cur, now, exercise.id) });
      showUndo(`Gewichtsstufen für ${exercise.name} gespeichert`, () => {
        void db.gymProfiles.update(gym.id, { exerciseOverrides: gym.exerciseOverrides, updatedAt: nowIso() });
        setActiveWorkout(restoreNumbers(before));
      });
    },
    [activeWorkout, workoutGym, refreshWorkout, restoreNumbers, showUndo]
  );

  const handlePullForward = useCallback(
    (targetPlanDayExerciseId: string, beforePlanDayExerciseId: string) => {
      if (!activeWorkout) return;
      const list = [...activeWorkout.exercises];
      const targetIdx = list.findIndex(
        (e) => e.planDayExerciseId === targetPlanDayExerciseId
      );
      if (targetIdx === -1 || targetPlanDayExerciseId === beforePlanDayExerciseId) return;

      const before = list.map((e) => e.planDayExerciseId);
      const [moved] = list.splice(targetIdx, 1);
      const beforeIdx = list.findIndex((e) => e.planDayExerciseId === beforePlanDayExerciseId);
      if (beforeIdx === -1) return;
      list.splice(beforeIdx, 0, moved);
      const reordered = list.map((e, i) => ({ ...e, orderIndex: i }));

      setActiveWorkout({ ...activeWorkout, exercises: reordered });
      showUndo(`${appData.exercisesById.get(moved.exerciseId)?.name ?? 'Übung'} ist jetzt dran`, () =>
        setActiveWorkout((cur) => cur && { ...cur, exercises: reorderExercises(cur.exercises, before) })
      );
    },
    [activeWorkout, appData.exercisesById, showUndo]
  );

  const handleReorderExercises = useCallback((ids: string[]) => {
    setActiveWorkout((cur) => cur && { ...cur, exercises: reorderExercises(cur.exercises, ids) });
  }, []);

  const handleSavePinnedNote = useCallback(
    (exerciseId: string, note: string) => {
      const exercise = appData.exercisesById.get(exerciseId);
      // With one gym there is one machine, and the note simply stays at the exercise
      if (exercise && workoutGym && appData.gymProfiles.length > 1 && dependsOnGym(exercise)) {
        void saveDeviceNote(workoutGym.id, exerciseId, note);
        return;
      }
      void db.exercises.update(exerciseId, { pinnedNote: note || undefined, updatedAt: nowIso() });
    },
    [appData.exercisesById, appData.gymProfiles.length, workoutGym]
  );

  const closingRef = useRef(false);
  /**
   * Finishing or discarding: only once at a time, and only what is really stored is over. If the
   * phone refuses, the workout stays open with all its sets and says so.
   */
  const closeWorkout = useCallback(
    async (store: () => Promise<unknown>): Promise<boolean> => {
      if (closingRef.current) return false;
      closingRef.current = true;
      try {
        if (!(await writes.flush())) return false;
        if (await draft.isOutdated()) {
          lookAgain.current();
          return false;
        }
        await store();
        return true;
      } catch {
        setNotStored(true);
        return false;
      } finally {
        closingRef.current = false;
      }
    },
    [writes, draft]
  );

  const handleFinishWorkout = useCallback(async () => {
    unlockAudio(); // the plate on the bar is heard a moment later, the tap allows it now
    if (!activeWorkout) return;
    dismissUndo();
    // Only to know when the last set was. Not readable: then the workout ends now
    const savedLogs = await db.setLogs.where('sessionId').equals(activeWorkout.sessionId).toArray().catch(() => []);
    const lastSetAt = savedLogs
      .filter((l) => !l.isDeleted)
      .reduce<string | undefined>((last, l) => (!last || l.updatedAt > last ? l.updatedAt : last), undefined);
    const finishedAtIso = workoutEnd(activeWorkout.startedAt, lastSetAt, nowIso());
    const durationMs = Math.max(
      60000,
      new Date(finishedAtIso).getTime() - new Date(activeWorkout.startedAt).getTime()
    );
    // Backfilled sessions are completed on their own day (date-exact week strip & stats)
    const sessionDateUtc = activeWorkout.sessionDateUtc ?? activeWorkout.startedAt;
    const completedAt = activeWorkout.sessionDateUtc
      ? new Date(new Date(sessionDateUtc).getTime() + durationMs).toISOString()
      : finishedAtIso;

    const completedLogs = activeWorkout.exercises.flatMap((exDraft) =>
      exDraft.sets
        .filter((s) => s.completed)
        .map((s) => toSetLog(activeWorkout.sessionId, exDraft, s, s.setLogId ?? s.id, completedAt))
    );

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

    const stored = await closeWorkout(() =>
      db.transaction('rw', [db.workoutSessions, db.setLogs], async () => {
        await db.workoutSessions.put(finishedSession);
        await db.setLogs.bulkPut(completedLogs);
      })
    );
    if (!stored) return;
    skipTimer();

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
      sessionsById: sessionsByIdWithCurrent,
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
          detail: `Erstes Training nach ${formatGapDe(gapBefore)}.`,
        },
        ...highlights,
      ];
    }

    // "Nächstes Mal": the next plan day and one concrete increase for this plan day
    const week = appData.settings
      ? buildWeekSchedule({
          planDays: appData.activePlanDays,
          sessions: allSessionsWithCurrent,
          settings: appData.settings,
          exercisesById: appData.exercisesById,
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
            gymProfile: workoutGym,
            planDays: appData.planDays,
          })
        : null;

    const swapSuggestions = detectRepeatedSwaps({
      currentSessionLogs: completedLogs,
      allSetLogs: allLogsWithCurrent,
      sessionsById: sessionsByIdWithCurrent,
    });

    const { exerciseRows: rows } = computeCompletedDayStats({
      session: finishedSession,
      allSessions: allSessionsWithCurrent,
      setLogs: allLogsWithCurrent,
      exercisesById: appData.exercisesById,
      planDay: finishedPlanDay,
      weeklyGymDone: 0,
      weeklyGymTarget: 0,
    });
    const durationMinutes = Math.max(1, Math.round(durationMs / 60000));

    setActiveWorkout(null);
    setSummary({
      sessionId: finishedSession.id,
      planDayId: activeWorkout.planDayId,
      planDayName: activeWorkout.planDayName,
      isDeload: activeWorkout.isDeload,
      rows,
      durationMinutes,
      highlights,
      permanentSwapSuggestions: swapSuggestions,
      planAdditions: planAdditions(activeWorkout, finishedPlanDay).map((a) => (a.planned ? a : { ...a, rowId: createId() })),
      nextUp: nextPlanDay
        ? {
            planDayName: nextPlanDay.name,
            weekday: week?.nextRecommendedWeekday,
          }
        : undefined,
      nextIncrease: increase ?? undefined,
    });
  }, [
    activeWorkout,
    appData.sessions,
    appData.setLogs,
    appData.exercisesById,
    appData.activePlanDays,
    appData.planDays,
    appData.settings,
    workoutGym,
    closeWorkout,
    dismissUndo,
    skipTimer,
  ]);

  const handleDiscardWorkout = useCallback(async () => {
    if (!activeWorkout) return;
    const prevSnapshot = activeWorkout;
    const { sessionId } = activeWorkout;
    let logIds: string[] = [];
    const mark = (isDeleted: boolean) =>
      db.transaction('rw', [db.workoutSessions, db.setLogs], async () => {
        const updatedAt = nowIso();
        if (isDeleted) {
          const logs = await db.setLogs.where('sessionId').equals(sessionId).toArray();
          logIds = logs.filter((l) => !l.isDeleted).map((l) => l.id);
        }
        await db.workoutSessions.update(sessionId, { isDeleted, updatedAt });
        for (const id of logIds) await db.setLogs.update(id, { isDeleted, updatedAt });
      });
    if (!(await closeWorkout(() => mark(true)))) return;
    skipTimer();
    setActiveWorkout(null);
    showUndo('Training verworfen', () => {
      setActiveWorkout(prevSnapshot);
      void writes.add(() => mark(false));
    });
  }, [activeWorkout, closeWorkout, skipTimer, showUndo, writes]);

  const handleSetExternalOverrideForDate = useCallback(
    (dateKey: string, intensity: ExternalIntensity | null) => setExternalForDate(dateKey, intensity),
    []
  );

  /** Another exercise takes this place in the plan. The weights of the old one mean nothing on it */
  const replaceInPlan = useCallback(
    async (planDayId: string, isMeant: (pe: PlanDayExercise) => boolean, replacementId: string) => {
      const day = await db.planDays.get(planDayId);
      const replacement = appData.exercisesById.get(replacementId);
      if (!day || !replacement) return;
      const lastWeight = (exerciseId: string, repMin: number) => {
        const logs = latestReferenceLogs({
          exerciseId,
          setLogs: appData.setLogs,
          sessionsById: appData.sessionsById,
        }).filter(wasLifted);
        return logs.length > 0 ? sharedWeight(logs, repMin) : undefined;
      };
      const exercises = day.exercises.map((pe, idx) => {
        if (!isMeant(pe)) return pe;
        const lifted = lastWeight(replacementId, pe.repMin);
        const to = lifted ?? startWeightKg(replacement);
        const { warmups, plannedForKg } = warmupsAfterSwap({
          from: appData.exercisesById.get(pe.exerciseId) ?? replacement,
          // In the plan the warm-ups belong to the weight that stands next to them, not to the one lifted by now
          old: { warmups: pe.warmupSets, plannedForKg: pe.initialWeightKg ?? lastWeight(pe.exerciseId, pe.repMin) ?? 0 },
          to: replacement,
          count: warmupCount(
            replacement,
            day.exercises.slice(0, idx).flatMap((b) => (b.targetSets > 0 ? appData.exercisesById.get(b.exerciseId) ?? [] : []))
          ),
        });
        return {
          ...pe,
          exerciseId: replacementId,
          defaultRestSec: replacement.defaultRestSec,
          initialWeightKg: to,
          startIsGuess: lifted === undefined,
          // None stored: those fitting its place in the day come by themselves, or none are wanted
          warmupSets:
            pe.warmupSets.length === 0
              ? []
              : warmupsForToday({
                  warmups, plannedForKg, todayKg: to, exercise: replacement, gymProfile: appData.activeGymProfile,
                }),
        };
      });
      await db.planDays.update(day.id, { exercises, updatedAt: nowIso() });
    },
    [appData.setLogs, appData.sessionsById, appData.exercisesById, appData.activeGymProfile]
  );

  const handleAcceptPermanentSwap = useCallback(
    async (plannedExerciseId: string, replacementExerciseId: string) => {
      if (!summary) return;
      await replaceInPlan(summary.planDayId, (pe) => pe.exerciseId === plannedExerciseId, replacementExerciseId);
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
    [summary, replaceInPlan]
  );

  /** One addition from the end of a workout, ticked or not. Reads the plan anew each time: a second tap adds nothing twice */
  const handleChangePlan = useCallback(
    (addition: PlanAddition, taken: boolean) => {
      const exercise = appData.exercisesById.get(addition.exerciseId);
      if (!summary || !exercise) return;
      const { planDayId } = summary;
      void writes.add(() =>
        db.transaction('rw', db.planDays, async () => {
          const day = await db.planDays.get(planDayId);
          if (!day) return;
          const exercises = taken ? withAddition(day.exercises, addition, exercise) : withoutAddition(day.exercises, addition);
          await db.planDays.update(planDayId, { exercises, updatedAt: nowIso() });
        })
      );
    },
    [summary, appData.exercisesById, writes]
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

  const handleSetDeloadWeek = useCallback(
    async (deloadWeek: DeloadWeek | undefined) => {
      const before = appData.settings?.deloadWeek;
      const save = (week: DeloadWeek | undefined) =>
        db.settings.update('default', { deloadWeek: week, updatedAt: nowIso() });
      await save(deloadWeek);
      showUndo(
        deloadWeek ? `Entlastung bis ${formatDayLabelDe(dateFromKey(deloadWeek.end))}` : 'Entlastung beendet',
        () => void save(before)
      );
    },
    [appData.settings, showUndo]
  );

  const handleMovePlanDayForWeek = useCallback(
    async (fromWeekday: number, targetWeekday: number) => {
      if (!appData.settings) return;
      const previousOverrides = appData.settings.weekScheduleOverrides;
      const week = {
        planDays: appData.activePlanDays,
        sessions: appData.sessions,
        settings: appData.settings,
        exercisesById: appData.exercisesById,
      };
      const before = buildWeekSchedule(week).slots;
      const movedDay = before.find((s) => s.weekday === fromWeekday)?.planDay;
      const occupant = before.find((s) => s.weekday === targetWeekday)?.planDay;
      if (!movedDay || fromWeekday === targetWeekday) return;
      await db.settings.update('default', {
        weekScheduleOverrides: movePlanDayForWeek({ ...week, fromWeekday, targetWeekday }),
        updatedAt: nowIso(),
      });
      const wdLabel = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][targetWeekday] ?? '';
      const message = occupant
        ? `${derivePlanDayShortLabel(movedDay)} und ${derivePlanDayShortLabel(occupant)} getauscht`
        : `${movedDay.name} auf ${wdLabel} verschoben`;
      showUndo(message, () => {
        void db.settings.update('default', {
          weekScheduleOverrides: previousOverrides,
          updatedAt: nowIso(),
        });
      });
    },
    [appData.settings, appData.activePlanDays, appData.sessions, appData.exercisesById, showUndo]
  );

  if (unreadable) {
    return (
      <main className="min-h-dvh bg-ground text-ink flex flex-col justify-center gap-6 px-4 max-w-md mx-auto">
        <h1 className="text-xl font-bold">Kilo kann gerade nicht auf deine Daten zugreifen.</h1>
        <p className="text-ink-2">Es wurde nichts geändert.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="btn-primary min-h-[60px] px-4"
        >
          Nochmal versuchen
        </button>
      </main>
    );
  }

  if (!seeded || !workoutLoaded || !appData.isReady || !appData.settings) {
    return (
      <div className="min-h-dvh bg-ground text-ink-2 flex items-center justify-center ">
        <span className="sr-only">{APP_CONFIG.name} lädt</span>
      </div>
    );
  }

  // Only on a phone nobody has used Kilo on yet. A workout that is running always comes first
  if (appData.settings.setupOpen && !activeWorkout && !summary) {
    return (
      <Layout viewKey="start" activeTab="today" onSelectTab={setActiveTab} hideBottomNav>
        <StartView
          exercises={appData.exercises}
          exercisesById={appData.exercisesById}
          gymProfile={appData.activeGymProfile}
          onOwnPlan={(firstDayId) => {
            setDayToFill(firstDayId);
            setActiveTab('plans');
          }}
        />
      </Layout>
    );
  }

  return (
    <Layout
      viewKey={activeWorkout ? 'workout' : summary ? 'summary' : settingsOpen ? 'settings' : activeTab}
      activeTab={activeTab}
      onSelectTab={(tab) => {
        setSettingsOpen(false);
        setDayToFill(undefined);
        setActiveTab(tab);
      }}
      hideBottomNav={Boolean(activeWorkout || summary || settingsOpen)}
      restOver={timer.justFinished}
    >
      {activeWorkout ? (
        <ActiveWorkoutView
          workout={activeWorkout}
          place={place}
          onPlace={changePlace}
          exercises={appData.exercises}
          exercisesById={appData.exercisesById}
          gymProfile={workoutGym}
          historicalExerciseIds={historicalExerciseIds}
          lastPerformanceByExerciseId={lastPerformanceByExerciseId}
          recordsToBeat={recordsToBeat}
          preferLowGrip={recoveryOverview.recentHardExternalLoad}
          timer={timer}
          onStartTimer={startTimer}
          onAdjustTimer={adjustTimer}
          onSkipTimer={skipTimer}
          onUpdateSet={handleUpdateSet}
          onSkipSets={handleSkipSets}
          onToggleSetComplete={handleToggleSetComplete}
          onCarryOver={handleCarryOver}
          onAddSet={handleAddSet}
          onRemoveSet={handleRemoveSet}
          onAddAdHocExercise={handleAddAdHocExercise}
          onRemoveWorkoutExercise={handleRemoveWorkoutExercise}
          onSwapExercise={handleSwapExercise}
          gymProfiles={appData.gymProfiles}
          onChangeGym={handleChangeGym}
          onNewGym={async (name) => handleChangeGym(await createGym(name), true)}
          onSaveDevice={(exercise, override) => void handleSaveDevice(exercise, override)}
          onPullForward={handlePullForward}
          onReorder={handleReorderExercises}
          onSavePinnedNote={handleSavePinnedNote}
          onFinishWorkout={handleFinishWorkout}
          onDiscardWorkout={handleDiscardWorkout}
        />
      ) : summary ? (
        <WorkoutSummaryView
          sessionId={summary.sessionId}
          planDays={appData.activePlanDays}
          sessions={appData.sessions}
          settings={appData.settings}
          planDayName={summary.planDayName}
          isDeload={summary.isDeload}
          rows={summary.rows}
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
          additions={summary.planAdditions}
          planned={appData.planDays.find((d) => d.id === summary.planDayId)?.exercises ?? []}
          onChangePlan={handleChangePlan}
          onDone={() => {
            setSummary(null);
            setActiveTab('today');
          }}
        />
      ) : settingsOpen ? (
        <SettingsView
          settings={appData.settings}
          exercises={appData.exercises}
          gymProfiles={appData.gymProfiles}
          planDayCount={appData.activePlanDays.length}
          onSelectGymProfile={handleSelectGymProfile}
          onBack={() => setSettingsOpen(false)}
          onShowUndo={showUndo}
        />
      ) : activeTab === 'today' ? (
        <TodayView
          key={clock.slice(0, 10)}
          clock={clock}
          settings={appData.settings}
          planDays={appData.activePlanDays}
          setsBySession={appData.setsBySession}
          activeGymProfile={appData.activeGymProfile}
          gymProfiles={appData.gymProfiles}
          exercisesById={appData.exercisesById}
          sessions={appData.sessions}
          setLogs={appData.setLogs}
          weaker={weaker}
          onSetDeloadWeek={handleSetDeloadWeek}
          onStartWorkout={handleStartWorkout}
          onPreview={previewOf}
          onSetExternalOverrideForDate={handleSetExternalOverrideForDate}
          onMovePlanDayForWeek={handleMovePlanDayForWeek}
          onSelectGymProfile={handleSelectGymProfile}
          onOpenSettings={() => setSettingsOpen(true)}
          onShowUndo={showUndo}
          onFillDay={(planDayId) => {
            setDayToFill(planDayId);
            setActiveTab('plans');
          }}
        />
      ) : activeTab === 'plans' ? (
        <PlansView
          plans={appData.plans}
          activePlan={appData.activePlan}
          planDays={appData.activePlanDays}
          allPlanDays={appData.planDays}
          exercises={appData.exercises}
          exercisesById={appData.exercisesById}
          settings={appData.settings}
          gymProfile={appData.activeGymProfile}
          setLogs={appData.setLogs}
          openDayId={dayToFill}
          onReplaceExercise={(day, pe, to) => void replaceInPlan(day.id, (p) => p.id === pe.id, to.id)}
          onSelectPlan={handleSelectPlan}
          onShowUndo={showUndo}
        />
      ) : (
        <ProgressView
          key={clock.slice(0, 10)}
          exercises={appData.exercises}
          exercisesById={appData.exercisesById}
          sessions={appData.sessions}
          sessionsById={appData.sessionsById}
          setLogs={appData.setLogs}
          settings={appData.settings}
          planDays={appData.activePlanDays}
          gymProfile={appData.activeGymProfile}
          gymProfiles={appData.gymProfiles}
          onShowUndo={showUndo}
        />
      )}

      <UndoBanner
        action={
          notStored || draftNotStored
            ? {
                id: 'not-stored',
                message: 'Noch nicht gespeichert. Ist der Speicher vom Handy voll?',
                label: 'Nochmal versuchen',
                onUndo: () => {
                  void writes.flush();
                  void draft.flush();
                },
              }
            : undoAction
        }
      />
    </Layout>
  );
}
