import { useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp, X } from 'lucide-react';
import { NumberField } from '../../components/NumberField';
import { db, nowIso } from '../../db/database';
import {
  countWorkouts,
  describeBackup,
  exportDatabaseAsJson,
  exportSetLogsAsCsv,
  readBackupFile,
  restoreDatabaseFromJson,
} from '../../engine/fitnotesImport';
import { BackupError, checkBackup, countLooseEnds } from '../../engine/backupCheck';
import { cloudText, cloudWhen } from '../../engine/cloud';
import { useCloud } from '../../services/cloudSync';
import { formatDateKeyDe, toLocalDateKey } from '../../engine/externalLoad';
import { playRestEndPing, unlockAudio } from '../../services/audio';
import { playPlateClank } from '../../services/plateSound';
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
  type GymProfile,
} from '../../types/domain';
import { GymProfilesView } from '../plans/GymProfilesView';
import { FitNotesImportModal } from './FitNotesImportModal';

interface SettingsViewProps {
  settings: AppSettings;
  exercises: Exercise[];
  gymProfiles: GymProfile[];
  /** Training days in the active plan */
  planDayCount: number;
  onSelectGymProfile: (gymProfileId: string) => void;
  onBack: () => void;
  onShowUndo: (message: string, onUndo: () => void) => void;
}

type SettingsAccordion = 'external' | 'timer' | 'gyms' | 'data';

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

/** Why a file was not loaded. Nothing has changed then: it is checked first and loaded in one step */
function refusal(error: unknown): string {
  const problem = error instanceof BackupError ? error.problem : 'other';
  if (problem === 'newer') return 'Diese Sicherung kommt aus einer neueren Version von Kilo. Öffne Kilo einmal mit Internet und versuche es dann noch einmal.';
  if (problem === 'damaged') return 'Diese Sicherung ist beschädigt. Hier wurde nichts geändert.';
  return 'Das hat nicht geklappt. Ist es eine Sicherung aus Kilo?';
}

function looseEndsNote(text: string): string {
  const n = countLooseEnds(checkBackup(readBackupFile(text)));
  if (n === 0) return '';
  return n === 1 ? ' Ein Eintrag darin ist unvollständig.' : ` ${n} Einträge darin sind unvollständig.`;
}

