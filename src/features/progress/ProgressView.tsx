import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Choice } from '../../components/Choice';
import { ExerciseName } from '../../components/ExerciseName';
import { Gain } from '../../components/Gain';
import { SetValue } from '../../components/SetValue';
import { MIN as ENOUGH_SETS, VolumeCorridorList } from '../../components/VolumeCorridorList';
import { PageHead } from '../../components/PageHead';
import { Glyph } from '../../design/Glyph';
import { pastDayDe } from '../../engine/dateLabel';
import { isDeloadDay } from '../../engine/deload';
import { toLocalDateKey } from '../../engine/externalLoad';
import { comparableLogs, gymName, gymsOfExercise } from '../../engine/lastSession';
import { plannedSets } from '../../engine/nextSets';
import { analyzeExerciseTrend, type ExerciseTrendAnalysis } from '../../engine/plateau';
import { gainSinceStart, isLongEnough, progressSeries } from '../../engine/progressSeries';
import { formatKgDe, isAssisted } from '../../engine/progression';
import { standingRecord } from '../../engine/records';
import { doneSetText } from '../../engine/setText';
import { computeTrailing7DayVolume, type MuscleVolumeSummary } from '../../engine/volume';
import { buildWeekHistory, type WeekHistoryRow } from '../../engine/weekHistory';
import { nextWorkoutWith } from '../../engine/weekSchedule';
import type { AppSettings, Exercise, GymProfile, PlanDay, SetLog, WorkoutSession } from '../../types/domain';
import { useBack } from '../../hooks/useBack';
import { SessionSheet } from './SessionSheet';
import { Spark } from './Spark';
import { TrendChart } from './TrendChart';
import { WeekRack } from './WeekRack';
import { columnHeight } from './YearBar';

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

/** What is open behind the overview. Nothing: the overview itself */
type Open = { page: 'weeks' | 'muscles' } | { page: 'exercise'; exerciseId: string; gymId: string };

const longDate = (iso: string) => pastDayDe(new Date(iso));

const setText = (weightKg: number, reps: number, isHelp: boolean) => doneSetText({ weightKg, reps }, weightKg === 0, isHelp);

const isAlert = ({ status }: ExerciseTrendAnalysis) => status === 'falling' || status === 'standing_still';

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
  const [open, setOpen] = useState<Open | null>(null);
  const [openSession, setOpenSession] = useState<WorkoutSession | null>(null);
  // Back from one of them to the overview, where it was left
  const overviewAt = useRef(0);
  const show = (to: Open) => {
    overviewAt.current = window.scrollY;
    setOpen(to);
  };
  const back = () => setOpen(null);
  useBack(Boolean(open), back);
  const isOpen = Boolean(open);
  const [wasOpen, setWasOpen] = useState(false);
  useLayoutEffect(() => {
    if (isOpen || wasOpen) window.scrollTo(0, isOpen ? 0 : overviewAt.current);
    setWasOpen(isOpen);
  }, [isOpen, wasOpen]);

  const weeklyVolume = useMemo(
    () => computeTrailing7DayVolume(sessions, setLogs, exercisesById),
    [sessions, setLogs, exercisesById]
  );
  const weeks = useMemo(() => buildWeekHistory(sessions, setLogs), [sessions, setLogs]);

  // In the order of the plan, as everywhere else. What is no longer in it comes after that, by name
  const trainedIds = useMemo(() => {
    const trained = new Set(
      setLogs.filter((l) => !l.isDeleted && l.setType === 'work' && exercisesById.has(l.exerciseId)).map((l) => l.exerciseId)
    );
    const planned = planDays.flatMap((d) =>
      [...d.exercises].sort((a, b) => a.orderIndex - b.orderIndex).map((pe) => pe.exerciseId)
    );
    const nameOf = (id: string) => exercisesById.get(id)!.name;
    const others = [...trained].sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'de'));
    return [...new Set([...planned.filter((id) => trained.has(id)), ...others])];
  }, [setLogs, exercisesById, planDays]);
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

  const exercise = open?.page === 'exercise' ? exercisesById.get(open.exerciseId) : undefined;
  return (
    <div className="flex flex-col pb-6">
      {open?.page === 'exercise' && exercise ? (
        <Strength
          key={exercise.id}
          exercise={exercise}
          exercisesById={exercisesById}
          sessions={sessions}
          sessionsById={sessionsById}
          setLogs={setLogs}
          settings={settings}
          planDays={planDays}
          gymProfile={gymProfile}
          gymProfiles={gymProfiles}
          gymId={open.gymId}
          onGym={(gymId) => setOpen({ ...open, gymId })}
          onBack={back}
        />
      ) : open?.page === 'muscles' ? (
        <>
          <PageHead title="Muskeln" sub="Sätze in den letzten 7 Tagen" onBack={back} />
          <section aria-label="Muskeln" className="px-4 pt-3">
            <div className="tile px-4 py-4">
              <VolumeCorridorList items={weeklyVolume} emptyText="In den letzten 7 Tagen keine Sätze." />
            </div>
          </section>
        </>
      ) : open?.page === 'weeks' ? (
        <>
          <PageHead title="Trainings" onBack={back} />
          <section aria-label="Wochen" className="px-4 pt-3">
            <WeekRack rows={weeks} externalLabel={settings.externalLoadLabel} onOpenSession={setOpenSession} />
          </section>
        </>
      ) : (
        <Overview
          trainedIds={trainedIds}
          trends={trends}
          exercisesById={exercisesById}
          planDays={planDays}
          weeks={weeks}
          volume={weeklyVolume}
          onShow={show}
        />
      )}

      {openSession && (
        <SessionSheet
          session={sessionsById.get(openSession.id) ?? openSession}
          gymProfiles={gymProfiles}
          setLogs={setLogs}
          exercisesById={exercisesById}
          planDays={planDays}
          externalLabel={settings.externalLoadLabel}
          onShowUndo={onShowUndo}
          onClose={() => setOpenSession(null)}
        />
      )}
    </div>
  );
}

