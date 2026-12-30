import { useState } from 'react';
import { Sheet } from '../../components/Sheet';
import {
  commitFitNotesImport,
  parseFitNotesCsv,
  type FitNotesParseResult,
} from '../../engine/fitnotesImport';
import { UNKNOWN_GYM_ID } from '../../engine/lastSession';
import { formatKgDe } from '../../engine/progression';
import type { Exercise, GymProfile } from '../../types/domain';

interface FitNotesImportModalProps {
  exercises: Exercise[];
  gymProfiles: GymProfile[];
  activeGymProfileId?: string;
  onClose: () => void;
}

export function FitNotesImportModal({ exercises, gymProfiles, activeGymProfileId, onClose }: FitNotesImportModalProps) {
  const [csvText, setCsvText] = useState('');
  const [parsed, setParsed] = useState<FitNotesParseResult | null>(null);
  const [mapping, setMapping] = useState<Record<string, string | 'CREATE_CUSTOM'>>({});
  const [confirmedWarmups, setConfirmedWarmups] = useState<Set<number>>(new Set());
  const [resultSummary, setResultSummary] = useState<string | null>(null);
  const [gymId, setGymId] = useState(activeGymProfileId ?? '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    analyzeCsv(text);
  };

  const analyzeCsv = (text: string) => {
    setErrorMsg(null);
    const res = parseFitNotesCsv(text, exercises);
    if (res.rows.length === 0) {
      setErrorMsg(
        'In dieser Datei sind keine Sätze aus FitNotes. Bitte in FitNotes „Export“ als CSV wählen.'
      );
      return;
    }
    setParsed(res);
    const initMap: Record<string, string | 'CREATE_CUSTOM'> = {};
    for (const name of res.uniqueExerciseNames) {
      initMap[name] = res.autoMapping[name] ?? 'CREATE_CUSTOM';
    }
    setMapping(initMap);
    setConfirmedWarmups(
      new Set(res.rows.filter((r) => r.isSuggestedWarmup).map((r) => r.rowIndex))
    );
  };

  const toggleWarmup = (rowIndex: number) => {
    setConfirmedWarmups((prev) => {
      const next = new Set(prev);
      if (next.has(rowIndex)) next.delete(rowIndex);
      else next.add(rowIndex);
      return next;
    });
  };

  const handleCommit = async () => {
    if (!parsed) return;
    const res = await commitFitNotesImport({
      rows: parsed.rows,
      mapping,
      confirmedWarmupRowIndices: confirmedWarmups,
      gymProfileId: gymProfiles.length > 1 ? gymId : undefined,
    });
    setResultSummary(
      res.sessionsCreated === 0
        ? 'Alle Tage aus dieser Datei sind schon in Kilo. Sie bleiben, wie sie sind.'
        : `${res.sessionsCreated} Trainings, ${res.setsCreated} Sätze und ${res.exercisesCreated} neue Übungen übernommen.${
            res.daysKept > 0 ? ` ${res.daysKept === 1 ? 'Ein Tag war' : `${res.daysKept} Tage waren`} schon da und ${res.daysKept === 1 ? 'bleibt' : 'bleiben'}, wie ${res.daysKept === 1 ? 'er ist' : 'sie sind'}.` : ''
          }`
    );
  };

  const suggestedWarmupRows =
    parsed?.rows.filter((r) => r.isSuggestedWarmup) ?? [];

  return (
    <Sheet title="Aus FitNotes übernehmen" onClose={onClose}>
      <div className="p-4 space-y-5">
        {resultSummary ? (
          <div className="space-y-4">
            <div className="text-[1.0625rem] leading-snug">
              <span>{resultSummary}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[56px] px-4 btn-primary text-[1.0625rem]"
            >
              Fertig
            </button>
          </div>
        ) : !parsed ? (
          <div className="space-y-3.5">
            <p className="text-[0.9375rem] leading-relaxed text-ink-2">
              Wähle die CSV-Datei, die FitNotes exportiert hat. Pfund rechnet Kilo in Kilogramm um.
            </p>

            <label className="w-full min-h-[52px] px-4 btn-secondary font-semibold focus-within:outline-3 focus-within:outline-ink flex items-center justify-center gap-2 cursor-pointer">
              <span>CSV-Datei auswählen</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>

            <div className="space-y-1.5">
              <label htmlFor="fitnotes-text" className="text-[0.9375rem] text-ink-2">
                Oder den Text einfügen
              </label>
              <textarea
                id="fitnotes-text"
                rows={4}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="Date,Exercise,Category,Weight,Weight Unit,Reps,Distance,Distance Unit,Time,Comment"
                className="field placeholder:text-ink-3"
              />
            </div>

            {errorMsg && (
              <p role="alert" className="font-semibold leading-snug">{errorMsg}</p>
            )}

            <button
              type="button"
              disabled={!csvText.trim()}
              onClick={() => analyzeCsv(csvText)}
              className="w-full min-h-[56px] px-4 btn-primary text-[1.0625rem] disabled:opacity-40"
            >
              Prüfen
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="text-[0.9375rem] text-ink-2 tabular-nums">
              <strong className="text-ink">{parsed.rows.length}</strong> Sätze erkannt
              {parsed.skippedRows > 0 &&
                ` (${parsed.skippedRows} Zeilen waren unlesbar)`}
              .
            </div>

            {gymProfiles.length > 1 && (
              <label className="block space-y-1.5">
                <span className="text-[0.9375rem] font-semibold text-ink-2">In welchem Studio war das?</span>
                <select value={gymId} onChange={(e) => setGymId(e.target.value)} className="field">
                  {gymProfiles.map((g) => (
                    <option key={g.id} value={g.id} className="bg-surface">
                      {g.name}
                    </option>
                  ))}
                  <option value={UNKNOWN_GYM_ID} className="bg-surface">
                    Weiß ich nicht mehr
                  </option>
                </select>
              </label>
            )}

            {/* Exercise Mapping */}
            <div className="space-y-2">
              <h3 className="text-[0.9375rem] font-semibold text-ink-2 tabular-nums">
                Welche Übung ist welche?
              </h3>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {parsed.uniqueExerciseNames.map((csvName) => (
                  <div
                    key={csvName}
                    className="space-y-1.5"
                  >
                    <div className="text-[0.9375rem] font-medium text-ink">{csvName}</div>
                    <select
                      aria-label={`Übung für ${csvName}`}
                      value={mapping[csvName] ?? 'CREATE_CUSTOM'}
                      onChange={(e) =>
                        setMapping((prev) => ({ ...prev, [csvName]: e.target.value }))
                      }
                      className="field"
                    >
                      <option value="CREATE_CUSTOM" className="bg-surface">
                        Als neue eigene Übung anlegen
                      </option>
                      {exercises
                        .slice()
                        .sort((a, b) => a.name.localeCompare(b.name, 'de'))
                        .map((ex) => (
                          <option key={ex.id} value={ex.id} className="bg-surface">
                            {ex.name}
                          </option>
                        ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>

            {/* Warmup Heuristic Confirmation */}
            {suggestedWarmupRows.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-[0.9375rem] font-semibold text-ink-2">
                  Wahrscheinlich Aufwärmsätze
                </h3>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {suggestedWarmupRows.slice(0, 30).map((row) => (
                    <label
                      key={row.rowIndex}
                      className="flex items-center justify-between gap-2 min-h-[48px] text-[0.9375rem] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={confirmedWarmups.has(row.rowIndex)}
                          onChange={() => toggleWarmup(row.rowIndex)}
                          className="accent-ink w-5 h-5"
                        />
                        <span className="truncate text-ink tabular-nums">
                          {row.exerciseName}, {row.date}
                        </span>
                      </span>
                      <span className="tabular-nums text-ink-2 shrink-0">
                        {formatKgDe(row.weightKg)} kg × {row.reps}
                      </span>
                    </label>
                  ))}
                  {suggestedWarmupRows.length > 30 && (
                    <p className="text-[0.875rem] text-ink-2 tabular-nums">
                      und {suggestedWarmupRows.length - 30} weitere
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="pair">
              <button
                type="button"
                onClick={() => setParsed(null)}
                className="min-h-[48px] btn-secondary text-[1rem] font-semibold"
              >
                Zurück
              </button>
              <button
                type="button"
                onClick={() => void handleCommit()}
                className="min-h-[48px] btn-primary text-[1rem]"
              >
                Übernehmen
              </button>
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}