export function SettingsView({
  settings,
  exercises,
  gymProfiles,
  planDayCount,
  onSelectGymProfile,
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
  const cloud = useCloud();

  // Not chosen yet: whoever switched the rest signal off does not want to be surprised by another sound.
  const finishSound = settings.finishSoundEnabled ?? settings.soundEnabled;
  const soundWords = settings.soundEnabled
    ? finishSound
      ? 'Ton am Ende von Pause und Training'
      : 'Ton am Ende der Pause'
    : finishSound
      ? 'Ton am Ende des Trainings'
      : 'Ohne Ton';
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
        setStatusFeedback('Dein Handy erlaubt Kilo gerade keine Mitteilungen.');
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

  const handleExportJson = async () => {
    const json = await exportDatabaseAsJson();
    downloadTextFile(
      `kilo-sicherung-${todayStr}.json`,
      json,
      'application/json;charset=utf-8'
    );
    await updateSettings({ lastBackupAt: nowIso() });
    setStatusFeedback('Sicherung gespeichert.');
  };

  const handleExportCsv = async () => {
    const csv = await exportSetLogsAsCsv();
    downloadTextFile(`kilo-sets-${todayStr}.csv`, csv, 'text/csv;charset=utf-8');
    setStatusFeedback('Tabelle gespeichert.');
  };

  // Loading replaces everything: with workouts on this phone it takes a second tap
  const [pendingRestore, setPendingRestore] = useState<{ text: string; question: string } | null>(null);

  const restore = async (text: string) => {
    setPendingRestore(null);
    try {
      await restoreDatabaseFromJson(text);
      setStatusFeedback(`Sicherung geladen.${looseEndsNote(text)}`);
    } catch (error) {
      setStatusFeedback(refusal(error));
    }
  };

  const handleRestoreJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setStatusFeedback(null);
    const text = await file.text();
    input.value = '';
    // Looked at before anybody is asked: a question about a file that cannot be loaded is pointless
    try {
      checkBackup(readBackupFile(text));
    } catch (error) {
      setStatusFeedback(refusal(error));
      return;
    }
    const backup = describeBackup(text);
    const here = countWorkouts(await db.workoutSessions.toArray());
    if (!backup || here === 0) {
      await restore(text);
      return;
    }
    const trainings = (n: number) => (n === 1 ? '1 Training' : `${n} Trainings`);
    const from = backup.exportedAt ? ` vom ${formatDateKeyDe(toLocalDateKey(new Date(backup.exportedAt)))}` : '';
    setPendingRestore({
      text,
      question: `Die Sicherung${from} hat ${trainings(backup.workouts)}. Sie ersetzt alles auf diesem Handy, hier sind es ${trainings(here)}.${looseEndsNote(text)}`,
    });
  };

  const externalSummary = !settings.enableExternalLoad
    ? 'Aus, zum Beispiel für BJJ'
    : [
        settings.externalLoadLabel || 'BJJ',
        settings.plannedExternalSchedule.map((x) => DAY_OF_WEEK_LABELS[x.dayOfWeek]).join(' und '),
      ]
        .filter(Boolean)
        .join(' am ');
  const activeGym = gymProfiles.find((g) => g.id === settings.activeGymProfileId) ?? gymProfiles[0];

  const section = (key: SettingsAccordion, title: string, summary: string) => {
    const open = openSection === key;
    return (
      <h2>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpenSection(open ? null : key)}
          className="w-full min-h-[72px] py-3 flex items-center justify-between gap-3 text-left"
        >
          <span className="min-w-0">
            <span className="block text-[1.0625rem] font-bold leading-snug">{title}</span>
            <span className="block mt-0.5 text-[0.9375rem] font-normal text-ink-2 leading-snug">{summary}</span>
          </span>
          {open ? (
            <ChevronUp aria-hidden="true" className="w-5 h-5 text-ink-2 shrink-0" />
          ) : (
            <ChevronDown aria-hidden="true" className="w-5 h-5 text-ink-2 shrink-0" />
          )}
        </button>
      </h2>
    );
  };

  return (
    <div className="flex flex-col pb-8">
      <header className="pl-1 pr-4 pt-safe pb-2 flex items-center">
        <button
          type="button"
          onClick={onBack}
          aria-label="Zurück"
          className="w-12 h-12 shrink-0 flex items-center justify-center"
        >
          <ArrowLeft className="w-6 h-6" />
        </button>
        <h1 className="cast text-[min(1.375rem,8.6vw)] leading-tight">Einstellungen</h1>
      </header>

      {statusFeedback && (
        <div role="status" className="mx-4 mb-3 pl-4 bg-ink text-ground rounded-[3px] flex items-center justify-between gap-2">
          <span className="py-2 leading-snug">{statusFeedback}</span>
          <button
            type="button"
            onClick={() => setStatusFeedback(null)}
            aria-label="Meldung schließen"
            className="w-12 h-12 shrink-0 flex items-center justify-center focus-visible:outline-ground"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      <div className="px-4 border-t border-line divide-y divide-line">
        <section className="py-5">
          <h2 id="weekly-target" className="text-[1.0625rem] font-bold">
            Wochenziel
          </h2>
          <p className="mt-1 text-[0.9375rem] text-ink-2 leading-snug">
            So viele Trainings willst du schaffen. Dein Plan hat {planDayCount}{' '}
            {planDayCount === 1 ? 'Trainingstag' : 'Trainingstage'}.
          </p>
          <div role="group" aria-labelledby="weekly-target" className="mt-3 grid grid-cols-5 gap-1.5">
            {[2, 3, 4, 5, 6].map((target) => (
              <button
                key={target}
                type="button"
                onClick={() => void updateSettings({ weeklyGymTarget: target })}
                aria-pressed={settings.weeklyGymTarget === target}
                className={`min-h-[52px] rounded-[3px] text-[1.125rem] font-bold tabular-nums ${
                  settings.weeklyGymTarget === target ? 'seg-on' : 'seg-off'
                }`}
              >
                {target}
              </button>
            ))}
          </div>
        </section>

        <section>
          {section('external', 'Zweite Sportart', externalSummary)}
          {openSection === 'external' && (
            <div className="pb-6 space-y-5">
              <ToggleRow
                title="Mitzählen"
                hint="Termine stehen in deiner Woche, und Kilo achtet auf müde Muskeln."
                checked={settings.enableExternalLoad}
                onToggle={() => void updateSettings({ enableExternalLoad: !settings.enableExternalLoad })}
              />
              {settings.enableExternalLoad && (
                <>
                  <label className="block space-y-1">
                    <span className={LABEL}>Name</span>
                    <input
                      type="text"
                      value={settings.externalLoadLabel}
                      onChange={(e) => void updateSettings({ externalLoadLabel: e.target.value })}
                      className="field"
                    />
                  </label>

                  <div>
                    <p className={LABEL}>Feste Termine</p>
                    {settings.plannedExternalSchedule.length > 0 && (
                      <ul className="mt-1 border-y border-line divide-y divide-line">
                        {settings.plannedExternalSchedule.map((slot, idx) => (
                          <li
                            key={`${slot.dayOfWeek}-${slot.timeLabel}-${idx}`}
                            className="flex items-center justify-between gap-3 tabular-nums"
                          >
                            <span>
                              {DAY_OF_WEEK_LABELS[slot.dayOfWeek]}, {slot.timeLabel.replace('–', ' bis ')}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleRemoveExternalSlot(idx)}
                              aria-label={`Termin am ${DAY_OF_WEEK_LABELS[slot.dayOfWeek]} entfernen`}
                              className="w-12 h-12 -mr-3 flex items-center justify-center text-ink-2"
                            >
                              <X className="w-5 h-5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="mt-3 grid grid-cols-[4.5rem_1fr_1fr] gap-2">
                      <label className="space-y-1">
                        <span className={LABEL}>Tag</span>
                        <select value={newSlotDay} onChange={(e) => setNewSlotDay(Number(e.target.value))} className="field px-2">
                          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                            <option key={d} value={d}>
                              {DAY_OF_WEEK_LABELS[d]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-1 min-w-0">
                        <span className={LABEL}>von</span>
                        <input type="time" value={newSlotFrom} onChange={(e) => setNewSlotFrom(e.target.value)} className="field px-2" />
                      </label>
                      <label className="space-y-1 min-w-0">
                        <span className={LABEL}>bis</span>
                        <input type="time" value={newSlotTo} onChange={(e) => setNewSlotTo(e.target.value)} className="field px-2" />
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleAddExternalSlot()}
                      className="btn-secondary mt-2 w-full min-h-[48px] px-4 rounded-[3px] font-semibold text-left"
                    >
                      Termin hinzufügen
                    </button>
                  </div>

                  <div>
                    <p id="ext-default" className={LABEL}>
                      So zählt ein Termin, wenn du nichts einträgst
                    </p>
                    <div role="group" aria-labelledby="ext-default" className="mt-2 grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { id: 'hard_sparring', label: 'Sparring' },
                          { id: 'light_tech', label: 'Technik' },
                        ] as { id: 'hard_sparring' | 'light_tech'; label: string }[]
                      ).map((opt) => {
                        const active = (settings.defaultExternalIntensity ?? 'hard_sparring') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => void updateSettings({ defaultExternalIntensity: opt.id })}
                            aria-pressed={active}
                            className={`min-h-[48px] rounded-[3px] font-medium ${active ? 'seg-on' : 'seg-off'}`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </section>

        <section>
          {section('timer', 'Pausen und Töne', soundWords)}
          {openSection === 'timer' && (
            <div className="pb-6">
              <ToggleRow
                title="Ton am Ende der Pause"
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
                title="Ton am Ende des Trainings"
                checked={finishSound}
                onToggle={() => {
                  void updateSettings({ finishSoundEnabled: !finishSound });
                  if (!finishSound) {
                    unlockAudio();
                    playPlateClank();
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
              {hasNotifications && (
                <ToggleRow
                  title="Mitteilung, wenn Kilo im Hintergrund ist"
                  checked={settings.notificationsEnabled}
                  onToggle={() => void handleToggleNotifications()}
                />
              )}
              {hasWakeLock && (
                <ToggleRow
                  title="Bildschirm im Training anlassen"
                  checked={settings.wakeLockEnabled}
                  onToggle={() => void updateSettings({ wakeLockEnabled: !settings.wakeLockEnabled })}
                />
              )}
              <p className="mt-4 mb-2 text-ink-2 leading-snug">
                Pausen in Sekunden. Im Plan kannst du sie für jede Übung einzeln ändern.
              </p>
              <div className="divide-y divide-line border-y border-line">
                {(
                  [
                    { key: 'defaultCompoundRestSec', label: 'Große Übungen', min: 30 },
                    { key: 'defaultIsolationRestSec', label: 'Kleine Übungen', min: 15 },
                    { key: 'defaultWarmupRestSec', label: 'Aufwärmsätze', min: 0 },
                  ] as {
                    key: 'defaultCompoundRestSec' | 'defaultIsolationRestSec' | 'defaultWarmupRestSec';
                    label: string;
                    min: number;
                  }[]
                ).map((f) => (
                  <label key={f.key} className="py-2 flex items-center justify-between gap-3">
                    <span>{f.label}</span>
                    <span className="w-24">
                      <NumberField
                        value={settings[f.key]}
                        min={f.min}
                        max={600}
                        step={15}
                        onCommit={(n) => void updateSettings({ [f.key]: n })}
                      />
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </section>

        <section>
          {section(
            'gyms',
            gymProfiles.length > 1 ? 'Studios' : 'Studio',
            activeGym ? activeGym.name : 'Geräte und Gewichtsstufen'
          )}
          {openSection === 'gyms' && (
            <div className="pb-6">
              <GymProfilesView
                gymProfiles={gymProfiles}
                activeGymProfileId={activeGym?.id}
                exercises={exercises}
                onSelectGymProfile={onSelectGymProfile}
                onShowUndo={onShowUndo}
              />
            </div>
          )}
        </section>

        <section>
          {section('data', 'Sicherung', cloud.at ? `In Nextcloud, ${cloudWhen(cloud.at)}` : settings.lastBackupAt ? `Zuletzt am ${formatDateKeyDe(toLocalDateKey(new Date(settings.lastBackupAt)))}` : 'Noch keine')}
          {openSection === 'data' && (
            <div className="pb-6 space-y-2">
              <p className="mb-3 leading-snug text-ink-2">
                {cloudText(cloud, 'Kilo', 'Alles liegt nur auf diesem Handy.')}
              </p>
              <button type="button" onClick={() => void handleExportJson()} className={DATA_BTN}>
                Sicherung speichern
              </button>
              <label className={`${DATA_BTN} flex items-center cursor-pointer focus-within:outline-3 focus-within:outline-ink`}>
                Sicherung laden
                <input type="file" accept="application/json,.json,text/plain,.txt" onChange={(e) => void handleRestoreJson(e)} className="sr-only" />
              </label>
              {pendingRestore && (
                <div role="alert" className="my-3 pl-3 border-l-[3px] border-ink">
                  <p className="leading-snug">{pendingRestore.question}</p>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
                    <button
                      type="button"
                      onClick={() => void restore(pendingRestore.text)}
                      className="btn-secondary min-h-[48px] px-4 rounded-[3px] font-semibold"
                    >
                      Ersetzen
                    </button>
                    <button type="button" onClick={() => setPendingRestore(null)} className="btn-text min-h-[48px]">
                      Abbrechen
                    </button>
                  </div>
                </div>
              )}
              <button type="button" onClick={() => void handleExportCsv()} className={DATA_BTN}>
                Als Tabelle speichern (CSV)
              </button>
              <button type="button" onClick={() => setShowFitNotes(true)} className={DATA_BTN}>
                Aus FitNotes übernehmen
              </button>
            </div>
          )}
        </section>
      </div>

      {showFitNotes && (
        <FitNotesImportModal
          exercises={exercises}
          gymProfiles={gymProfiles}
          activeGymProfileId={activeGym?.id}
          onClose={() => setShowFitNotes(false)}
        />
      )}
    </div>
  );
}

const LABEL = 'block text-[0.9375rem] text-ink-2 leading-snug';
const DATA_BTN = 'btn-secondary w-full min-h-[52px] px-4 rounded-[3px] font-semibold text-left';

/** The whole row switches. Same rule as everywhere: outlined = off, filled = on. */
function ToggleRow({
  title,
  hint,
  checked,
  onToggle,
}: {
  title: string;
  hint?: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className="w-full min-h-[56px] py-2 flex items-center justify-between gap-4 text-left"
    >
      <span className="leading-snug">
        {title}
        {hint && <span className="block mt-0.5 text-[0.9375rem] text-ink-2">{hint}</span>}
      </span>
      <span
        aria-hidden="true"
        className={`relative w-[54px] h-[30px] shrink-0 rounded-[3px] border-2 ${
          checked ? 'bg-ink border-ink' : 'border-line-strong'
        }`}
      >
        <span
          className={`absolute inset-y-[3px] w-[18px] rounded-[1px] transition-transform ${
            checked ? 'translate-x-[29px] bg-ground' : 'translate-x-[3px] bg-line-strong'
          }`}
        />
      </span>
    </button>
  );
}
