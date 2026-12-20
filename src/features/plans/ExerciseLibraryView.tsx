import { useMemo, useState } from 'react';
import { Ban, ChevronRight, Plus, Search } from 'lucide-react';
import { CustomExerciseForm } from '../../components/CustomExerciseForm';
import { Sheet } from '../../components/Sheet';
import { db, nowIso } from '../../db/database';
import { formatKgDe } from '../../engine/progression';
import { MOVEMENT_PATTERN_LABELS, type Exercise } from '../../types/domain';

interface ExerciseLibraryViewProps {
  exercises: Exercise[];
}

function exerciseMeta(ex: Exercise): string {
  const weight = ex.isBodyweight ? 'Eigengewicht' : `±${formatKgDe(ex.minIncrementKg)} kg`;
  return `${ex.primaryMuscle} · ${ex.isCompound ? 'Verbund' : 'Isolation'} · ${weight}${
    ex.maxWeightKg ? ` · max. ${formatKgDe(ex.maxWeightKg)} kg` : ''
  }`;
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
          <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Übung oder Muskel suchen..."
            aria-label="Übung oder Muskel suchen"
            className="w-full min-h-[46px] pl-10 pr-3 rounded-lg bg-[#1A1A1E] border border-transparent focus:border-[#F5F5F7] text-[15px] text-[#F5F5F7] placeholder:text-[#8E8E93] focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="min-h-[46px] px-3.5 rounded-lg btn-secondary text-[14px] font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Eigene
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 text-[13px]">
        <span className="text-[#A1A1AA] tabular-nums">
          {exercises.length} Übungen · {lockedCount} gesperrt
        </span>
        <button
          type="button"
          aria-pressed={showLockedOnly}
          onClick={() => setShowLockedOnly((prev) => !prev)}
          className={`min-h-[44px] px-3 rounded-lg inline-flex items-center gap-1.5 tabular-nums transition-colors ${
            showLockedOnly ? 'seg-on' : 'seg-off'
          }`}
        >
          <Ban className="w-3.5 h-3.5" />
          <span>Gesperrt ({lockedCount})</span>
        </button>
      </div>

      {/* Whole row opens the exercise sheet (Sperren / Freigeben) */}
      <div className="divide-y divide-[#26262B] border-t border-[#26262B]">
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
                  className={`text-[15px] font-medium truncate ${
                    ex.isExcluded ? 'text-[#A1A1AA]' : 'text-[#F5F5F7]'
                  }`}
                >
                  {ex.name}
                </span>
                {ex.isExcluded && (
                  <span className="px-2 py-0.5 rounded-md bg-[#1A1A1E] text-[13px] text-[#A1A1AA] shrink-0">
                    Gesperrt
                  </span>
                )}
              </div>
              <div className="text-[13px] text-[#A1A1AA] tabular-nums truncate mt-0.5">
                {exerciseMeta(ex)}
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#8E8E93] shrink-0" />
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
            <p className="text-[14px] leading-relaxed text-[#A1A1AA]">
              {openExercise.isExcluded
                ? 'Diese Übung ist gesperrt: Sie wird nie eingeplant und nie zum Tauschen vorgeschlagen.'
                : 'Eine gesperrte Übung wird nie eingeplant und nie zum Tauschen vorgeschlagen.'}
            </p>

            {!openExercise.isExcluded && (
              <div className="space-y-1.5">
                <label htmlFor="lock-reason" className="block text-[13px] text-[#A1A1AA]">
                  Grund (optional)
                </label>
                <input
                  id="lock-reason"
                  type="text"
                  value={reasonDraft}
                  onChange={(e) => setReasonDraft(e.target.value)}
                  placeholder="z. B. Schulter"
                  className="w-full min-h-[46px] px-3 rounded-lg bg-[#242429] border border-transparent focus:border-[#F5F5F7] text-[15px] text-[#F5F5F7] placeholder:text-[#8E8E93] focus:outline-none"
                />
              </div>
            )}
            {openExercise.isExcluded && openExercise.excludeReason && (
              <p className="text-[14px] text-[#F5F5F7]">Grund: {openExercise.excludeReason}</p>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setOpenExerciseId(null)}
                className="min-h-[48px] rounded-xl bg-[#242429] text-[15px] font-medium text-[#F5F5F7]"
              >
                Abbrechen
              </button>
              <button
                type="button"
                onClick={() => void setLocked(openExercise, !openExercise.isExcluded)}
                className="min-h-[48px] rounded-xl bg-[#26262C] ring-1 ring-inset ring-[#3F3F46] hover:bg-[#2E2E35] text-[15px] font-semibold text-[#F5F5F7] transition-colors"
              >
                {openExercise.isExcluded ? 'Freigeben' : 'Sperren'}
              </button>
            </div>
          </div>
        </Sheet>
      )}

      {showCreate && (
        <Sheet title="Eigene Übung erstellen" onClose={() => setShowCreate(false)}>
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
