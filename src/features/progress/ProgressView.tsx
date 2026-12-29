import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { VolumeCorridorList } from '../../components/VolumeCorridorList';
import { db, nowIso } from '../../db/database';
import { tagStyle } from '../../design/tags';
import {
  comparableLogs,
  dependsOnGym,
  gymName,
  gymOfLogs,
  gymsOfExercise,
  latestReferenceLogs,
  ownHistoryDayId,
  trainingBreakDays,
} from '../../engine/lastSession';
import { analyzeExerciseTrend } from '../../engine/plateau';
import { buildExerciseProgression, formatKgDe, isAssisted } from '../../engine/progression';
import { MAP_RESERVE, buildStrengthMap } from '../../engine/strengthMap';
import { computeTrailing7DayVolume, isSecondaryMuscleGroup } from '../../engine/volume';
import type { AppSettings, Exercise, GymProfile, PlanDay, SetLog, WorkoutSession } from '../../types/domain';
import { SessionSheet } from './SessionSheet';
import { StrengthMapChart } from './StrengthMapChart';
import { TrendChart } from './TrendChart';
import { WeekRack } from './WeekRack';

interface ProgressViewProps {
  exercises: Exercise[];
  exercisesById: Map<string, Exercise>;
  sessions: WorkoutSession[];
  sessionsById: Map<string, WorkoutSession>;
  setLogs: SetLog[];
  settings: AppSettings;
  planDays: PlanDay[];
  dayOrder: Map<string, number>;
  gymProfile?: GymProfile;
  gymProfiles: GymProfile[];
  onShowUndo: (message: string, onUndo: () => void) => void;
}

type Area = 'strength' | 'muscles' | 'weeks';
const AREAS: { id: Area; label: string }[] = [
  { id: 'strength', label: 'Kraft' },
  { id: 'muscles', label: 'Muskeln' },
  { id: 'weeks', label: 'Wochen' },
];

const longDate = (iso: string) =>
  new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long' }).format(new Date(iso));

const daysBetween = (a: string, b: string) =>
  (new Date(b).getTime() - new Date(a).getTime()) / 86_400_000;

export function ProgressView({
  exercisesById,
  sessions,
  sessionsById,
  setLogs,
  settings,
  planDays,
  dayOrder,
  gymProfile,
  gymProfiles,
  onShowUndo,
}: ProgressViewProps) {
  const [area, setArea] = useState<Area>('strength');
  const [openSession, setOpenSession] = useState<WorkoutSession | null>(null);

  const weeklyVolume = useMemo(
    () => computeTrailing7DayVolume(sessions, setLogs, exercisesById),
    [sessions, setLogs, exercisesById]
  );

  const handleDeleteSession = async (sessionId: string) => {
    const ts = nowIso();
    const logs = await db.setLogs.where('sessionId').equals(sessionId).toArray();
    const activeLogIds = logs.filter((l) => !l.isDeleted).map((l) => l.id);
    const setDeleted = (isDeleted: boolean, updatedAt: string) =>
      db.transaction('rw', [db.workoutSessions, db.setLogs], async () => {
        await db.workoutSessions.update(sessionId, { isDeleted, updatedAt });
        for (const id of activeLogIds) await db.setLogs.update(id, { isDeleted, updatedAt });
      });
    await setDeleted(true, ts);
    setOpenSession(null);
    onShowUndo('Gelöscht', () => void setDeleted(false, nowIso()));
  };

  return (
    <div className="flex flex-col pb-8">
      <header className="px-4 pt-safe">
        <h1 className="cast text-[min(1.625rem,8.6vw)] leading-none min-h-[48px] flex items-center">Fortschritt</h1>
        <div role="group" aria-label="Bereich" className="mt-1 grid grid-cols-3 gap-1.5">
          {AREAS.map((a) => (
            <button
              key={a.id}
              type="button"
              aria-pressed={area === a.id}
              onClick={() => setArea(a.id)}
              className={`min-h-[48px] rounded-[3px] text-[min(1rem,4.6vw)] font-medium ${area === a.id ? 'seg-on' : 'seg-off'}`}
            >
              {a.label}
            </button>
          ))}
        </div>
      </header>

      <div className="px-4 pt-6">
        {area === 'strength' && (
          <Strength
            exercisesById={exercisesById}
            sessionsById={sessionsById}
            setLogs={setLogs}
            planDays={planDays}
            dayOrder={dayOrder}
            gymProfile={gymProfile}
            gymProfiles={gymProfiles}
          />
        )}

        {area === 'muscles' && (
          <section aria-label="Muskeln">
            <h2 className="mb-5 font-bold text-[1.0625rem]">Sätze in den letzten 7 Tagen</h2>
            <VolumeCorridorList items={weeklyVolume} emptyText="In den letzten 7 Tagen keine Sätze." />
          </section>
        )}

        {area === 'weeks' && (
          <section aria-label="Wochen">
            <WeekRack
              sessions={sessions}
              setLogs={setLogs}
              dayOrder={dayOrder}
              weeklyTarget={settings.weeklyGymTarget}
              externalLabel={settings.externalLoadLabel}
              onOpenSession={setOpenSession}
            />
          </section>
        )}
      </div>

      {openSession && (
        <SessionSheet
          session={sessionsById.get(openSession.id) ?? openSession}
          gymProfiles={gymProfiles}
          onChangeGym={(gymProfileId) =>
            void db.workoutSessions.update(openSession.id, { gymProfileId, updatedAt: nowIso() })
          }
          logs={setLogs.filter((l) => !l.isDeleted && l.sessionId === openSession.id)}
          exercisesById={exercisesById}
          externalLabel={settings.externalLoadLabel}
          onDelete={() => void handleDeleteSession(openSession.id)}
          onClose={() => setOpenSession(null)}
        />
      )}
    </div>
  );
}

