import { useMemo, useState } from 'react';
import { Glyph } from '../design/Glyph';
import { MOVEMENT_PATTERN_LABELS, type Exercise } from '../types/domain';
import { exerciseMeta } from './exerciseMeta';
import { CustomExerciseForm } from './CustomExerciseForm';
import { ExerciseName } from './ExerciseName';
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
            <div className="sticky top-0 z-10 bg-surface px-4 pt-2 pb-3 flex items-center gap-2">
              <div className="relative flex-1">
                <Glyph name="search" size={19} className="text-ink-2 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Übung oder Muskel"
                  aria-label="Übung oder Muskel suchen"
                  className="field pl-11 placeholder:text-ink-2"
                />
              </div>

              <button
                type="button"
                aria-label="Eigene Übung anlegen"
                onClick={() => {
                  setCreateName(query.trim());
                  setMode('create');
                }}
                className="btn-secondary shrink-0"
              >
                <Glyph name="plus" size={20} weight={2.6} />
                Neu
              </button>
            </div>

            <div className="px-4 pb-4">
              {eligible.length === 0 ? (
                <p className="py-6 text-[0.9375rem] text-ink-2">
                  Nichts gefunden. Du kannst oben eine eigene Übung anlegen.
                </p>
              ) : (
                <div className="rows">
                  {eligible.map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => {
                        onSelectExercise(ex);
                        onClose();
                      }}
                      className="row min-h-[62px]"
                    >
                      <span className="min-w-0">
                        <span className="block">
                          <ExerciseName name={ex.name} />
                        </span>
                        <span className="block mt-0.5 text-[0.9375rem] text-ink-2 tabular-nums">{exerciseMeta(ex)}</span>
                      </span>
                    </button>
                  ))}
                </div>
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
