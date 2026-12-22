import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { ExercisePickerSheet } from '../../components/ExercisePickerSheet';
import { Sheet } from '../../components/Sheet';
import { createId, db, nowIso } from '../../db/database';
import { formatKgDe } from '../../engine/progression';
import type { Exercise, GymExerciseOverride, GymProfile } from '../../types/domain';

interface GymProfilesViewProps {
  gymProfiles: GymProfile[];
  activeGymProfileId?: string;
  exercises: Exercise[];
  onSelectGymProfile: (gymProfileId: string) => void;
  onShowUndo: (message: string, onUndo: () => void) => void;
}

const INPUT =
  'field tabular-nums placeholder:text-ink-3';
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

function describeOverride(ov: GymExerciseOverride, isBodyweight: boolean): string {
  if (!ov.available) return 'Nicht vorhanden';
  const parts: string[] = [];
  if (!isBodyweight && ov.weightStepsKg?.length) {
    parts.push(`Stufen ${ov.weightStepsKg.map(formatKgDe).join('; ')}`);
  } else if (!isBodyweight && ov.minIncrementKg) {
    parts.push(`Schritte von ${formatKgDe(ov.minIncrementKg)} kg`);
  }
  if (ov.maxWeightKg) {
    parts.push(`${isBodyweight ? 'Zusatz bis' : 'bis'} ${formatKgDe(ov.maxWeightKg)} kg`);
  }
  return parts.length > 0 ? parts.join(', ') : 'Verfügbar';
}

