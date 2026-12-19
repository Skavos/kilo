import { useMemo, useState } from 'react';
import { Ban, Plus, RotateCcw, Search, ShieldOff } from 'lucide-react';
import { createId, db, nowIso } from '../../db/database';
import {
  MOVEMENT_PATTERN_LABELS,
  MUSCLE_GROUPS,
  type Exercise,
  type MovementPattern,
} from '../../types/domain';

interface ExerciseLibraryViewProps {
  exercises: Exercise[];
}

export function ExerciseLibraryView({ exercises }: ExerciseLibraryViewProps) {
  const [query, setQuery] = useState('');
  const [showExcludedOnly, setShowExcludedOnly] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);

  const [name, setName] = useState('');
  const [primaryMuscle, setPrimaryMuscle] = useState<string>('Brust');
  const [secondaryMuscles, setSecondaryMuscles] = useState<string[]>([]);
  const [movementPattern, setMovementPattern] =
    useState<MovementPattern>('horizontal_push');
  const [isCompound, setIsCompound] = useState(true);
  const [isBodyweight, setIsBodyweight] = useState(false);
  const [minIncrementKg, setMinIncrementKg] = useState<number>(2.5);
  const [customStepsInput, setCustomStepsInput] = useState('');
  const [maxWeightInput, setMaxWeightInput] = useState('');

  const [editingExcludeId, setEditingExcludeId] = useState<string | null>(null);
  const [excludeReasonDraft, setExcludeReasonDraft] = useState('');

  // Excluded exercises are placed cleanly at the BOTTOM of the main list
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises
      .filter((ex) => {
        if (showExcludedOnly && !ex.isExcluded) return false;
        if (!q) return true;
        return (
          ex.name.toLowerCase().includes(q) ||
          ex.primaryMuscle.toLowerCase().includes(q) ||
          MOVEMENT_PATTERN_LABELS[ex.movementPattern].toLowerCase().includes(q)
        );
      })
      .sort(
        (a, b) =>
          Number(a.isExcluded) - Number(b.isExcluded) ||
          a.name.localeCompare(b.name, 'de')
      );
  }, [exercises, query, showExcludedOnly]);

  const excludedCount = exercises.filter((e) => e.isExcluded).length;

  const toggleSecondary = (muscle: string) => {
    if (muscle === primaryMuscle) return;
    setSecondaryMuscles((prev) =>
      prev.includes(muscle) ? prev.filter((m) => m !== muscle) : [...prev, muscle]
    );
  };

  const handleCreateExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;

    const parsedSteps = customStepsInput
      .split(/[,;\s]+/)
      .map((token) => parseFloat(token.replace(',', '.')))
      .filter((n) => Number.isFinite(n) && n > 0)
      .sort((a, b) => a - b);

    const parsedMax = parseFloat(maxWeightInput.replace(',', '.'));

    const newExercise: Exercise = {
      id: createId(),
      name: trimmed,
      primaryMuscle,
      secondaryMuscles: secondaryMuscles.filter((m) => m !== primaryMuscle),
      movementPattern,
      isCompound,
      isBodyweight,
      sfrTier: isCompound ? 'medium' : 'high',
      gripDemand:
        movementPattern === 'vertical_pull' || movementPattern === 'hinge'
          ? 'medium'
          : 'low',
      defaultRestSec: isCompound ? 150 : 75,
      minIncrementKg: isBodyweight ? 0 : minIncrementKg,
      weightStepsKg: parsedSteps.length > 0 ? Array.from(new Set(parsedSteps)) : undefined,
      maxWeightKg:
        !isBodyweight && Number.isFinite(parsedMax) && parsedMax > 0
          ? parsedMax
          : undefined,
      isCustom: true,
      isExcluded: false,
      updatedAt: nowIso(),
      isDeleted: false,
    };

    await db.exercises.put(newExercise);
    setName('');
    setSecondaryMuscles([]);
    setCustomStepsInput('');
    setMaxWeightInput('');
    setShowCreateForm(false);
  };

  const handleConfirmExclude = async (ex: Exercise, excluded: boolean, reason?: string) => {
    await db.exercises.update(ex.id, {
      isExcluded: excluded,
      excludeReason: excluded ? reason?.trim() || 'Ausgeschlossen' : undefined,
      updatedAt: nowIso(),
    });
    setEditingExcludeId(null);
    setExcludeReasonDraft('');
  };

  return (
    <div className="space-y-4">
      {/* Top Action Row */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#6E6E73] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Übung oder Muskel suchen..."
            className="w-full min-h-[46px] pl-10 pr-3 rounded-lg bg-[#1A1A1E] border border-transparent focus:border-[#F5F5F7] text-[15px] text-[#F5F5F7] placeholder:text-[#6E6E73] focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => setShowCreateForm((prev) => !prev)}
          className="min-h-[46px] px-3.5 rounded-lg bg-[#242429] hover:bg-[#2C2C32] text-[#F5F5F7] text-[14px] font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Eigene
        </button>
      </div>

      {/* Filter Row */}
      <div className="flex items-center justify-between gap-2 text-[13px]">
        <span className="text-[#8E8E93] tabular-nums">
          {exercises.length} Übungen · {excludedCount} gesperrt
        </span>
        <button
          type="button"
          onClick={() => setShowExcludedOnly((prev) => !prev)}
          className={`min-h-[36px] px-3 rounded-lg inline-flex items-center gap-1.5 tabular-nums transition-colors ${
            showExcludedOnly
              ? 'bg-[#242429] text-[#F5F5F7] font-semibold'
              : 'bg-[#1A1A1E] text-[#8E8E93] hover:text-[#F5F5F7]'
          }`}
        >
          <Ban className="w-3.5 h-3.5" />
          <span>Gesperrt ({excludedCount})</span>
        </button>
      </div>

      {/* Custom Exercise Quick Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateExercise}
          className="rounded-xl bg-[#1A1A1E] p-4 space-y-4"
        >
          <h3 className="text-[17px] font-semibold text-[#F5F5F7]">
            Eigene Übung erstellen
          </h3>

          <div className="space-y-1.5">
            <label className="block text-[13px] text-[#8E8E93]">1. Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="z. B. Chest Press Gym80"
              className="w-full min-h-[46px] px-3 rounded-lg bg-[#242429] border border-transparent focus:border-[#F5F5F7] text-[15px] text-[#F5F5F7] placeholder:text-[#6E6E73] focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-[13px] text-[#8E8E93] tabular-nums">
              2. Hauptmuskel (1,0) & optionale Hilfsmuskeln (je 0,5)
            </label>
            <select
              value={primaryMuscle}
              onChange={(e) => {
                setPrimaryMuscle(e.target.value);
                setSecondaryMuscles((prev) => prev.filter((m) => m !== e.target.value));
              }}
              className="w-full min-h-[46px] px-3 rounded-lg bg-[#242429] text-[15px] text-[#F5F5F7]"
            >
              {MUSCLE_GROUPS.map((m) => (
                <option key={m} value={m} className="bg-[#1A1A1E]">
                  {m}
                </option>
              ))}
            </select>
            <div className="flex flex-wrap gap-1.5">
              {MUSCLE_GROUPS.filter((m) => m !== primaryMuscle).map((m) => {
                const active = secondaryMuscles.includes(m);
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => toggleSecondary(m)}
                    className={`min-h-[36px] px-2.5 rounded-lg text-[13px] font-medium transition-colors ${
                      active
                        ? 'bg-[#F5F5F7] text-[#0D0D0F]'
                        : 'bg-[#242429] text-[#8E8E93]'
                    }`}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[13px] text-[#8E8E93]">
              3. Bewegungsmuster (für Tauschen)
            </label>
            <select
              value={movementPattern}
              onChange={(e) => setMovementPattern(e.target.value as MovementPattern)}
              className="w-full min-h-[46px] px-3 rounded-lg bg-[#242429] text-[15px] text-[#F5F5F7]"
            >
              {(Object.keys(MOVEMENT_PATTERN_LABELS) as MovementPattern[]).map((key) => (
                <option key={key} value={key} className="bg-[#1A1A1E]">
                  {MOVEMENT_PATTERN_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <span className="block text-[13px] text-[#8E8E93]">
              4. Typ & Eigengewicht
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsCompound(true)}
                className={`min-h-[44px] rounded-lg text-[14px] font-semibold transition-colors ${
                  isCompound
                    ? 'bg-[#F5F5F7] text-[#0D0D0F]'
                    : 'bg-[#242429] text-[#8E8E93]'
                }`}
              >
                Verbundübung
              </button>
              <button
                type="button"
                onClick={() => setIsCompound(false)}
                className={`min-h-[44px] rounded-lg text-[14px] font-semibold transition-colors ${
                  !isCompound
                    ? 'bg-[#F5F5F7] text-[#0D0D0F]'
                    : 'bg-[#242429] text-[#8E8E93]'
                }`}
              >
                Isolation
              </button>
            </div>
            <label className="flex items-center gap-2.5 p-3 rounded-lg bg-[#242429] text-[14px] text-[#F5F5F7] cursor-pointer">
              <input
                type="checkbox"
                checked={isBodyweight}
                onChange={(e) => setIsBodyweight(e.target.checked)}
                className="accent-[#F5F5F7] w-4 h-4"
              />
              <span>Eigengewicht (Steigerung über Wdh.)</span>
            </label>
          </div>

          {!isBodyweight && (
            <div className="space-y-2">
              <span className="block text-[13px] text-[#8E8E93]">
                5. Gewichtsstufen & optionales Gerätelimit
              </span>
              <div className="grid grid-cols-3 gap-2">
                {[1.25, 2.5, 5].map((inc) => (
                  <button
                    key={inc}
                    type="button"
                    onClick={() => setMinIncrementKg(inc)}
                    className={`min-h-[44px] rounded-lg text-[14px] font-semibold tabular-nums transition-colors ${
                      minIncrementKg === inc
                        ? 'bg-[#F5F5F7] text-[#0D0D0F]'
                        : 'bg-[#242429] text-[#8E8E93]'
                    }`}
                  >
                    {inc.toString().replace('.', ',')} kg
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={customStepsInput}
                onChange={(e) => setCustomStepsInput(e.target.value)}
                placeholder="Optional explizite Stufen, z. B. 8.75, 13.75, 16.25"
                className="w-full min-h-[44px] px-3 rounded-lg bg-[#242429] border border-transparent focus:border-[#F5F5F7] text-[14px] text-[#F5F5F7] tabular-nums placeholder:text-[#6E6E73] focus:outline-none"
              />
              <input
                type="text"
                inputMode="decimal"
                value={maxWeightInput}
                onChange={(e) => setMaxWeightInput(e.target.value)}
                placeholder="Optional Gerätelimit max. kg, z. B. 105"
                className="w-full min-h-[44px] px-3 rounded-lg bg-[#242429] border border-transparent focus:border-[#F5F5F7] text-[14px] text-[#F5F5F7] tabular-nums placeholder:text-[#6E6E73] focus:outline-none"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="min-h-[48px] rounded-xl bg-[#242429] text-[15px] font-medium text-[#8E8E93]"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              className="min-h-[48px] rounded-xl bg-[#F5F5F7] hover:bg-[#E5E5EA] text-[15px] font-semibold text-[#0D0D0F] transition-colors"
            >
              Speichern
            </button>
          </div>
        </form>
      )}

      {/* Flat Dense List separated by fine 1px lines */}
      <div className="divide-y divide-[#26262B] border-t border-[#26262B]">
        {filtered.map((ex) => {
          const isEditingExclude = editingExcludeId === ex.id;
          const weightMeta = ex.isBodyweight
            ? 'Eigengewicht'
            : `±${ex.minIncrementKg.toString().replace('.', ',')} kg`;

          return (
            <div key={ex.id} className="py-3 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`text-[15px] font-medium truncate ${
                        ex.isExcluded ? 'text-[#6E6E73]' : 'text-[#F5F5F7]'
                      }`}
                    >
                      {ex.name}
                    </span>
                    {ex.isExcluded && (
                      <span className="px-2 py-0.5 rounded-md bg-[#1A1A1E] text-[13px] text-[#6E6E73] shrink-0">
                        Gesperrt
                      </span>
                    )}
                  </div>
                  <div className="text-[13px] text-[#8E8E93] tabular-nums truncate mt-0.5">
                    {ex.primaryMuscle} · {ex.isCompound ? 'Verbund' : 'Isolation'} · {weightMeta}
                    {ex.maxWeightKg ? ` · max. ${ex.maxWeightKg} kg` : ''}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (ex.isExcluded) {
                      void handleConfirmExclude(ex, false);
                    } else {
                      setEditingExcludeId(isEditingExclude ? null : ex.id);
                      setExcludeReasonDraft(ex.excludeReason ?? 'Verletzungshistorie');
                    }
                  }}
                  aria-label={
                    ex.isExcluded
                      ? `${ex.name} wieder freigeben`
                      : `${ex.name} sperren`
                  }
                  className="min-h-[38px] px-2 rounded-lg text-[13px] font-medium text-[#8E8E93] hover:text-[#F5F5F7] shrink-0 inline-flex items-center gap-1 transition-colors"
                >
                  {ex.isExcluded ? (
                    <>
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Freigeben</span>
                    </>
                  ) : (
                    <>
                      <ShieldOff className="w-3.5 h-3.5" />
                      <span>Sperren</span>
                    </>
                  )}
                </button>
              </div>

              {isEditingExclude && (
                <div className="pt-1 space-y-2">
                  <input
                    type="text"
                    value={excludeReasonDraft}
                    onChange={(e) => setExcludeReasonDraft(e.target.value)}
                    placeholder="Optionaler Grund (z. B. Verletzungshistorie)"
                    className="w-full min-h-[42px] px-3 rounded-lg bg-[#1A1A1E] border border-transparent focus:border-[#F5F5F7] text-[14px] text-[#F5F5F7] placeholder:text-[#6E6E73] focus:outline-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingExcludeId(null)}
                      className="min-h-[40px] rounded-lg bg-[#1A1A1E] text-[14px] text-[#8E8E93]"
                    >
                      Abbrechen
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleConfirmExclude(ex, true, excludeReasonDraft)
                      }
                      className="min-h-[40px] rounded-lg bg-[#F5F5F7] hover:bg-[#E5E5EA] text-[14px] font-semibold text-[#0D0D0F] transition-colors"
                    >
                      Ausschließen
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
