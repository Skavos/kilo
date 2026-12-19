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
    <div className="flex flex-col">
      <header className="px-4 pt-safe py-4 border-b border-[#27272A]">
        <h1 className="text-xl font-bold tracking-tight text-[#F4F4F5]">Fortschritt</h1>
      </header>

      {/* Plateau & Fatigue Alerts (monochrome surface + subtle amber icon only) */}
      {alerts.length > 0 && (
        <section
          aria-label="Hinweise"
          className="border-b border-[#27272A] divide-y divide-[#27272A]/70 bg-[#18181B]"
        >
          {alerts.map((alert) => {
            const ex = exercisesById.get(alert.exerciseId);
            const isFatigue = alert.status === 'fatigue_regression';
            return (
              <div key={alert.exerciseId} className="px-4 py-3 space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#F4F4F5]">
                  <AlertTriangle
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isFatigue ? 'text-[#D97706]' : 'text-[#A1A1AA]'
                    }`}
                  />
                  <span>
                    {ex?.name ?? alert.exerciseId} ·{' '}
                    {isFatigue ? 'Deload prüfen' : 'Plateau'}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[#A1A1AA]">
                  {alert.message}
                </p>
              </div>
            );
          })}
        </section>
      )}

      {/* 7-Day Weekly Volume with Main vs Secondary Muscle Separation */}
      <section aria-label="Wochenvolumen" className="px-4 py-5 border-b border-[#27272A] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-[#A1A1AA]">
            Wochenvolumen · letzte 7 Tage
          </h2>
          <button
            type="button"
            onClick={() =>
              onShowInfo(
                'Wochenvolumen (Haupt- & Nebengruppen)',
                'Zählt alle abgeschlossenen Arbeitssätze der letzten 7 Tage (Hauptmuskel 1,0 / Hilfsmuskel 0,5). Große Hauptmuskelgruppen werden gegen den Zielkorridor 10–16 geprüft; Nebengruppen wie Unterarme, Waden oder Core erscheinen rein informativ ohne Defizit-Druck.'
              )
            }
            aria-label="Wie wird das Wochenvolumen berechnet?"
            className="min-w-[36px] min-h-[36px] -mr-2 flex items-center justify-center text-[#71717A] hover:text-[#F4F4F5]"
          >
            <Info className="w-4 h-4" />
          </button>
        </div>

        <VolumeCorridorList
          items={weeklyVolume}
          emptyText="Noch keine Arbeitssätze in den letzten 7 Tagen."
        />
      </section>

      {/* Strength Progression per Exercise */}
      <section aria-label="Kraftverlauf" className="px-4 py-5 border-b border-[#27272A] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-[#A1A1AA]">
            Kraftverlauf (1RM-Schätzung)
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
            className="min-w-[36px] min-h-[36px] -mr-2 flex items-center justify-center text-[#71717A] hover:text-[#F4F4F5]"
          >
            <Info className="w-4 h-4" />
          </button>
        </div>

        {trainedExerciseIds.length === 0 ? (
          <p className="text-sm text-[#A1A1AA]">
            Noch keine abgeschlossenen Übungen vorhanden.
          </p>
        ) : (
          <>
            <select
              aria-label="Übung wählen"
              value={activeExId}
              onChange={(e) => setSelectedExId(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-md bg-[#18181B] border border-[#27272A] text-sm font-medium text-[#F4F4F5]"
            >
              {trainedExerciseIds.map((id) => (
                <option key={id} value={id} className="bg-[#18181B]">
                  {exercisesById.get(id)?.name ?? id}
                </option>
              ))}
            </select>

            {selectedExercise?.isBodyweight &&
            (!selectedTrend || selectedTrend.points.length === 0) ? (
              <p className="text-xs text-[#A1A1AA]">
                Eigengewicht-Übung (0 kg) – Fortschritt läuft direkt über mehr Wiederholungen.
              </p>
            ) : selectedTrend && selectedTrend.points.length > 0 ? (
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="text-3xl font-bold text-[#F4F4F5] tabular-nums leading-none">
                    {formatKgDe(selectedTrend.latestE1rm)}{' '}
                    <span className="text-sm font-normal text-[#A1A1AA]">kg</span>
                  </div>
                  {selectedTrend.points.length >= 2 && (
                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        selectedTrend.deltaE1rmPct > 0
                          ? 'text-[#F4F4F5]'
                          : selectedTrend.deltaE1rmPct < 0
                            ? 'text-[#A1A1AA]'
                            : 'text-[#71717A]'
                      }`}
                    >
                      {selectedTrend.deltaE1rmPct > 0 ? '+' : ''}
                      {selectedTrend.deltaE1rmPct.toFixed(1).replace('.', ',')} % seit letztem Mal
                    </span>
                  )}
                </div>

                {selectedTrend.points.length >= 2 && (
                  <Sparkline
                    points={selectedTrend.points.slice(-14).map((p) => ({
                      label: formatDateDe(p.dateUtc),
                      value: p.bestE1rm,
                    }))}
                    accentColor="#F4F4F5"
                  />
                )}

                <div className="divide-y divide-[#27272A]/60 border-t border-[#27272A]">
                  {[...selectedTrend.points]
                    .reverse()
                    .slice(0, 5)
                    .map((pt) => (
                      <div
                        key={pt.sessionId}
                        className="py-2 flex items-baseline justify-between text-xs tabular-nums"
                      >
                        <span className="text-[#A1A1AA]">{formatDateDe(pt.dateUtc)}</span>
                        <span className="text-[#F4F4F5]">
                          {formatKgDe(pt.bestWeightKg)} kg × {pt.bestReps} (RIR {pt.avgRir})
                        </span>
                        <span className="text-[#F4F4F5] font-semibold">
                          {formatKgDe(pt.bestE1rm)} kg
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#A1A1AA]">Keine gewichteten Sätze vorhanden.</p>
            )}
          </>
        )}
      </section>

      {/* Workout History */}
      <section aria-label="Historie" className="px-4 py-5 space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-[#A1A1AA] pb-1">
          Historie ({completedSessions.length})
        </h2>

        {completedSessions.length === 0 ? (
          <p className="text-sm text-[#A1A1AA]">Noch keine Einheiten gespeichert.</p>
        ) : (
          <div className="divide-y divide-[#27272A]/70 border-t border-[#27272A]">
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
                        <span className="text-sm font-medium text-[#F4F4F5] truncate">
                          {sess.type === 'external_load'
                            ? `${settings.externalLoadLabel} · ${
                                sess.externalIntensity === 'hard_sparring'
                                  ? 'Sparring'
                                  : 'Technik'
                              }`
                            : sess.planDayName || 'Gym-Einheit'}
                        </span>
                        {sess.isDeload && (
                          <span className="text-[11px] font-medium text-[#A1A1AA]">
                            Deload
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#A1A1AA] tabular-nums">
                        {formatDateDe(sess.dateUtc)}
                        {sess.type === 'gym' && ` · ${workLogs.length} Arbeitssätze`}
                      </div>
                    </div>
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-[#71717A] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#71717A] shrink-0" />
                    )}
                  </button>

                  {isExpanded && (
                    <div className="pb-3.5 space-y-2.5">
                      {sess.type === 'gym' && workLogs.length > 0 && (
                        <div className="space-y-1.5 pl-3 border-l-2 border-[#27272A]">
                          {workLogs.map((l) => {
                            const ex = exercisesById.get(l.exerciseId);
                            return (
                              <div
                                key={l.id}
                                className="flex items-baseline justify-between text-xs tabular-nums"
                              >
                                <span className="text-[#F4F4F5] truncate pr-2">
                                  {ex?.name ?? l.exerciseId}
                                  {l.exerciseId !== l.plannedExerciseId && (
                                    <span className="text-[#71717A] ml-1">(Getauscht)</span>
                                  )}
                                </span>
                                <span className="text-[#A1A1AA] shrink-0">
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
                        className="min-h-[36px] text-xs text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1.5"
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
  );
}