export function GymProfilesView({
  gymProfiles,
  activeGymProfileId,
  exercises,
  onSelectGymProfile,
  onShowUndo,
}: GymProfilesViewProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [editingGymId, setEditingGymId] = useState<string | null>(null);
  // Gym whose exercise picker is open / gym+exercise whose adjustment sheet is open
  const [pickerGymId, setPickerGymId] = useState<string | null>(null);
  const [formGymId, setFormGymId] = useState<string | null>(null);
  const [overrideExId, setOverrideExId] = useState<string>('');
  const [overrideAvailable, setOverrideAvailable] = useState(true);
  const [overrideMinInc, setOverrideMinInc] = useState('');
  const [overrideSteps, setOverrideSteps] = useState('');
  const [overrideMaxWeight, setOverrideMaxWeight] = useState('');

  const exercisesById = new Map(exercises.map((e) => [e.id, e]));
  const selectedExercise = exercisesById.get(overrideExId);
  const isBodyweight = Boolean(selectedExercise?.isBodyweight);

  /** Opens the adjustment sheet for one exercise in one gym (existing values or empty = defaults). */
  const openOverrideForm = (gym: GymProfile, exId: string) => {
    const ov = gym.exerciseOverrides?.[exId];
    setOverrideExId(exId);
    setOverrideAvailable(ov?.available ?? true);
    setOverrideMinInc(ov?.minIncrementKg ? formatKgDe(ov.minIncrementKg) : '');
    setOverrideSteps(ov?.weightStepsKg?.map(formatKgDe).join('; ') ?? '');
    setOverrideMaxWeight(ov?.maxWeightKg ? formatKgDe(ov.maxWeightKg) : '');
    setFormGymId(gym.id);
  };

  const formGym = gymProfiles.find((g) => g.id === formGymId);
  const pickerGym = gymProfiles.find((g) => g.id === pickerGymId);

  const handleCreateGym = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await db.gymProfiles.put({
      id: createId(),
      name: newName.trim(),
      exerciseOverrides: {},
      updatedAt: nowIso(),
      isDeleted: false,
    });
    setNewName('');
    setShowAdd(false);
  };

  const handleSaveOverride = async (gym: GymProfile) => {
    if (!overrideExId) return;
    const steps = isBodyweight ? [] : parseSteps(overrideSteps);
    const inc = isBodyweight ? NaN : parseKg(overrideMinInc);
    const max = parseKg(overrideMaxWeight);

    await db.gymProfiles.update(gym.id, {
      exerciseOverrides: {
        ...gym.exerciseOverrides,
        [overrideExId]: {
          available: overrideAvailable,
          minIncrementKg: Number.isFinite(inc) && inc > 0 ? inc : undefined,
          weightStepsKg: steps.length > 0 ? steps : undefined,
          maxWeightKg: Number.isFinite(max) && max > 0 ? max : undefined,
        },
      },
      updatedAt: nowIso(),
    });
    setFormGymId(null);
  };

  const handleDeleteOverride = async (gym: GymProfile, exId: string) => {
    const previous = gym.exerciseOverrides;
    const next = { ...previous };
    delete next[exId];
    await db.gymProfiles.update(gym.id, { exerciseOverrides: next, updatedAt: nowIso() });
    onShowUndo(`Anpassung für ${exercisesById.get(exId)?.name ?? 'Gerät'} gelöscht`, () => {
      void db.gymProfiles.update(gym.id, { exerciseOverrides: previous, updatedAt: nowIso() });
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[0.9375rem] text-ink-2">Hat dein Studio andere Gewichtsstufen als üblich? Dann trag sie hier ein.</p>
        {!showAdd && (
          <button
            type="button"
            onClick={() => {
              setShowAdd(true);
              setEditingGymId(null);
            }}
            className="min-h-[48px] px-3.5 rounded-[3px] btn-secondary text-[0.9375rem] font-medium inline-flex items-center gap-1 shrink-0"
          >
            Neues Studio
          </button>
        )}
      </div>

      {showAdd && (
        <form onSubmit={handleCreateGym} className="rounded-[3px] border-y border-line py-4 space-y-3">
          <div className="space-y-1.5">
            <label htmlFor="gym-name" className={LABEL}>
              Name des Studios
            </label>
            <input
              id="gym-name"
              type="text"
              required
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="z. B. Studio Nord oder Zuhause"
              className={`${INPUT}`}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setShowAdd(false);
                setNewName('');
              }}
              className="min-h-[48px] rounded-[3px] btn-secondary text-[1rem] font-semibold"
            >
              Abbrechen
            </button>
            <button type="submit" className="min-h-[48px] rounded-[3px] btn-primary text-[1rem]">
              Speichern
            </button>
          </div>
        </form>
      )}

      <div className="divide-y divide-line border-t border-line">
        {gymProfiles.map((gym) => {
          const isActive = gym.id === activeGymProfileId;
          const isEditing = editingGymId === gym.id;
          const overrideEntries = Object.entries(gym.exerciseOverrides ?? {});

          return (
            <div key={gym.id} className="py-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-[1.0625rem] font-semibold text-ink">{gym.name}</h3>
                  </div>
                  <p className="text-[0.875rem] text-ink-2 tabular-nums mt-1">
                    {overrideEntries.length === 0
                      ? 'Übliche Gewichte'
                      : `${overrideEntries.length} ${overrideEntries.length === 1 ? 'Gerät' : 'Geräte'} angepasst`}
                  </p>
                </div>

                {isActive ? (
                  <span className="text-[0.9375rem] text-ink-2 py-1">
                    Aktuell
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectGymProfile(gym.id)}
                    className="min-h-[48px] px-3 rounded-[3px] btn-secondary text-[0.9375rem] font-semibold"
                  >
                    Hier trainiere ich
                  </button>
                )}
              </div>

              <button
                type="button"
                aria-expanded={isEditing}
                onClick={() => {
                  setEditingGymId(isEditing ? null : gym.id);
                  setShowAdd(false);
                }}
                className="min-h-[48px] btn-text text-[0.9375rem]"
              >
                <span>Geräte anpassen</span>
              </button>

              {isEditing && (
                <div className="pt-1 space-y-2">
                  {overrideEntries.length > 0 && (
                    <ul className="space-y-1.5">
                      {overrideEntries
                        .sort(([a], [b]) =>
                          (exercisesById.get(a)?.name ?? a).localeCompare(exercisesById.get(b)?.name ?? b, 'de')
                        )
                        .map(([exId, ov]) => {
                          const ex = exercisesById.get(exId);
                          return (
                            <li key={exId} className="flex items-center gap-1 pl-3 border-l-[3px] border-steel">
                              <button
                                type="button"
                                onClick={() => openOverrideForm(gym, exId)}
                                className="flex-1 min-w-0 min-h-[48px] py-1.5 text-left"
                              >
                                <div className="text-[0.9375rem] text-ink">{ex?.name ?? exId}</div>
                                <div className="text-[0.875rem] text-ink-2 tabular-nums">
                                  {describeOverride(ov, Boolean(ex?.isBodyweight))}
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteOverride(gym, exId)}
                                aria-label={`Anpassung für ${ex?.name ?? exId} löschen`}
                                className="min-w-[48px] min-h-[48px] flex items-center justify-center text-ink-2"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </li>
                          );
                        })}
                    </ul>
                  )}
                  <button
                    type="button"
                    onClick={() => setPickerGymId(gym.id)}
                    className="w-full min-h-[48px] px-3 rounded-[3px] btn-secondary text-[0.9375rem] font-medium inline-flex items-center justify-center gap-1.5"
                  >
                            <span>Gerät hinzufügen</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {pickerGym && (
        <ExercisePickerSheet
          title="Gerät anpassen"
          subtitle={pickerGym.name}
          exercises={exercises}
          onSelectExercise={(ex) => {
            setPickerGymId(null);
            openOverrideForm(pickerGym, ex.id);
          }}
          onClose={() => setPickerGymId(null)}
        />
      )}

      {formGym && selectedExercise && (
        <Sheet
          title={selectedExercise.name}
          subtitle={`${formGym.name}, üblich: ${
            selectedExercise.isBodyweight
              ? 'Eigengewicht'
              : `Schritte von ${formatKgDe(selectedExercise.minIncrementKg ?? 2.5)} kg`
          }${selectedExercise.maxWeightKg ? `, bis ${formatKgDe(selectedExercise.maxWeightKg)} kg` : ''}`}
          onClose={() => setFormGymId(null)}
          footer={
            <button
              type="button"
              onClick={() => void handleSaveOverride(formGym)}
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
                checked={overrideAvailable}
                onChange={(e) => setOverrideAvailable(e.target.checked)}
                className="accent-ink w-5 h-5"
              />
              Gibt es in diesem Studio
            </label>
            {overrideAvailable && !isBodyweight && (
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
                      value={overrideMinInc}
                      onChange={(e) => setOverrideMinInc(e.target.value)}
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
                      value={overrideMaxWeight}
                      onChange={(e) => setOverrideMaxWeight(e.target.value)}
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
                    value={overrideSteps}
                    onChange={(e) => setOverrideSteps(e.target.value)}
                    placeholder="z. B. 141; 157; 173"
                    className={INPUT}
                  />
                </div>
              </>
            )}
            {overrideAvailable && isBodyweight && (
              <div className="space-y-1.5">
                <label htmlFor="ov-max" className={LABEL}>
                  Höchstes Zusatzgewicht in kg
                </label>
                <input
                  id="ov-max"
                  type="text"
                  inputMode="decimal"
                  value={overrideMaxWeight}
                  onChange={(e) => setOverrideMaxWeight(e.target.value)}
                  placeholder="z. B. 20"
                  className={INPUT}
                />
              </div>
            )}
            <p className="text-[0.875rem] text-ink-2">Leere Felder bleiben, wie es üblich ist.</p>
          </div>
        </Sheet>
      )}
    </div>
  );
}
