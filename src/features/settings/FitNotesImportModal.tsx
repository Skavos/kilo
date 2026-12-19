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
      className="fixed inset-0 z-50 bg-[#141312]/85 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[464px] max-h-[88dvh] overflow-y-auto rounded-lg bg-[#1C1B19] border border-[#2C2B27] p-4 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center gap-2">
            <FileUp className="w-4 h-4 text-[#EDEAE4]" />
            <h2 className="text-base font-bold tracking-[-0.02em] text-[#EDEAE4]">
              FitNotes-CSV-Import
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#918E86] hover:text-[#EDEAE4]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {resultSummary ? (
          <div className="space-y-4">
            <div className="p-4 rounded-md bg-[#141312] border border-[#2C2B27] flex items-start gap-2.5 text-sm text-[#EDEAE4]">
              <CheckCircle2 className="w-5 h-5 text-[#3FA36C] shrink-0 mt-0.5" />
              <span>{resultSummary}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[48px] rounded-lg bg-[#EDEAE4] hover:bg-[#DDD9D0] text-sm font-bold text-[#141312] transition-colors"
            >
              Fertig
            </button>
          </div>
        ) : !parsed ? (
          <div className="space-y-3">
            <p className="text-xs leading-relaxed text-[#918E86]">
              Importiert FitNotes-Exporte (<code className="font-mono text-[#EDEAE4]">Date,Exercise,Category,Weight,Weight Unit,Reps,...</code>), rechnet lbs automatisch in kg um und erkennt potenzielle Aufwärmsätze (&lt; <span className="font-mono tabular-nums">75 %</span> des Arbeitsgewichts).
            </p>

            <label className="w-full min-h-[52px] px-4 rounded-md bg-[#242320] border border-dashed border-[#5E5C56] hover:border-[#EDEAE4] text-xs font-semibold text-[#EDEAE4] flex items-center justify-center gap-2 cursor-pointer transition-colors">
              <FileUp className="w-4 h-4" />
              <span>CSV-Datei auswählen</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>

            <div className="space-y-1">
              <label className="text-xs text-[#918E86]">Oder CSV-Text direkt einfügen:</label>
              <textarea
                rows={4}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="Date,Exercise,Category,Weight,Weight Unit,Reps,Distance,Distance Unit,Time,Comment"
                className="w-full p-2.5 rounded-md bg-[#242320] border border-transparent focus:border-[#EDEAE4] text-xs font-mono text-[#EDEAE4] placeholder:text-[#5E5C56] focus:outline-none"
              />
            </div>

            {errorMsg && (
              <p className="text-xs text-[#D97706]">{errorMsg}</p>
            )}

            <button
              type="button"
              disabled={!csvText.trim()}
              onClick={() => analyzeCsv(csvText)}
              className="w-full min-h-[48px] rounded-lg bg-[#EDEAE4] hover:bg-[#DDD9D0] text-sm font-bold text-[#141312] disabled:opacity-40 transition-colors"
            >
              CSV analysieren
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="text-xs text-[#918E86]">
              <strong className="text-[#EDEAE4] font-mono tabular-nums">
                {parsed.rows.length}
              </strong>{' '}
              Sätze erkannt
              {parsed.skippedRows > 0 && (
                <>
                  {' '}
                  (<span className="font-mono tabular-nums">{parsed.skippedRows}</span> ungültige Zeilen übersprungen)
                </>
              )}
              .
            </div>

            {/* Exercise Mapping */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[#918E86]">
                Übungszuordnung (<span className="font-mono tabular-nums">{parsed.uniqueExerciseNames.length}</span>)
              </h3>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {parsed.uniqueExerciseNames.map((csvName) => (
                  <div
                    key={csvName}
                    className="p-2.5 rounded-md bg-[#141312] border border-[#2C2B27] space-y-1.5"
                  >
                    <div className="text-xs font-medium text-[#EDEAE4]">{csvName}</div>
                    <select
                      value={mapping[csvName] ?? 'CREATE_CUSTOM'}
                      onChange={(e) =>
                        setMapping((prev) => ({ ...prev, [csvName]: e.target.value }))
                      }
                      className="w-full min-h-[38px] px-2 rounded-md bg-[#242320] border border-[#2C2B27] text-xs text-[#EDEAE4]"
                    >
                      <option value="CREATE_CUSTOM" className="bg-[#1C1B19]">
                        + Als neue eigene Übung anlegen
                      </option>
                      {exercises
                        .slice()
                        .sort((a, b) => a.name.localeCompare(b.name, 'de'))
                        .map((ex) => (
                          <option key={ex.id} value={ex.id} className="bg-[#1C1B19]">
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
                <h3 className="text-xs font-semibold text-[#918E86]">
                  Erkannte Aufwärmsätze (&lt; <span className="font-mono tabular-nums">75 %</span> Tagesgewicht) · bestätigen
                </h3>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {suggestedWarmupRows.slice(0, 30).map((row) => (
                    <label
                      key={row.rowIndex}
                      className="flex items-center justify-between gap-2 p-2 rounded-md bg-[#141312] border border-[#2C2B27] text-xs cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={confirmedWarmups.has(row.rowIndex)}
                          onChange={() => toggleWarmup(row.rowIndex)}
                          className="accent-[#EDEAE4]"
                        />
                        <span className="truncate text-[#EDEAE4]">
                          <span className="font-mono tabular-nums">{row.date}</span> · {row.exerciseName}
                        </span>
                      </span>
                      <span className="font-mono tabular-nums text-[#918E86] shrink-0">
                        {formatKgDe(row.weightKg)} kg × {row.reps}
                      </span>
                    </label>
                  ))}
                  {suggestedWarmupRows.length > 30 && (
                    <p className="text-[11px] text-[#918E86]">
                      + <span className="font-mono tabular-nums">{suggestedWarmupRows.length - 30}</span> weitere erkannte Aufwärmsätze vorselektiert.
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setParsed(null)}
                className="min-h-[48px] rounded-lg bg-[#242320] border border-[#2C2B27] text-xs font-medium text-[#918E86]"
              >
                Zurück
              </button>
              <button
                type="button"
                onClick={() => void handleCommit()}
                className="min-h-[48px] rounded-lg bg-[#EDEAE4] hover:bg-[#DDD9D0] text-xs font-bold text-[#141312] transition-colors"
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
