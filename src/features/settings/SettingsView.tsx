import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  FileUp,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { createId, db, nowIso } from '../../db/database';
import {
  exportDatabaseAsJson,
  exportSetLogsAsCsv,
  restoreDatabaseFromJson,
} from '../../engine/fitnotesImport';
import { findPauseForDate } from '../../engine/volume';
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
  onShowUndo: (message: string, onUndo: () => void) => void;
}

type SettingsAccordion = 'timer' | 'pauses' | 'data';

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

function compactTimeLabel(raw: string): string {
  return raw.replace(/:00/g, '');
}

export function SettingsView({
  settings,
  exercises,
  onShowUndo,
}: SettingsViewProps) {
  const [showFitNotes, setShowFitNotes] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [openSection, setOpenSection] = useState<SettingsAccordion | null>(null);

  const [newSlotDay, setNewSlotDay] = useState<number>(4);
  const [newSlotTime, setNewSlotTime] = useState('17:00–19:00');

  const todayStr = new Date().toISOString().slice(0, 10);
  const [pauseStart, setPauseStart] = useState(todayStr);
  const [pauseEnd, setPauseEnd] = useState(todayStr);
  const [pauseReason, setPauseReason] = useState('Urlaub');

  const hasVibration = isVibrationSupported();
  const hasWakeLock = isWakeLockSupported();
  const hasNotifications = isNotificationSupported();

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
    const previous = settings.pauseRanges;
    const removed = previous.find((p) => p.id === id);
    const next = previous.filter((p) => p.id !== id);
    await updateSettings({ pauseRanges: next });

    onShowUndo(`${removed?.reason ?? 'Pause'} gelöscht`, () => {
      void updateSettings({ pauseRanges: previous });
    });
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

  const activePause = findPauseForDate(todayStr, settings.pauseRanges);
  const pausesSummary = activePause
    ? `${activePause.reason} aktiv`
    : settings.pauseRanges.length === 0
      ? 'Keine aktiv'
      : `${settings.pauseRanges.length} eingetragen`;

  const toggleAccordion = (key: SettingsAccordion) => {
    setOpenSection((prev) => (prev === key ? null : key));
  };

  return (
    <div className="flex flex-col divide-y divide-[#2C2B27] pb-28">
      <header className="px-4 pt-safe py-4">
        <h1 className="text-xl font-bold tracking-[-0.02em] text-[#EDEAE4]">
          Einstellungen
        </h1>
      </header>

      {statusFeedback && (
        <div
          role="status"
          className="px-4 py-3 bg-[#1C1B19] text-xs text-[#EDEAE4] flex items-center justify-between gap-2"
        >
          <span>{statusFeedback}</span>
          <button
            type="button"
            onClick={() => setStatusFeedback(null)}
            className="text-[#918E86] underline"
          >
            OK
          </button>
        </div>
      )}

      {/* Frequently used #1: Weekly Gym Target (directly visible, compact) */}
      <section className="px-4 py-5 space-y-3">
        <h2 className="text-sm font-semibold tracking-[-0.02em] text-[#EDEAE4]">
          Wochenziel (Gym)
        </h2>
        <div className="grid grid-cols-5 gap-2">
          {[2, 3, 4, 5, 6].map((target) => (
            <button
              key={target}
              type="button"
              onClick={() => void updateSettings({ weeklyGymTarget: target })}
              className={`min-h-[44px] rounded-md border text-sm font-bold font-mono tabular-nums transition-colors ${
                settings.weeklyGymTarget === target
                  ? 'bg-[#EDEAE4] border-[#EDEAE4] text-[#141312]'
                  : 'bg-[#1C1B19] border-[#2C2B27] text-[#EDEAE4]'
              }`}
            >
              {target}×
            </button>
          ))}
        </div>
      </section>

      {/* Frequently used #2: External Load (BJJ) toggle + compact chips when ON */}
      <section className="px-4 py-5 space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold tracking-[-0.02em] text-[#EDEAE4]">
              Externe Belastung (z. B. BJJ)
            </h2>
            <p className="text-xs text-[#918E86] mt-0.5">
              Feste Termine zählen automatisch mit.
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
          <div className="pt-1 space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-xs text-[#918E86]">Name</span>
                <input
                  type="text"
                  value={settings.externalLoadLabel}
                  onChange={(e) =>
                    void updateSettings({ externalLoadLabel: e.target.value })
                  }
                  className="w-full min-h-[40px] px-3 rounded-md bg-[#242320] border border-transparent focus:border-[#EDEAE4] focus:outline-none text-sm text-[#EDEAE4]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-[#918E86]">Ziel / Woche</span>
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
                  className="w-full min-h-[40px] px-3 rounded-md bg-[#242320] border border-transparent focus:border-[#EDEAE4] focus:outline-none text-sm font-mono tabular-nums text-[#EDEAE4]"
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs text-[#918E86]">
                Standard-Intensität
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'hard_sparring', label: 'Sparring' },
                    { id: 'light_tech', label: 'Technik' },
                  ] as { id: 'hard_sparring' | 'light_tech'; label: string }[]
                ).map((opt) => {
                  const active =
                    (settings.defaultExternalIntensity ?? 'hard_sparring') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        void updateSettings({ defaultExternalIntensity: opt.id })
                      }
                      className={`min-h-[38px] rounded-md border text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[#EDEAE4] border-[#EDEAE4] text-[#141312]'
                          : 'bg-[#1C1B19] border-[#2C2B27] text-[#918E86] hover:text-[#EDEAE4]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs text-[#918E86]">Feste Termine</span>

              {settings.plannedExternalSchedule.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {settings.plannedExternalSchedule.map((slot, idx) => (
                    <span
                      key={`${slot.dayOfWeek}-${slot.timeLabel}-${idx}`}
                      className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-md bg-[#1C1B19] border border-[#2C2B27] text-xs text-[#EDEAE4]"
                    >
                      <span>
                        {DAY_OF_WEEK_LABELS[slot.dayOfWeek]}{' '}
                        <span className="font-mono tabular-nums">
                          {compactTimeLabel(slot.timeLabel)}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleRemoveExternalSlot(idx)}
                        aria-label="Termin entfernen"
                        className="w-5 h-5 flex items-center justify-center rounded text-[#5E5C56] hover:text-[#EDEAE4]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2 pt-0.5">
                <select
                  value={newSlotDay}
                  onChange={(e) => setNewSlotDay(Number(e.target.value))}
                  className="min-h-[40px] px-2.5 rounded-md bg-[#242320] border border-[#2C2B27] text-xs text-[#EDEAE4]"
                >
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                    <option key={d} value={d} className="bg-[#1C1B19]">
                      {DAY_OF_WEEK_LABELS[d]}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newSlotTime}
                  onChange={(e) => setNewSlotTime(e.target.value)}
                  placeholder="17:00–19:00"
                  className="flex-1 min-h-[40px] px-2.5 rounded-md bg-[#242320] border border-transparent focus:border-[#EDEAE4] focus:outline-none text-xs font-mono tabular-nums text-[#EDEAE4] placeholder:text-[#5E5C56]"
                />
                <button
                  type="button"
                  onClick={() => void handleAddExternalSlot()}
                  aria-label="Termin hinzufügen"
                  className="min-w-[40px] min-h-[40px] rounded-md bg-[#EDEAE4] hover:bg-[#DDD9D0] text-[#141312] flex items-center justify-center transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Accordion #1: Timer & Gerät */}
      <section className="px-4 py-1">
        <button
          type="button"
          aria-expanded={openSection === 'timer'}
          onClick={() => toggleAccordion('timer')}
          className="w-full min-h-[56px] py-2.5 flex items-center justify-between gap-3 text-left"
        >
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#EDEAE4]">Timer & Gerät</div>
            <div className="text-xs text-[#918E86] truncate mt-0.5">
              {settings.soundEnabled ? 'Audio an' : 'Audio aus'} ·{' '}
              <span className="font-mono tabular-nums">
                {settings.defaultCompoundRestSec}s / {settings.defaultIsolationRestSec}s
              </span>
            </div>
          </div>
          {openSection === 'timer' ? (
            <ChevronUp className="w-4 h-4 text-[#918E86] shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#5E5C56] shrink-0" />
          )}
        </button>

        {openSection === 'timer' && (
          <div className="pb-5 pt-1 space-y-3">
            <div className="divide-y divide-[#2C2B27]/60 border-t border-[#2C2B27]">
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
              {hasVibration && (
                <ToggleRow
                  title="Vibration"
                  checked={settings.hapticsEnabled}
                  onToggle={() => {
                    const next = !settings.hapticsEnabled;
                    void updateSettings({ hapticsEnabled: next });
                    if (next) vibrateRestEnd();
                  }}
                />
              )}
              {hasWakeLock && (
                <ToggleRow
                  title="Display im Training anlassen"
                  checked={settings.wakeLockEnabled}
                  onToggle={() =>
                    void updateSettings({ wakeLockEnabled: !settings.wakeLockEnabled })
                  }
                />
              )}
              {hasNotifications && (
                <ToggleRow
                  title="Benachrichtigung bei Pausenende"
                  checked={settings.notificationsEnabled}
                  onToggle={() => void handleToggleNotifications()}
                />
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <label className="space-y-1">
                <span className="text-[11px] text-[#918E86]">Aufwärmen (s)</span>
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
                  className="w-full min-h-[40px] px-2.5 rounded-md bg-[#242320] border border-transparent focus:border-[#EDEAE4] focus:outline-none text-sm font-mono tabular-nums text-[#EDEAE4]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[#918E86]">Isolation (s)</span>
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
                  className="w-full min-h-[40px] px-2.5 rounded-md bg-[#242320] border border-transparent focus:border-[#EDEAE4] focus:outline-none text-sm font-mono tabular-nums text-[#EDEAE4]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[#918E86]">Verbund (s)</span>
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
                  className="w-full min-h-[40px] px-2.5 rounded-md bg-[#242320] border border-transparent focus:border-[#EDEAE4] focus:outline-none text-sm font-mono tabular-nums text-[#EDEAE4]"
                />
              </label>
            </div>
          </div>
        )}
      </section>

      {/* Accordion #2: Pausen & Urlaub */}
      <section className="px-4 py-1">
        <button
          type="button"
          aria-expanded={openSection === 'pauses'}
          onClick={() => toggleAccordion('pauses')}
          className="w-full min-h-[56px] py-2.5 flex items-center justify-between gap-3 text-left"
        >
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#EDEAE4]">
              Pausen & Urlaub
            </div>
            <div className="text-xs text-[#918E86] truncate mt-0.5">
              {pausesSummary}
            </div>
          </div>
          {openSection === 'pauses' ? (
            <ChevronUp className="w-4 h-4 text-[#918E86] shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#5E5C56] shrink-0" />
          )}
        </button>

        {openSection === 'pauses' && (
          <div className="pb-5 pt-1 space-y-3 border-t border-[#2C2B27]">
            <p className="text-xs text-[#918E86] pt-2">
              Werden neutral aus deiner <span className="font-mono tabular-nums">28</span>-Tage-Aktivität ausgeklammert.
            </p>

            {settings.pauseRanges.length > 0 && (
              <div className="divide-y divide-[#2C2B27]/60">
                {settings.pauseRanges.map((pr) => (
                  <div
                    key={pr.id}
                    className="flex items-center justify-between py-2 text-xs"
                  >
                    <span className="text-[#EDEAE4]">
                      <strong>{pr.reason}</strong> ·{' '}
                      <span className="font-mono tabular-nums">
                        {pr.start} – {pr.end}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleRemovePauseRange(pr.id)}
                      aria-label="Pause löschen"
                      className="min-w-[36px] min-h-[36px] -mr-2 flex items-center justify-center text-[#5E5C56] hover:text-[#EDEAE4]"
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
                  <span className="text-[11px] text-[#918E86]">Von</span>
                  <input
                    type="date"
                    value={pauseStart}
                    onChange={(e) => setPauseStart(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 rounded-md bg-[#242320] border border-transparent focus:border-[#EDEAE4] focus:outline-none text-xs font-mono tabular-nums text-[#EDEAE4]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#918E86]">Bis</span>
                  <input
                    type="date"
                    value={pauseEnd}
                    onChange={(e) => setPauseEnd(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 rounded-md bg-[#242320] border border-transparent focus:border-[#EDEAE4] focus:outline-none text-xs font-mono tabular-nums text-[#EDEAE4]"
                  />
                </label>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={pauseReason}
                  onChange={(e) => setPauseReason(e.target.value)}
                  className="flex-1 min-h-[40px] px-2.5 rounded-md bg-[#242320] border border-[#2C2B27] text-xs text-[#EDEAE4]"
                >
                  <option value="Pause" className="bg-[#1C1B19]">Pause</option>
                  <option value="Deload" className="bg-[#1C1B19]">Deload</option>
                  <option value="Krank" className="bg-[#1C1B19]">Krank</option>
                  <option value="Urlaub" className="bg-[#1C1B19]">Urlaub</option>
                </select>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-md bg-[#EDEAE4] hover:bg-[#DDD9D0] text-xs font-semibold text-[#141312] transition-colors"
                >
                  Eintragen
                </button>
              </div>
            </form>
          </div>
        )}
      </section>

      {/* Accordion #3: Daten & Backup */}
      <section className="px-4 py-1">
        <button
          type="button"
          aria-expanded={openSection === 'data'}
          onClick={() => toggleAccordion('data')}
          className="w-full min-h-[56px] py-2.5 flex items-center justify-between gap-3 text-left"
        >
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#EDEAE4]">
              Daten & Backup
            </div>
            <div className="text-xs text-[#918E86] truncate mt-0.5">
              FitNotes-CSV · JSON-Backup · CSV-Export
            </div>
          </div>
          {openSection === 'data' ? (
            <ChevronUp className="w-4 h-4 text-[#918E86] shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#5E5C56] shrink-0" />
          )}
        </button>

        {openSection === 'data' && (
          <div className="pb-5 pt-2.5 space-y-2.5 border-t border-[#2C2B27]">
            <button
              type="button"
              onClick={() => setShowFitNotes(true)}
              className="w-full min-h-[46px] px-3.5 rounded-lg bg-[#EDEAE4] hover:bg-[#DDD9D0] text-sm font-semibold text-[#141312] flex items-center justify-between transition-colors"
            >
              <span>FitNotes-CSV importieren</span>
              <FileUp className="w-4 h-4" />
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void handleExportJson()}
                className="min-h-[44px] px-3.5 rounded-md bg-[#1C1B19] border border-[#2C2B27] hover:border-[#918E86] text-xs font-semibold text-[#EDEAE4] flex items-center justify-between transition-colors"
              >
                <span>JSON-Backup</span>
                <Download className="w-4 h-4 text-[#918E86]" />
              </button>

              <button
                type="button"
                onClick={() => void handleExportCsv()}
                className="min-h-[44px] px-3.5 rounded-md bg-[#1C1B19] border border-[#2C2B27] hover:border-[#918E86] text-xs font-semibold text-[#EDEAE4] flex items-center justify-between transition-colors"
              >
                <span>CSV-Export</span>
                <FileSpreadsheet className="w-4 h-4 text-[#918E86]" />
              </button>
            </div>

            <label className="w-full min-h-[44px] px-3.5 rounded-md bg-[#1C1B19] border border-[#2C2B27] text-xs font-medium text-[#918E86] hover:text-[#EDEAE4] flex items-center justify-between cursor-pointer transition-colors">
              <span>JSON-Backup wiederherstellen</span>
              <Upload className="w-4 h-4" />
              <input
                type="file"
                accept="application/json,.json"
                onChange={handleRestoreJson}
                className="sr-only"
              />
            </label>
          </div>
        )}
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
      className={`min-w-[48px] min-h-[28px] rounded-full p-1 transition-colors shrink-0 ${
        checked ? 'bg-[#EDEAE4]' : 'bg-[#1C1B19] border border-[#2C2B27]'
      }`}
    >
      <span
        className={`block w-4 h-4 rounded-full transition-transform ${
          checked ? 'translate-x-5 bg-[#141312]' : 'translate-x-0 bg-[#5E5C56]'
        }`}
      />
    </button>
  );
}

function ToggleRow({
  title,
  checked,
  onToggle,
}: {
  title: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="py-3 flex items-center justify-between gap-3">
      <span className="text-sm font-medium text-[#EDEAE4]">{title}</span>
      <SwitchButton checked={checked} label={title} onToggle={onToggle} />
    </div>
  );
}
