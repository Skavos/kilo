import { useMemo, useState } from 'react';
import { Choice } from '../../components/Choice';
import { NameWithArrow } from '../../components/NameWithArrow';
import { Sheet } from '../../components/Sheet';
import { VolumeCorridorList } from '../../components/VolumeCorridorList';
import { db, nowIso } from '../../db/database';
import { pastDayDe } from '../../engine/dateLabel';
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
import { analyzeExerciseTrend, type ExerciseSessionPoint, type ExerciseTrendAnalysis } from '../../engine/plateau';
import { buildExerciseProgression, formatKgDe, isAssisted } from '../../engine/progression';
import { standingRecord } from '../../engine/records';
import { doneSetText } from '../../engine/setText';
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
  gymProfile?: GymProfile;
  gymProfiles: GymProfile[];
  onShowUndo: (message: string, onUndo: () => void) => void;
}

/** What of the strength page is chosen */
interface Shown {
  exerciseId: string;
  gymId: string;
  view: 'map' | 'time';
}

type Area = 'strength' | 'muscles' | 'weeks';
const AREAS: { value: Area; label: string }[] = [
  { value: 'strength', label: 'Kraft' },
  { value: 'muscles', label: 'Muskeln' },
  { value: 'weeks', label: 'Wochen' },
];

const longDate = (iso: string) => pastDayDe(new Date(iso));

const isAlert = ({ status }: ExerciseTrendAnalysis) => status === 'fatigue_regression' || status === 'stimulus_plateau';

const daysBetween = (a: string, b: string) =>
  (new Date(b).getTime() - new Date(a).getTime()) / 86_400_000;

