import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Settings,
  Trash2,
} from 'lucide-react';
import { Sparkline } from '../../components/Sparkline';
import { VolumeCorridorList } from '../../components/VolumeCorridorList';
import { db, nowIso } from '../../db/database';
import { analyzeExerciseTrend } from '../../engine/plateau';
import { formatE1rmDe, formatKgDe } from '../../engine/progression';
import { isSecondaryMuscleGroup } from '../../engine/volume';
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
  onOpenSettings: () => void;
  onShowUndo: (message: string, onUndo: () => void) => void;
}

function formatDateDe(iso: string): string {
  try {
    return new Intl.DateTimeFormat('de-DE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export function ProgressView({
  exercisesById,
  sessions,
  sessionsById,
  setLogs,
  settings,
  onOpenSettings,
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
    // Main compound lifts first (a meaningful default, never e.g. Wadenheben), then by volume
    const rank = (id: string) => {
      const ex = exercisesById.get(id);
      if (!ex) return 3;
      if (ex.isCompound && !isSecondaryMuscleGroup(ex.primaryMuscle) && !ex.isBodyweight) return 0;
      if (!isSecondaryMuscleGroup(ex.primaryMuscle)) return 1;
      return 2;
    };
    return Array.from(counts.entries())
      .filter(([id]) => exercisesById.has(id))
      .sort((a, b) => rank(a[0]) - rank(b[0]) || b[1] - a[1])
      .map(([id]) => id);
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
    <div className="flex flex-col pb-8 bg-[#0D0D0F]">
      <header className="px-4 pt-safe py-3.5 border-b border-[#26262B] flex items-center justify-between gap-2">
        <h1 className="text-[25px] font-bold tracking-[-0.02em] text-[#F5F5F7]">
          Fortschritt
        </h1>
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Einstellungen öffnen"
          className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-lg text-[#A1A1AA] hover:text-[#F5F5F7] active:scale-95 transition-colors"
        >
          <Settings className="w-5 h-5" />
        </button>
      </header>

      {/* Plateau & Fatigue Alerts */}
      {alerts.length > 0 && (
        <section
          aria-label="Hinweise"
          className="border-b border-[#26262B] divide-y divide-[#26262B] bg-[#18181B]"
        >
          {alerts.map((alert) => {
            const ex = exercisesById.get(alert.exerciseId);
            const isFatigue = alert.status === 'fatigue_regression';
            return (
              <div key={alert.exerciseId} className="px-4 py-3.5 space-y-1">
                <div className="flex items-center gap-2 text-[14px] font-semibold text-[#F5F5F7]">
                  <AlertTriangle
                    className={`w-4 h-4 shrink-0 ${
                      isFatigue ? 'text-[#F59E0B]' : 'text-[#A1A1AA]'
                    }`}
                  />
                  <span>
                    {ex?.name ?? alert.exerciseId} ·{' '}
                    {isFatigue ? 'Entlastung prüfen' : 'Stillstand'}
                  </span>
                </div>
                <p className="text-[14px] leading-relaxed text-[#A1A1AA]">
                  {alert.message}
                </p>
              </div>
            );
          })}
        </section>
      )}

      <div className="px-4 py-6 space-y-8">
        {/* 1. Wochenvolumen (no (i) button) */}
        <section aria-label="Wochenvolumen" className="space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[18px] font-semibold text-[#F5F5F7]">
              Wochenvolumen
            </h2>
            <span className="text-[13px] text-[#A1A1AA] tabular-nums">
              7 Tage · Ziel 10–16
            </span>
          </div>

          <VolumeCorridorList
            items={weeklyVolume}
            emptyText="Noch keine Arbeitssätze in den letzten 7 Tagen."
          />
        </section>

        {/* 2. Kraftverlauf (no (i) button, clean readable rows without terminal look) */}
        <section
          aria-label="Kraftverlauf"
          className="pt-6 border-t border-[#26262B] space-y-4"
        >
          <h2 className="text-[18px] font-semibold text-[#F5F5F7]">
            Kraftverlauf
          </h2>

          {trainedExerciseIds.length === 0 ? (
            <p className="text-[15px] text-[#A1A1AA]">
              Noch keine abgeschlossenen Übungen vorhanden.
            </p>
          ) : (
            <>
              <select
                aria-label="Übung wählen"
                value={activeExId}
                onChange={(e) => setSelectedExId(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-lg bg-[#1A1A1E] border border-transparent focus:border-[#F5F5F7] focus:outline-none text-[15px] font-medium text-[#F5F5F7]"
              >
                {[...trainedExerciseIds]
                  .sort((a, b) =>
                    (exercisesById.get(a)?.name ?? a).localeCompare(exercisesById.get(b)?.name ?? b, 'de')
                  )
                  .map((id) => (
                  <option key={id} value={id} className="bg-[#1A1A1E]">
                    {exercisesById.get(id)?.name ?? id}
                  </option>
                ))}
              </select>

              {selectedExercise?.isBodyweight &&
              (!selectedTrend || selectedTrend.points.length === 0) ? (
                <p className="text-[14px] text-[#A1A1AA]">
                  Eigengewicht – Fortschritt über mehr Wiederholungen.
                </p>
              ) : selectedTrend && selectedTrend.points.length > 0 ? (
                <div className="space-y-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <div className="text-[13px] text-[#A1A1AA]">gesch. 1RM</div>
                      <div className="flex items-baseline gap-1.5 mt-1">
                        <span className="text-[30px] font-bold text-[#F5F5F7] tabular-nums leading-none">
                          {formatE1rmDe(selectedTrend.latestE1rm)}
                        </span>
                        <span className="text-[16px] text-[#A1A1AA]">kg</span>
                      </div>
                    </div>
                    {selectedTrend.points.length >= 2 && (
                      <span
                        className={`text-[14px] font-medium tabular-nums ${
                          selectedTrend.deltaE1rmPct > 0.2
                            ? 'text-[#22C55E]'
                            : 'text-[#A1A1AA]'
                        }`}
                      >
                        {selectedTrend.deltaE1rmPct > 0 ? '+' : ''}
                        {selectedTrend.deltaE1rmPct.toFixed(1).replace('.', ',')} %
                      </span>
                    )}
                  </div>

                  {selectedTrend.points.length < 2 && (
                    <p className="text-[14px] text-[#A1A1AA]">
                      Ab 2 Einheiten erscheint dein Verlauf als Kurve.
                    </p>
                  )}

                  {selectedTrend.points.length >= 2 && (
                    <Sparkline
                      points={selectedTrend.points.slice(-14).map((p) => ({
                        label: formatDateDe(p.dateUtc),
                        value: p.bestE1rm,
                      }))}
                      accentColor="#F5F5F7"
                    />
                  )}

                  <div className="divide-y divide-[#26262B] border-t border-[#26262B]">
                    {[...selectedTrend.points]
                      .reverse()
                      .slice(0, 5)
                      .map((pt) => (
                        <div
                          key={pt.sessionId}
                          className="py-2.5 flex items-baseline justify-between gap-3 text-[14px] tabular-nums"
                        >
                          <span className="text-[#F5F5F7] truncate">
                            <span className="text-[#A1A1AA]">{formatDateDe(pt.dateUtc)}</span>
                            {' · '}
                            {formatKgDe(pt.bestWeightKg)} kg × {pt.bestReps}
                          </span>
                          <span className="text-[#A1A1AA] shrink-0">
                            1RM {formatE1rmDe(pt.bestE1rm)} kg
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              ) : (
                <p className="text-[14px] text-[#A1A1AA]">Keine gewichteten Sätze vorhanden.</p>
              )}
            </>
          )}
        </section>

        {/* 3. Verlauf */}
        <section
          aria-label="Verlauf"
          className="pt-6 border-t border-[#26262B] space-y-3"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[18px] font-semibold text-[#F5F5F7]">
              Verlauf
            </h2>
            {completedSessions.length > 0 && (
              <span className="text-[14px] tabular-nums text-[#A1A1AA]">
                {completedSessions.length}
              </span>
            )}
          </div>

          {completedSessions.length === 0 ? (
            <p className="text-[15px] text-[#A1A1AA]">Noch keine Einheiten gespeichert.</p>
          ) : (
            <div className="divide-y divide-[#26262B] border-t border-[#26262B]">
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
                      className="w-full min-h-[56px] py-3 flex items-center justify-between gap-2 text-left"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[15px] font-medium text-[#F5F5F7] truncate">
                            {sess.type === 'external_load'
                              ? `${settings.externalLoadLabel} · ${
                                  sess.externalIntensity === 'hard_sparring'
                                    ? 'Sparring'
                                    : 'Technik'
                                }`
                              : sess.planDayName || 'Einheit'}
                          </span>
                          {sess.isDeload && (
                            <span className="text-[13px] text-[#A1A1AA]">Entlastung</span>
                          )}
                        </div>
                        <div className="text-[13px] text-[#A1A1AA] tabular-nums mt-0.5">
                          {formatDateDe(sess.dateUtc)}
                          {sess.type === 'gym' && ` · ${workLogs.length} Sätze`}
                        </div>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-[#A1A1AA] shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[#A1A1AA] shrink-0" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="pb-4 space-y-3">
                        {sess.type === 'gym' && workLogs.length > 0 && (
                          <div className="space-y-1.5 pl-3 border-l border-[#26262B]">
                            {workLogs.map((l) => {
                              const ex = exercisesById.get(l.exerciseId);
                              return (
                                <div
                                  key={l.id}
                                  className="flex items-baseline justify-between gap-2 text-[14px]"
                                >
                                  <span className="text-[#F5F5F7] truncate">
                                    {ex?.name ?? l.exerciseId}
                                    {l.exerciseId !== l.plannedExerciseId && (
                                      <span className="text-[#A1A1AA] ml-1">(Getauscht)</span>
                                    )}
                                  </span>
                                  <span className="text-[#A1A1AA] tabular-nums shrink-0">
                                    {l.weightKg > 0
                                      ? `${formatKgDe(l.weightKg)} kg × ${l.reps}`
                                      : `${l.reps} Wdh.`}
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
                          className="min-h-[44px] text-[14px] text-[#A1A1AA] hover:text-[#F5F5F7] inline-flex items-center gap-1.5"
                        >
                          <Trash2 className="w-4 h-4" />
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