function Strength({
  exercisesById,
  sessionsById,
  setLogs,
  planDays,
  dayOrder,
  gymProfile,
  gymProfiles,
}: Pick<
  ProgressViewProps,
  'exercisesById' | 'sessionsById' | 'setLogs' | 'planDays' | 'dayOrder' | 'gymProfile' | 'gymProfiles'
>) {
  const [selectedId, setSelectedId] = useState('');
  const [selectedGymId, setSelectedGymId] = useState('');
  const [view, setView] = useState<'map' | 'time'>('time');

  // Big lifts first (a meaningful default), then by number of sets
  const trainedIds = useMemo(() => {
    const counts = new Map<string, number>();
    for (const log of setLogs) {
      if (log.isDeleted || log.setType !== 'work' || !exercisesById.has(log.exerciseId)) continue;
      counts.set(log.exerciseId, (counts.get(log.exerciseId) ?? 0) + 1);
    }
    const rank = (id: string) => {
      const ex = exercisesById.get(id)!;
      if (isSecondaryMuscleGroup(ex.primaryMuscle)) return 2;
      return ex.isCompound && !ex.isBodyweight ? 0 : 1;
    };
    return Array.from(counts.keys()).sort(
      (a, b) => rank(a) - rank(b) || counts.get(b)! - counts.get(a)!
    );
  }, [setLogs, exercisesById]);

  const trends = useMemo(
    () =>
      new Map(
        trainedIds.map((id) => {
          const logs = comparableLogs(exercisesById.get(id)!, setLogs, sessionsById);
          return [id, analyzeExerciseTrend(id, logs, sessionsById, new Date())];
        })
      ),
    [trainedIds, setLogs, sessionsById, exercisesById]
  );
  const alerts = trainedIds.filter((id) => {
    const status = trends.get(id)!.status;
    return status === 'fatigue_regression' || status === 'stimulus_plateau';
  });

  const exId = trainedIds.includes(selectedId) ? selectedId : trainedIds[0];
  const exercise = exId ? exercisesById.get(exId) : undefined;
  // The same machine exercise in two gyms is two curves. Otherwise the choice is not there
  const gymIds = useMemo(
    () => (exercise ? gymsOfExercise(exercise, setLogs, sessionsById) : []),
    [exercise, setLogs, sessionsById]
  );
  const gymId = gymIds.includes(selectedGymId) ? selectedGymId : gymIds[0];
  const trend = useMemo(() => {
    if (!exercise || gymId === gymIds[0]) return exId ? trends.get(exId) : undefined;
    return analyzeExerciseTrend(exercise.id, comparableLogs(exercise, setLogs, sessionsById, gymId), sessionsById, new Date());
  }, [exercise, exId, gymId, gymIds, trends, setLogs, sessionsById]);

  const gym = gymProfiles.find((g) => g.id === gymId) ?? gymProfile;

  // The next planned set of this exercise, drawn as a dashed ring on the map
  const planned = useMemo(() => {
    if (!exercise || !trend || trend.points.length === 0) return undefined;
    const day = planDays.find((d) =>
      d.exercises.some((pe) => pe.exerciseId === exercise.id && pe.targetSets > 0)
    );
    const planExercise = day?.exercises.find((pe) => pe.exerciseId === exercise.id && pe.targetSets > 0);
    if (!day || !planExercise) return undefined;
    const lastLogs = latestReferenceLogs({
      exerciseId: exercise.id,
      setLogs,
      sessionsById,
      planDayId: ownHistoryDayId(exercise.id, day.id, planDays),
      gymProfileId: dependsOnGym(exercise) ? gym?.id : undefined,
    });
    const first = buildExerciseProgression({
      exercise,
      planExercise,
      lastSessionWorkLogs: lastLogs,
      gymProfile: gym,
      isDeload: false,
      breakDays: trainingBreakDays(lastLogs, sessionsById),
      ...gymOfLogs(lastLogs, sessionsById, exercise, gym?.id),
    }).sets[0];
    return first ? { day, set: first } : undefined;
  }, [exercise, trend, planDays, setLogs, sessionsById, gym]);

  if (!exercise || !trend || trend.points.length === 0) {
    return (
      <p className="text-[1.0625rem] leading-snug text-ink-2">
        Nach deinem ersten Training siehst du hier, wie deine Kraft wächst.
      </p>
    );
  }

  // A machine that helps: the help tells the story, and once that stays the same the repetitions do
  const byHelp = isAssisted(exercise) && new Set(trend.points.map((p) => p.bestWeightKg)).size > 1;
  const weighted = trend.points.filter((p) => p.bestWeightKg > 0);
  // With added weight now and then the weighted sessions tell the story, otherwise repetitions do
  const byReps = !byHelp && (weighted.length === 0 || isAssisted(exercise));
  const target =
    planned && planned.set.weightKg > 0 && !isAssisted(exercise)
      ? { weightKg: planned.set.weightKg, reps: planned.set.reps + planned.set.targetRir - MAP_RESERVE }
      : undefined;
  const map = byReps || byHelp ? null : buildStrengthMap(trend.points, { target });

  const series = byHelp
    ? trend.points.map((p) => ({ id: p.sessionId, dateUtc: p.dateUtc, value: p.bestWeightKg }))
    : byReps
    ? trend.points.map((p) => ({ id: p.sessionId, dateUtc: p.dateUtc, value: p.bestReps }))
    : weighted.map((p) => ({ id: p.sessionId, dateUtc: p.dateUtc, value: p.bestE1rm }));
  // The comparison always covers what the picture below shows
  const showMap = map !== null && (view === 'map' || series.length === 1);
  const first =
    showMap ? { dateUtc: map.first.dateUtc, value: map.first.max } : series[0];
  const latest = series[series.length - 1];
  const diff = byHelp ? first.value - latest.value : Math.round(latest.value) - Math.round(first.value);
  // Within two weeks a jump is finding the right weight, not strength: no claim before that
  const showGain = diff > 0 && daysBetween(first.dateUtc, latest.dateUtc) >= 14;
  const hasAlert = alerts.includes(exercise.id);
  const otherAlerts = alerts.filter((id) => id !== exercise.id);

  return (
    <section
      aria-label="Kraft"
      style={tagStyle(planned ? dayOrder.get(planned.day.id) : undefined)}
    >
      <label className="relative block">
        <span className="sr-only">Übung wählen</span>
        <select
          value={exercise.id}
          onChange={(e) => setSelectedId(e.target.value)}
          className="appearance-none w-full min-h-[52px] pr-10 bg-ground border-b-2 border-steel text-[1.1875rem] font-bold truncate"
        >
          {trainedIds.map((id) => (
            <option key={id} value={id}>
              {exercisesById.get(id)?.name}
            </option>
          ))}
        </select>
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-1 top-3.5 w-6 h-6 text-ink-2" />
      </label>
      {gymIds.length > 1 && (
        <label className="relative block">
          <span className="sr-only">Studio wählen</span>
          <select
            value={gymId}
            onChange={(e) => setSelectedGymId(e.target.value)}
            className="appearance-none w-full min-h-[48px] pr-10 bg-ground text-[1rem] text-ink-2 truncate"
          >
            {gymIds.map((id) => (
              <option key={id} value={id}>
                {gymName(id, gymProfiles)}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-1.5 top-3.5 w-5 h-5 text-ink-2" />
        </label>
      )}

      <div className="mt-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div>
          <p className="cast text-[2.5rem] leading-none whitespace-nowrap">
            {byHelp ? formatKgDe(latest.value) : Math.round(latest.value)}
            <span className="text-[1.25rem]"> {byReps ? 'Wdh.' : 'kg'}</span>
          </p>
          <p className="mt-2 text-[0.9375rem] text-ink-2">{byHelp ? 'Hilfe, weniger ist schwerer' : byReps ? 'bester Satz' : 'geschätztes Maximum'}</p>
        </div>
        {showGain && (
          <div className="text-right">
            <p className="text-[1.1875rem] font-bold leading-tight tabular-nums whitespace-nowrap">
              {byHelp ? `${formatKgDe(diff)} kg weniger` : `+${diff} ${byReps ? 'Wdh.' : 'kg'}`}
            </p>
            <p className="mt-1 text-[0.9375rem] text-ink-2">seit {longDate(first.dateUtc)}</p>
          </div>
        )}
      </div>

      {hasAlert && trend.message && (
        <p className="mt-4 pl-3 border-l-[3px] border-ink leading-snug">{trend.message}</p>
      )}

      <div className="mt-5">
        {showMap ? (
          <StrengthMapChart key={exercise.id} map={map} target={target} targetReps={planned?.set.reps} />
        ) : series.length > 1 ? (
          <TrendChart
            key={exercise.id}
            points={series}
            unit={byReps ? 'Wdh.' : 'kg'}
            label={byHelp ? 'Hilfe' : byReps ? 'Bester Satz' : 'Geschätztes Maximum'}
          />
        ) : (
          <p className="text-ink-2">Ab dem zweiten Training siehst du hier eine Kurve.</p>
        )}
      </div>

      {map && series.length > 1 && (
        <button
          type="button"
          onClick={() => setView(showMap ? 'time' : 'map')}
          className="btn-text mt-1 min-h-[48px] text-[0.9375rem]"
        >
          {showMap ? 'Als Zeitverlauf zeigen' : 'Als Kraftlinien zeigen'}
        </button>
      )}

      {otherAlerts.length > 0 && (
        <div className="mt-8">
          <h2 className="font-bold text-[1.0625rem]">Zuletzt kein Fortschritt</h2>
          <ul className="mt-2 border-t border-line divide-y divide-line">
            {otherAlerts.slice(0, 3).map((id) => (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(id);
                    window.scrollTo({ top: 0 });
                  }}
                  className="w-full min-h-[56px] py-2 flex items-center justify-between gap-3 text-left"
                >
                  <span className="min-w-0 leading-snug">{exercisesById.get(id)?.name}</span>
                  {trends.get(id)!.status === 'fatigue_regression' && (
                    <span className="text-[0.9375rem] text-ink-2 shrink-0">lässt nach</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
