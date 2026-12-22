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
  'field tabular-nums placeholder:text-ink-3';
const LABEL = 'block text-[0.875rem] text-ink-2';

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
    `min-h-[48px] rounded-[3px] text-[0.9375rem] font-medium tabular-nums ${
      active ? 'seg-on' : 'seg-off'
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
            className={`${INPUT}`}
          >
            {MUSCLE_GROUPS.map((m) => (
              <option key={m} value={m} className="bg-surface">
                {m}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="cx-pattern" className={LABEL}>
            Bewegung
          </label>
          <select
            id="cx-pattern"
            value={movementPattern}
            onChange={(e) => setMovementPattern(e.target.value as MovementPattern)}
            className={`${INPUT}`}
          >
            {(Object.keys(MOVEMENT_PATTERN_LABELS) as MovementPattern[]).map((key) => (
              <option key={key} value={key} className="bg-surface">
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
          className="min-h-[48px] text-[0.9375rem] font-medium text-ink-2 inline-flex items-center gap-1.5"
        >
          <span>
            Weitere Muskeln
            {secondaryMuscles.length > 0 ? ` (${secondaryMuscles.length})` : ''}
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
                className={`${seg(secondaryMuscles.includes(m))} px-3 text-[0.875rem]`}
              >
                {m}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <span className={LABEL}>Wie viele Gelenke bewegen sich?</span>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={isCompound} onClick={() => setIsCompound(true)} className={seg(isCompound)}>
            Mehrere
          </button>
          <button type="button" aria-pressed={!isCompound} onClick={() => setIsCompound(false)} className={seg(!isCompound)}>
            Eins
          </button>
        </div>
        <label className="flex items-center gap-2.5 min-h-[48px] text-ink cursor-pointer">
          <input
            type="checkbox"
            checked={isBodyweight}
            onChange={(e) => setIsBodyweight(e.target.checked)}
            className="accent-ink w-5 h-5"
          />
          <span>Mit Eigengewicht</span>
        </label>
      </div>

      {!isBodyweight && (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <span className={LABEL}>Kleinster Schritt</span>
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
              Feste Stufen in kg, falls die Maschine welche hat
            </label>
            <input
              id="cx-steps"
              type="text"
              inputMode="decimal"
              value={stepsInput}
              onChange={(e) => setStepsInput(e.target.value)}
              placeholder="z. B. 8,75; 13,75; 16,25"
              className={`${INPUT}`}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="cx-max" className={LABEL}>
              Höchstes Gewicht in kg, falls es eine Grenze gibt
            </label>
            <input
              id="cx-max"
              type="text"
              inputMode="decimal"
              value={maxWeightInput}
              onChange={(e) => setMaxWeightInput(e.target.value)}
              placeholder="z. B. 105"
              className={`${INPUT}`}
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[48px] rounded-[3px] btn-secondary text-[1rem] font-semibold"
        >
          Abbrechen
        </button>
        <button type="submit" className="min-h-[48px] rounded-[3px] btn-primary text-[1rem]">
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
