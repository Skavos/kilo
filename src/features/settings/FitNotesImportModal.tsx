import { useState } from 'react';
import { CheckCircle2, FileUp, X } from 'lucide-react';
import {
  commitFitNotesImport,
  parseFitNotesCsv,
  type FitNotesParseResult,
} from '../../engine/fitnotesImport';
import { formatKgDe } from '../../engine/progression';
import type { Exercise } from '../../types/domain';

interface FitNotesImportModalProps {
  exercises: Exercise[];
  onClose: () => void;
}

export function FitNotesImportModal({ exercises, onClose }: FitNotesImportModalProps) {
  const [csvText, setCsvText] = useState('');
  const [parsed, setParsed] = useState<FitNotesParseResult | null>(null);
  const [mapping, setMapping] = useState<Record<string, string | 'CREATE_CUSTOM'>>({});
  const [confirmedWarmups, setConfirmedWarmups] = useState<Set<number>>(new Set());
  const [resultSummary, setResultSummary] = useState<string | null>(null);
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
        'Keine gültigen FitNotes-Zeilen gefunden. Erwartetes Header-Format: Date,Exercise,Category,Weight,Weight Unit,Reps,...'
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
    });
    setResultSummary(
      `${res.sessionsCreated} Einheiten, ${res.setsCreated} Sätze und ${res.exercisesCreated} neue Übungen importiert.`
    );
  };

  const suggestedWarmupRows =
    parsed?.rows.filter((r) => r.isSuggestedWarmup) ?? [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="FitNotes CSV Import"
      className="fixed inset-0 z-50 bg-[#0D0D0F]/85 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[464px] max-h-[88dvh] overflow-y-auto rounded-xl bg-[#1A1A1E] border border-[#26262B] p-4 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center gap-2">
            <FileUp className="w-4 h-4 text-[#F5F5F7]" />
            <h2 className="text-[18px] font-semibold text-[#F5F5F7]">
              FitNotes-CSV-Import
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#8E8E93] hover:text-[#F5F5F7]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {resultSummary ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[#0D0D0F] flex items-start gap-2.5 text-[15px] text-[#F5F5F7]">
              <CheckCircle2 className="w-5 h-5 text-[#34C759] shrink-0 mt-0.5" />
              <span>{resultSummary}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[50px] rounded-xl bg-[#F5F5F7] hover:bg-[#E5E5EA] text-[15px] font-semibold text-[#0D0D0F] transition-colors"
            >
              Fertig
            </button>
          </div>
        ) : !parsed ? (
          <div className="space-y-3.5">
            <p className="text-[14px] leading-relaxed text-[#8E8E93]">
              Importiert FitNotes-Exporte (
              <span className="text-[#F5F5F7]">
                Date,Exercise,Category,Weight,Weight Unit,Reps,…
              </span>
              ), rechnet lbs automatisch in kg um und erkennt potenzielle Aufwärmsätze (&lt; 75 % des Arbeitsgewichts).
            </p>

            <label className="w-full min-h-[52px] px-4 rounded-xl bg-[#242429] border border-dashed border-[#6E6E73] hover:border-[#F5F5F7] text-[15px] font-medium text-[#F5F5F7] flex items-center justify-center gap-2 cursor-pointer transition-colors">
              <FileUp className="w-4 h-4" />
              <span>CSV-Datei auswählen</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>

            <div className="space-y-1.5">
              <label className="text-[13px] text-[#8E8E93]">
                Oder CSV-Text direkt einfügen:
              </label>
              <textarea
                rows={4}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="Date,Exercise,Category,Weight,Weight Unit,Reps,Distance,Distance Unit,Time,Comment"
                className="w-full p-3 rounded-lg bg-[#242429] border border-transparent focus:border-[#F5F5F7] text-[14px] text-[#F5F5F7] placeholder:text-[#6E6E73] focus:outline-none"
              />
            </div>

            {errorMsg && (
              <p className="text-[13px] text-[#D97706]">{errorMsg}</p>
            )}

            <button
              type="button"
              disabled={!csvText.trim()}
              onClick={() => analyzeCsv(csvText)}
              className="w-full min-h-[50px] rounded-xl bg-[#F5F5F7] hover:bg-[#E5E5EA] text-[15px] font-semibold text-[#0D0D0F] disabled:opacity-40 transition-colors"
            >
              CSV analysieren
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="text-[14px] text-[#8E8E93] tabular-nums">
              <strong className="text-[#F5F5F7]">{parsed.rows.length}</strong> Sätze erkannt
              {parsed.skippedRows > 0 &&
                ` (${parsed.skippedRows} ungültige Zeilen übersprungen)`}
              .
            </div>

            {/* Exercise Mapping */}
            <div className="space-y-2">
              <h3 className="text-[14px] font-semibold text-[#8E8E93] tabular-nums">
                Übungszuordnung ({parsed.uniqueExerciseNames.length})
              </h3>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {parsed.uniqueExerciseNames.map((csvName) => (
                  <div
                    key={csvName}
                    className="p-3 rounded-lg bg-[#0D0D0F] space-y-1.5"
                  >
                    <div className="text-[14px] font-medium text-[#F5F5F7]">{csvName}</div>
                    <select
                      value={mapping[csvName] ?? 'CREATE_CUSTOM'}
                      onChange={(e) =>
                        setMapping((prev) => ({ ...prev, [csvName]: e.target.value }))
                      }
                      className="w-full min-h-[42px] px-2.5 rounded-lg bg-[#242429] text-[14px] text-[#F5F5F7]"
                    >
                      <option value="CREATE_CUSTOM" className="bg-[#1A1A1E]">
                        + Als neue eigene Übung anlegen
                      </option>
                      {exercises
                        .slice()
                        .sort((a, b) => a.name.localeCompare(b.name, 'de'))
                        .map((ex) => (
                          <option key={ex.id} value={ex.id} className="bg-[#1A1A1E]">
                            → {ex.name}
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
                <h3 className="text-[14px] font-semibold text-[#8E8E93]">
                  Erkannte Aufwärmsätze (&lt; 75 % Tagesgewicht) · bestätigen
                </h3>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {suggestedWarmupRows.slice(0, 30).map((row) => (
                    <label
                      key={row.rowIndex}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#0D0D0F] text-[14px] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={confirmedWarmups.has(row.rowIndex)}
                          onChange={() => toggleWarmup(row.rowIndex)}
                          className="accent-[#F5F5F7] w-4 h-4"
                        />
                        <span className="truncate text-[#F5F5F7] tabular-nums">
                          {row.date} · {row.exerciseName}
                        </span>
                      </span>
                      <span className="tabular-nums text-[#8E8E93] shrink-0">
                        {formatKgDe(row.weightKg)} kg × {row.reps}
                      </span>
                    </label>
                  ))}
                  {suggestedWarmupRows.length > 30 && (
                    <p className="text-[13px] text-[#8E8E93] tabular-nums">
                      + {suggestedWarmupRows.length - 30} weitere erkannte Aufwärmsätze vorselektiert.
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setParsed(null)}
                className="min-h-[48px] rounded-xl bg-[#242429] text-[15px] font-medium text-[#8E8E93]"
              >
                Zurück
              </button>
              <button
                type="button"
                onClick={() => void handleCommit()}
                className="min-h-[48px] rounded-xl bg-[#F5F5F7] hover:bg-[#E5E5EA] text-[15px] font-semibold text-[#0D0D0F] transition-colors"
              >
                Import starten
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
