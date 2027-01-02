import { useLayoutEffect, useState } from 'react';
import { Choice } from '../../components/Choice';
import { NumberField } from '../../components/NumberField';
import { PageHead } from '../../components/PageHead';
import { db, nowIso } from '../../db/database';
import { Glyph, type GlyphName } from '../../design/Glyph';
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
import { useBack } from '../../hooks/useBack';
import { playRestEndPing, unlockAudio } from '../../services/audio';
import { plateHits, playPlateHits } from '../../services/plateSound';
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

type SettingsPage = 'external' | 'timer' | 'gyms' | 'data';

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
  /** One thing per page, the list leads to them */
  const [page, setPage] = useState<SettingsPage | null>(null);
  useBack(page !== null, () => setPage(null));
  useLayoutEffect(() => void window.scrollTo(0, 0), [page]);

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

  // Loading replaces everything: it always takes a second tap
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
    // Here everything has been set up already: even without a workout there is a plan, gyms and exercises to lose
    const backup = describeBackup(text);
    const here = countWorkouts(await db.workoutSessions.toArray());
    const trainings = (n: number) => (n === 0 ? 'noch kein Training' : n === 1 ? '1 Training' : `${n} Trainings`);
    const from = backup?.exportedAt ? ` vom ${formatDateKeyDe(toLocalDateKey(new Date(backup.exportedAt)))}` : '';
    setPendingRestore({
      text,
      question: `Die Sicherung${from} hat ${trainings(backup?.workouts ?? 0)}. Sie ersetzt alles auf diesem Handy, auch deinen Plan. Hier ${here > 1 ? 'sind es' : 'ist'} ${trainings(here)}.${looseEndsNote(text)}`,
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

  const title: Record<SettingsPage, string> = {
    external: 'Zweite Sportart',
    timer: 'Pausen und Töne',
    gyms: gymProfiles.length > 1 ? 'Studios' : 'Studio',
    data: 'Sicherung',
  };
  const entry = (key: SettingsPage, glyph: GlyphName, summary: string) => (
    <li>
      <button type="button" onClick={() => setPage(key)} className="row min-h-[66px]">
        <Glyph name={glyph} size={22} className="text-ink-2" />
        <span className="flex-1 min-w-0">
          <span className="block font-bold">{title[key]}</span>
          <span className="block text-[max(13px,0.9375rem)] text-ink-2 leading-snug">{summary}</span>
        </span>
        <Glyph name="open" size={18} weight={2.6} className="text-steel" />
      </button>
    </li>
  );

  return (
    <div className="flex flex-col pb-8">
      <PageHead title={page ? title[page] : 'Einstellungen'} onBack={page ? () => setPage(null) : onBack} />

      {statusFeedback && (
        <div role="status" className="mx-4 mt-3 pl-4 bg-raised-2 text-ink rounded-xl flex items-center justify-between gap-2">
          <span className="py-2 leading-snug">{statusFeedback}</span>
          <button
            type="button"
            onClick={() => setStatusFeedback(null)}
            aria-label="Meldung schließen"
            className="w-12 h-12 shrink-0 flex items-center justify-center"
          >
            <Glyph name="cross" size={19} weight={2.6} />
          </button>
        </div>
      )}

      <div className="px-4 pt-4">
        {page === null && (
          <div className="grid grid-cols-1 gap-2.5">
            <section className="tile px-4 pt-3.5 pb-4 [--choice-bg:var(--color-raised)]">
              <h2 className="font-bold leading-snug">Trainings pro Woche</h2>
              <p className="mt-0.5 mb-3 text-[max(13px,0.9375rem)] text-ink-2 leading-snug">
                Dein Plan hat {planDayCount} {planDayCount === 1 ? 'Trainingstag' : 'Trainingstage'}.
              </p>
              <Choice
                label="Trainings pro Woche"
                value={settings.weeklyGymTarget}
                options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: n }))}
                onChange={(weeklyGymTarget) => void updateSettings({ weeklyGymTarget })}
              />
            </section>
            <ul className="rows [--row-inset:50px]">
              {entry('timer', 'bell', soundWords)}
              {entry('gyms', 'house', activeGym ? activeGym.name : 'Geräte und Gewichtsstufen')}
              {entry('external', 'person', externalSummary)}
              {entry('data', 'shield', cloud.at ? `In Nextcloud, ${cloudWhen(cloud.at)}` : settings.lastBackupAt ? `Zuletzt am ${formatDateKeyDe(toLocalDateKey(new Date(settings.lastBackupAt)))}` : 'Noch keine')}
            </ul>
          </div>
        )}

          {page === 'external' && (
            <div className="space-y-5">
              <div className="rows">
                <ToggleRow
                  title="Mitzählen"
                  hint="Termine stehen in deiner Woche, und Kilo achtet auf müde Muskeln."
                  checked={settings.enableExternalLoad}
                  onToggle={() => void updateSettings({ enableExternalLoad: !settings.enableExternalLoad })}
                />
              </div>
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
                      <ul className="rows mt-1.5">
                        {settings.plannedExternalSchedule.map((slot, idx) => (
                          <li
                            key={`${slot.dayOfWeek}-${slot.timeLabel}-${idx}`}
                            className="row py-0 justify-between tabular-nums"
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
                              <Glyph name="cross" size={19} weight={2.6} />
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
                      className="btn-secondary mt-2 w-full min-h-[50px]"
                    >
                      <Glyph name="plus" size={20} weight={2.6} />
                      Termin hinzufügen
                    </button>
                  </div>

                  <div>
                    <p aria-hidden="true" className={LABEL}>
                      So zählt ein Termin, wenn du nichts einträgst
                    </p>
                    <Choice
                      label="So zählt ein Termin, wenn du nichts einträgst"
                      className="mt-2"
                      value={settings.defaultExternalIntensity ?? 'hard_sparring'}
                      options={[
                        { value: 'hard_sparring' as const, label: 'Sparring' },
                        { value: 'light_tech' as const, label: 'Technik' },
                      ]}
                      onChange={(defaultExternalIntensity) => void updateSettings({ defaultExternalIntensity })}
                    />
                  </div>
                </>
              )}
            </div>
          )}

        {page === 'timer' && (
          <div>
            <div className="rows">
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
                    playPlateHits(plateHits([150, 260, 370], 560));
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
            </div>
            <h2 className="mt-5 mb-2 px-1 font-bold">Pausen in Sekunden</h2>
            <div className="rows">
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
                  <label key={f.key} className="row justify-between">
                    <span className="min-w-0 break-words hyphens-auto">{f.label}</span>
                    <span className="w-[92px] shrink-0">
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
            <p className="mt-2 px-1 text-ink-2 leading-snug">Im Plan kannst du sie für jede Übung einzeln ändern.</p>
          </div>
        )}

        {page === 'gyms' && (
          <GymProfilesView
            gymProfiles={gymProfiles}
            activeGymProfileId={activeGym?.id}
            exercises={exercises}
            onSelectGymProfile={onSelectGymProfile}
            onShowUndo={onShowUndo}
          />
        )}

        {page === 'data' && (
          <div>
            <p className="px-1 mb-3 leading-snug text-ink-2">{cloudText(cloud, 'Kilo', 'Alles liegt nur auf diesem Handy.')}</p>
            <div className="rows">
              <button type="button" onClick={() => void handleExportJson()} className="row font-bold">
                Sicherung speichern
              </button>
              <label className="row font-bold cursor-pointer focus-within:outline-3 focus-within:-outline-offset-3 focus-within:outline-ink">
                Sicherung laden
                <input type="file" accept="application/json,.json,text/plain,.txt" onChange={(e) => void handleRestoreJson(e)} className="sr-only" />
              </label>
              {pendingRestore && (
                <div role="alert" className="px-4 py-3.5">
                  <p className="leading-snug">{pendingRestore.question}</p>
                  <div className="tiles mt-3">
                    <button type="button" onClick={() => void restore(pendingRestore.text)}>
                      Alles ersetzen
                    </button>
                    <button type="button" onClick={() => setPendingRestore(null)}>
                      Abbrechen
                    </button>
                  </div>
                </div>
              )}
              <button type="button" onClick={() => void handleExportCsv()} className="row font-bold">
                Als Tabelle speichern (CSV)
              </button>
              <button type="button" onClick={() => setShowFitNotes(true)} className="row font-bold">
                Aus FitNotes übernehmen
              </button>
            </div>
          </div>
        )}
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

const LABEL = 'block font-bold leading-snug';

/** The whole row switches. Outlined and left is off, light and right is on, like what is chosen in a strip. */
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
      className="row justify-between"
    >
      <span className="leading-snug">
        {title}
        {hint && <span className="block mt-0.5 text-[0.9375rem] text-ink-2">{hint}</span>}
      </span>
      <span
        aria-hidden="true"
        className={`relative w-[52px] h-[32px] shrink-0 rounded-full transition-colors ${checked ? 'bg-ink' : 'shadow-[inset_0_0_0_2px_var(--color-steel)]'}`}
      >
        <span
          className={`absolute left-0 top-[5px] w-[22px] h-[22px] rounded-full transition-transform ${
            checked ? 'translate-x-[25px] bg-ground' : 'translate-x-[5px] bg-steel'
          }`}
        />
      </span>
    </button>
  );
}
