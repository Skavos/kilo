import { useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { createId, db, nowIso } from '../db/database';
import {
  MOVEMENT_PATTERN_LABELS,
  MUSCLE_GROUPS,
  type Exercise,
  type MovementPattern,
} from '../types/domain';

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

  const [name, setName] = useState('');
  const [primaryMuscle, setPrimaryMuscle] = useState<string>('Brust');
  const [movementPattern, setMovementPattern] =
    useState<MovementPattern>('horizontal_push');
  const [isCompound, setIsCompound] = useState(true);
  const [isBodyweight, setIsBodyweight] = useState(false);
  const [minIncrementKg, setMinIncrementKg] = useState<number>(2.5);
  const [maxWeightInput, setMaxWeightInput] = useState('');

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

  const handleCreateAndSelect = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;

    const parsedMax = parseFloat(maxWeightInput.replace(',', '.'));
    const newExercise: Exercise = {
      id: createId(),
      name: trimmed,
      primaryMuscle,
      secondaryMuscles: [],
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
    onSelectExercise(newExercise);
    onClose();
  };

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
              <p className="text-[13px] text-[#8E8E93] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="min-w-[44px] min-h-[44px] -mt-1.5 -mr-2 flex items-center justify-center text-[#8E8E93] hover:text-[#F5F5F7]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {mode === 'search' ? (
          <div className="flex flex-col flex-1 min-h-0">
            <div className="p-3.5 space-y-2.5 border-b border-[#26262B] shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-[#6E6E73] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Übung oder Muskel suchen..."
                  className="w-full min-h-[46px] pl-10 pr-3 rounded-lg bg-[#242429] border border-transparent text-[15px] text-[#F5F5F7] placeholder:text-[#6E6E73] focus:outline-none focus:border-[#F5F5F7]"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  if (query.trim()) setName(query.trim());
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
                <p className="py-6 text-[14px] text-[#8E8E93]">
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
                      <div className="text-[13px] text-[#8E8E93] tabular-nums truncate mt-0.5">
                        {ex.primaryMuscle} · {ex.isCompound ? 'Verbund' : 'Isolation'}
                        {ex.maxWeightKg ? ` · max. ${ex.maxWeightKg} kg` : ''}
                      </div>
                    </div>
                    <Plus className="w-4 h-4 text-[#8E8E93] shrink-0" />
                  </button>
                ))
              )}
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleCreateAndSelect}
            className="p-4 space-y-3.5 overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <span className="text-[15px] font-semibold text-[#F5F5F7]">
                Neue eigene Übung
              </span>
              <button
                type="button"
                onClick={() => setMode('search')}
                className="text-[14px] text-[#8E8E93] hover:text-[#F5F5F7] min-h-[36px] px-1"
              >
                Zurück zur Suche
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[13px] text-[#8E8E93]">Name</label>
              <input
                type="text"
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="z. B. Chest Press Gym80"
                className="w-full min-h-[46px] px-3 rounded-lg bg-[#242429] border border-transparent text-[15px] text-[#F5F5F7] placeholder:text-[#6E6E73] focus:outline-none focus:border-[#F5F5F7]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <label className="block text-[13px] text-[#8E8E93]">Hauptmuskel</label>
                <select
                  value={primaryMuscle}
                  onChange={(e) => setPrimaryMuscle(e.target.value)}
                  className="w-full min-h-[46px] px-2.5 rounded-lg bg-[#242429] border border-transparent text-[14px] text-[#F5F5F7] focus:outline-none focus:border-[#F5F5F7]"
                >
                  {MUSCLE_GROUPS.map((m) => (
                    <option key={m} value={m} className="bg-[#1A1A1E]">
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-[13px] text-[#8E8E93]">Muster</label>
                <select
                  value={movementPattern}
                  onChange={(e) =>
                    setMovementPattern(e.target.value as MovementPattern)
                  }
                  className="w-full min-h-[46px] px-2.5 rounded-lg bg-[#242429] border border-transparent text-[14px] text-[#F5F5F7] focus:outline-none focus:border-[#F5F5F7]"
                >
                  {(Object.keys(MOVEMENT_PATTERN_LABELS) as MovementPattern[]).map(
                    (key) => (
                      <option key={key} value={key} className="bg-[#1A1A1E]">
                        {MOVEMENT_PATTERN_LABELS[key]}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsCompound(true)}
                className={`min-h-[44px] rounded-lg text-[14px] font-semibold transition-colors ${
                  isCompound
                    ? 'bg-[#22C55E] text-[#090D0A]'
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
                    ? 'bg-[#22C55E] text-[#090D0A]'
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
                className="accent-[#22C55E] w-4 h-4"
              />
              <span>Eigengewicht</span>
            </label>

            {!isBodyweight && (
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1.5">
                  <label className="block text-[13px] text-[#8E8E93]">Min-Schritt (kg)</label>
                  <select
                    value={minIncrementKg}
                    onChange={(e) => setMinIncrementKg(Number(e.target.value))}
                    className="w-full min-h-[44px] px-2.5 rounded-lg bg-[#242429] border border-transparent text-[14px] text-[#F5F5F7] tabular-nums"
                  >
                    <option value={1.25} className="bg-[#1A1A1E]">1,25 kg</option>
                    <option value={2} className="bg-[#1A1A1E]">2 kg</option>
                    <option value={2.5} className="bg-[#1A1A1E]">2,5 kg</option>
                    <option value={5} className="bg-[#1A1A1E]">5 kg</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-[13px] text-[#8E8E93]">
                    Gerätelimit max. kg
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={maxWeightInput}
                    onChange={(e) => setMaxWeightInput(e.target.value)}
                    placeholder="z. B. 105"
                    className="w-full min-h-[44px] px-2.5 rounded-lg bg-[#242429] border border-transparent text-[14px] text-[#F5F5F7] tabular-nums placeholder:text-[#6E6E73] focus:outline-none focus:border-[#F5F5F7]"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              className="w-full min-h-[50px] px-4 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[15px] font-semibold text-[#090D0A] text-left transition-colors"
            >
              Erstellen & hinzufügen
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
