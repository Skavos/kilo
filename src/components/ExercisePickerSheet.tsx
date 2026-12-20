import { useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { formatKgDe } from '../engine/progression';
import { MOVEMENT_PATTERN_LABELS, type Exercise } from '../types/domain';
import { CustomExerciseForm } from './CustomExerciseForm';

interface ExercisePickerSheetProps {
  title: string;
  subtitle?: string;
  exercises: Exercise[];
  onSelectExercise: (exercise: Exercise) => void;
  onClose: () => void;
}

export function ExercisePickerSheet({
  title,
  subtitle,
  exercises,
  onSelectExercise,
  onClose,
}: ExercisePickerSheetProps) {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'search' | 'create'>('search');

  const [createName, setCreateName] = useState('');

  const eligible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises
      .filter((e) => !e.isDeleted && !e.isExcluded)
      .filter((e) => {
        if (!q) return true;
        return (
          e.name.toLowerCase().includes(q) ||
          e.primaryMuscle.toLowerCase().includes(q) ||
          MOVEMENT_PATTERN_LABELS[e.movementPattern].toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }, [exercises, query]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 bg-[#0D0D0F]/85 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[464px] max-h-[86dvh] flex flex-col rounded-xl bg-[#1A1A1E] border border-[#26262B] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-[#26262B] flex items-start justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2 className="text-[18px] font-semibold text-[#F5F5F7] truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="text-[13px] text-[#A1A1AA] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="min-w-[44px] min-h-[44px] -mt-1.5 -mr-2 flex items-center justify-center text-[#A1A1AA] hover:text-[#F5F5F7]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {mode === 'search' ? (
          <div className="flex flex-col flex-1 min-h-0">
            <div className="p-3.5 space-y-2.5 border-b border-[#26262B] shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Übung oder Muskel suchen..."
                  className="w-full min-h-[46px] pl-10 pr-3 rounded-lg bg-[#242429] border border-transparent text-[15px] text-[#F5F5F7] placeholder:text-[#8E8E93] focus:outline-none focus:border-[#F5F5F7]"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setCreateName(query.trim());
                  setMode('create');
                }}
                className="w-full min-h-[44px] px-3 rounded-lg bg-[#242429] hover:bg-[#2C2C32] text-[14px] font-medium text-[#F5F5F7] flex items-center gap-2 transition-colors"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Eigene Übung erstellen</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#26262B] px-3.5 py-1">
              {eligible.length === 0 ? (
                <p className="py-6 text-[14px] text-[#A1A1AA]">
                  Keine passende Übung gefunden. Erstelle oben direkt eine eigene Übung.
                </p>
              ) : (
                eligible.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => {
                      onSelectExercise(ex);
                      onClose();
                    }}
                    className="w-full min-h-[54px] py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#242429] -mx-2 px-2 rounded-lg transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-[15px] font-medium text-[#F5F5F7] truncate">
                        {ex.name}
                      </div>
                      <div className="text-[13px] text-[#A1A1AA] tabular-nums truncate mt-0.5">
                        {ex.primaryMuscle} · {ex.isCompound ? 'Verbund' : 'Isolation'}
                        {ex.maxWeightKg ? ` · max. ${formatKgDe(ex.maxWeightKg)} kg` : ''}
                      </div>
                    </div>
                    <Plus className="w-4 h-4 text-[#A1A1AA] shrink-0" />
                  </button>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-y-auto">
            <CustomExerciseForm
              initialName={createName}
              submitLabel="Erstellen & hinzufügen"
              onCreated={(ex) => {
                onSelectExercise(ex);
                onClose();
              }}
              onCancel={() => setMode('search')}
            />
          </div>
        )}
      </div>
    </div>
  );
}
