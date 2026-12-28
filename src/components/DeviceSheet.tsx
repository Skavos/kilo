import { useState } from 'react';
import { db, nowIso } from '../db/database';
import { formatKgDe } from '../engine/progression';
import type { Exercise, GymExerciseOverride, GymProfile } from '../types/domain';
import { Sheet } from './Sheet';

const INPUT = 'field tabular-nums placeholder:text-ink-3';
const LABEL = 'block text-[0.875rem] text-ink-2';

function parseKg(raw: string): number {
  return parseFloat(raw.replace(',', '.'));
}

function parseSteps(raw: string): number[] {
  return Array.from(
    new Set(
      raw
        .split(/[;\s]+|,(?=\s)/)
        .map(parseKg)
        .filter((n) => Number.isFinite(n) && n > 0)
    )
  ).sort((a, b) => a - b);
}

/** Stores what is special about a machine in this gym. Returns the gym as it is now. */
export async function saveDeviceOverride(
  gym: GymProfile,
  exerciseId: string,
  override: GymExerciseOverride
): Promise<GymProfile> {
  const exerciseOverrides = { ...gym.exerciseOverrides, [exerciseId]: override };
  await db.gymProfiles.update(gym.id, { exerciseOverrides, updatedAt: nowIso() });
  return { ...gym, exerciseOverrides };
}

interface DeviceSheetProps {
  exercise: Exercise;
  gym: GymProfile;
  onSave: (override: GymExerciseOverride) => void;
  onClose: () => void;
}

/** The weight steps of one machine in one gym. The same sheet in the settings and at the exercise. */
export function DeviceSheet({ exercise, gym, onSave, onClose }: DeviceSheetProps) {
  const saved = gym.exerciseOverrides?.[exercise.id];
  const [available, setAvailable] = useState(saved?.available ?? true);
  const [minInc, setMinInc] = useState(saved?.minIncrementKg ? formatKgDe(saved.minIncrementKg) : '');
  const [steps, setSteps] = useState(saved?.weightStepsKg?.map(formatKgDe).join('; ') ?? '');
  const [maxWeight, setMaxWeight] = useState(saved?.maxWeightKg ? formatKgDe(saved.maxWeightKg) : '');
  const { isBodyweight } = exercise;

  const save = () => {
    const list = isBodyweight ? [] : parseSteps(steps);
    const inc = isBodyweight ? NaN : parseKg(minInc);
    const max = parseKg(maxWeight);
    onSave({
      changedAt: nowIso(),
      available,
      minIncrementKg: Number.isFinite(inc) && inc > 0 ? inc : undefined,
      weightStepsKg: list.length > 0 ? list : undefined,
      maxWeightKg: Number.isFinite(max) && max > 0 ? max : undefined,
    });
    onClose();
  };

  return (
    <Sheet
      title={exercise.name}
      subtitle={`${gym.name}, üblich: ${
        isBodyweight ? 'Eigengewicht' : `Schritte von ${formatKgDe(exercise.minIncrementKg ?? 2.5)} kg`
      }${exercise.maxWeightKg ? `, bis ${formatKgDe(exercise.maxWeightKg)} kg` : ''}`}
      onClose={onClose}
      footer={
        <button
          type="button"
          onClick={save}
          className="w-full min-h-[56px] px-4 rounded-[3px] btn-primary text-[1.0625rem] text-left"
        >
          Speichern
        </button>
      }
    >
      <div className="p-4 space-y-3">
        <label className="flex items-center gap-2.5 min-h-[48px] text-[0.9375rem] text-ink cursor-pointer">
          <input
            type="checkbox"
            checked={available}
            onChange={(e) => setAvailable(e.target.checked)}
            className="accent-ink w-5 h-5"
          />
          Gibt es in diesem Studio
        </label>
        {available && !isBodyweight && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <label htmlFor="ov-inc" className={LABEL}>
                  Kleinster Schritt, kg
                </label>
                <input
                  id="ov-inc"
                  type="text"
                  inputMode="decimal"
                  value={minInc}
                  onChange={(e) => setMinInc(e.target.value)}
                  placeholder="üblich"
                  className={INPUT}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="ov-max" className={LABEL}>
                  Höchstes Gewicht, kg
                </label>
                <input
                  id="ov-max"
                  type="text"
                  inputMode="decimal"
                  value={maxWeight}
                  onChange={(e) => setMaxWeight(e.target.value)}
                  placeholder="üblich"
                  className={INPUT}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="ov-steps" className={LABEL}>
                Feste Stufen in kg
              </label>
              <input
                id="ov-steps"
                type="text"
                inputMode="decimal"
                value={steps}
                onChange={(e) => setSteps(e.target.value)}
                placeholder="z. B. 141; 157; 173"
                className={INPUT}
              />
            </div>
          </>
        )}
        {available && isBodyweight && (
          <div className="space-y-1.5">
            <label htmlFor="ov-max" className={LABEL}>
              Höchstes Zusatzgewicht in kg
            </label>
            <input
              id="ov-max"
              type="text"
              inputMode="decimal"
              value={maxWeight}
              onChange={(e) => setMaxWeight(e.target.value)}
              placeholder="z. B. 20"
              className={INPUT}
            />
          </div>
        )}
        <p className="text-[0.875rem] text-ink-2">Leere Felder bleiben, wie es üblich ist.</p>
      </div>
    </Sheet>
  );
}
