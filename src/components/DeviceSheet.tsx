import { useState } from 'react';
import { db, nowIso } from '../db/database';
import { readDeviceWeights } from '../engine/entry';
import { emptyBarKg, formatKgDe } from '../engine/progression';
import type { Exercise, GymExerciseOverride, GymProfile } from '../types/domain';
import { FieldIssue } from './FieldIssue';
import { Sheet } from './Sheet';

const INPUT = 'field tabular-nums placeholder:text-ink-3';
const LABEL = 'block text-[0.875rem] text-ink-2';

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

/** Seat and pad of a machine in this gym. An empty note is remembered, so no other one shows up in its place. */
export function saveDeviceNote(gymId: string, exerciseId: string, note: string): Promise<unknown> {
  return db.transaction('rw', db.gymProfiles, async () => {
    const gym = await db.gymProfiles.get(gymId);
    if (gym) await saveDeviceOverride(gym, exerciseId, { ...(gym.exerciseOverrides?.[exerciseId] ?? { available: true }), note });
  });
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
  const [steps, setSteps] = useState(saved?.weightStepsKg?.map(formatKgDe).join(' ') ?? '');
  const [maxWeight, setMaxWeight] = useState(saved?.maxWeightKg ? formatKgDe(saved.maxWeightKg) : '');
  const { isBodyweight } = exercise;

  const read = readDeviceWeights(
    isBodyweight ? { maxWeightKg: maxWeight } : { minIncrementKg: minInc, weightStepsKg: steps, maxWeightKg: maxWeight },
    emptyBarKg(exercise, gym)
  );
  // Something saved earlier that cannot be right is said as soon as the sheet opens
  const [unclear, setUnclear] = useState(read.unclear);

  const save = () => {
    // Not there: its fields are hidden, so nothing in them can be asked about
    const asked = available ? read.unclear : {};
    setUnclear(asked);
    if (Object.keys(asked).length > 0) return;
    onSave({ changedAt: nowIso(), available, ...read.values, note: saved?.note });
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
                <FieldIssue text={unclear.minIncrementKg} />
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
                <FieldIssue text={unclear.maxWeightKg} />
              </div>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="ov-steps" className={LABEL}>
                Feste Stufen in kg
              </label>
              <input
                id="ov-steps"
                type="text"
                autoComplete="off"
                value={steps}
                onChange={(e) => setSteps(e.target.value)}
                placeholder="z. B. 141 157 173"
                className={INPUT}
              />
              <FieldIssue text={unclear.weightStepsKg} />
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
            <FieldIssue text={unclear.maxWeightKg} />
          </div>
        )}
        <p className="text-[0.875rem] text-ink-2">Leere Felder bleiben, wie es üblich ist.</p>
      </div>
    </Sheet>
  );
}
