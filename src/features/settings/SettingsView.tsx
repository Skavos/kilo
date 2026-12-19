import { useState } from 'react';
import {
  Activity,
  Bell,
  Download,
  FileSpreadsheet,
  FileUp,
  PauseCircle,
  Plus,
  Sun,
  Trash2,
  Upload,
  Vibrate,
  Volume2,
} from 'lucide-react';
import { createId, db, nowIso } from '../../db/database';
import {
  exportDatabaseAsJson,
  exportSetLogsAsCsv,
  restoreDatabaseFromJson,
} from '../../engine/fitnotesImport';
import { playRestEndPing, unlockAudio } from '../../services/audio';
import { isVibrationSupported, vibrateRestEnd } from '../../services/haptics';
import {
  isNotificationSupported,
  requestNotificationPermission,
} from '../../services/notifications';
import { isWakeLockSupported } from '../../services/wakeLock';
import {
  DAY_OF_WEEK_LABELS,
  type AppSettings,
  type Exercise,
} from '../../types/domain';
import { FitNotesImportModal } from './FitNotesImportModal';

interface SettingsViewProps {
  settings: AppSettings;
  exercises: Exercise[];
}

function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function SettingsView({ settings, exercises }: SettingsViewProps) {
  const [showFitNotes, setShowFitNotes] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  // External schedule draft
  const [newSlotDay, setNewSlotDay] = useState<number>(4);
  const [newSlotTime, setNewSlotTime] = useState('17:00–19:00');

  // Pause range draft
  const todayStr = new Date().toISOString().slice(0, 10);
  const [pauseStart, setPauseStart] = useState(todayStr);
  const [pauseEnd, setPauseEnd] = useState(todayStr);
  const [pauseReason, setPauseReason] = useState('Urlaub');

  const updateSettings = async (patch: Partial<AppSettings>) => {
    await db.settings.update('default', { ...patch, updatedAt: nowIso() });
  };

  const handleToggleNotifications = async () => {
    if (!settings.notificationsEnabled) {
      const perm = await requestNotificationPermission();
      if (perm === 'granted') {
        await updateSettings({ notificationsEnabled: true });
      } else {
        setStatusFeedback('Benachrichtigungen wurden im Browser nicht freigegeben.');
      }
    } else {
      await updateSettings({ notificationsEnabled: false });
    }
  };

  const handleAddExternalSlot = async () => {
    const next = [
      ...settings.plannedExternalSchedule,
      { dayOfWeek: newSlotDay, timeLabel: newSlotTime.trim() || '18:00–19:30' },
    ];
    await updateSettings({ plannedExternalSchedule: next });
  };

  const handleRemoveExternalSlot = async (idx: number) => {
    const next = settings.plannedExternalSchedule.filter((_, i) => i !== idx);
    await updateSettings({ plannedExternalSchedule: next });
  };

  const handleAddPauseRange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pauseStart || !pauseEnd || pauseEnd < pauseStart) return;
    const next = [
      ...settings.pauseRanges,
      {
        id: createId(),
        start: pauseStart,
        end: pauseEnd,
        reason: pauseReason,
      },
    ];
    await updateSettings({ pauseRanges: next });
  };

  const handleRemovePauseRange = async (id: string) => {
    const next = settings.pauseRanges.filter((p) => p.id !== id);
    await updateSettings({ pauseRanges: next });
  };

  const handleExportJson = async () => {
    const json = await exportDatabaseAsJson();
    downloadTextFile(
      `kilo-backup-${todayStr}.json`,
      json,
      'application/json;charset=utf-8'
    );
    setStatusFeedback('JSON-Backup heruntergeladen.');
  };

  const handleExportCsv = async () => {
    const csv = await exportSetLogsAsCsv();
    downloadTextFile(`kilo-sets-${todayStr}.csv`, csv, 'text/csv;charset=utf-8');
    setStatusFeedback('CSV-Export heruntergeladen.');
  };

  const handleRestoreJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await restoreDatabaseFromJson(text);
      setStatusFeedback('Backup erfolgreich wiederhergestellt.');
    } catch (err) {
      setStatusFeedback(
        err instanceof Error ? err.message : 'Wiederherstellung fehlgeschlagen.'
      );
    }
    e.target.value = '';
  };

  return (
    <div className="px-4 pt-safe py-5 space-y-6">
      <header>
        <h1 className="text-xl font-bold tracking-tight text-[#F8FAFC]">Einstellungen</h1>
        <p className="text-xs text-[#94A3B8] mt-0.5">
          100 % lokal auf deinem Gerät (IndexedDB) · kein Konto, keine Cloud
        </p>
      </header>

      {statusFeedback && (
        <div
          role="status"
          className="rounded-md bg-[#1E293B] border border-[#38BDF8]/50 px-3.5 py-2.5 text-xs text-[#38BDF8] flex items-center justify-between gap-2"
        >
          <span>{statusFeedback}</span>
          <button
            type="button"
            onClick={() => setStatusFeedback(null)}
            className="text-[#94A3B8] text-xs underline"
          >
            OK
          </button>
        </div>
      )}

      {/* Weekly Gym Target */}
      <section className="rounded-lg bg-[#1E293B] border border-[#334155] p-4 space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
          Flexibles Wochenziel (Gym)
        </h2>
        <div className="grid grid-cols-5 gap-2">
          {[2, 3, 4, 5, 6].map((target) => (
            <button
              key={target}
              type="button"
              onClick={() => void updateSettings({ weeklyGymTarget: target })}
              className={`min-h-[44px] rounded-md border text-sm font-bold tabular-nums ${
                settings.weeklyGymTarget === target
                  ? 'bg-[#38BDF8] border-[#38BDF8] text-[#0F172A]'
                  : 'bg-[#0F172A] border-[#334155] text-[#F8FAFC]'
              }`}
            >
              {target}×
            </button>
          ))}
        </div>
        <p className="text-xs text-[#94A3B8]">
          Frei über die Woche verteilbar – keine starren Tages-Streaks.
        </p>
      </section>

      {/* Optional External Load (e.g. BJJ) */}
      <section className="rounded-lg bg-[#1E293B] border border-[#334155] p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#38BDF8]" />
            <div>
              <h2 className="text-sm font-semibold text-[#F8FAFC]">
                Externe Belastung (z. B. BJJ)
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Aktiviert 1-Tap-Log, griffschonende Swaps & Erholungshinweise.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.enableExternalLoad}
            onClick={() =>
              void updateSettings({
                enableExternalLoad: !settings.enableExternalLoad,
              })
            }
            className={`min-w-[54px] min-h-[34px] rounded-full p-1 transition-colors shrink-0 ${
              settings.enableExternalLoad ? 'bg-[#38BDF8]' : 'bg-[#0F172A] border border-[#334155]'
            }`}
          >
            <span
              className={`block w-6 h-6 rounded-full transition-transform ${
                settings.enableExternalLoad
                  ? 'translate-x-5 bg-[#0F172A]'
                  : 'translate-x-0 bg-[#94A3B8]'
              }`}
            />
          </button>
        </div>

        {settings.enableExternalLoad && (
          <div className="pt-3 border-t border-[#334155] space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-xs text-[#94A3B8]">Bezeichnung</span>
                <input
                  type="text"
                  value={settings.externalLoadLabel}
                  onChange={(e) =>
                    void updateSettings({ externalLoadLabel: e.target.value })
                  }
                  className="w-full min-h-[42px] px-3 rounded-md bg-[#0F172A] border border-[#334155] text-sm text-[#F8FAFC]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-[#94A3B8]">Ziel / Woche</span>
                <input
                  type="number"
                  min={1}
                  max={7}
                  value={settings.weeklyExternalTarget}
                  onChange={(e) =>
                    void updateSettings({
                      weeklyExternalTarget: Math.max(1, parseInt(e.target.value, 10) || 1),
                    })
                  }
                  className="w-full min-h-[42px] px-3 rounded-md bg-[#0F172A] border border-[#334155] text-sm tabular-nums text-[#F8FAFC]"
                />
              </label>
            </div>

            <div className="space-y-2">
              <span className="block text-xs text-[#94A3B8]">
                Feste Wochentermine (für Beintag- & Plan-Assistent-Warnungen)
              </span>
              {settings.plannedExternalSchedule.map((slot, idx) => (
                <div
                  key={`${slot.dayOfWeek}-${slot.timeLabel}-${idx}`}
                  className="flex items-center justify-between px-3 py-2 rounded bg-[#0F172A] border border-[#334155] text-xs"
                >
                  <span className="text-[#F8FAFC] tabular-nums">
                    {DAY_OF_WEEK_LABELS[slot.dayOfWeek]} · {slot.timeLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleRemoveExternalSlot(idx)}
                    aria-label="Termin entfernen"
                    className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#94A3B8] hover:text-[#F59E0B]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}

              <div className="flex items-center gap-2">
                <select
                  value={newSlotDay}
                  onChange={(e) => setNewSlotDay(Number(e.target.value))}
                  className="min-h-[42px] px-2.5 rounded bg-[#0F172A] border border-[#334155] text-xs text-[#F8FAFC]"
                >
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                    <option key={d} value={d} className="bg-[#0F172A]">
                      {DAY_OF_WEEK_LABELS[d]}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newSlotTime}
                  onChange={(e) => setNewSlotTime(e.target.value)}
                  placeholder="17:00–19:00"
                  className="flex-1 min-h-[42px] px-2.5 rounded bg-[#0F172A] border border-[#334155] text-xs tabular-nums text-[#F8FAFC]"
                />
                <button
                  type="button"
                  onClick={() => void handleAddExternalSlot()}
                  aria-label="Termin hinzufügen"
                  className="min-w-[44px] min-h-[42px] rounded bg-[#38BDF8] text-[#0F172A] flex items-center justify-center"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Pause / Deload / Sick / Vacation Ranges (Anti-Streak) */}
      <section className="rounded-lg bg-[#1E293B] border border-[#334155] p-4 space-y-3">
        <div className="flex items-center gap-2">
          <PauseCircle className="w-4 h-4 text-[#38BDF8]" />
          <div>
            <h2 className="text-sm font-semibold text-[#F8FAFC]">
              Pause / Deload / Krank / Urlaub
            </h2>
            <p className="text-xs text-[#94A3B8]">
              Auszeiten werden neutral aus deiner 28-Tage-Quote ausgeklammert.
            </p>
          </div>
        </div>

        {settings.pauseRanges.length > 0 && (
          <div className="space-y-1.5">
            {settings.pauseRanges.map((pr) => (
              <div
                key={pr.id}
                className="flex items-center justify-between px-3 py-2 rounded bg-[#0F172A] border border-[#334155] text-xs"
              >
                <span className="text-[#F8FAFC] tabular-nums">
                  <strong>{pr.reason}</strong> · {pr.start} bis {pr.end}
                </span>
                <button
                  type="button"
                  onClick={() => void handleRemovePauseRange(pr.id)}
                  aria-label="Auszeit löschen"
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#94A3B8] hover:text-[#F59E0B]"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleAddPauseRange} className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[11px] text-[#94A3B8]">Von</span>
              <input
                type="date"
                value={pauseStart}
                onChange={(e) => setPauseStart(e.target.value)}
                className="w-full min-h-[42px] px-2.5 rounded bg-[#0F172A] border border-[#334155] text-xs tabular-nums text-[#F8FAFC]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[#94A3B8]">Bis</span>
              <input
                type="date"
                value={pauseEnd}
                onChange={(e) => setPauseEnd(e.target.value)}
                className="w-full min-h-[42px] px-2.5 rounded bg-[#0F172A] border border-[#334155] text-xs tabular-nums text-[#F8FAFC]"
              />
            </label>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={pauseReason}
              onChange={(e) => setPauseReason(e.target.value)}
              className="flex-1 min-h-[42px] px-2.5 rounded bg-[#0F172A] border border-[#334155] text-xs text-[#F8FAFC]"
            >
              <option value="Pause" className="bg-[#0F172A]">Pause</option>
              <option value="Deload" className="bg-[#0F172A]">Deload</option>
              <option value="Krank" className="bg-[#0F172A]">Krank</option>
              <option value="Urlaub" className="bg-[#0F172A]">Urlaub</option>
            </select>
            <button
              type="submit"
              className="min-h-[42px] px-4 rounded bg-[#0F172A] border border-[#38BDF8]/60 text-xs font-semibold text-[#38BDF8]"
            >
              Eintragen
            </button>
          </div>
        </form>
      </section>

      {/* Gym Hardware & Timer Defaults */}
      <section className="rounded-lg bg-[#1E293B] border border-[#334155] p-4 space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
          Timer, Audio & Display
        </h2>

        <div className="divide-y divide-[#334155]/70">
          <SettingToggleRow
            icon={<Volume2 className="w-4 h-4 text-[#38BDF8]" />}
            title="Audio-Ping bei Pausenende"
            subtitle="Synthetischer Doppel-Sinuston über Musik-Apps"
            checked={settings.soundEnabled}
            onToggle={() => {
              const next = !settings.soundEnabled;
              void updateSettings({ soundEnabled: next });
              if (next) {
                unlockAudio();
                playRestEndPing();
              }
            }}
          />

          <SettingToggleRow
            icon={<Vibrate className="w-4 h-4 text-[#38BDF8]" />}
            title="Haptik / Vibration"
            subtitle={
              isVibrationSupported()
                ? 'Kurzes Muster bei Timer-Ende'
                : 'Auf diesem Gerät/Browser nicht unterstützt (Fallback aktiv)'
            }
            checked={settings.hapticsEnabled}
            onToggle={() => {
              const next = !settings.hapticsEnabled;
              void updateSettings({ hapticsEnabled: next });
              if (next) vibrateRestEnd();
            }}
          />

          <SettingToggleRow
            icon={<Sun className="w-4 h-4 text-[#38BDF8]" />}
            title="Display im Workout anlassen"
            subtitle={
              isWakeLockSupported()
                ? 'Screen Wake Lock aktiv während Einheiten'
                : 'Wake Lock wird auf diesem Browser ggf. nicht unterstützt'
            }
            checked={settings.wakeLockEnabled}
            onToggle={() =>
              void updateSettings({ wakeLockEnabled: !settings.wakeLockEnabled })
            }
          />

          <SettingToggleRow
            icon={<Bell className="w-4 h-4 text-[#38BDF8]" />}
            title="Hintergrund-Benachrichtigung"
            subtitle={
              isNotificationSupported()
                ? 'Nur bei Pausenende im Hintergrund (keine täglichen Erinnerungen)'
                : 'Web Notifications nicht verfügbar'
            }
            checked={settings.notificationsEnabled}
            onToggle={() => void handleToggleNotifications()}
          />
        </div>

        <div className="grid grid-cols-3 gap-2 pt-2">
          <label className="space-y-1">
            <span className="text-[11px] text-[#94A3B8]">Warm-up (s)</span>
            <input
              type="number"
              min={0}
              max={180}
              step={15}
              value={settings.defaultWarmupRestSec}
              onChange={(e) =>
                void updateSettings({
                  defaultWarmupRestSec: Math.max(0, parseInt(e.target.value, 10) || 0),
                })
              }
              className="w-full min-h-[42px] px-2 rounded bg-[#0F172A] border border-[#334155] text-center text-sm tabular-nums text-[#F8FAFC]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-[#94A3B8]">Isolation (s)</span>
            <input
              type="number"
              min={15}
              max={300}
              step={15}
              value={settings.defaultIsolationRestSec}
              onChange={(e) =>
                void updateSettings({
                  defaultIsolationRestSec: Math.max(15, parseInt(e.target.value, 10) || 75),
                })
              }
              className="w-full min-h-[42px] px-2 rounded bg-[#0F172A] border border-[#334155] text-center text-sm tabular-nums text-[#F8FAFC]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-[#94A3B8]">Verbund (s)</span>
            <input
              type="number"
              min={30}
              max={360}
              step={15}
              value={settings.defaultCompoundRestSec}
              onChange={(e) =>
                void updateSettings({
                  defaultCompoundRestSec: Math.max(30, parseInt(e.target.value, 10) || 150),
                })
              }
              className="w-full min-h-[42px] px-2 rounded bg-[#0F172A] border border-[#334155] text-center text-sm tabular-nums text-[#F8FAFC]"
            />
          </label>
        </div>
      </section>

      {/* Data Sovereignty: FitNotes Import & JSON/CSV Backup */}
      <section className="rounded-lg bg-[#1E293B] border border-[#334155] p-4 space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
          Datenhoheit · Import & Backup
        </h2>

        <button
          type="button"
          onClick={() => setShowFitNotes(true)}
          className="w-full min-h-[48px] px-4 rounded-md bg-[#0F172A] border border-[#38BDF8]/60 text-sm font-semibold text-[#38BDF8] inline-flex items-center justify-center gap-2"
        >
          <FileUp className="w-4 h-4" />
          FitNotes-CSV importieren
        </button>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => void handleExportJson()}
            className="min-h-[48px] px-3 rounded-md bg-[#0F172A] border border-[#334155] text-xs font-semibold text-[#F8FAFC] inline-flex items-center justify-center gap-1.5"
          >
            <Download className="w-4 h-4 text-[#38BDF8]" />
            JSON-Backup
          </button>

          <button
            type="button"
            onClick={() => void handleExportCsv()}
            className="min-h-[48px] px-3 rounded-md bg-[#0F172A] border border-[#334155] text-xs font-semibold text-[#F8FAFC] inline-flex items-center justify-center gap-1.5"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#22C55E]" />
            CSV-Export
          </button>
        </div>

        <label className="w-full min-h-[44px] px-3 rounded-md bg-[#0F172A] border border-[#334155] text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] inline-flex items-center justify-center gap-2 cursor-pointer">
          <Upload className="w-4 h-4" />
          <span>JSON-Backup wiederherstellen (1-Tap-Restore)</span>
          <input
            type="file"
            accept="application/json,.json"
            onChange={handleRestoreJson}
            className="sr-only"
          />
        </label>
      </section>

      {showFitNotes && (
        <FitNotesImportModal
          exercises={exercises}
          onClose={() => setShowFitNotes(false)}
        />
      )}
    </div>
  );
}

interface SettingToggleRowProps {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  checked: boolean;
  onToggle: () => void;
}

function SettingToggleRow({
  icon,
  title,
  subtitle,
  checked,
  onToggle,
}: SettingToggleRowProps) {
  return (
    <div className="py-2.5 flex items-center justify-between gap-3">
      <div className="flex items-start gap-2.5 min-w-0">
        <span className="mt-0.5 shrink-0">{icon}</span>
        <div className="min-w-0">
          <div className="text-sm font-medium text-[#F8FAFC]">{title}</div>
          <div className="text-xs text-[#94A3B8]">{subtitle}</div>
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onToggle}
        className={`min-w-[50px] min-h-[30px] rounded-full p-1 transition-colors shrink-0 ${
          checked ? 'bg-[#38BDF8]' : 'bg-[#0F172A] border border-[#334155]'
        }`}
      >
        <span
          className={`block w-5 h-5 rounded-full transition-transform ${
            checked ? 'translate-x-5 bg-[#0F172A]' : 'translate-x-0 bg-[#94A3B8]'
          }`}
        />
      </button>
    </div>
  );
}