/** Everything at a glance: how often, which muscles, and every exercise with the way it has come. Each leads further */
function Overview({
  trainedIds,
  trends,
  exercisesById,
  planDays,
  weeks,
  volume,
  onShow,
}: {
  trainedIds: string[];
  trends: Map<string, ExerciseTrendAnalysis>;
  exercisesById: Map<string, Exercise>;
  planDays: PlanDay[];
  weeks: WeekHistoryRow[];
  volume: MuscleVolumeSummary[];
  onShow: (to: Open) => void;
}) {
  const workouts = weeks.reduce((n, w) => n + w.gymCount, 0);
  const inPlan = new Set(planDays.flatMap((d) => d.exercises.map((pe) => pe.exerciseId)));
  const isOld = (id: string) => !inPlan.has(id);
  const groups = [
    { title: 'Übungen', ids: trainedIds.filter((id) => !isOld(id)) },
    { title: trainedIds.every(isOld) ? 'Übungen' : 'Früher trainiert', ids: trainedIds.filter(isOld) },
  ].filter((g) => g.ids.length > 0);
  const main = volume.filter((v) => v.tier === 'main');
  // Every set counts once here, for the muscle it is meant for
  const sets = volume.reduce((n, v) => n + v.directSets, 0);
  return (
    <>
      <PageHead title="Fortschritt" />
      <div className="px-4 pt-3 grid grid-cols-1 gap-2.5">
        {weeks.length > 0 && (
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8em),1fr))] gap-2.5">
            <OverviewTile
              title="Trainings"
              count={workouts}
              unit="insgesamt"
              columns={weeks
                .slice(0, 12)
                .reverse()
                .map((w) => columnHeight(w.gymCount))}
              places={12}
              onOpen={() => onShow({ page: 'weeks' })}
            />
            <OverviewTile
              title="Muskeln"
              count={Math.round(sets)}
              unit="Sätze in 7 Tagen"
              columns={main.map((v) => v.sets / ENOUGH_SETS)}
              places={Math.max(8, main.length)}
              onOpen={() => onShow({ page: 'muscles' })}
            />
          </div>
        )}
        {trainedIds.length === 0 ? (
          <p className="tile px-4 py-4 text-[1.0625rem] leading-snug text-ink-2">
            Nach deinem ersten Training siehst du hier, wie deine Kraft wächst.
          </p>
        ) : (
          groups.map((g) => (
            <section key={g.title} aria-label={g.title} className="pt-2.5">
              <h2 className="cast pb-2 text-[1.25rem] leading-tight">{g.title}</h2>
              <ul className="rows">
                {g.ids.map((id) => (
                  <li key={id}>
                    <OverviewRow
                      exercise={exercisesById.get(id)!}
                      trend={trends.get(id)!}
                      onOpen={() => onShow({ page: 'exercise', exerciseId: id, gymId: '' })}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </>
  );
}

/** One number and the shape behind it. The whole surface opens the page about it */
function OverviewTile({
  title,
  count,
  unit,
  columns,
  places,
  onOpen,
}: {
  title: string;
  count: number;
  unit: string;
  /** Share of the full height. For a muscle full is enough */
  columns: number[];
  places: number;
  onOpen: () => void;
}) {
  return (
    <button type="button" onClick={onOpen} className="tile min-w-0 px-4 pt-3 pb-3.5 flex flex-col text-left" aria-label={`${title}: ${count} ${unit}`}>
      <span className="w-full flex items-center justify-between gap-2 font-bold">
        {title}
        <Glyph name="open" size={18} weight={2.6} className="-mr-1 text-steel" />
      </span>
      <span className="digits mt-1 text-[2.6rem] leading-none">{count}</span>
      <span className="mt-0.5 text-[max(13px,0.875rem)] text-ink-2">{unit}</span>
      <span aria-hidden="true" className="mt-3 w-full h-10 flex items-end gap-[3px]">
        {Array.from({ length: places }, (_, i) => (
          <i
            key={i}
            className={`block flex-1 max-w-3.5 rounded-[3px] ${columns[i] ? 'bg-wine' : 'bg-raised-2'}`}
            style={{ height: columns[i] ? `${Math.max(12, Math.min(100, columns[i] * 100))}%` : 3 }}
          />
        ))}
      </span>
    </button>
  );
}

function Strength({
  exercise,
  exercisesById,
  sessions,
  sessionsById,
  setLogs,
  settings,
  planDays,
  gymProfile,
  gymProfiles,
  gymId: selectedGymId,
  onGym,
  onBack,
}: Pick<
  ProgressViewProps,
  'exercisesById' | 'sessions' | 'sessionsById' | 'setLogs' | 'settings' | 'planDays' | 'gymProfile' | 'gymProfiles'
> & { exercise: Exercise; gymId: string; onGym: (gymId: string) => void; onBack: () => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  // The same machine exercise in two gyms is two curves. Otherwise the choice is not there
  const gymIds = useMemo(() => gymsOfExercise(exercise, setLogs, sessionsById), [exercise, setLogs, sessionsById]);
  const gymId = gymIds.includes(selectedGymId) ? selectedGymId : gymIds[0];
  const trend = useMemo(
    () => analyzeExerciseTrend(exercise.id, comparableLogs(exercise, setLogs, sessionsById, gymId), sessionsById, new Date()),
    [exercise, gymId, setLogs, sessionsById]
  );

  const gym = gymProfiles.find((g) => g.id === gymId) ?? gymProfile;
  const record = useMemo(
    () => standingRecord({ exercise, setLogs, sessionsById, gymProfileId: gymId }),
    [exercise, setLogs, sessionsById, gymId]
  );

  // What the workout will really ask for: the next one this exercise comes up in, lighter if that is in a deload
  const planned = useMemo(() => {
    const next = nextWorkoutWith(exercise.id, { planDays, sessions, settings, exercisesById });
    const planExercise = next?.planDay.exercises.find((pe) => pe.exerciseId === exercise.id && pe.targetSets > 0);
    if (!next || !planExercise) return undefined;
    const isDeload = isDeloadDay(settings.deloadWeek, next.dateKey ?? toLocalDateKey(new Date()));
    const { progression } = plannedSets({
      exercise, planExercise, planDayId: next.planDay.id, planDays, setLogs, sessionsById, gymProfile: gym, isDeload,
    });
    return progression.sets[0] && { set: progression.sets[0], isDeload };
  }, [exercise, planDays, sessions, settings, exercisesById, setLogs, sessionsById, gym]);

  const head = (
    <>
      <PageHead title={exercise.name} onBack={onBack} />
      {gymIds.length > 1 && (
        <div className="px-4 pt-3">
          <Choice
            label="Studio wählen"
            value={gymId}
            options={gymIds.map((id) => ({ value: id, label: gymName(id, gymProfiles) }))}
            onChange={onGym}
          />
        </div>
      )}
    </>
  );

  if (trend.points.length === 0) {
    return (
      <>
        {head}
        <section aria-label="Kraft" className="px-4 pt-4">
          <p className="leading-snug text-ink-2">
            Noch kein Satz, der hier zählt. Fehlversuche und Entlastung stehen bei „Trainings“.
          </p>
        </section>
      </>
    );
  }

  const line = progressSeries(exercise, trend.points);
  const isHelp = isAssisted(exercise);
  const series = line.points.map((p) => ({ id: p.sessionId, dateUtc: p.dateUtc, value: line.valueOf(p) }));
  const firstPoint = line.points[0];
  const latestPoint = line.points[line.points.length - 1];
  // A tap on the curve asks about that workout, and the number on top answers. Without one it is the last
  const shownPoint = line.points.find((p) => p.sessionId === picked) ?? latestPoint;
  const diff = Math.round(line.valueOf(latestPoint)) - Math.round(line.valueOf(firstPoint));
  const showGain = shownPoint === latestPoint && diff > 0 && isLongEnough(firstPoint, latestPoint);

  return (
    <>
    {head}
    <section aria-label="Kraft" className="px-4">
      {/* What was really lifted comes first, the estimate only names the curve below */}
      <p className="mt-4">
        <SetValue
          weightKg={shownPoint.bestWeightKg}
          reps={shownPoint.bestReps}
          unit
          isHelp={isHelp}
          className="digits flex-wrap text-[min(3.9rem,16vw)] leading-none [&_small]:text-[0.42em] [&_small]:tracking-normal [&_small]:ml-[0.2em]"
        />
      </p>
      <p className="mt-2 leading-snug text-ink-2">
        Bester Satz am {longDate(shownPoint.dateUtc)}
        {shownPoint.bestRir !== undefined && `, ${shownPoint.bestRir >= 3 ? '3+' : shownPoint.bestRir} in Reserve`}
      </p>
      {trend.message && <p className="mt-3 font-bold leading-snug">{trend.message}</p>}

      <div className="tile mt-4 px-3.5 pt-3.5 pb-2">
        {line.by === 'max' && series.length > 1 && (
          <p className="mb-2 flex flex-wrap justify-between gap-x-4 text-ink-2">
            <span>Geschätztes Maximum</span>
            <span className="ml-auto tabular-nums">
              {Math.round(line.valueOf(shownPoint))}&nbsp;kg
              {showGain && (
                <>
                  {', '}
                  <strong className="text-kg">+{diff}&nbsp;kg</strong>
                </>
              )}
            </span>
          </p>
        )}
        {series.length > 1 ? (
          <TrendChart
            key={exercise.id}
            points={series}
            shownId={shownPoint.sessionId}
            onPick={setPicked}
            unit={line.by === 'reps' ? 'Wdh.' : 'kg'}
            by={line.by}
            label={line.by === 'help' ? 'Hilfe' : line.by === 'reps' ? 'Bester Satz' : 'Geschätztes Maximum'}
          />
        ) : (
          <p className="pb-2 text-ink-2">Ab dem zweiten Training siehst du hier deinen Verlauf.</p>
        )}
      </div>

      {(planned || firstPoint !== latestPoint || record) && (
        <dl className="rows mt-2.5 text-[1.0625rem]">
          {planned && (
            <Fact
              term={`Nächstes Mal${gym && gymProfile && gym.id !== gymProfile.id ? ` in „${gym.name}“` : ''}${planned.isDeload ? ', mit Entlastung' : ''}`}
            >
              <SetValue weightKg={planned.set.weightKg} reps={planned.set.reps} unit isHelp={isHelp} />
            </Fact>
          )}
          {firstPoint !== latestPoint && (
            <Fact term={`Am ${longDate(firstPoint.dateUtc)}`}>
              <SetValue weightKg={firstPoint.bestWeightKg} reps={firstPoint.bestReps} unit isHelp={isHelp} />
            </Fact>
          )}
          {record && (
            <Fact term={`Rekord am ${longDate(record.dateUtc)}`}>
              <b className="text-gold">
                {formatKgDe(record.set.weightKg)}&nbsp;kg{isHelp ? ' Hilfe' : ''}
              </b>
            </Fact>
          )}
        </dl>
      )}
    </section>
    </>
  );
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="row flex-wrap justify-between gap-x-4 gap-y-0">
      <dt className="text-ink-2">{term}</dt>
      <dd className="ml-auto">{children}</dd>
    </div>
  );
}

/** One exercise among all: what the last best set was, how much more that is than at the start, and the way in between */
function OverviewRow({ exercise, trend, onOpen }: { exercise: Exercise; trend: ExerciseTrendAnalysis; onOpen: () => void }) {
  const line = progressSeries(exercise, trend.points);
  const latest = line.points[line.points.length - 1];
  const gain = gainSinceStart(exercise, line);
  const isHelp = isAssisted(exercise);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={[
        exercise.name,
        latest ? setText(latest.bestWeightKg, latest.bestReps, isHelp) : 'noch nichts, was zählt',
        gain && `${gain} seit dem Anfang`,
        isAlert(trend) && 'zuletzt kein Fortschritt',
      ]
        .filter(Boolean)
        .join(', ')}
      className="row min-h-[66px] flex-wrap gap-x-3 gap-y-1"
    >
      <span className="flex-[1_1_7em] min-w-0 leading-tight">
        <ExerciseName name={exercise.name} />
        {isAlert(trend) && <span className="block text-[max(13px,0.875rem)] text-ink-2">Zuletzt kein Fortschritt</span>}
      </span>
      <span className="ml-auto flex items-center gap-3">
        <Spark values={line.points.map((p) => ({ at: new Date(p.dateUtc).getTime(), value: line.valueOf(p) }))} falls={line.by === 'help'} />
        <span className="min-w-[4.6em] grid justify-items-end leading-tight">
          {latest ? <SetValue weightKg={latest.bestWeightKg} reps={latest.bestReps} isHelp={isHelp} /> : <span className="text-ink-2">offen</span>}
          {gain && <Gain text={gain} className="text-[max(13px,0.875rem)]" />}
        </span>
      </span>
    </button>
  );
}
