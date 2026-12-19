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
  const [editingOverridesGymId, setEditingOverridesGymId] = useState<string | null>(null);
  const [overrideExId, setOverrideExId] = useState<string>(exercises[0]?.id ?? '');
  const [overrideAvailable, setOverrideAvailable] = useState(true);
  const [overrideMinInc, setOverrideMinInc] = useState('');
  const [overrideSteps, setOverrideSteps] = useState('');
  const [overrideMaxWeight, setOverrideMaxWeight] = useState('');

  const handleCreateGym = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    const gym: GymProfile = {
      id: createId(),
      name: newName.trim(),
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
    const parsedMax = parseFloat(overrideMaxWeight.replace(',', '.'));

    const nextOverrides = {
      ...gym.exerciseOverrides,
      [overrideExId]: {
        available: overrideAvailable,
        minIncrementKg: Number.isFinite(parsedInc) && parsedInc > 0 ? parsedInc : undefined,
        weightStepsKg: parsedSteps.length > 0 ? Array.from(new Set(parsedSteps)) : undefined,
        maxWeightKg: Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : undefined,
      },
    };

    await db.gymProfiles.update(gym.id, {
      exerciseOverrides: nextOverrides,
      updatedAt: nowIso(),
    });
    setOverrideMinInc('');
    setOverrideSteps('');
    setOverrideMaxWeight('');
  };

  const exercisesById = new Map(exercises.map((e) => [e.id, e]));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-[#9A9AA6]">
          Geräteverfügbarkeit, reale Gewichtsstufen & Gerätelimits je Studio.
        </p>
        <button
          type="button"
          onClick={() => setShowAdd((prev) => !prev)}
          className="min-h-[44px] px-3 rounded-md bg-[#84A98C] hover:bg-[#95B89C] text-[#111113] text-xs font-bold inline-flex items-center gap-1 shrink-0 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Neues Gym
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={handleCreateGym}
          className="rounded-lg bg-[#1A1A1E] border border-[#84A98C]/50 p-4 space-y-3"
        >
          <div className="space-y-1">
            <label className="text-xs text-[#9A9AA6]">Studio-Name</label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="z. B. Homegym oder Studio Nord"
              className="w-full min-h-[44px] px-3 rounded-md bg-[#111113] border border-[#2E2E36] text-sm text-[#F4F4F5] focus:outline-none focus:border-[#84A98C]"
            />
          </div>
          <button
            type="submit"
            className="w-full min-h-[48px] rounded-md bg-[#84A98C] hover:bg-[#95B89C] text-xs font-bold text-[#111113] transition-colors"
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
              className={`rounded-lg bg-[#1A1A1E] border p-4 space-y-3 ${
                isActive ? 'border-[#84A98C]' : 'border-[#2E2E36]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#84A98C]" />
                    <h3 className="text-sm font-bold text-[#F4F4F5]">{gym.name}</h3>
                  </div>
                  <p className="text-xs text-[#9A9AA6] tabular-nums mt-1">
                    {overrideEntries.length === 0
                      ? 'Standard-Gerätestufen aktiv'
                      : `${overrideEntries.length} gerätespezifische Anpassung${
                          overrideEntries.length === 1 ? '' : 'en'
                        }`}
                  </p>
                </div>

                {isActive ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#84A98C]/15 border border-[#84A98C]/50 text-xs font-semibold text-[#84A98C]">
                    <Check className="w-3.5 h-3.5" />
                    Aktiv
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectGymProfile(gym.id)}
                    className="min-h-[40px] px-3 rounded-md bg-[#111113] border border-[#2E2E36] text-xs font-medium text-[#F4F4F5] hover:border-[#84A98C]"
                  >
                    Aktivieren
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setEditingOverridesGymId(isEditing ? null : gym.id)}
                className="min-h-[40px] px-3 rounded-md bg-[#111113] border border-[#2E2E36] text-xs text-[#9A9AA6] hover:text-[#F4F4F5] inline-flex items-center gap-1.5"
              >
                <Settings2 className="w-3.5 h-3.5" />
                Geräte-Overrides ({overrideEntries.length})
              </button>

              {isEditing && (
                <div className="pt-2 border-t border-[#2E2E36] space-y-3">
                  {overrideEntries.length > 0 && (
                    <ul className="space-y-1.5">
                      {overrideEntries.map(([exId, ov]) => {
                        const parts: string[] = [];
                        if (!ov.available) {
                          parts.push('Nicht vorhanden');
                        } else {
                          if (ov.weightStepsKg?.length) {
                            parts.push(`Stufen: ${ov.weightStepsKg.join(', ')}`);
                          } else if (ov.minIncrementKg) {
                            parts.push(`±${ov.minIncrementKg} kg`);
                          }
                          if (ov.maxWeightKg) {
                            parts.push(`max. ${ov.maxWeightKg} kg`);
                          }
                          if (parts.length === 0) parts.push('Verfügbar');
                        }
                        return (
                          <li
                            key={exId}
                            className="flex items-center justify-between text-xs p-2 rounded bg-[#111113] border border-[#2E2E36]"
                          >
                            <span className="text-[#F4F4F5] truncate">
                              {exercisesById.get(exId)?.name ?? exId}
                            </span>
                            <span className="text-[#9A9AA6] tabular-nums shrink-0 ml-2">
                              {parts.join(' · ')}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  <div className="space-y-2 p-3 rounded-md bg-[#111113] border border-[#2E2E36]">
                    <select
                      value={overrideExId}
                      onChange={(e) => setOverrideExId(e.target.value)}
                      className="w-full min-h-[40px] px-2.5 rounded bg-[#1A1A1E] border border-[#2E2E36] text-xs text-[#F4F4F5]"
                    >
                      {exercises
                        .filter((e) => !e.isExcluded)
                        .map((e) => (
                          <option key={e.id} value={e.id} className="bg-[#1A1A1E]">
                            {e.name}
                          </option>
                        ))}
                    </select>
                    <label className="flex items-center gap-2 text-xs text-[#F4F4F5]">
                      <input
                        type="checkbox"
                        checked={overrideAvailable}
                        onChange={(e) => setOverrideAvailable(e.target.checked)}
                        className="accent-[#84A98C]"
                      />
                      Gerät in diesem Studio verfügbar
                    </label>
                    {overrideAvailable && (
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={overrideMinInc}
                            onChange={(e) => setOverrideMinInc(e.target.value)}
                            placeholder="Min-Schritt (z. B. 2.5)"
                            className="min-h-[40px] px-2.5 rounded bg-[#1A1A1E] border border-[#2E2E36] text-xs text-[#F4F4F5] tabular-nums focus:outline-none focus:border-[#84A98C]"
                          />
                          <input
                            type="text"
                            inputMode="decimal"
                            value={overrideMaxWeight}
                            onChange={(e) => setOverrideMaxWeight(e.target.value)}
                            placeholder="Max. kg Limit (z. B. 105)"
                            className="min-h-[40px] px-2.5 rounded bg-[#1A1A1E] border border-[#2E2E36] text-xs text-[#F4F4F5] tabular-nums focus:outline-none focus:border-[#84A98C]"
                          />
                        </div>
                        <input
                          type="text"
                          value={overrideSteps}
                          onChange={(e) => setOverrideSteps(e.target.value)}
                          placeholder="Explizite Stufen (z. B. 141, 157, 173)"
                          className="w-full min-h-[40px] px-2.5 rounded bg-[#1A1A1E] border border-[#2E2E36] text-xs text-[#F4F4F5] tabular-nums focus:outline-none focus:border-[#84A98C]"
                        />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleSaveOverride(gym)}
                      className="w-full min-h-[40px] rounded bg-[#84A98C] hover:bg-[#95B89C] text-xs font-bold text-[#111113] transition-colors"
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
