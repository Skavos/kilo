import { useMemo, useState } from 'react';
import { Ban, CheckCircle2, Plus, Search, ShieldOff } from 'lucide-react';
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

  // 5-Field Quick Form State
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

  // Blacklist editing
  const [editingExcludeId, setEditingExcludeId] = useState<string | null>(null);
  const [excludeReasonDraft, setExcludeReasonDraft] = useState('');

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
      .sort((a, b) => Number(b.isExcluded) - Number(a.isExcluded) || a.name.localeCompare(b.name, 'de'));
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
      excludeReason: excluded ? reason?.trim() || 'Verletzungsschutz / Ausgeschlossen' : undefined,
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
          <Search className="w-4 h-4 text-[#9A9AA6] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Übung oder Muskel suchen..."
            className="w-full min-h-[44px] pl-9 pr-3 rounded-md bg-[#1A1A1E] border border-[#2E2E36] text-sm text-[#F4F4F5] placeholder:text-[#9A9AA6]/70 focus:outline-none focus:border-[#84A98C]"
          />
        </div>
        <button
          type="button"
          onClick={() => setShowCreateForm((prev) => !prev)}
          className="min-h-[44px] px-3 rounded-md bg-[#84A98C] hover:bg-[#95B89C] text-[#111113] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Eigene
        </button>
      </div>

      {/* Blacklist Filter Pill */}
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-[#9A9AA6] tabular-nums">
          {exercises.length} Übungen · {excludedCount} auf Blacklist
        </span>
        <button
          type="button"
          onClick={() => setShowExcludedOnly((prev) => !prev)}
          className={`min-h-[36px] px-2.5 rounded-md border inline-flex items-center gap-1.5 ${
            showExcludedOnly
              ? 'bg-[#F59E0B]/15 border-[#F59E0B] text-[#F59E0B]'
              : 'bg-[#1A1A1E] border-[#2E2E36] text-[#9A9AA6]'
          }`}
        >
          <Ban className="w-3.5 h-3.5" />
          Blacklist ({excludedCount})
        </button>
      </div>

      {/* 5-Field Quick Form: Custom Exercise */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateExercise}
          className="rounded-lg bg-[#1A1A1E] border border-[#84A98C]/50 p-4 space-y-4"
        >
          <h3 className="text-sm font-bold text-[#F4F4F5]">
            Eigene Übung erstellen
          </h3>

          {/* Field 1: Name */}
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#9A9AA6]">
              1. Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="z. B. Chest Press Gym80"
              className="w-full min-h-[44px] px-3 rounded-md bg-[#111113] border border-[#2E2E36] text-sm text-[#F4F4F5] focus:outline-none focus:border-[#84A98C]"
            />
          </div>

          {/* Field 2: Primary & Secondary Muscles */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-[#9A9AA6]">
              2. Hauptmuskel (1,0 Satz) & optionale Hilfsmuskeln (je 0,5)
            </label>
            <select
              value={primaryMuscle}
              onChange={(e) => {
                setPrimaryMuscle(e.target.value);
                setSecondaryMuscles((prev) => prev.filter((m) => m !== e.target.value));
              }}
              className="w-full min-h-[44px] px-3 rounded-md bg-[#111113] border border-[#2E2E36] text-sm text-[#F4F4F5]"
            >
              {MUSCLE_GROUPS.map((m) => (
                <option key={m} value={m} className="bg-[#111113]">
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
                    className={`min-h-[34px] px-2.5 rounded border text-[11px] font-medium ${
                      active
                        ? 'bg-[#84A98C]/15 border-[#84A98C] text-[#84A98C]'
                        : 'bg-[#111113] border-[#2E2E36] text-[#9A9AA6]'
                    }`}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Field 3: Movement Pattern */}
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#9A9AA6]">
              3. Bewegungsmuster (für 1-Tap-Swap)
            </label>
            <select
              value={movementPattern}
              onChange={(e) => setMovementPattern(e.target.value as MovementPattern)}
              className="w-full min-h-[44px] px-3 rounded-md bg-[#111113] border border-[#2E2E36] text-sm text-[#F4F4F5]"
            >
              {(Object.keys(MOVEMENT_PATTERN_LABELS) as MovementPattern[]).map((key) => (
                <option key={key} value={key} className="bg-[#111113]">
                  {MOVEMENT_PATTERN_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          {/* Field 4: Compound vs Isolation + Bodyweight Toggle */}
          <div className="space-y-2">
            <span className="block text-xs font-medium text-[#9A9AA6]">
              4. Typ & Eigengewicht
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsCompound(true)}
                className={`min-h-[44px] rounded-md border text-xs font-semibold ${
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
                className={`min-h-[44px] rounded-md border text-xs font-semibold ${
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
              <span>Eigengewicht (Bodyweight, 0 kg Rep-Progression)</span>
            </label>
          </div>

          {/* Field 5: Weight Steps & Optional Max Equipment Limit */}
          {!isBodyweight && (
            <div className="space-y-2">
              <span className="block text-xs font-medium text-[#9A9AA6]">
                5. Gewichtsstufen & optionales Gerätelimit
              </span>
              <div className="grid grid-cols-3 gap-2">
                {[1.25, 2.5, 5].map((inc) => (
                  <button
                    key={inc}
                    type="button"
                    onClick={() => setMinIncrementKg(inc)}
                    className={`min-h-[44px] rounded-md border text-xs font-semibold tabular-nums ${
                      minIncrementKg === inc
                        ? 'bg-[#84A98C]/15 border-[#84A98C] text-[#84A98C]'
                        : 'bg-[#111113] border-[#2E2E36] text-[#9A9AA6]'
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
                className="w-full min-h-[44px] px-3 rounded-md bg-[#111113] border border-[#2E2E36] text-xs text-[#F4F4F5] tabular-nums placeholder:text-[#9A9AA6]/60 focus:outline-none focus:border-[#84A98C]"
              />
              <input
                type="text"
                inputMode="decimal"
                value={maxWeightInput}
                onChange={(e) => setMaxWeightInput(e.target.value)}
                placeholder="Optional Gerätelimit max. kg, z. B. 105"
                className="w-full min-h-[44px] px-3 rounded-md bg-[#111113] border border-[#2E2E36] text-xs text-[#F4F4F5] tabular-nums placeholder:text-[#9A9AA6]/60 focus:outline-none focus:border-[#84A98C]"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="min-h-[48px] rounded-md bg-[#111113] border border-[#2E2E36] text-xs font-medium text-[#9A9AA6]"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              className="min-h-[48px] rounded-md bg-[#84A98C] hover:bg-[#95B89C] text-xs font-bold text-[#111113] transition-colors"
            >
              Übung speichern
            </button>
          </div>
        </form>
      )}

      {/* Exercise List */}
      <div className="space-y-2">
        {filtered.map((ex) => {
          const isEditingExclude = editingExcludeId === ex.id;
          return (
            <div
              key={ex.id}
              className={`rounded-lg bg-[#1A1A1E] border p-3.5 space-y-2 ${
                ex.isExcluded
                  ? 'border-[#F59E0B]/50 border-l-[3px] border-l-[#F59E0B]'
                  : 'border-[#2E2E36]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-[#F4F4F5]">
                      {ex.name}
                    </span>
                    {ex.isCustom && (
                      <span className="px-1.5 py-0.5 rounded bg-[#111113] border border-[#84A98C]/40 text-[10px] text-[#84A98C]">
                        Eigene
                      </span>
                    )}
                    {ex.isExcluded && (
                      <span className="px-1.5 py-0.5 rounded bg-[#F59E0B]/15 border border-[#F59E0B]/50 text-[10px] font-semibold text-[#F59E0B]">
                        Ausgeschlossen
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#9A9AA6] mt-1">
                    {ex.primaryMuscle}
                    {ex.secondaryMuscles.length > 0 &&
                      ` · +${ex.secondaryMuscles.join(', ')}`}
                  </div>
                  <div className="text-[11px] text-[#9A9AA6]/80 mt-0.5 tabular-nums">
                    {MOVEMENT_PATTERN_LABELS[ex.movementPattern]} ·{' '}
                    {ex.isCompound ? 'Verbund' : 'Isolation'} ·{' '}
                    {ex.isBodyweight
                      ? 'Eigengewicht'
                      : ex.weightStepsKg?.length
                        ? `Stufen: ${ex.weightStepsKg.slice(0, 4).join(', ')}…`
                        : `±${ex.minIncrementKg.toString().replace('.', ',')} kg`}
                    {ex.maxWeightKg ? ` · max. ${ex.maxWeightKg} kg` : ''}
                  </div>
                  {ex.isExcluded && ex.excludeReason && (
                    <p className="text-xs text-[#F59E0B] mt-1">{ex.excludeReason}</p>
                  )}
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
                      : `${ex.name} auf Blacklist setzen`
                  }
                  className={`min-h-[40px] px-2.5 rounded-md border text-xs font-medium shrink-0 inline-flex items-center gap-1 ${
                    ex.isExcluded
                      ? 'bg-[#111113] border-[#52B788]/50 text-[#52B788]'
                      : 'bg-[#111113] border-[#2E2E36] text-[#9A9AA6] hover:text-[#F59E0B]'
                  }`}
                >
                  {ex.isExcluded ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Freigeben
                    </>
                  ) : (
                    <>
                      <ShieldOff className="w-3.5 h-3.5" />
                      Sperren
                    </>
                  )}
                </button>
              </div>

              {isEditingExclude && (
                <div className="pt-2 border-t border-[#2E2E36] space-y-2">
                  <input
                    type="text"
                    value={excludeReasonDraft}
                    onChange={(e) => setExcludeReasonDraft(e.target.value)}
                    placeholder="Optionaler Grund (z. B. Verletzungshistorie)"
                    className="w-full min-h-[40px] px-2.5 rounded bg-[#111113] border border-[#2E2E36] text-xs text-[#F4F4F5]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingExcludeId(null)}
                      className="min-h-[40px] rounded bg-[#111113] border border-[#2E2E36] text-xs text-[#9A9AA6]"
                    >
                      Abbrechen
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleConfirmExclude(ex, true, excludeReasonDraft)
                      }
                      className="min-h-[40px] rounded bg-[#F59E0B] text-xs font-bold text-[#111113]"
                    >
                      Dauerhaft ausschließen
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
