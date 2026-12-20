import { useState } from 'react';
import {
  ArrowLeft,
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
import { formatDateKeyDe, toLocalDateKey } from '../../engine/externalLoad';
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
  onBack: () => void;
  onShowUndo: (message: string, onUndo: () => void) => void;
}

type SettingsAccordion = 'external' | 'timer' | 'pauses' | 'data';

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
  onBack,
  onShowUndo,
}: SettingsViewProps) {
  const [showFitNotes, setShowFitNotes] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [openSection, setOpenSection] = useState<SettingsAccordion | null>(null);

  const [newSlotDay, setNewSlotDay] = useState<number>(4);
  const [newSlotFrom, setNewSlotFrom] = useState('17:00');
  const [newSlotTo, setNewSlotTo] = useState('19:00');

  const todayStr = toLocalDateKey(new Date());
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
      {
        dayOfWeek: newSlotDay,
        timeLabel: newSlotTo ? `${newSlotFrom || '18:00'}–${newSlotTo}` : newSlotFrom || '18:00',
      },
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
    setStatusFeedback('Backup gespeichert.');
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

  const externalDaysText = settings.plannedExternalSchedule
    .map((s) => DAY_OF_WEEK_LABELS[s.dayOfWeek])
    .join(' & ');
  const externalIntensityText =
    (settings.defaultExternalIntensity ?? 'hard_sparring') === 'hard_sparring'
      ? 'Sparring'
      : 'Technik';
  const externalSummary = !settings.enableExternalLoad
    ? 'Aus'
    : [
        settings.externalLoadLabel || 'BJJ',
        externalDaysText || `${settings.weeklyExternalTarget}×/Woche`,
        externalIntensityText,
      ].join(' · ');

  const toggleAccordion = (key: SettingsAccordion) => {
    setOpenSection((prev) => (prev === key ? null : key));
  };

  return (
    <div className="flex flex-col divide-y divide-[#26262B] pb-16 bg-[#0D0D0F] min-h-dvh">
      {/* Clean Back Header */}
      <header className="px-4 pt-safe py-3.5 flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Zurück"
          className="min-h-[44px] -ml-2 px-2 rounded-lg text-[#F5F5F7] hover:bg-[#18181B] inline-flex items-center gap-1.5 text-[15px] font-medium transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
          <span>Zurück</span>
        </button>
        <h1 className="text-[20px] font-bold tracking-[-0.02em] text-[#F5F5F7] ml-1">
          Einstellungen
        </h1>
      </header>

      {statusFeedback && (
        <div
          role="status"
          className="px-4 py-3 bg-[#18181B] text-[14px] text-[#F5F5F7] flex items-center justify-between gap-2"
        >
          <span>{statusFeedback}</span>
          <button
            type="button"
            onClick={() => setStatusFeedback(null)}
            className="min-w-[44px] min-h-[44px] text-[#F5F5F7] font-semibold"
          >
            OK
          </button>
        </div>
      )}

      {/* Weekly Gym Target (always directly visible at top) */}
      <section className="px-4 py-5 space-y-3">
        <h2 className="text-[16px] font-semibold text-[#F5F5F7]">
          Wochenziel
        </h2>
        <div className="grid grid-cols-5 gap-2">
          {[2, 3, 4, 5, 6].map((target) => (
            <button
              key={target}
              type="button"
              onClick={() => void updateSettings({ weeklyGymTarget: target })}
              aria-pressed={settings.weeklyGymTarget === target}
              className={`min-h-[46px] rounded-lg text-[16px] font-semibold tabular-nums transition-colors ${
                settings.weeklyGymTarget === target
                  ? 'seg-on'
                  : 'bg-[#18181B] text-[#F5F5F7] hover:bg-[#242429]'
              }`}
            >
              {target}×
            </button>
          ))}
        </div>
      </section>

      {/* Accordion #1: Externe Belastung (compact collapsed row by default) */}
      <section className="px-4 py-1">
        <button
          type="button"
          aria-expanded={openSection === 'external'}
          onClick={() => toggleAccordion('external')}
          className="w-full min-h-[60px] py-3 flex items-center justify-between gap-3 text-left"
        >
          <div className="min-w-0">
            <div className="text-[16px] font-semibold text-[#F5F5F7] truncate">
              Weitere Sportart (z. B. BJJ)
            </div>
            <div className="text-[13px] text-[#A1A1AA] truncate mt-0.5">{externalSummary}</div>
          </div>
          {openSection === 'external' ? (
            <ChevronUp className="w-5 h-5 text-[#A1A1AA] shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-[#A1A1AA] shrink-0" />
          )}
        </button>

        {openSection === 'external' && (
          <div className="pb-5 space-y-3.5 border-t border-[#26262B]">
            <ToggleRow
              title="Aktiv"
              checked={settings.enableExternalLoad}
              onToggle={() => void updateSettings({ enableExternalLoad: !settings.enableExternalLoad })}
            />
            {settings.enableExternalLoad && (
            <>
            <p className="text-[14px] text-[#A1A1AA]">
              Feste Termine zählen automatisch mit.
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1.5">
                <span className="text-[13px] text-[#A1A1AA]">Name</span>
                <input
                  type="text"
                  value={settings.externalLoadLabel}
                  onChange={(e) =>
                    void updateSettings({ externalLoadLabel: e.target.value })
                  }
                  className="w-full min-h-[44px] px-3 rounded-lg bg-[#18181B] border border-transparent focus:border-[#22C55E] focus:outline-none text-[15px] text-[#F5F5F7]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-[13px] text-[#A1A1AA]">Ziel / Woche</span>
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
                  className="w-full min-h-[44px] px-3 rounded-lg bg-[#18181B] border border-transparent focus:border-[#22C55E] focus:outline-none text-[15px] tabular-nums text-[#F5F5F7]"
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[13px] text-[#A1A1AA]">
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
                      aria-pressed={active}
                      className={`min-h-[44px] rounded-lg text-[14px] font-medium transition-colors ${
                        active ? 'seg-on' : 'seg-off'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-[13px] text-[#A1A1AA]">Feste Termine</span>

              {settings.plannedExternalSchedule.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {settings.plannedExternalSchedule.map((slot, idx) => (
                    <span
                      key={`${slot.dayOfWeek}-${slot.timeLabel}-${idx}`}
                      className="inline-flex items-center gap-0.5 pl-3 rounded-lg bg-[#18181B] text-[14px] text-[#F5F5F7] tabular-nums"
                    >
                      <span>
                        {DAY_OF_WEEK_LABELS[slot.dayOfWeek]}{' '}
                        {compactTimeLabel(slot.timeLabel)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleRemoveExternalSlot(idx)}
                        aria-label="Termin entfernen"
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded text-[#A1A1AA] hover:text-[#F5F5F7]"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-[64px_1fr_1fr_44px] gap-2 pt-0.5 items-end">
                <label className="space-y-1.5">
                  <span className="block text-[13px] text-[#A1A1AA]">Tag</span>
                  <select
                    value={newSlotDay}
                    onChange={(e) => setNewSlotDay(Number(e.target.value))}
                    className="w-full min-h-[44px] px-2 rounded-lg bg-[#18181B] text-[14px] text-[#F5F5F7]"
                  >
                    {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                      <option key={d} value={d} className="bg-[#18181B]">
                        {DAY_OF_WEEK_LABELS[d]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1.5 min-w-0">
                  <span className="block text-[13px] text-[#A1A1AA]">Von</span>
                  <input
                    type="time"
                    value={newSlotFrom}
                    onChange={(e) => setNewSlotFrom(e.target.value)}
                    className="w-full min-w-0 min-h-[44px] px-2 rounded-lg bg-[#18181B] border border-transparent focus:border-[#22C55E] focus:outline-none text-[14px] tabular-nums text-[#F5F5F7] [color-scheme:dark]"
                  />
                </label>
                <label className="space-y-1.5 min-w-0">
                  <span className="block text-[13px] text-[#A1A1AA]">Bis</span>
                  <input
                    type="time"
                    value={newSlotTo}
                    onChange={(e) => setNewSlotTo(e.target.value)}
                    className="w-full min-w-0 min-h-[44px] px-2 rounded-lg bg-[#18181B] border border-transparent focus:border-[#22C55E] focus:outline-none text-[14px] tabular-nums text-[#F5F5F7] [color-scheme:dark]"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => void handleAddExternalSlot()}
                  aria-label="Termin hinzufügen"
                  className="min-h-[44px] rounded-lg btn-secondary flex items-center justify-center transition-colors"
                >
                  <Plus className="w-4 h-4" strokeWidth={2.5} />
                </button>
              </div>
            </div>
            </>
            )}
          </div>
        )}
      </section>

      {/* Accordion #2: Timer & Gerät */}
      <section className="px-4 py-1">
        <button
          type="button"
          aria-expanded={openSection === 'timer'}
          onClick={() => toggleAccordion('timer')}
          className="w-full min-h-[60px] py-3 flex items-center justify-between gap-3 text-left"
        >
          <div className="min-w-0">
            <div className="text-[16px] font-semibold text-[#F5F5F7]">Timer & Gerät</div>
            <div className="text-[13px] text-[#A1A1AA] tabular-nums truncate mt-0.5">
              {settings.soundEnabled ? 'Ton an' : 'Ton aus'} · Pausen{' '}
              {settings.defaultWarmupRestSec} / {settings.defaultIsolationRestSec} /{' '}
              {settings.defaultCompoundRestSec} s
            </div>
          </div>
          {openSection === 'timer' ? (
            <ChevronUp className="w-5 h-5 text-[#A1A1AA] shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-[#A1A1AA] shrink-0" />
          )}
        </button>

        {openSection === 'timer' && (
          <div className="pb-5 pt-1 space-y-3">
            <div className="divide-y divide-[#26262B] border-t border-[#26262B]">
              <ToggleRow
                title="Ton bei Pausenende"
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
              <label className="space-y-1.5">
                <span className="text-[13px] text-[#A1A1AA]">Aufwärmen (s)</span>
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
                  className="w-full min-h-[44px] px-3 rounded-lg bg-[#18181B] border border-transparent focus:border-[#22C55E] focus:outline-none text-[15px] tabular-nums text-[#F5F5F7]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-[13px] text-[#A1A1AA]">Isolation (s)</span>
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
                  className="w-full min-h-[44px] px-3 rounded-lg bg-[#18181B] border border-transparent focus:border-[#22C55E] focus:outline-none text-[15px] tabular-nums text-[#F5F5F7]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-[13px] text-[#A1A1AA]">Verbund (s)</span>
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
                  className="w-full min-h-[44px] px-3 rounded-lg bg-[#18181B] border border-transparent focus:border-[#22C55E] focus:outline-none text-[15px] tabular-nums text-[#F5F5F7]"
                />
              </label>
            </div>
          </div>
        )}
      </section>

      {/* Accordion #3: Pausen & Urlaub */}
      <section className="px-4 py-1">
        <button
          type="button"
          aria-expanded={openSection === 'pauses'}
          onClick={() => toggleAccordion('pauses')}
          className="w-full min-h-[60px] py-3 flex items-center justify-between gap-3 text-left"
        >
          <div className="min-w-0">
            <div className="text-[16px] font-semibold text-[#F5F5F7]">
              Pausen & Urlaub
            </div>
            <div className="text-[13px] text-[#A1A1AA] truncate mt-0.5">
              {pausesSummary}
            </div>
          </div>
          {openSection === 'pauses' ? (
            <ChevronUp className="w-5 h-5 text-[#A1A1AA] shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-[#A1A1AA] shrink-0" />
          )}
        </button>

        {openSection === 'pauses' && (
          <div className="pb-5 pt-1 space-y-3 border-t border-[#26262B]">
            <p className="text-[14px] text-[#A1A1AA] pt-2">
              Werden neutral aus deiner 28-Tage-Aktivität ausgeklammert.
            </p>

            {settings.pauseRanges.length > 0 && (
              <div className="divide-y divide-[#26262B]">
                {settings.pauseRanges.map((pr) => (
                  <div
                    key={pr.id}
                    className="flex items-center justify-between py-2.5 text-[14px]"
                  >
                    <span className="text-[#F5F5F7] tabular-nums">
                      <strong>{pr.reason}</strong> ·{' '}
                      {pr.start === pr.end
                        ? formatDateKeyDe(pr.start)
                        : `${formatDateKeyDe(pr.start)} – ${formatDateKeyDe(pr.end)}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleRemovePauseRange(pr.id)}
                      aria-label={`${pr.reason} löschen`}
                      className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#A1A1AA] hover:text-[#F5F5F7]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleAddPauseRange} className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1.5">
                  <span className="text-[13px] text-[#A1A1AA]">Von</span>
                  <input
                    type="date"
                    value={pauseStart}
                    onChange={(e) => setPauseStart(e.target.value)}
                    className="w-full min-h-[44px] px-2.5 rounded-lg bg-[#18181B] border border-transparent focus:border-[#22C55E] focus:outline-none text-[14px] tabular-nums text-[#F5F5F7] [color-scheme:dark]"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-[13px] text-[#A1A1AA]">Bis</span>
                  <input
                    type="date"
                    value={pauseEnd}
                    onChange={(e) => setPauseEnd(e.target.value)}
                    className="w-full min-h-[44px] px-2.5 rounded-lg bg-[#18181B] border border-transparent focus:border-[#22C55E] focus:outline-none text-[14px] tabular-nums text-[#F5F5F7] [color-scheme:dark]"
                  />
                </label>
              </div>
              <div className="flex items-end gap-2">
                <label className="flex-1 space-y-1.5">
                  <span className="block text-[13px] text-[#A1A1AA]">Grund</span>
                <select
                  value={pauseReason}
                  onChange={(e) => setPauseReason(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-lg bg-[#18181B] text-[14px] text-[#F5F5F7]"
                >
                  <option value="Pause" className="bg-[#18181B]">Pause</option>
                  <option value="Entlastung" className="bg-[#18181B]">Entlastung</option>
                  <option value="Krank" className="bg-[#18181B]">Krank</option>
                  <option value="Urlaub" className="bg-[#18181B]">Urlaub</option>
                </select>
                </label>
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded-lg btn-primary text-[14px] transition-colors"
                >
                  Speichern
                </button>
              </div>
            </form>
          </div>
        )}
      </section>

      {/* Accordion #4: Daten & Backup */}
      <section className="px-4 py-1">
        <button
          type="button"
          aria-expanded={openSection === 'data'}
          onClick={() => toggleAccordion('data')}
          className="w-full min-h-[60px] py-3 flex items-center justify-between gap-3 text-left"
        >
          <div className="min-w-0">
            <div className="text-[16px] font-semibold text-[#F5F5F7]">
              Daten & Backup
            </div>
            <div className="text-[13px] text-[#A1A1AA] truncate mt-0.5">
              FitNotes-Import · Backup · CSV-Export
            </div>
          </div>
          {openSection === 'data' ? (
            <ChevronUp className="w-5 h-5 text-[#A1A1AA] shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-[#A1A1AA] shrink-0" />
          )}
        </button>

        {openSection === 'data' && (
          <div className="pb-5 pt-3 space-y-2.5 border-t border-[#26262B]">
            <button
              type="button"
              onClick={() => setShowFitNotes(true)}
              className="w-full min-h-[48px] px-4 rounded-xl btn-secondary text-[15px] font-semibold flex items-center justify-between transition-colors"
            >
              <span>FitNotes-CSV importieren</span>
              <FileUp className="w-4 h-4" />
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void handleExportJson()}
                className="min-h-[46px] px-3.5 rounded-lg bg-[#18181B] hover:bg-[#242429] text-[14px] font-medium text-[#F5F5F7] flex items-center justify-between transition-colors"
              >
                <span>Backup speichern</span>
                <Download className="w-4 h-4 text-[#A1A1AA]" />
              </button>

              <button
                type="button"
                onClick={() => void handleExportCsv()}
                className="min-h-[46px] px-3.5 rounded-lg bg-[#18181B] hover:bg-[#242429] text-[14px] font-medium text-[#F5F5F7] flex items-center justify-between transition-colors"
              >
                <span>CSV-Export</span>
                <FileSpreadsheet className="w-4 h-4 text-[#A1A1AA]" />
              </button>
            </div>

            <label className="w-full min-h-[46px] px-3.5 rounded-lg bg-[#18181B] hover:bg-[#242429] text-[14px] font-medium text-[#A1A1AA] hover:text-[#F5F5F7] flex items-center justify-between cursor-pointer transition-colors">
              <span>Backup wiederherstellen</span>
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
      className="min-w-[52px] min-h-[44px] flex items-center justify-end shrink-0"
    >
      <span
        className={`w-[50px] h-[30px] rounded-full p-1 transition-colors ${
          checked ? 'bg-[#22C55E]' : 'bg-[#3F3F46]'
        }`}
      >
        <span
          className={`block w-[22px] h-[22px] rounded-full transition-transform ${
            checked ? 'translate-x-5 bg-[#090D0A]' : 'translate-x-0 bg-[#D4D4D8]'
          }`}
        />
      </span>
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
    <div className="py-2 min-h-[56px] flex items-center justify-between gap-3">
      <span className="text-[15px] text-[#F5F5F7]">{title}</span>
      <SwitchButton checked={checked} label={title} onToggle={onToggle} />
    </div>
  );
}
