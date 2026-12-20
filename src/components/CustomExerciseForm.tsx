import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { createId, db, nowIso } from '../db/database';
import {
  MOVEMENT_PATTERN_LABELS,
  MUSCLE_GROUPS,
  type Exercise,
  type MovementPattern,
} from '../types/domain';

interface CustomExerciseFormProps {
  initialName?: string;
  submitLabel: string;
  onCreated: (exercise: Exercise) => void;
  onCancel: () => void;
}

const INPUT =
  'w-full min-h-[46px] px-3 rounded-lg bg-[#242429] border border-transparent focus:border-[#F5F5F7] text-[15px] text-[#F5F5F7] placeholder:text-[#8E8E93] focus:outline-none';
const LABEL = 'block text-[13px] text-[#A1A1AA]';

function parseKg(raw: string): number {
  return parseFloat(raw.replace(',', '.'));
}

/** Single source of truth for creating a custom exercise (library + picker). */
export function CustomExerciseForm({
  initialName = '',
  submitLabel,
  onCreated,
  onCancel,
}: CustomExerciseFormProps) {
  const [name, setName] = useState(initialName);
  const [primaryMuscle, setPrimaryMuscle] = useState<string>('Brust');
  const [secondaryMuscles, setSecondaryMuscles] = useState<string[]>([]);
  const [showSecondary, setShowSecondary] = useState(false);
  const [movementPattern, setMovementPattern] = useState<MovementPattern>('horizontal_push');
  const [isCompound, setIsCompound] = useState(true);
  const [isBodyweight, setIsBodyweight] = useState(false);
  const [minIncrementKg, setMinIncrementKg] = useState<number>(2.5);
  const [stepsInput, setStepsInput] = useState('');
  const [maxWeightInput, setMaxWeightInput] = useState('');

  const toggleSecondary = (muscle: string) =>
    setSecondaryMuscles((prev) =>
      prev.includes(muscle) ? prev.filter((m) => m !== muscle) : [...prev, muscle]
    );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;

    const steps = stepsInput
      .split(/[;\s]+|,(?=\s)/)
      .map((token) => parseKg(token))
      .filter((n) => Number.isFinite(n) && n > 0)
      .sort((a, b) => a - b);
    const max = parseKg(maxWeightInput);

    const exercise: Exercise = {
      id: createId(),
      name: trimmed,
      primaryMuscle,
      secondaryMuscles: secondaryMuscles.filter((m) => m !== primaryMuscle),
      movementPattern,
      isCompound,
      isBodyweight,
      sfrTier: isCompound ? 'medium' : 'high',
      gripDemand:
        movementPattern === 'vertical_pull' || movementPattern === 'hinge' ? 'medium' : 'low',
      defaultRestSec: isCompound ? 150 : 75,
      minIncrementKg: isBodyweight ? 0 : minIncrementKg,
      weightStepsKg: !isBodyweight && steps.length > 0 ? Array.from(new Set(steps)) : undefined,
      maxWeightKg: !isBodyweight && Number.isFinite(max) && max > 0 ? max : undefined,
      isCustom: true,
      isExcluded: false,
      updatedAt: nowIso(),
      isDeleted: false,
    };

    await db.exercises.put(exercise);
    onCreated(exercise);
  };

  const seg = (active: boolean) =>
    `min-h-[44px] rounded-lg text-[14px] font-medium tabular-nums transition-colors ${
      active ? 'seg-on' : 'bg-[#242429] text-[#A1A1AA] hover:text-[#F5F5F7]'
    }`;

  return (
    <form onSubmit={handleSubmit} className="p-4 space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="cx-name" className={LABEL}>
          Name
        </label>
        <input
          id="cx-name"
          type="text"
          required
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="z. B. Brustpresse"
          className={INPUT}
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1.5">
          <label htmlFor="cx-muscle" className={LABEL}>
            Hauptmuskel
          </label>
          <select
            id="cx-muscle"
            value={primaryMuscle}
            onChange={(e) => {
              setPrimaryMuscle(e.target.value);
              setSecondaryMuscles((prev) => prev.filter((m) => m !== e.target.value));
            }}
            className={`${INPUT} px-2.5 text-[14px]`}
          >
            {MUSCLE_GROUPS.map((m) => (
              <option key={m} value={m} className="bg-[#1A1A1E]">
                {m}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="cx-pattern" className={LABEL}>
            Bewegungsmuster
          </label>
          <select
            id="cx-pattern"
            value={movementPattern}
            onChange={(e) => setMovementPattern(e.target.value as MovementPattern)}
            className={`${INPUT} px-2.5 text-[14px]`}
          >
            {(Object.keys(MOVEMENT_PATTERN_LABELS) as MovementPattern[]).map((key) => (
              <option key={key} value={key} className="bg-[#1A1A1E]">
                {MOVEMENT_PATTERN_LABELS[key]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <button
          type="button"
          aria-expanded={showSecondary}
          onClick={() => setShowSecondary((prev) => !prev)}
          className="min-h-[44px] text-[14px] font-medium text-[#A1A1AA] hover:text-[#F5F5F7] inline-flex items-center gap-1.5"
        >
          <span>
            + Hilfsmuskeln (optional)
            {secondaryMuscles.length > 0 ? ` · ${secondaryMuscles.length}` : ''}
          </span>
          {showSecondary ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
        {showSecondary && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {MUSCLE_GROUPS.filter((m) => m !== primaryMuscle).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={secondaryMuscles.includes(m)}
                onClick={() => toggleSecondary(m)}
                className={`${seg(secondaryMuscles.includes(m))} px-3 text-[13px]`}
              >
                {m}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <span className={LABEL}>Typ</span>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={isCompound} onClick={() => setIsCompound(true)} className={seg(isCompound)}>
            Verbundübung
          </button>
          <button type="button" aria-pressed={!isCompound} onClick={() => setIsCompound(false)} className={seg(!isCompound)}>
            Isolation
          </button>
        </div>
        <label className="flex items-center gap-2.5 min-h-[48px] px-3 rounded-lg bg-[#242429] text-[14px] text-[#F5F5F7] cursor-pointer">
          <input
            type="checkbox"
            checked={isBodyweight}
            onChange={(e) => setIsBodyweight(e.target.checked)}
            className="accent-[#22C55E] w-5 h-5"
          />
          <span>Eigengewicht (Steigerung über Wdh.)</span>
        </label>
      </div>

      {!isBodyweight && (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <span className={LABEL}>Min-Schritt (kg)</span>
            <div className="grid grid-cols-3 gap-2">
              {[1.25, 2.5, 5].map((inc) => (
                <button
                  key={inc}
                  type="button"
                  aria-pressed={minIncrementKg === inc}
                  onClick={() => setMinIncrementKg(inc)}
                  className={seg(minIncrementKg === inc)}
                >
                  {inc.toString().replace('.', ',')} kg
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="cx-steps" className={LABEL}>
              Feste Stufen (kg, optional)
            </label>
            <input
              id="cx-steps"
              type="text"
              inputMode="decimal"
              value={stepsInput}
              onChange={(e) => setStepsInput(e.target.value)}
              placeholder="z. B. 8,75; 13,75; 16,25"
              className={`${INPUT} tabular-nums text-[14px]`}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="cx-max" className={LABEL}>
              Maximalgewicht (kg, optional)
            </label>
            <input
              id="cx-max"
              type="text"
              inputMode="decimal"
              value={maxWeightInput}
              onChange={(e) => setMaxWeightInput(e.target.value)}
              placeholder="z. B. 105"
              className={`${INPUT} tabular-nums text-[14px]`}
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[48px] rounded-xl bg-[#242429] text-[15px] font-medium text-[#F5F5F7]"
        >
          Abbrechen
        </button>
        <button type="submit" className="min-h-[48px] rounded-xl btn-primary text-[15px] transition-colors">
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
