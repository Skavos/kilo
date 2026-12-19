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

  // Inline custom exercise quick form state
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
      className="fixed inset-0 z-50 bg-[#111113]/85 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[464px] max-h-[86dvh] flex flex-col rounded-lg bg-[#1A1A1E] border border-[#2E2E36] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-[#2E2E36] flex items-start justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[#F4F4F5] truncate">{title}</h2>
            {subtitle && (
              <p className="text-xs text-[#9A9AA6] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="min-w-[44px] min-h-[44px] -mt-2 -mr-2 flex items-center justify-center text-[#9A9AA6] hover:text-[#F4F4F5]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {mode === 'search' ? (
          <div className="flex flex-col flex-1 min-h-0">
            <div className="p-3.5 space-y-2.5 border-b border-[#2E2E36] shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-[#9A9AA6] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Übung oder Muskel suchen..."
                  className="w-full min-h-[44px] pl-9 pr-3 rounded-md bg-[#111113] border border-[#2E2E36] text-sm text-[#F4F4F5] placeholder:text-[#9A9AA6]/70 focus:outline-none focus:border-[#84A98C]"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  if (query.trim()) setName(query.trim());
                  setMode('create');
                }}
                className="w-full min-h-[44px] px-3 rounded-md bg-[#84A98C]/12 border border-[#84A98C]/45 text-xs font-semibold text-[#84A98C] hover:bg-[#84A98C]/20 flex items-center gap-2 transition-colors"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Eigene Übung erstellen</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#2E2E36]/60 px-3.5 py-1">
              {eligible.length === 0 ? (
                <p className="py-6 text-xs text-[#9A9AA6]">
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
                    className="w-full min-h-[52px] py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#222228] -mx-2 px-2 rounded transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#F4F4F5] truncate">
                        {ex.name}
                      </div>
                      <div className="text-xs text-[#9A9AA6] truncate">
                        {ex.primaryMuscle} · {ex.isCompound ? 'Verbund' : 'Isolation'}
                        {ex.maxWeightKg ? ` · max. ${ex.maxWeightKg} kg` : ''}
                      </div>
                    </div>
                    <Plus className="w-4 h-4 text-[#84A98C] shrink-0" />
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
              <span className="text-xs font-semibold uppercase tracking-wider text-[#84A98C]">
                Neue eigene Übung
              </span>
              <button
                type="button"
                onClick={() => setMode('search')}
                className="text-xs text-[#9A9AA6] underline min-h-[32px] px-1"
              >
                Zurück zur Suche
              </button>
            </div>

            <div className="space-y-1">
              <label className="block text-xs text-[#9A9AA6]">Name</label>
              <input
                type="text"
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="z. B. Chest Press Gym80"
                className="w-full min-h-[44px] px-3 rounded-md bg-[#111113] border border-[#2E2E36] text-sm text-[#F4F4F5] focus:outline-none focus:border-[#84A98C]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="block text-xs text-[#9A9AA6]">Hauptmuskel</label>
                <select
                  value={primaryMuscle}
                  onChange={(e) => setPrimaryMuscle(e.target.value)}
                  className="w-full min-h-[44px] px-2.5 rounded-md bg-[#111113] border border-[#2E2E36] text-xs text-[#F4F4F5]"
                >
                  {MUSCLE_GROUPS.map((m) => (
                    <option key={m} value={m} className="bg-[#111113]">
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs text-[#9A9AA6]">Muster</label>
                <select
                  value={movementPattern}
                  onChange={(e) =>
                    setMovementPattern(e.target.value as MovementPattern)
                  }
                  className="w-full min-h-[44px] px-2.5 rounded-md bg-[#111113] border border-[#2E2E36] text-xs text-[#F4F4F5]"
                >
                  {(Object.keys(MOVEMENT_PATTERN_LABELS) as MovementPattern[]).map(
                    (key) => (
                      <option key={key} value={key} className="bg-[#111113]">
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
                className={`min-h-[42px] rounded-md border text-xs font-semibold ${
                  isCompound
                    ? 'bg-[#84A98C] border-[#84A98C] text-[#111113]'
                    : 'bg-[#111113] border-[#2E2E36] text-[#9A9AA6]'
                }`}
              >
                Verbundübung
              </button>
              <button
                type="button"
                onClick={() => setIsCompound(false)}
                className={`min-h-[42px] rounded-md border text-xs font-semibold ${
                  !isCompound
                    ? 'bg-[#84A98C] border-[#84A98C] text-[#111113]'
                    : 'bg-[#111113] border-[#2E2E36] text-[#9A9AA6]'
                }`}
              >
                Isolation
              </button>
            </div>

            <label className="flex items-center gap-2.5 p-2.5 rounded-md bg-[#111113] border border-[#2E2E36] text-xs text-[#F4F4F5] cursor-pointer">
              <input
                type="checkbox"
                checked={isBodyweight}
                onChange={(e) => setIsBodyweight(e.target.checked)}
                className="accent-[#84A98C] w-4 h-4"
              />
              <span>Eigengewicht (Bodyweight)</span>
            </label>

            {!isBodyweight && (
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="block text-xs text-[#9A9AA6]">Min-Schritt (kg)</label>
                  <select
                    value={minIncrementKg}
                    onChange={(e) => setMinIncrementKg(Number(e.target.value))}
                    className="w-full min-h-[42px] px-2.5 rounded-md bg-[#111113] border border-[#2E2E36] text-xs text-[#F4F4F5] tabular-nums"
                  >
                    <option value={1.25} className="bg-[#111113]">1,25 kg</option>
                    <option value={2} className="bg-[#111113]">2 kg</option>
                    <option value={2.5} className="bg-[#111113]">2,5 kg</option>
                    <option value={5} className="bg-[#111113]">5 kg</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs text-[#9A9AA6]">
                    Gerätelimit max. kg (opt.)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={maxWeightInput}
                    onChange={(e) => setMaxWeightInput(e.target.value)}
                    placeholder="z. B. 105"
                    className="w-full min-h-[42px] px-2.5 rounded-md bg-[#111113] border border-[#2E2E36] text-xs text-[#F4F4F5] tabular-nums"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              className="w-full min-h-[48px] px-4 rounded-md bg-[#84A98C] hover:bg-[#95B89C] text-sm font-bold text-[#111113] text-left transition-colors"
            >
              Erstellen & hinzufügen
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
