import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Info,
  Trash2,
} from 'lucide-react';
import { Sparkline } from '../../components/Sparkline';
import { VolumeCorridorList } from '../../components/VolumeCorridorList';
import { db, nowIso } from '../../db/database';
import { analyzeExerciseTrend } from '../../engine/plateau';
import { formatKgDe } from '../../engine/progression';
import { computeTrailing7DayVolume } from '../../engine/volume';
import type {
  AppSettings,
  Exercise,
  SetLog,
  WorkoutSession,
} from '../../types/domain';

interface ProgressViewProps {
  exercises: Exercise[];
  exercisesById: Map<string, Exercise>;
  sessions: WorkoutSession[];
  sessionsById: Map<string, WorkoutSession>;
  setLogs: SetLog[];
  settings: AppSettings;
  onShowInfo: (title: string, body: string) => void;
  onShowUndo: (message: string, onUndo: () => void) => void;
}

function formatDateDe(iso: string): string {
  try {
    return new Intl.DateTimeFormat('de-DE', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function ProgressView({
  exercisesById,
  sessions,
  sessionsById,
  setLogs,
  settings,
  onShowInfo,
  onShowUndo,
}: ProgressViewProps) {
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);

  const weeklyVolume = useMemo(
    () => computeTrailing7DayVolume(sessions, setLogs, exercisesById),
    [sessions, setLogs, exercisesById]
  );

  const trainedExerciseIds = useMemo(() => {
    const counts = new Map<string, number>();
    for (const log of setLogs) {
      if (log.isDeleted || log.setType !== 'work') continue;
      counts.set(log.exerciseId, (counts.get(log.exerciseId) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => id)
      .filter((id) => exercisesById.has(id));
  }, [setLogs, exercisesById]);

  const [selectedExId, setSelectedExId] = useState<string>('');
  const activeExId =
    selectedExId && trainedExerciseIds.includes(selectedExId)
      ? selectedExId
      : trainedExerciseIds[0] ?? '';

  const allTrends = useMemo(
    () => trainedExerciseIds.map((id) => analyzeExerciseTrend(id, setLogs, sessionsById)),
    [trainedExerciseIds, setLogs, sessionsById]
  );

  const alerts = useMemo(
    () =>
      allTrends.filter(
        (t) => t.status === 'fatigue_regression' || t.status === 'stimulus_plateau'
      ),
    [allTrends]
  );

  const selectedTrend = allTrends.find((t) => t.exerciseId === activeExId);
  const selectedExercise = exercisesById.get(activeExId);

  const completedSessions = useMemo(
    () =>
      sessions.filter(
        (s) =>
          !s.isDeleted &&
          ((s.type === 'external_load' && s.externalIntensity !== 'skipped') ||
            (s.type === 'gym' && Boolean(s.completedAt)))
      ),
    [sessions]
  );

  const handleDeleteSession = async (sessionId: string) => {
    const ts = nowIso();
    const logs = await db.setLogs.where('sessionId').equals(sessionId).toArray();
    const activeLogIds = logs.filter((l) => !l.isDeleted).map((l) => l.id);

    await db.transaction('rw', [db.workoutSessions, db.setLogs], async () => {
      await db.workoutSessions.update(sessionId, { isDeleted: true, updatedAt: ts });
      for (const id of activeLogIds) {
        await db.setLogs.update(id, { isDeleted: true, updatedAt: ts });
      }
    });

    onShowUndo('Einheit gelöscht', () => {
      const restoreTs = nowIso();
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
  };

  return (
    <div className="flex flex-col pb-8">
      <header className="px-4 pt-safe py-4 border-b border-[#2C2B27]">
        <h1 className="text-xl font-bold tracking-[-0.02em] text-[#EDEAE4]">
          Fortschritt
        </h1>
      </header>

      {/* Plateau & Fatigue Alerts */}
      {alerts.length > 0 && (
        <section
          aria-label="Hinweise"
          className="border-b border-[#2C2B27] divide-y divide-[#2C2B27]/70 bg-[#1C1B19]"
        >
          {alerts.map((alert) => {
            const ex = exercisesById.get(alert.exerciseId);
            const isFatigue = alert.status === 'fatigue_regression';
            return (
              <div key={alert.exerciseId} className="px-4 py-3 space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#EDEAE4]">
                  <AlertTriangle
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isFatigue ? 'text-[#D97706]' : 'text-[#918E86]'
                    }`}
                  />
                  <span>
                    {ex?.name ?? alert.exerciseId} ·{' '}
                    {isFatigue ? 'Deload prüfen' : 'Plateau'}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[#918E86]">
                  {alert.message}
                </p>
              </div>
            );
          })}
        </section>
      )}

      <div className="px-4 py-6 space-y-8">
        {/* 1. Wochenvolumen */}
        <section aria-label="Wochenvolumen" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold tracking-[-0.02em] text-[#EDEAE4]">
              Wochenvolumen
            </h2>
            <div className="flex items-center gap-1">
              <span className="text-xs text-[#918E86] font-mono tabular-nums">
                7 Tage · Ziel 10–16
              </span>
              <button
                type="button"
                onClick={() =>
                  onShowInfo(
                    'Wochenvolumen',
                    'Zählt alle abgeschlossenen Arbeitssätze der letzten 7 Tage (Hauptmuskel 1,0 / Hilfsmuskel 0,5). Große Hauptmuskelgruppen werden gegen den Zielkorridor 10–16 geprüft; weitere Muskeln lassen sich darunter einblenden.'
                  )
                }
                aria-label="Wie wird das Wochenvolumen berechnet?"
                className="min-w-[32px] min-h-[32px] -mr-1.5 flex items-center justify-center text-[#5E5C56] hover:text-[#EDEAE4]"
              >
                <Info className="w-4 h-4" />
              </button>
            </div>
          </div>

          <VolumeCorridorList
            items={weeklyVolume}
            emptyText="Noch keine Arbeitssätze in den letzten 7 Tagen."
          />
        </section>

        {/* 2. Kraftverlauf */}
        <section
          aria-label="Kraftverlauf"
          className="pt-6 border-t border-[#2C2B27] space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold tracking-[-0.02em] text-[#EDEAE4]">
              Kraftverlauf
            </h2>
            <button
              type="button"
              onClick={() =>
                onShowInfo(
                  '1RM-Schätzung',
                  'Rechnet Gewicht, Wiederholungen und deine verbleibenden Reserven (RIR) in ein vergleichbares Maximalgewicht für 1 Wiederholung um. So siehst du echten Kraftzuwachs auch bei wechselnden Wiederholungszahlen.'
                )
              }
              aria-label="Was ist die 1RM-Schätzung?"
              className="min-w-[32px] min-h-[32px] -mr-1.5 flex items-center justify-center text-[#5E5C56] hover:text-[#EDEAE4]"
            >
              <Info className="w-4 h-4" />
            </button>
          </div>

          {trainedExerciseIds.length === 0 ? (
            <p className="text-sm text-[#918E86]">
              Noch keine abgeschlossenen Übungen vorhanden.
            </p>
          ) : (
            <>
              <select
                aria-label="Übung wählen"
                value={activeExId}
                onChange={(e) => setSelectedExId(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-md bg-[#242320] border border-transparent focus:border-[#EDEAE4] focus:outline-none text-sm font-medium text-[#EDEAE4]"
              >
                {trainedExerciseIds.map((id) => (
                  <option key={id} value={id} className="bg-[#1C1B19]">
                    {exercisesById.get(id)?.name ?? id}
                  </option>
                ))}
              </select>

              {selectedExercise?.isBodyweight &&
              (!selectedTrend || selectedTrend.points.length === 0) ? (
                <p className="text-xs text-[#918E86]">
                  Eigengewicht-Übung (0 kg) – Fortschritt läuft direkt über mehr Wiederholungen.
                </p>
              ) : selectedTrend && selectedTrend.points.length > 0 ? (
                <div className="space-y-3.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-3xl font-mono font-semibold text-[#EDEAE4] tabular-nums leading-none">
                        {formatKgDe(selectedTrend.latestE1rm)}
                      </span>
                      <span className="text-sm font-mono text-[#918E86]">kg</span>
                      <span className="text-xs font-mono text-[#5E5C56] ml-0.5">
                        1RM
                      </span>
                    </div>
                    {selectedTrend.points.length >= 2 && (
                      <span className="text-xs font-mono tabular-nums text-[#918E86]">
                        {selectedTrend.deltaE1rmPct > 0 ? '+' : ''}
                        {selectedTrend.deltaE1rmPct.toFixed(1).replace('.', ',')} %
                      </span>
                    )}
                  </div>

                  {selectedTrend.points.length >= 2 && (
                    <Sparkline
                      points={selectedTrend.points.slice(-14).map((p) => ({
                        label: formatDateDe(p.dateUtc),
                        value: p.bestE1rm,
                      }))}
                      accentColor="#EDEAE4"
                    />
                  )}

                  <div className="divide-y divide-[#2C2B27]/60 border-t border-[#2C2B27]">
                    {[...selectedTrend.points]
                      .reverse()
                      .slice(0, 5)
                      .map((pt) => (
                        <div
                          key={pt.sessionId}
                          className="py-2 flex items-baseline justify-between text-xs font-mono tabular-nums"
                        >
                          <span className="text-[#918E86]">{formatDateDe(pt.dateUtc)}</span>
                          <span className="text-[#EDEAE4]">
                            {formatKgDe(pt.bestWeightKg)} kg × {pt.bestReps} · RIR {pt.avgRir}
                          </span>
                          <span className="text-[#EDEAE4] font-medium">
                            {formatKgDe(pt.bestE1rm)} kg
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#918E86]">Keine gewichteten Sätze vorhanden.</p>
              )}
            </>
          )}
        </section>

        {/* 3. Verlauf */}
        <section
          aria-label="Verlauf"
          className="pt-6 border-t border-[#2C2B27] space-y-3"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold tracking-[-0.02em] text-[#EDEAE4]">
              Verlauf
            </h2>
            {completedSessions.length > 0 && (
              <span className="text-xs font-mono tabular-nums text-[#5E5C56]">
                {completedSessions.length}
              </span>
            )}
          </div>

          {completedSessions.length === 0 ? (
            <p className="text-sm text-[#918E86]">Noch keine Einheiten gespeichert.</p>
          ) : (
            <div className="divide-y divide-[#2C2B27]/70 border-t border-[#2C2B27]">
              {completedSessions.slice(0, 30).map((sess) => {
                const isExpanded = expandedSessionId === sess.id;
                const logs = setLogs.filter(
                  (l) => !l.isDeleted && l.sessionId === sess.id
                );
                const workLogs = logs.filter((l) => l.setType === 'work');

                return (
                  <div key={sess.id}>
                    <button
                      type="button"
                      onClick={() => setExpandedSessionId(isExpanded ? null : sess.id)}
                      className="w-full min-h-[52px] py-2.5 flex items-center justify-between gap-2 text-left"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-[#EDEAE4] truncate">
                            {sess.type === 'external_load'
                              ? `${settings.externalLoadLabel} · ${
                                  sess.externalIntensity === 'hard_sparring'
                                    ? 'Sparring'
                                    : 'Technik'
                                }`
                              : sess.planDayName || 'Einheit'}
                          </span>
                          {sess.isDeload && (
                            <span className="text-[11px] text-[#918E86]">Deload</span>
                          )}
                        </div>
                        <div className="text-xs text-[#918E86] font-mono tabular-nums mt-0.5">
                          {formatDateDe(sess.dateUtc)}
                          {sess.type === 'gym' && ` · ${workLogs.length} Sätze`}
                        </div>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-[#5E5C56] shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[#5E5C56] shrink-0" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="pb-3.5 space-y-2.5">
                        {sess.type === 'gym' && workLogs.length > 0 && (
                          <div className="space-y-1.5 pl-3 border-l-2 border-[#2C2B27]">
                            {workLogs.map((l) => {
                              const ex = exercisesById.get(l.exerciseId);
                              return (
                                <div
                                  key={l.id}
                                  className="flex items-baseline justify-between text-xs"
                                >
                                  <span className="text-[#EDEAE4] truncate pr-2">
                                    {ex?.name ?? l.exerciseId}
                                    {l.exerciseId !== l.plannedExerciseId && (
                                      <span className="text-[#5E5C56] ml-1">(Getauscht)</span>
                                    )}
                                  </span>
                                  <span className="text-[#918E86] font-mono tabular-nums shrink-0">
                                    {l.weightKg > 0 ? `${formatKgDe(l.weightKg)} kg` : 'BW'} × {l.reps}
                                    {l.rir !== undefined ? ` · RIR ${l.rir}` : ''}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDeleteSession(sess.id)}
                          className="min-h-[36px] text-xs text-[#918E86] hover:text-[#EDEAE4] inline-flex items-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Löschen
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
