import { useMemo, useState } from 'react';
import { ChevronRight, Search } from 'lucide-react';
import { CustomExerciseForm } from '../../components/CustomExerciseForm';
import { exerciseMeta } from '../../components/exerciseMeta';
import { Sheet } from '../../components/Sheet';
import { db, nowIso } from '../../db/database';
import { MOVEMENT_PATTERN_LABELS, type Exercise } from '../../types/domain';

interface ExerciseLibraryViewProps {
  exercises: Exercise[];
}

export function ExerciseLibraryView({ exercises }: ExerciseLibraryViewProps) {
  const [query, setQuery] = useState('');
  const [showLockedOnly, setShowLockedOnly] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [openExerciseId, setOpenExerciseId] = useState<string | null>(null);
  const [reasonDraft, setReasonDraft] = useState('');

  // Locked exercises sit at the bottom of the list
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises
      .filter((ex) => {
        if (showLockedOnly && !ex.isExcluded) return false;
        if (!q) return true;
        return (
          ex.name.toLowerCase().includes(q) ||
          ex.primaryMuscle.toLowerCase().includes(q) ||
          MOVEMENT_PATTERN_LABELS[ex.movementPattern].toLowerCase().includes(q)
        );
      })
      .sort(
        (a, b) =>
          Number(a.isExcluded) - Number(b.isExcluded) || a.name.localeCompare(b.name, 'de')
      );
  }, [exercises, query, showLockedOnly]);

  const lockedCount = exercises.filter((e) => e.isExcluded).length;
  const openExercise = exercises.find((e) => e.id === openExerciseId);

  const openSheet = (ex: Exercise) => {
    setOpenExerciseId(ex.id);
    setReasonDraft(ex.excludeReason ?? '');
  };

  const setLocked = async (ex: Exercise, locked: boolean) => {
    await db.exercises.update(ex.id, {
      isExcluded: locked,
      excludeReason: locked ? reasonDraft.trim() || undefined : undefined,
      updatedAt: nowIso(),
    });
    setOpenExerciseId(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-ink-2 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Übung oder Muskel suchen"
            aria-label="Übung oder Muskel suchen"
            className="field pl-10 placeholder:text-ink-3"
          />
        </div>
        <button
          type="button"
          aria-label="Eigene Übung anlegen"
          onClick={() => setShowCreate(true)}
          className="min-h-[48px] px-3.5 rounded-[3px] btn-secondary text-[0.9375rem] font-medium inline-flex items-center gap-1.5 shrink-0"
        >
          Neu
        </button>
      </div>

      {lockedCount > 0 && (
        <button
          type="button"
          aria-pressed={showLockedOnly}
          onClick={() => setShowLockedOnly((prev) => !prev)}
          className="btn-text min-h-[48px] text-[0.9375rem] tabular-nums"
        >
          {showLockedOnly
            ? 'Alle Übungen zeigen'
            : lockedCount === 1
              ? 'Eine gesperrte Übung zeigen'
              : `${lockedCount} gesperrte Übungen zeigen`}
        </button>
      )}

      {/* Whole row opens the exercise sheet (Sperren / Freigeben) */}
      <div className="divide-y divide-line border-t border-line">
        {filtered.map((ex) => (
          <button
            key={ex.id}
            type="button"
            onClick={() => openSheet(ex)}
            className="w-full min-h-[58px] py-3 flex items-center justify-between gap-3 text-left"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`text-[1rem] font-medium ${
                    ex.isExcluded ? 'text-ink-2' : 'text-ink'
                  }`}
                >
                  {ex.name}
                </span>
                {ex.isExcluded && (
                  <span className="text-[0.875rem] text-ink-2 shrink-0">
                    gesperrt
                  </span>
                )}
              </div>
              <div className="text-[0.875rem] text-ink-2 tabular-nums mt-0.5">
                {exerciseMeta(ex)}
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-ink-3 shrink-0" />
          </button>
        ))}
      </div>

      {openExercise && (
        <Sheet
          title={openExercise.name}
          subtitle={exerciseMeta(openExercise)}
          onClose={() => setOpenExerciseId(null)}
        >
          <div className="p-4 space-y-4">
            <p className="text-[0.9375rem] leading-relaxed text-ink-2">
              {openExercise.isExcluded
                ? 'Gesperrt: Kilo plant diese Übung nicht ein und schlägt sie nicht zum Tauschen vor.'
                : 'Wenn du sie sperrst, plant Kilo diese Übung nicht mehr ein und schlägt sie nicht zum Tauschen vor.'}
            </p>

            {!openExercise.isExcluded && (
              <div className="space-y-1.5">
                <label htmlFor="lock-reason" className="block text-[0.875rem] text-ink-2">
                  Grund, wenn du magst
                </label>
                <input
                  id="lock-reason"
                  type="text"
                  value={reasonDraft}
                  onChange={(e) => setReasonDraft(e.target.value)}
                  placeholder="z. B. Schulter"
                  className="field placeholder:text-ink-3"
                />
              </div>
            )}
            {openExercise.isExcluded && openExercise.excludeReason && (
              <p className="text-[0.9375rem] text-ink">Grund: {openExercise.excludeReason}</p>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setOpenExerciseId(null)}
                className="min-h-[48px] rounded-[3px] btn-secondary text-[1rem] font-semibold"
              >
                Abbrechen
              </button>
              <button
                type="button"
                onClick={() => void setLocked(openExercise, !openExercise.isExcluded)}
                className="min-h-[48px] rounded-[3px] btn-secondary text-[1rem] font-semibold text-ink"
              >
                {openExercise.isExcluded ? 'Freigeben' : 'Sperren'}
              </button>
            </div>
          </div>
        </Sheet>
      )}

      {showCreate && (
        <Sheet title="Eigene Übung anlegen" onClose={() => setShowCreate(false)}>
          <CustomExerciseForm
            submitLabel="Speichern"
            onCreated={() => setShowCreate(false)}
            onCancel={() => setShowCreate(false)}
          />
        </Sheet>
      )}
    </div>
  );
}
