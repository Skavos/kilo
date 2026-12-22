import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { MOVEMENT_PATTERN_LABELS, type Exercise } from '../types/domain';
import { exerciseMeta } from './exerciseMeta';
import { CustomExerciseForm } from './CustomExerciseForm';
import { Sheet } from './Sheet';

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
    <Sheet title={title} subtitle={subtitle} onClose={onClose}>
        {mode === 'search' ? (
          <div className="min-h-[70dvh]">
            <div className="sticky top-0 z-10 bg-surface px-4 pt-4 pb-2 border-b border-line">
              <div className="relative">
                <Search className="w-4 h-4 text-ink-2 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Übung oder Muskel suchen"
                  className="field pl-10 placeholder:text-ink-3"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setCreateName(query.trim());
                  setMode('create');
                }}
                className="w-full min-h-[48px] px-3 rounded-[3px] bg-raised text-[0.9375rem] font-medium text-ink flex items-center gap-2"
              >
                <span>Eigene Übung anlegen</span>
              </button>
            </div>

            <div className="divide-y divide-line px-4">
              {eligible.length === 0 ? (
                <p className="py-6 text-[0.9375rem] text-ink-2">
                  Nichts gefunden. Du kannst oben eine eigene Übung anlegen.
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
                    className="w-full min-h-[54px] py-2.5 flex items-center justify-between gap-3 text-left"
                  >
                    <div className="min-w-0">
                      <div className="text-[1rem] font-medium text-ink">
                        {ex.name}
                      </div>
                      <div className="text-[0.875rem] text-ink-2 tabular-nums mt-0.5">
                        {exerciseMeta(ex)}
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-y-auto">
            <CustomExerciseForm
              initialName={createName}
              submitLabel="Anlegen und hinzufügen"
              onCreated={(ex) => {
                onSelectExercise(ex);
                onClose();
              }}
              onCancel={() => setMode('search')}
            />
          </div>
        )}
    </Sheet>
  );
}
