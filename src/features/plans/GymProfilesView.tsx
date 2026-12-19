import { useState } from 'react';
import { Building2, Check, Plus, Settings2 } from 'lucide-react';
import { createId, db, nowIso } from '../../db/database';
import type { Exercise, GymProfile } from '../../types/domain';

interface GymProfilesViewProps {
  gymProfiles: GymProfile[];
  activeGymProfileId?: string;
  exercises: Exercise[];
  onSelectGymProfile: (gymProfileId: string) => void;
}

export function GymProfilesView({
  gymProfiles,
  activeGymProfileId,
  exercises,
  onSelectGymProfile,
}: GymProfilesViewProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [barWeight, setBarWeight] = useState('20');
  const [platesStr, setPlatesStr] = useState('25, 20, 15, 10, 5, 2.5, 1.25');
  const [editingOverridesGymId, setEditingOverridesGymId] = useState<string | null>(null);
  const [overrideExId, setOverrideExId] = useState<string>(exercises[0]?.id ?? '');
  const [overrideAvailable, setOverrideAvailable] = useState(true);
  const [overrideMinInc, setOverrideMinInc] = useState('');
  const [overrideSteps, setOverrideSteps] = useState('');

  const handleCreateGym = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const plates = platesStr
      .split(/[,;\s]+/)
      .map((t) => parseFloat(t.replace(',', '.')))
      .filter((n) => Number.isFinite(n) && n > 0)
      .sort((a, b) => b - a);

    const gym: GymProfile = {
      id: createId(),
      name: newName.trim(),
      barWeightKg: parseFloat(barWeight.replace(',', '.')) || 20,
      availablePlatesKg: plates.length > 0 ? Array.from(new Set(plates)) : [20, 10, 5, 2.5, 1.25],
      exerciseOverrides: {},
      updatedAt: nowIso(),
      isDeleted: false,
    };

    await db.gymProfiles.put(gym);
    setNewName('');
    setShowAdd(false);
  };

  const handleSaveOverride = async (gym: GymProfile) => {
    if (!overrideExId) return;
    const parsedSteps = overrideSteps
      .split(/[,;\s]+/)
      .map((t) => parseFloat(t.replace(',', '.')))
      .filter((n) => Number.isFinite(n) && n > 0)
      .sort((a, b) => a - b);
    const parsedInc = parseFloat(overrideMinInc.replace(',', '.'));

    const nextOverrides = {
      ...gym.exerciseOverrides,
      [overrideExId]: {
        available: overrideAvailable,
        minIncrementKg: Number.isFinite(parsedInc) && parsedInc > 0 ? parsedInc : undefined,
        weightStepsKg: parsedSteps.length > 0 ? Array.from(new Set(parsedSteps)) : undefined,
      },
    };

    await db.gymProfiles.update(gym.id, {
      exerciseOverrides: nextOverrides,
      updatedAt: nowIso(),
    });
    setOverrideMinInc('');
    setOverrideSteps('');
  };

  const exercisesById = new Map(exercises.map((e) => [e.id, e]));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-[#94A3B8]">
          Stangengewicht, Scheiben & gerätespezifische Abstufungen je Studio.
        </p>
        <button
          type="button"
          onClick={() => setShowAdd((prev) => !prev)}
          className="min-h-[44px] px-3 rounded-md bg-[#38BDF8] text-[#0F172A] text-xs font-bold inline-flex items-center gap-1 shrink-0"
        >
          <Plus className="w-4 h-4" />
          Neues Gym
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={handleCreateGym}
          className="rounded-lg bg-[#1E293B] border border-[#38BDF8]/50 p-4 space-y-3"
        >
          <div className="space-y-1">
            <label className="text-xs text-[#94A3B8]">Studio-Name</label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="z. B. Homegym oder Studio Nord"
              className="w-full min-h-[44px] px-3 rounded-md bg-[#0F172A] border border-[#334155] text-sm text-[#F8FAFC]"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1">
              <label className="text-xs text-[#94A3B8]">Stange (kg)</label>
              <input
                type="text"
                inputMode="decimal"
                value={barWeight}
                onChange={(e) => setBarWeight(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-md bg-[#0F172A] border border-[#334155] text-sm text-[#F8FAFC] tabular-nums"
              />
            </div>
            <div className="col-span-2 space-y-1">
              <label className="text-xs text-[#94A3B8]">Verfügbare Scheiben (kg)</label>
              <input
                type="text"
                value={platesStr}
                onChange={(e) => setPlatesStr(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-md bg-[#0F172A] border border-[#334155] text-xs text-[#F8FAFC] tabular-nums"
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full min-h-[48px] rounded-md bg-[#22C55E] text-xs font-bold text-[#0F172A]"
          >
            Gym-Profil speichern
          </button>
        </form>
      )}

      <div className="space-y-3">
        {gymProfiles.map((gym) => {
          const isActive = gym.id === activeGymProfileId;
          const isEditing = editingOverridesGymId === gym.id;
          const overrideEntries = Object.entries(gym.exerciseOverrides ?? {});

          return (
            <div
              key={gym.id}
              className={`rounded-lg bg-[#1E293B] border p-4 space-y-3 ${
                isActive ? 'border-[#38BDF8]' : 'border-[#334155]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#38BDF8]" />
                    <h3 className="text-sm font-bold text-[#F8FAFC]">{gym.name}</h3>
                  </div>
                  <p className="text-xs text-[#94A3B8] tabular-nums mt-1">
                    Stange: {gym.barWeightKg} kg · Scheiben:{' '}
                    {gym.availablePlatesKg.join(', ')} kg
                  </p>
                </div>

                {isActive ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#38BDF8]/15 border border-[#38BDF8]/50 text-xs font-semibold text-[#38BDF8]">
                    <Check className="w-3.5 h-3.5" />
                    Aktiv
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectGymProfile(gym.id)}
                    className="min-h-[40px] px-3 rounded-md bg-[#0F172A] border border-[#334155] text-xs font-medium text-[#F8FAFC]"
                  >
                    Aktivieren
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setEditingOverridesGymId(isEditing ? null : gym.id)}
                className="min-h-[40px] px-3 rounded-md bg-[#0F172A] border border-[#334155] text-xs text-[#94A3B8] hover:text-[#F8FAFC] inline-flex items-center gap-1.5"
              >
                <Settings2 className="w-3.5 h-3.5" />
                Geräte-Overrides ({overrideEntries.length})
              </button>

              {isEditing && (
                <div className="pt-2 border-t border-[#334155] space-y-3">
                  {overrideEntries.length > 0 && (
                    <ul className="space-y-1.5">
                      {overrideEntries.map(([exId, ov]) => (
                        <li
                          key={exId}
                          className="flex items-center justify-between text-xs p-2 rounded bg-[#0F172A] border border-[#334155]"
                        >
                          <span className="text-[#F8FAFC] truncate">
                            {exercisesById.get(exId)?.name ?? exId}
                          </span>
                          <span className="text-[#94A3B8] tabular-nums shrink-0 ml-2">
                            {!ov.available
                              ? 'Nicht vorhanden'
                              : ov.weightStepsKg?.length
                                ? `Stufen: ${ov.weightStepsKg.join(', ')}`
                                : ov.minIncrementKg
                                  ? `±${ov.minIncrementKg} kg`
                                  : 'Verfügbar'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="space-y-2 p-3 rounded-md bg-[#0F172A] border border-[#334155]">
                    <select
                      value={overrideExId}
                      onChange={(e) => setOverrideExId(e.target.value)}
                      className="w-full min-h-[40px] px-2.5 rounded bg-[#1E293B] border border-[#334155] text-xs text-[#F8FAFC]"
                    >
                      {exercises
                        .filter((e) => !e.isExcluded)
                        .map((e) => (
                          <option key={e.id} value={e.id} className="bg-[#1E293B]">
                            {e.name}
                          </option>
                        ))}
                    </select>
                    <label className="flex items-center gap-2 text-xs text-[#F8FAFC]">
                      <input
                        type="checkbox"
                        checked={overrideAvailable}
                        onChange={(e) => setOverrideAvailable(e.target.checked)}
                        className="accent-[#38BDF8]"
                      />
                      Gerät in diesem Studio verfügbar
                    </label>
                    {overrideAvailable && (
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={overrideMinInc}
                          onChange={(e) => setOverrideMinInc(e.target.value)}
                          placeholder="Min-Schritt (z. B. 2.5)"
                          className="min-h-[40px] px-2.5 rounded bg-[#1E293B] border border-[#334155] text-xs text-[#F8FAFC] tabular-nums"
                        />
                        <input
                          type="text"
                          value={overrideSteps}
                          onChange={(e) => setOverrideSteps(e.target.value)}
                          placeholder="Stufen (z. B. 141, 157)"
                          className="min-h-[40px] px-2.5 rounded bg-[#1E293B] border border-[#334155] text-xs text-[#F8FAFC] tabular-nums"
                        />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleSaveOverride(gym)}
                      className="w-full min-h-[40px] rounded bg-[#38BDF8] text-xs font-bold text-[#0F172A]"
                    >
                      Override speichern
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
