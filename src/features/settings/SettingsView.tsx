import { useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  FileUp,
  Plus,
  Trash2,
  Upload,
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

  const [newSlotDay, setNewSlotDay] = useState<number>(4);
  const [newSlotTime, setNewSlotTime] = useState('17:00–19:00');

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
        setStatusFeedback('Benachrichtigungen im Browser nicht erlaubt.');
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
    setStatusFeedback('JSON-Backup gespeichert.');
  };

  const handleExportCsv = async () => {
    const csv = await exportSetLogsAsCsv();
    downloadTextFile(`kilo-sets-${todayStr}.csv`, csv, 'text/csv;charset=utf-8');
    setStatusFeedback('CSV-Export gespeichert.');
  };

  const handleRestoreJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await restoreDatabaseFromJson(text);
      setStatusFeedback('Backup wiederhergestellt.');
    } catch (err) {
      setStatusFeedback(
        err instanceof Error ? err.message : 'Wiederherstellung fehlgeschlagen.'
      );
    }
    e.target.value = '';
  };

  return (
    <div className="flex flex-col divide-y divide-[#2E2E36]/80 pb-28">
      <header className="px-4 pt-safe py-4">
        <h1 className="text-xl font-bold tracking-tight text-[#F4F4F5]">Einstellungen</h1>
      </header>

      {statusFeedback && (
        <div
          role="status"
          className="px-4 py-3 bg-[#84A98C]/12 text-xs text-[#84A98C] flex items-center justify-between gap-2"
        >
          <span>{statusFeedback}</span>
          <button
            type="button"
            onClick={() => setStatusFeedback(null)}
            className="text-[#9A9AA6] underline"
          >
            OK
          </button>
        </div>
      )}

      {/* Weekly Target */}
      <section className="px-4 py-5 space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-[#9A9AA6]">
          Wochenziel (Gym)
        </h2>
        <div className="grid grid-cols-5 gap-2">
          {[2, 3, 4, 5, 6].map((target) => (
            <button
              key={target}
              type="button"
              onClick={() => void updateSettings({ weeklyGymTarget: target })}
              className={`min-h-[44px] rounded-md border text-sm font-bold tabular-nums ${
                settings.weeklyGymTarget === target
                  ? 'bg-[#84A98C] border-[#84A98C] text-[#111113]'
                  : 'bg-[#1A1A1E] border-[#2E2E36] text-[#F4F4F5]'
              }`}
            >
              {target}×
            </button>
          ))}
        </div>
      </section>

      {/* External Load (BJJ etc.) */}
      <section className="px-4 py-5 space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#F4F4F5]">
              Externe Belastung (z. B. BJJ)
            </h2>
            <p className="text-xs text-[#9A9AA6] mt-0.5">
              1-Tap-Log & griffschonende Swap-Vorschläge
            </p>
          </div>
          <SwitchButton
            checked={settings.enableExternalLoad}
            label="Externe Belastung umschalten"
            onToggle={() =>
              void updateSettings({
                enableExternalLoad: !settings.enableExternalLoad,
              })
            }
          />
        </div>

        {settings.enableExternalLoad && (
          <div className="pt-2 space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-xs text-[#9A9AA6]">Name</span>
                <input
                  type="text"
                  value={settings.externalLoadLabel}
                  onChange={(e) =>
                    void updateSettings({ externalLoadLabel: e.target.value })
                  }
                  className="w-full min-h-[42px] px-3 rounded-md bg-[#1A1A1E] border border-[#2E2E36] focus:border-[#84A98C] focus:outline-none text-sm text-[#F4F4F5]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-[#9A9AA6]">Ziel / Woche</span>
                <input
                  type="number"
                  min={1}
                  max={7}
                  value={settings.weeklyExternalTarget}
                  onChange={(e) =>
                    void updateSettings({
                      weeklyExternalTarget: Math.max(
                        1,
                        parseInt(e.target.value, 10) || 1
                      ),
                    })
                  }
                  className="w-full min-h-[42px] px-3 rounded-md bg-[#1A1A1E] border border-[#2E2E36] focus:border-[#84A98C] focus:outline-none text-sm tabular-nums text-[#F4F4F5]"
                />
              </label>
            </div>

            <div className="space-y-2">
              <span className="block text-xs text-[#9A9AA6]">Feste Termine</span>
              {settings.plannedExternalSchedule.map((slot, idx) => (
                <div
                  key={`${slot.dayOfWeek}-${slot.timeLabel}-${idx}`}
                  className="flex items-center justify-between py-1.5 border-b border-[#2E2E36]/50 text-xs"
                >
                  <span className="text-[#F4F4F5] tabular-nums">
                    {DAY_OF_WEEK_LABELS[slot.dayOfWeek]} · {slot.timeLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleRemoveExternalSlot(idx)}
                    aria-label="Termin entfernen"
                    className="min-w-[36px] min-h-[36px] -mr-2 flex items-center justify-center text-[#9A9AA6] hover:text-[#F59E0B]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}

              <div className="flex items-center gap-2 pt-1">
                <select
                  value={newSlotDay}
                  onChange={(e) => setNewSlotDay(Number(e.target.value))}
                  className="min-h-[42px] px-2.5 rounded bg-[#1A1A1E] border border-[#2E2E36] text-xs text-[#F4F4F5]"
                >
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                    <option key={d} value={d} className="bg-[#1A1A1E]">
                      {DAY_OF_WEEK_LABELS[d]}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newSlotTime}
                  onChange={(e) => setNewSlotTime(e.target.value)}
                  placeholder="17:00–19:00"
                  className="flex-1 min-h-[42px] px-2.5 rounded bg-[#1A1A1E] border border-[#2E2E36] focus:border-[#84A98C] focus:outline-none text-xs tabular-nums text-[#F4F4F5]"
                />
                <button
                  type="button"
                  onClick={() => void handleAddExternalSlot()}
                  aria-label="Termin hinzufügen"
                  className="min-w-[44px] min-h-[42px] rounded bg-[#84A98C] hover:bg-[#95B89C] text-[#111113] flex items-center justify-center transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Pause / Vacation / Sick */}
      <section className="px-4 py-5 space-y-3">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-widest text-[#9A9AA6]">
            Auszeiten (Pause · Krank · Urlaub)
          </h2>
          <p className="text-xs text-[#9A9AA6] mt-1">
            Werden aus deiner 28-Tage-Quote ausgeklammert.
          </p>
        </div>

        {settings.pauseRanges.length > 0 && (
          <div className="divide-y divide-[#2E2E36]/50">
            {settings.pauseRanges.map((pr) => (
              <div
                key={pr.id}
                className="flex items-center justify-between py-2 text-xs"
              >
                <span className="text-[#F4F4F5] tabular-nums">
                  <strong>{pr.reason}</strong> · {pr.start} – {pr.end}
                </span>
                <button
                  type="button"
                  onClick={() => void handleRemovePauseRange(pr.id)}
                  aria-label="Auszeit löschen"
                  className="min-w-[36px] min-h-[36px] -mr-2 flex items-center justify-center text-[#9A9AA6] hover:text-[#F59E0B]"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleAddPauseRange} className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[11px] text-[#9A9AA6]">Von</span>
              <input
                type="date"
                value={pauseStart}
                onChange={(e) => setPauseStart(e.target.value)}
                className="w-full min-h-[42px] px-2.5 rounded bg-[#1A1A1E] border border-[#2E2E36] focus:border-[#84A98C] focus:outline-none text-xs tabular-nums text-[#F4F4F5]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[#9A9AA6]">Bis</span>
              <input
                type="date"
                value={pauseEnd}
                onChange={(e) => setPauseEnd(e.target.value)}
                className="w-full min-h-[42px] px-2.5 rounded bg-[#1A1A1E] border border-[#2E2E36] focus:border-[#84A98C] focus:outline-none text-xs tabular-nums text-[#F4F4F5]"
              />
            </label>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={pauseReason}
              onChange={(e) => setPauseReason(e.target.value)}
              className="flex-1 min-h-[42px] px-2.5 rounded bg-[#1A1A1E] border border-[#2E2E36] text-xs text-[#F4F4F5]"
            >
              <option value="Pause" className="bg-[#1A1A1E]">Pause</option>
              <option value="Deload" className="bg-[#1A1A1E]">Deload</option>
              <option value="Krank" className="bg-[#1A1A1E]">Krank</option>
              <option value="Urlaub" className="bg-[#1A1A1E]">Urlaub</option>
            </select>
            <button
              type="submit"
              className="min-h-[42px] px-4 rounded bg-[#1A1A1E] border border-[#84A98C]/60 text-xs font-semibold text-[#84A98C] hover:bg-[#84A98C]/12 transition-colors"
            >
              Eintragen
            </button>
          </div>
        </form>
      </section>

      {/* Timer, Audio & Display */}
      <section className="px-4 py-5 space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-[#9A9AA6]">
          Timer & Gerät
        </h2>

        <div className="divide-y divide-[#2E2E36]/50">
          <ToggleRow
            title="Audio-Ping bei Pausenende"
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
          <ToggleRow
            title="Vibration"
            subtitle={!isVibrationSupported() ? 'In diesem Browser nicht verfügbar' : undefined}
            checked={settings.hapticsEnabled}
            onToggle={() => {
              const next = !settings.hapticsEnabled;
              void updateSettings({ hapticsEnabled: next });
              if (next) vibrateRestEnd();
            }}
          />
          <ToggleRow
            title="Display im Training anlassen"
            subtitle={!isWakeLockSupported() ? 'In diesem Browser nicht verfügbar' : undefined}
            checked={settings.wakeLockEnabled}
            onToggle={() =>
              void updateSettings({ wakeLockEnabled: !settings.wakeLockEnabled })
            }
          />
          <ToggleRow
            title="Benachrichtigung bei Pausenende"
            subtitle={!isNotificationSupported() ? 'In diesem Browser nicht verfügbar' : undefined}
            checked={settings.notificationsEnabled}
            onToggle={() => void handleToggleNotifications()}
          />
        </div>

        <div className="grid grid-cols-3 gap-2 pt-2">
          <label className="space-y-1">
            <span className="text-[11px] text-[#9A9AA6]">Warm-up (s)</span>
            <input
              type="number"
              min={0}
              max={180}
              step={15}
              value={settings.defaultWarmupRestSec}
              onChange={(e) =>
                void updateSettings({
                  defaultWarmupRestSec: Math.max(
                    0,
                    parseInt(e.target.value, 10) || 0
                  ),
                })
              }
              className="w-full min-h-[42px] px-2.5 rounded bg-[#1A1A1E] border border-[#2E2E36] focus:border-[#84A98C] focus:outline-none text-sm tabular-nums text-[#F4F4F5]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-[#9A9AA6]">Isolation (s)</span>
            <input
              type="number"
              min={15}
              max={300}
              step={15}
              value={settings.defaultIsolationRestSec}
              onChange={(e) =>
                void updateSettings({
                  defaultIsolationRestSec: Math.max(
                    15,
                    parseInt(e.target.value, 10) || 75
                  ),
                })
              }
              className="w-full min-h-[42px] px-2.5 rounded bg-[#1A1A1E] border border-[#2E2E36] focus:border-[#84A98C] focus:outline-none text-sm tabular-nums text-[#F4F4F5]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-[#9A9AA6]">Verbund (s)</span>
            <input
              type="number"
              min={30}
              max={360}
              step={15}
              value={settings.defaultCompoundRestSec}
              onChange={(e) =>
                void updateSettings({
                  defaultCompoundRestSec: Math.max(
                    30,
                    parseInt(e.target.value, 10) || 150
                  ),
                })
              }
              className="w-full min-h-[42px] px-2.5 rounded bg-[#1A1A1E] border border-[#2E2E36] focus:border-[#84A98C] focus:outline-none text-sm tabular-nums text-[#F4F4F5]"
            />
          </label>
        </div>
      </section>

      {/* Import & Backup */}
      <section className="px-4 py-5 space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-[#9A9AA6] pb-1">
          Daten · Import & Backup
        </h2>

        <button
          type="button"
          onClick={() => setShowFitNotes(true)}
          className="w-full min-h-[48px] px-3.5 rounded-md bg-[#1A1A1E] border border-[#84A98C]/50 text-sm font-semibold text-[#84A98C] hover:bg-[#222228] flex items-center justify-between transition-colors"
        >
          <span>FitNotes-CSV importieren</span>
          <FileUp className="w-4 h-4" />
        </button>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => void handleExportJson()}
            className="min-h-[48px] px-3.5 rounded-md bg-[#1A1A1E] border border-[#2E2E36] hover:border-[#84A98C]/60 text-xs font-semibold text-[#F4F4F5] flex items-center justify-between transition-colors"
          >
            <span>JSON-Backup</span>
            <Download className="w-4 h-4 text-[#84A98C]" />
          </button>

          <button
            type="button"
            onClick={() => void handleExportCsv()}
            className="min-h-[48px] px-3.5 rounded-md bg-[#1A1A1E] border border-[#2E2E36] hover:border-[#52B788]/60 text-xs font-semibold text-[#F4F4F5] flex items-center justify-between transition-colors"
          >
            <span>CSV-Export</span>
            <FileSpreadsheet className="w-4 h-4 text-[#52B788]" />
          </button>
        </div>

        <label className="w-full min-h-[44px] px-3.5 rounded-md bg-[#1A1A1E] border border-[#2E2E36] text-xs font-medium text-[#9A9AA6] hover:text-[#F4F4F5] flex items-center justify-between cursor-pointer transition-colors">
          <span>JSON-Backup wiederherstellen</span>
          <Upload className="w-4 h-4" />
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

function SwitchButton({
  checked,
  label,
  onToggle,
}: {
  checked: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      onClick={onToggle}
      className={`min-w-[50px] min-h-[30px] rounded-full p-1 transition-colors shrink-0 ${
        checked ? 'bg-[#84A98C]' : 'bg-[#1A1A1E] border border-[#2E2E36]'
      }`}
    >
      <span
        className={`block w-5 h-5 rounded-full transition-transform ${
          checked ? 'translate-x-5 bg-[#111113]' : 'translate-x-0 bg-[#9A9AA6]'
        }`}
      />
    </button>
  );
}

function ToggleRow({
  title,
  subtitle,
  checked,
  onToggle,
}: {
  title: string;
  subtitle?: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="py-3 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="text-sm font-medium text-[#F4F4F5]">{title}</div>
        {subtitle && <div className="text-xs text-[#9A9AA6] mt-0.5">{subtitle}</div>}
      </div>
      <SwitchButton checked={checked} label={title} onToggle={onToggle} />
    </div>
  );
}
