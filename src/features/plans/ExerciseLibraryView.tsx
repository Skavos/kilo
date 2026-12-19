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

  // Excluded (Blacklist) exercises are placed cleanly at the BOTTOM of the main list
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
          <Search className="w-4 h-4 text-[#5E5C56] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Übung oder Muskel suchen..."
            className="w-full min-h-[44px] pl-9 pr-3 rounded-md bg-[#242320] border border-transparent focus:border-[#EDEAE4] text-sm text-[#EDEAE4] placeholder:text-[#5E5C56] focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => setShowCreateForm((prev) => !prev)}
          className="min-h-[44px] px-3 rounded-lg bg-[#EDEAE4] hover:bg-[#DDD9D0] text-[#141312] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Eigene
        </button>
      </div>

      {/* Filter Row */}
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-[#918E86]">
          <span className="font-mono tabular-nums">{exercises.length}</span> Übungen ·{' '}
          <span className="font-mono tabular-nums">{excludedCount}</span> gesperrt
        </span>
        <button
          type="button"
          onClick={() => setShowExcludedOnly((prev) => !prev)}
          className={`min-h-[34px] px-2.5 rounded-md border inline-flex items-center gap-1.5 transition-colors ${
            showExcludedOnly
              ? 'bg-[#EDEAE4] border-[#EDEAE4] text-[#141312] font-semibold'
              : 'bg-transparent border-[#2C2B27] text-[#918E86] hover:text-[#EDEAE4]'
          }`}
        >
          <Ban className="w-3.5 h-3.5" />
          <span>
            Gesperrt (<span className="font-mono tabular-nums">{excludedCount}</span>)
          </span>
        </button>
      </div>

      {/* Custom Exercise Quick Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateExercise}
          className="rounded-lg bg-[#1C1B19] border border-[#2C2B27] p-4 space-y-4"
        >
          <h3 className="text-sm font-bold tracking-[-0.02em] text-[#EDEAE4]">
            Eigene Übung erstellen
          </h3>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#918E86]">1. Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="z. B. Chest Press Gym80"
              className="w-full min-h-[44px] px-3 rounded-md bg-[#242320] border border-transparent focus:border-[#EDEAE4] text-sm text-[#EDEAE4] placeholder:text-[#5E5C56] focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-[#918E86]">
              2. Hauptmuskel (<span className="font-mono tabular-nums">1,0</span>) & optionale Hilfsmuskeln (je <span className="font-mono tabular-nums">0,5</span>)
            </label>
            <select
              value={primaryMuscle}
              onChange={(e) => {
                setPrimaryMuscle(e.target.value);
                setSecondaryMuscles((prev) => prev.filter((m) => m !== e.target.value));
              }}
              className="w-full min-h-[44px] px-3 rounded-md bg-[#242320] border border-[#2C2B27] text-sm text-[#EDEAE4]"
            >
              {MUSCLE_GROUPS.map((m) => (
                <option key={m} value={m} className="bg-[#1C1B19]">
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
                    className={`min-h-[34px] px-2.5 rounded-md border text-[11px] font-medium transition-colors ${
                      active
                        ? 'bg-[#EDEAE4] border-[#EDEAE4] text-[#141312]'
                        : 'bg-[#242320] border-[#2C2B27] text-[#918E86]'
                    }`}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#918E86]">
              3. Bewegungsmuster (für Tauschen)
            </label>
            <select
              value={movementPattern}
              onChange={(e) => setMovementPattern(e.target.value as MovementPattern)}
              className="w-full min-h-[44px] px-3 rounded-md bg-[#242320] border border-[#2C2B27] text-sm text-[#EDEAE4]"
            >
              {(Object.keys(MOVEMENT_PATTERN_LABELS) as MovementPattern[]).map((key) => (
                <option key={key} value={key} className="bg-[#1C1B19]">
                  {MOVEMENT_PATTERN_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-[#918E86]">
              4. Typ & Eigengewicht
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsCompound(true)}
                className={`min-h-[44px] rounded-md border text-xs font-semibold transition-colors ${
                  isCompound
                    ? 'bg-[#EDEAE4] border-[#EDEAE4] text-[#141312]'
                    : 'bg-[#242320] border-[#2C2B27] text-[#918E86]'
                }`}
              >
                Verbundübung
              </button>
              <button
                type="button"
                onClick={() => setIsCompound(false)}
                className={`min-h-[44px] rounded-md border text-xs font-semibold transition-colors ${
                  !isCompound
                    ? 'bg-[#EDEAE4] border-[#EDEAE4] text-[#141312]'
                    : 'bg-[#242320] border-[#2C2B27] text-[#918E86]'
                }`}
              >
                Isolation
              </button>
            </div>
            <label className="flex items-center gap-2.5 p-2.5 rounded-md bg-[#242320] border border-[#2C2B27] text-xs text-[#EDEAE4] cursor-pointer">
              <input
                type="checkbox"
                checked={isBodyweight}
                onChange={(e) => setIsBodyweight(e.target.checked)}
                className="accent-[#EDEAE4] w-4 h-4"
              />
              <span>Eigengewicht (Steigerung über Wdh.)</span>
            </label>
          </div>

          {!isBodyweight && (
            <div className="space-y-2">
              <span className="block text-xs font-medium text-[#918E86]">
                5. Gewichtsstufen & optionales Gerätelimit
              </span>
              <div className="grid grid-cols-3 gap-2">
                {[1.25, 2.5, 5].map((inc) => (
                  <button
                    key={inc}
                    type="button"
                    onClick={() => setMinIncrementKg(inc)}
                    className={`min-h-[44px] rounded-md border text-xs font-semibold font-mono tabular-nums transition-colors ${
                      minIncrementKg === inc
                        ? 'bg-[#EDEAE4] border-[#EDEAE4] text-[#141312]'
                        : 'bg-[#242320] border-[#2C2B27] text-[#918E86]'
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
                className="w-full min-h-[44px] px-3 rounded-md bg-[#242320] border border-transparent focus:border-[#EDEAE4] text-xs text-[#EDEAE4] font-mono tabular-nums placeholder:font-sans placeholder:text-[#5E5C56] focus:outline-none"
              />
              <input
                type="text"
                inputMode="decimal"
                value={maxWeightInput}
                onChange={(e) => setMaxWeightInput(e.target.value)}
                placeholder="Optional Gerätelimit max. kg, z. B. 105"
                className="w-full min-h-[44px] px-3 rounded-md bg-[#242320] border border-transparent focus:border-[#EDEAE4] text-xs text-[#EDEAE4] font-mono tabular-nums placeholder:font-sans placeholder:text-[#5E5C56] focus:outline-none"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="min-h-[48px] rounded-lg bg-[#242320] border border-[#2C2B27] text-xs font-medium text-[#918E86]"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              className="min-h-[48px] rounded-lg bg-[#EDEAE4] hover:bg-[#DDD9D0] text-xs font-bold text-[#141312] transition-colors"
            >
              Übung speichern
            </button>
          </div>
        </form>
      )}

      {/* Flat Dense List separated by fine 1px lines */}
      <div className="divide-y divide-[#2C2B27] border-t border-[#2C2B27]">
        {filtered.map((ex) => {
          const isEditingExclude = editingExcludeId === ex.id;
          const weightMeta = ex.isBodyweight
            ? 'Eigengewicht'
            : `±${ex.minIncrementKg.toString().replace('.', ',')} kg`;

          return (
            <div key={ex.id} className="py-2.5 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`text-sm font-medium truncate ${
                        ex.isExcluded ? 'text-[#5E5C56]' : 'text-[#EDEAE4]'
                      }`}
                    >
                      {ex.name}
                    </span>
                    {ex.isExcluded && (
                      <span className="px-1.5 py-0.5 rounded-md bg-[#1C1B19] border border-[#2C2B27] text-[10px] font-medium text-[#5E5C56] shrink-0">
                        Gesperrt
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#918E86] truncate mt-0.5">
                    {ex.primaryMuscle} · {ex.isCompound ? 'Verbund' : 'Isolation'} ·{' '}
                    <span className="font-mono tabular-nums">{weightMeta}</span>
                    {ex.maxWeightKg ? (
                      <>
                        {' '}
                        · max.{' '}
                        <span className="font-mono tabular-nums">
                          {ex.maxWeightKg} kg
                        </span>
                      </>
                    ) : null}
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
                  className="min-h-[36px] px-2 rounded-md text-xs font-medium text-[#5E5C56] hover:text-[#EDEAE4] shrink-0 inline-flex items-center gap-1 transition-colors"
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
                    className="w-full min-h-[38px] px-2.5 rounded-md bg-[#242320] border border-transparent focus:border-[#EDEAE4] text-xs text-[#EDEAE4] placeholder:text-[#5E5C56] focus:outline-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingExcludeId(null)}
                      className="min-h-[38px] rounded-md bg-[#242320] border border-[#2C2B27] text-xs text-[#918E86]"
                    >
                      Abbrechen
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleConfirmExclude(ex, true, excludeReasonDraft)
                      }
                      className="min-h-[38px] rounded-md bg-[#EDEAE4] hover:bg-[#DDD9D0] text-xs font-bold text-[#141312] transition-colors"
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
