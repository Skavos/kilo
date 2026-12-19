import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Info,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { Sparkline } from '../../components/Sparkline';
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
}: ProgressViewProps) {
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);

  const weeklyVolume = useMemo(
    () => computeTrailing7DayVolume(sessions, setLogs, exercisesById),
    [sessions, setLogs, exercisesById]
  );

  // Exercises that actually have logged working sets (strictly separated by exerciseId)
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

  const allTrends = useMemo(() => {
    return trainedExerciseIds.map((id) =>
      analyzeExerciseTrend(id, setLogs, sessionsById)
    );
  }, [trainedExerciseIds, setLogs, sessionsById]);

  const plateauOrFatigueAlerts = useMemo(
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
        (s) => !s.isDeleted && (s.type === 'external_load' || Boolean(s.completedAt))
      ),
    [sessions]
  );

  const handleDeleteSession = async (sessionId: string) => {
    const ts = nowIso();
    await db.transaction('rw', [db.workoutSessions, db.setLogs], async () => {
      await db.workoutSessions.update(sessionId, { isDeleted: true, updatedAt: ts });
      const logs = await db.setLogs.where('sessionId').equals(sessionId).toArray();
      for (const l of logs) {
        await db.setLogs.update(l.id, { isDeleted: true, updatedAt: ts });
      }
    });
  };

  return (
    <div className="px-4 pt-safe py-5 space-y-6">
      <header>
        <h1 className="text-xl font-bold tracking-tight text-[#F8FAFC]">Fortschritt</h1>
        <p className="text-xs text-[#94A3B8] mt-0.5">
          Analyse strikt getrennt vom Training · alle Verläufe nach Übungs-ID getrennt
        </p>
      </header>

      {/* Plateau & Fatigue Regression Alerts */}
      {plateauOrFatigueAlerts.length > 0 && (
        <section aria-label="Plateau- und Ermüdungshinweise" className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
            Trainingssteuerung · Hinweise
          </h2>
          {plateauOrFatigueAlerts.map((alert) => {
            const ex = exercisesById.get(alert.exerciseId);
            const isFatigue = alert.status === 'fatigue_regression';
            return (
              <div
                key={alert.exerciseId}
                className={`rounded-lg bg-[#1E293B] border border-[#334155] border-l-[3px] p-3.5 space-y-1 ${
                  isFatigue ? 'border-l-[#F59E0B]' : 'border-l-[#38BDF8]'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[#F8FAFC]">
                  {isFatigue ? (
                    <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0" />
                  ) : (
                    <Info className="w-4 h-4 text-[#38BDF8] shrink-0" />
                  )}
                  <span>
                    {ex?.name ?? alert.exerciseId} ·{' '}
                    {isFatigue ? 'Ermüdungs-Regression' : 'Reiz-Plateau'}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[#94A3B8]">
                  {alert.message}
                </p>
              </div>
            );
          })}
        </section>
      )}

      {/* 7-Day Fractional Weekly Volume (Target Corridor 10-16) */}
      <section
        aria-label="Fraktionales 7-Tage-Wochenvolumen"
        className="rounded-lg bg-[#1E293B] border border-[#334155] p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
            7-Tage Wochenvolumen (Ziel 10–16)
          </h2>
          <span className="text-[11px] text-[#94A3B8]">1,0 Haupt · 0,5 Hilfs</span>
        </div>

        {weeklyVolume.length === 0 ? (
          <p className="text-xs text-[#94A3B8]">
            Noch keine abgeschlossenen Arbeitssätze in den letzten 7 Tagen.
          </p>
        ) : (
          <div className="space-y-2.5">
            {weeklyVolume.map((item) => {
              const pct = Math.min(100, (item.sets / 20) * 100);
              const barColor =
                item.status === 'optimal'
                  ? 'bg-[#22C55E]'
                  : item.status === 'high'
                    ? 'bg-[#F59E0B]'
                    : 'bg-[#38BDF8]';
              const label =
                item.status === 'optimal'
                  ? 'Im Korridor'
                  : item.status === 'high'
                    ? 'Hoch'
                    : 'Aufbau';
              return (
                <div key={item.muscle} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#F8FAFC]">{item.muscle}</span>
                    <span className="text-[#94A3B8] tabular-nums">
                      {item.sets.toFixed(1).replace('.', ',')} Sätze · {label}
                    </span>
                  </div>
                  <div className="relative h-2 rounded-full bg-[#0F172A] overflow-hidden">
                    <div
                      aria-hidden="true"
                      className="absolute inset-y-0 left-[50%] right-[20%] bg-[#22C55E]/15 border-x border-[#22C55E]/40"
                    />
                    <div
                      className={`h-full transition-all duration-300 ${barColor}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* e1RM Progression per Exercise (strictly separated by exerciseId) */}
      <section
        aria-label="e1RM-Verlauf pro Übung"
        className="rounded-lg bg-[#1E293B] border border-[#334155] p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-[#38BDF8]" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
              e1RM-Verlauf (RIR-adjustiert)
            </h2>
          </div>
        </div>

        {trainedExerciseIds.length === 0 ? (
          <p className="text-xs text-[#94A3B8]">
            Sobald du Einheiten loggst oder aus FitNotes importierst, erscheint hier dein e1RM-Verlauf pro Übung.
          </p>
        ) : (
          <>
            <select
              aria-label="Übung für e1RM-Verlauf wählen"
              value={activeExId}
              onChange={(e) => setSelectedExId(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-md bg-[#0F172A] border border-[#334155] text-sm font-medium text-[#F8FAFC]"
            >
              {trainedExerciseIds.map((id) => (
                <option key={id} value={id} className="bg-[#0F172A]">
                  {exercisesById.get(id)?.name ?? id}
                </option>
              ))}
            </select>

            {selectedExercise?.isBodyweight &&
            (!selectedTrend || selectedTrend.points.length === 0) ? (
              <p className="text-xs text-[#94A3B8]">
                Reine Eigengewicht-Übung (0 kg): Progression wird direkt über Wiederholungen gesteuert.
              </p>
            ) : selectedTrend && selectedTrend.points.length > 0 ? (
              <div className="space-y-3">
                <div className="flex items-baseline justify-between">
                  <div>
                    <div className="text-2xl font-bold text-[#F8FAFC] tabular-nums">
                      {formatKgDe(selectedTrend.latestE1rm)} kg
                    </div>
                    <div className="text-[11px] text-[#94A3B8]">
                      Aktuelles RIR-adjustiertes e1RM
                    </div>
                  </div>
                  {selectedTrend.points.length >= 2 && (
                    <span
                      className={`text-xs font-semibold tabular-nums px-2 py-0.5 rounded bg-[#0F172A] border ${
                        selectedTrend.deltaE1rmPct > 0
                          ? 'border-[#22C55E]/50 text-[#22C55E]'
                          : selectedTrend.deltaE1rmPct < 0
                            ? 'border-[#F59E0B]/50 text-[#F59E0B]'
                            : 'border-[#334155] text-[#94A3B8]'
                      }`}
                    >
                      {selectedTrend.deltaE1rmPct > 0 ? '+' : ''}
                      {selectedTrend.deltaE1rmPct.toFixed(1).replace('.', ',')} %
                    </span>
                  )}
                </div>

                <Sparkline
                  points={selectedTrend.points.slice(-14).map((p) => ({
                    label: formatDateDe(p.dateUtc),
                    value: p.bestE1rm,
                  }))}
                  accentColor={
                    selectedTrend.status === 'fatigue_regression'
                      ? '#F59E0B'
                      : '#38BDF8'
                  }
                />

                <div className="divide-y divide-[#334155]/60 border-t border-[#334155]">
                  {[...selectedTrend.points]
                    .reverse()
                    .slice(0, 5)
                    .map((pt) => (
                      <div
                        key={pt.sessionId}
                        className="py-2 flex items-center justify-between text-xs tabular-nums"
                      >
                        <span className="text-[#94A3B8]">{formatDateDe(pt.dateUtc)}</span>
                        <span className="text-[#F8FAFC]">
                          {formatKgDe(pt.bestWeightKg)} kg × {pt.bestReps} (Ø {pt.avgRir} RIR)
                        </span>
                        <span className="text-[#38BDF8] font-semibold">
                          {formatKgDe(pt.bestE1rm)} kg
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#94A3B8]">
                Keine gewichteten Arbeitssätze für diese Übung gefunden.
              </p>
            )}
          </>
        )}
      </section>

      {/* Workout History */}
      <section aria-label="Trainingshistorie" className="space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
          Trainingshistorie ({completedSessions.length})
        </h2>

        {completedSessions.length === 0 ? (
          <div className="rounded-lg bg-[#1E293B] border border-[#334155] p-4 text-xs text-[#94A3B8]">
            Noch keine protokollierten Einheiten vorhanden.
          </div>
        ) : (
          <div className="space-y-2">
            {completedSessions.slice(0, 30).map((sess) => {
              const isExpanded = expandedSessionId === sess.id;
              const logs = setLogs.filter(
                (l) => !l.isDeleted && l.sessionId === sess.id
              );
              const workLogs = logs.filter((l) => l.setType === 'work');

              return (
                <div
                  key={sess.id}
                  className="rounded-lg bg-[#1E293B] border border-[#334155] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedSessionId(isExpanded ? null : sess.id)
                    }
                    className="w-full min-h-[52px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {sess.type === 'external_load' && (
                          <Activity className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                        )}
                        <span className="text-sm font-semibold text-[#F8FAFC] truncate">
                          {sess.type === 'external_load'
                            ? `${settings.externalLoadLabel} · ${
                                sess.externalIntensity === 'hard_sparring'
                                  ? 'Hartes Sparring'
                                  : 'Leicht / Technik'
                              }`
                            : sess.planDayName || 'Gym-Einheit'}
                        </span>
                        {sess.isDeload && (
                          <span className="px-1.5 py-0.5 rounded bg-[#38BDF8]/15 text-[10px] font-semibold text-[#38BDF8]">
                            Deload
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#94A3B8] tabular-nums mt-0.5">
                        {formatDateDe(sess.dateUtc)}
                        {sess.type === 'gym' && ` · ${workLogs.length} Arbeitssätze`}
                      </div>
                    </div>
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-[#94A3B8] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#94A3B8] shrink-0" />
                    )}
                  </button>

                  {isExpanded && (
                    <div className="px-3.5 pb-3.5 pt-2 border-t border-[#334155] space-y-2.5">
                      {sess.type === 'gym' && workLogs.length > 0 && (
                        <div className="space-y-1.5">
                          {workLogs.map((l) => {
                            const ex = exercisesById.get(l.exerciseId);
                            return (
                              <div
                                key={l.id}
                                className="flex items-center justify-between text-xs tabular-nums"
                              >
                                <span className="text-[#F8FAFC] truncate pr-2">
                                  {ex?.name ?? l.exerciseId}
                                  {l.exerciseId !== l.plannedExerciseId && (
                                    <span className="text-[#38BDF8] ml-1">(Swap)</span>
                                  )}
                                </span>
                                <span className="text-[#94A3B8] shrink-0">
                                  {l.weightKg > 0 ? `${formatKgDe(l.weightKg)} kg` : 'BW'} × {l.reps}
                                  {l.rir !== undefined ? ` @${l.rir}` : ''}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDeleteSession(sess.id)}
                        className="min-h-[38px] px-2.5 rounded bg-[#0F172A] border border-[#334155] text-xs text-[#F59E0B] inline-flex items-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Eintrag entfernen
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