export function ProgressView({
  exercisesById,
  sessions,
  sessionsById,
  setLogs,
  settings,
  planDays,
  gymProfile,
  gymProfiles,
  onShowUndo,
}: ProgressViewProps) {
  const [area, setArea] = useState<Area>('strength');
  // Kept here, so that a look at the weeks does not lose the exercise
  const [shown, setShown] = useState<Shown>({ exerciseId: '', gymId: '', view: 'time' });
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
    <div className="flex flex-col pb-6">
      <h1 className="sr-only">Fortschritt</h1>
      <div className="px-4 pt-safe">
        <Choice label="Bereich" value={area} options={AREAS} onChange={setArea} />
      </div>

      <div className="px-4 pt-4">
        {area === 'strength' && (
          <Strength
            exercisesById={exercisesById}
            sessionsById={sessionsById}
            setLogs={setLogs}
            planDays={planDays}
            gymProfile={gymProfile}
            gymProfiles={gymProfiles}
            shown={shown}
            onShow={(patch) => setShown((was) => ({ ...was, ...patch }))}
          />
        )}

        {area === 'muscles' && (
          <section aria-label="Muskeln">
            <h2 className="mb-4 text-ink-2">Sätze in den letzten 7 Tagen</h2>
            <VolumeCorridorList items={weeklyVolume} emptyText="In den letzten 7 Tagen keine Sätze." />
          </section>
        )}

        {area === 'weeks' && (
          <section aria-label="Wochen">
            <WeekRack
              sessions={sessions}
              setLogs={setLogs}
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
  gymProfile,
  gymProfiles,
  shown: { exerciseId: selectedId, gymId: selectedGymId, view },
  onShow,
}: Pick<
  ProgressViewProps,
  'exercisesById' | 'sessionsById' | 'setLogs' | 'planDays' | 'gymProfile' | 'gymProfiles'
> & { shown: Shown; onShow: (patch: Partial<Shown>) => void }) {
  const [picking, setPicking] = useState(false);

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
  const alerts = trainedIds.filter((id) => isAlert(trends.get(id)!));

  // Only failed attempts or only deload weeks: nothing to show yet, so it is never the first one
  const exId = trainedIds.includes(selectedId)
    ? selectedId
    : (trainedIds.find((id) => trends.get(id)!.points.length > 0) ?? trainedIds[0]);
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
  const record = useMemo(
    () => exercise && standingRecord({ exercise, setLogs, sessionsById, gymProfileId: gymId }),
    [exercise, setLogs, sessionsById, gymId]
  );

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
    return first ? { set: first } : undefined;
  }, [exercise, trend, planDays, setLogs, sessionsById, gym]);

  if (!exercise || !trend) {
    return (
      <p className="text-[1.0625rem] leading-snug text-ink-2">
        Nach deinem ersten Training siehst du hier, wie deine Kraft wächst.
      </p>
    );
  }

  /** From the list below the chart: what is said there is about the gym of the last time */
  const pick = (exerciseId: string, gymOfAlert?: '') => {
    onShow({ exerciseId, ...(gymOfAlert === undefined ? {} : { gymId: gymOfAlert }) });
    setPicking(false);
    window.scrollTo({ top: 0 });
  };
  const head = (
    <>
      <h2 className="cast text-[min(1.55rem,7.4vw)] leading-[1.15]">
        <button
          type="button"
          aria-label={`${exercise.name}. Andere Übung wählen`}
          aria-expanded={picking}
          onClick={() => setPicking(true)}
          className="plain min-h-[48px] py-1 text-left break-words hyphens-auto"
        >
          <NameWithArrow name={exercise.name} />
        </button>
      </h2>
      {gymIds.length > 1 && (
        <Choice
          label="Studio wählen"
          value={gymId}
          options={gymIds.map((id) => ({ value: id, label: gymName(id, gymProfiles) }))}
          onChange={(id) => onShow({ gymId: id })}
          className="mt-2"
        />
      )}
    </>
  );
  const picker = picking && (
    <Sheet title="Übung wählen" onClose={() => setPicking(false)}>
      <ul className="px-4 pb-4">
        {trainedIds.map((id) => (
          <li key={id}>
            <button
              type="button"
              aria-current={id === exercise.id ? 'true' : undefined}
              onClick={() => pick(id)}
              className={`w-full min-h-[54px] py-2 text-left text-[1.0625rem] leading-tight ${id === exercise.id ? 'font-bold' : 'text-ink-2'}`}
            >
              {exercisesById.get(id)?.name}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );

  if (trend.points.length === 0) {
    return (
      <section aria-label="Kraft">
        {head}
        <p className="mt-4 leading-snug text-ink-2">
          Noch kein Satz, der hier zählt. Fehlversuche und Entlastung stehen bei „Wochen“.
        </p>
        {picker}
      </section>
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

  const valueOf = (p: ExerciseSessionPoint) => (byHelp ? p.bestWeightKg : byReps ? p.bestReps : p.bestE1rm);
  const series = (byHelp || byReps ? trend.points : weighted).map((p) => ({
    id: p.sessionId,
    dateUtc: p.dateUtc,
    value: valueOf(p),
    done: doneSetText({ weightKg: p.bestWeightKg, reps: p.bestReps, rir: p.bestRir }, exercise.isBodyweight, isAssisted(exercise)),
  }));
  // The comparison always covers what the picture below shows
  const showMap = map !== null && (view === 'map' || series.length === 1);
  const first =
    showMap ? { dateUtc: map.first.dateUtc, value: map.first.max } : series[0];
  const drawn = byHelp || byReps ? trend.points : weighted;
  const latestPoint = drawn[drawn.length - 1];
  const firstPoint = drawn.find((p) => p.dateUtc === first.dateUtc) ?? drawn[0];
  const showsWeight = latestPoint.bestWeightKg > 0;
  const setText = (weightKg: number, reps: number) => doneSetText({ weightKg, reps }, weightKg === 0, isAssisted(exercise));
  const latest = series[series.length - 1];
  const diff = Math.round(latest.value) - Math.round(first.value);
  // Within two weeks a jump is finding the right weight, not strength: no claim before that
  const showGain = diff > 0 && daysBetween(first.dateUtc, latest.dateUtc) >= 14;
  const otherAlerts = alerts.filter((id) => id !== exercise.id);

  const unit = byReps ? 'Wdh.' : 'kg';

  return (
    <section aria-label="Kraft">
      {head}

      {/* What was really lifted comes first, the estimate only names the curve below */}
      <p className="digits mt-3 text-[min(3.9rem,17vw)] leading-none">
        {showsWeight && (
          <span className="whitespace-nowrap">
            {formatKgDe(latestPoint.bestWeightKg)}
            <span className="ml-[0.25em] mr-[0.25em] text-[0.42em] font-normal tracking-normal text-ink-2">
              {isAssisted(exercise) ? 'kg Hilfe' : 'kg'}
            </span>
          </span>
        )}
        <span className="whitespace-nowrap">
          {showsWeight && <span className="mr-[0.12em] text-[0.6em] font-normal text-ink-2">×</span>}
          {latestPoint.bestReps}
          {!showsWeight && <span className="ml-[0.25em] text-[0.42em] font-normal tracking-normal text-ink-2">Wdh.</span>}
        </span>
      </p>
      <p className="mt-2 text-ink-2">
        Bester Satz am {longDate(latestPoint.dateUtc)}
        {latestPoint.bestRir !== undefined && `, ${latestPoint.bestRir >= 3 ? '3+' : latestPoint.bestRir} in Reserve`}
      </p>
      {(firstPoint !== latestPoint || planned) && (
        <dl className="mt-4 grid gap-1.5 text-[1.0625rem]">
          {firstPoint !== latestPoint && (
            <div className="flex flex-wrap justify-between gap-x-4">
              <dt className="text-ink-2">Am {longDate(firstPoint.dateUtc)}</dt>
              <dd className="ml-auto font-bold tabular-nums">{setText(firstPoint.bestWeightKg, firstPoint.bestReps)}</dd>
            </div>
          )}
          {planned && (
            <div className="flex flex-wrap justify-between gap-x-4">
              <dt className="text-ink-2">Nächstes Mal</dt>
              <dd className="ml-auto font-bold tabular-nums">{setText(planned.set.weightKg, planned.set.reps)}</dd>
            </div>
          )}
        </dl>
      )}

      {isAlert(trend) && trend.message && <p className="mt-3 font-semibold leading-snug">{trend.message}</p>}

      <div className="mt-7">
        {!byHelp && !byReps && (
          <p className="mb-2 flex flex-wrap justify-between gap-x-4 text-ink-2">
            <span>Geschätztes Maximum</span>
            <span className="ml-auto tabular-nums">
              {Math.round(latest.value)}&nbsp;kg
              {showGain && (
                <>
                  {', '}
                  <strong className="text-ink">+{diff}&nbsp;kg</strong>
                </>
              )}
            </span>
          </p>
        )}
        {showMap ? (
          <StrengthMapChart key={exercise.id} map={map} target={target} targetReps={planned?.set.reps} />
        ) : series.length > 1 ? (
          <TrendChart
            key={exercise.id}
            points={series}
            unit={unit}
            estimated={!byHelp && !byReps}
            label={byHelp ? 'Hilfe' : byReps ? 'Bester Satz' : 'Geschätztes Maximum'}
          />
        ) : (
          <p className="text-ink-2">Ab dem zweiten Training siehst du hier eine Kurve.</p>
        )}
      </div>

      {map && series.length > 1 && (
        <Choice
          label="Darstellung"
          value={showMap ? 'map' : 'time'}
          options={[
            { value: 'time' as const, label: 'Zeitverlauf' },
            { value: 'map' as const, label: 'Kraftlinien' },
          ]}
          onChange={(v) => onShow({ view: v })}
          className="mt-4"
        />
      )}

      {record && (
        <p className="mt-5 flex flex-wrap items-baseline justify-between gap-x-4">
          <span>
            <strong className="text-gold">Rekord</strong>
            <span className="text-ink-2"> {longDate(record.dateUtc)}</span>
          </span>
          <strong className="cast ml-auto text-[1.3rem] whitespace-nowrap text-gold">
            {formatKgDe(record.set.weightKg)}&nbsp;kg{isAssisted(exercise) ? ' Hilfe' : ''}
          </strong>
        </p>
      )}

      {otherAlerts.length > 0 && (
        <div className="mt-6">
          <h3 className="text-ink-2">Zuletzt kein Fortschritt</h3>
          <ul>
            {otherAlerts.slice(0, 3).map((id) => (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => pick(id, '')}
                  className="w-full min-h-[52px] py-2 flex items-center justify-between gap-3 text-left"
                >
                  <span className="min-w-0 font-semibold leading-snug">{exercisesById.get(id)?.name}</span>
                  {trends.get(id)!.status === 'fatigue_regression' && (
                    <span className="text-[0.9375rem] text-ink-2 shrink-0">lässt nach</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {picker}
    </section>
  );
}
