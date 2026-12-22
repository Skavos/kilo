import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { VolumeCorridorList } from '../../components/VolumeCorridorList';
import { db, nowIso } from '../../db/database';
import { tagStyle } from '../../design/tags';
import { analyzeExerciseTrend } from '../../engine/plateau';
import { buildExerciseProgression, formatE1rmDe, formatKgDe } from '../../engine/progression';
import { MAP_RESERVE, buildStrengthMap, weightForReps } from '../../engine/strengthMap';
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

export function ProgressView({
  exercisesById,
  sessions,
  sessionsById,
  setLogs,
  settings,
  planDays,
  dayOrder,
  gymProfile,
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
          />
        )}

        {area === 'muscles' && (
          <section aria-label="Muskeln">
            <p className="mb-5 leading-snug">
              Sätze in den letzten 7 Tagen.{' '}
              <span className="text-ink-2">
                10 bis 16 sind gut zum Wachsen. Wird ein Muskel nur mittrainiert, zählt der Satz halb.
              </span>
            </p>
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
          session={openSession}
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
}: Pick<
  ProgressViewProps,
  'exercisesById' | 'sessionsById' | 'setLogs' | 'planDays' | 'dayOrder' | 'gymProfile'
>) {
  const [selectedId, setSelectedId] = useState('');
  const [view, setView] = useState<'map' | 'time'>('map');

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
    () => new Map(trainedIds.map((id) => [id, analyzeExerciseTrend(id, setLogs, sessionsById)])),
    [trainedIds, setLogs, sessionsById]
  );
  const alerts = trainedIds.filter((id) => {
    const status = trends.get(id)!.status;
    return status === 'fatigue_regression' || status === 'stimulus_plateau';
  });

  const exId = trainedIds.includes(selectedId) ? selectedId : trainedIds[0];
  const exercise = exId ? exercisesById.get(exId) : undefined;
  const trend = exId ? trends.get(exId) : undefined;

  // The next planned set of this exercise, drawn as a dashed ring on the map
  const planned = useMemo(() => {
    if (!exercise || !trend || trend.points.length === 0) return undefined;
    const day = planDays.find((d) =>
      d.exercises.some((pe) => pe.exerciseId === exercise.id && pe.targetSets > 0)
    );
    const planExercise = day?.exercises.find((pe) => pe.exerciseId === exercise.id && pe.targetSets > 0);
    if (!day || !planExercise) return undefined;
    const lastId = trend.points[trend.points.length - 1].sessionId;
    const first = buildExerciseProgression({
      exercise,
      planExercise,
      lastSessionWorkLogs: setLogs
        .filter((l) => !l.isDeleted && l.setType === 'work' && l.sessionId === lastId && l.exerciseId === exercise.id)
        .sort((a, b) => a.setIndex - b.setIndex),
      gymProfile,
      isDeload: false,
    }).sets[0];
    return first ? { day, set: first } : undefined;
  }, [exercise, trend, planDays, setLogs, gymProfile]);

  if (!exercise || !trend || trend.points.length === 0) {
    return (
      <p className="text-[1.0625rem] leading-snug text-ink-2">
        Nach deinem ersten Training siehst du hier, wie deine Kraft wächst.
      </p>
    );
  }

  const weighted = trend.points.filter((p) => p.bestWeightKg > 0);
  // With added weight now and then the weighted sessions tell the story, otherwise repetitions do
  const byReps = weighted.length === 0;
  const target =
    planned && planned.set.weightKg > 0
      ? { weightKg: planned.set.weightKg, reps: planned.set.reps + planned.set.targetRir - MAP_RESERVE }
      : undefined;
  const map = byReps ? null : buildStrengthMap(trend.points, { target });

  const series = byReps
    ? trend.points.map((p) => ({ id: p.sessionId, dateUtc: p.dateUtc, value: p.bestReps }))
    : weighted.map((p) => ({ id: p.sessionId, dateUtc: p.dateUtc, value: p.bestE1rm }));
  // The comparison always covers what the picture below shows
  const first =
    map && view === 'map' ? { dateUtc: map.first.dateUtc, value: map.first.max } : series[0];
  const latest = series[series.length - 1];
  const diff = Math.round((latest.value - first.value) * 10) / 10;
  const unit = !byReps ? 'kg' : diff === 1 ? 'Wiederholung' : 'Wiederholungen';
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

      <div className="mt-5">
        <p className="cast text-[2.5rem] leading-none">
          {formatE1rmDe(latest.value)}
          <span className="text-[1.25rem]"> {byReps ? 'Wdh.' : 'kg'}</span>
        </p>
        <p className="mt-2 leading-snug text-ink-2">
          {byReps ? 'Bester Satz mit Eigengewicht' : 'Geschätztes Maximum für eine Wiederholung'}
          {series.length > 1 && diff > 0 && (
            <>
              , <span className="text-ink font-semibold">{`${formatE1rmDe(diff)}\u00A0${unit} mehr`}</span> als am{' '}
              {longDate(first.dateUtc)}
            </>
          )}
          .
        </p>
      </div>

      {hasAlert && trend.message && (
        <p className="mt-4 pl-3 border-l-[3px] border-ink leading-snug">{trend.message}</p>
      )}

      {map && series.length > 1 && (
        <div role="group" aria-label="Darstellung" className="mt-5 grid grid-cols-2 gap-1.5">
          {(['map', 'time'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`min-h-[48px] rounded-[3px] text-[0.9375rem] font-medium ${view === v ? 'seg-on' : 'seg-off'}`}
            >
              {v === 'map' ? 'Kraftlinien' : 'Zeitverlauf'}
            </button>
          ))}
        </div>
      )}

      <div className="mt-5">
        {map && (view === 'map' || series.length === 1) ? (
          <>
            <StrengthMapChart key={exercise.id} map={map} target={target} />
            <p className="mt-3 leading-snug text-ink-2">
              Je höher die Linie, desto mehr Kraft.
              {planned && target && (
                <>
                  {' '}
                  Der gestrichelte Kreis ist dein nächster Satz:{' '}
                  <span className="text-ink font-semibold tabular-nums">
                    {formatKgDe(target.weightKg)} kg × {planned.set.reps}
                  </span>
                  .
                </>
              )}
            </p>

            <h2 className="mt-7 font-bold text-[1.0625rem]">Das schaffst du etwa</h2>
            <dl className="mt-2 grid grid-cols-4 border-y border-line divide-x divide-line">
              {[5, 8, 10, 12].map((reps) => (
                <div key={reps} className="py-2.5 px-2 first:pl-0">
                  <dt className="text-[0.875rem] text-ink-2">{reps} Wdh.</dt>
                  <dd className="mt-0.5 font-bold tabular-nums whitespace-nowrap">
                    {Math.round(weightForReps(map.latest.max, reps))} kg
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-[0.9375rem] leading-snug text-ink-2">
              Grob geschätzt, mit 2 in Reserve.
            </p>
          </>
        ) : series.length > 1 ? (
          <TrendChart
            key={exercise.id}
            points={series}
            unit={byReps ? 'Wiederholungen' : 'kg'}
            label={byReps ? 'Bester Satz' : 'Geschätztes Maximum'}
          />
        ) : (
          <p className="text-ink-2">Ab dem zweiten Training siehst du hier eine Kurve.</p>
        )}
      </div>

      {otherAlerts.length > 0 && (
        <div className="mt-8">
          <h2 className="font-bold text-[1.0625rem]">Hier lohnt sich ein Blick</h2>
          <ul className="mt-2 border-t border-line divide-y divide-line">
            {otherAlerts.map((id) => (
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
                  <span className="text-[0.9375rem] text-ink-2 shrink-0">
                    {trends.get(id)!.status === 'fatigue_regression' ? 'lässt nach' : 'gleich geblieben'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
