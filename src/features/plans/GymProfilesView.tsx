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
        <p className="text-[14px] text-[#8E8E93]">
          Geräteverfügbarkeit, reale Gewichtsstufen & Gerätelimits je Studio.
        </p>
        <button
          type="button"
          onClick={() => setShowAdd((prev) => !prev)}
          className="min-h-[42px] px-3.5 rounded-lg bg-[#242429] hover:bg-[#2C2C32] text-[#F5F5F7] text-[14px] font-medium inline-flex items-center gap-1 shrink-0 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Neues Gym
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={handleCreateGym}
          className="rounded-xl bg-[#1A1A1E] p-4 space-y-3"
        >
          <div className="space-y-1.5">
            <label className="text-[13px] text-[#8E8E93]">Studio-Name</label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="z. B. Homegym oder Studio Nord"
              className="w-full min-h-[46px] px-3 rounded-lg bg-[#242429] border border-transparent focus:border-[#F5F5F7] text-[15px] text-[#F5F5F7] placeholder:text-[#6E6E73] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="w-full min-h-[48px] rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[15px] font-semibold text-[#090D0A] transition-colors"
          >
            Gym-Profil speichern
          </button>
        </form>
      )}

      <div className="divide-y divide-[#26262B] border-t border-[#26262B]">
        {gymProfiles.map((gym) => {
          const isActive = gym.id === activeGymProfileId;
          const isEditing = editingOverridesGymId === gym.id;
          const overrideEntries = Object.entries(gym.exerciseOverrides ?? {});

          return (
            <div key={gym.id} className="py-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#8E8E93]" />
                    <h3 className="text-[16px] font-semibold text-[#F5F5F7]">
                      {gym.name}
                    </h3>
                  </div>
                  <p className="text-[13px] text-[#8E8E93] tabular-nums mt-1">
                    {overrideEntries.length === 0
                      ? 'Standard-Gerätestufen aktiv'
                      : `${overrideEntries.length} gerätespezifische Anpassung${
                          overrideEntries.length === 1 ? '' : 'en'
                        }`}
                  </p>
                </div>

                {isActive ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#22C55E]/[0.14] text-[13px] font-medium text-[#22C55E]">
                    <Check className="w-3.5 h-3.5 text-[#22C55E]" strokeWidth={2.75} />
                    Aktiv
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectGymProfile(gym.id)}
                    className="min-h-[38px] px-3 rounded-lg bg-[#1A1A1E] hover:bg-[#242429] text-[14px] font-medium text-[#F5F5F7] transition-colors"
                  >
                    Aktivieren
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setEditingOverridesGymId(isEditing ? null : gym.id)}
                className="min-h-[40px] px-3 rounded-lg bg-[#1A1A1E] hover:bg-[#242429] text-[14px] text-[#8E8E93] hover:text-[#F5F5F7] inline-flex items-center gap-1.5 tabular-nums transition-colors"
              >
                <Settings2 className="w-4 h-4" />
                <span>Geräte-Anpassungen ({overrideEntries.length})</span>
              </button>

              {isEditing && (
                <div className="pt-2 space-y-3">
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
                            className="flex items-center justify-between text-[14px] p-2.5 rounded-lg bg-[#1A1A1E]"
                          >
                            <span className="text-[#F5F5F7] truncate">
                              {exercisesById.get(exId)?.name ?? exId}
                            </span>
                            <span className="text-[#8E8E93] tabular-nums shrink-0 ml-2">
                              {parts.join(' · ')}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  <div className="space-y-2.5 p-3.5 rounded-xl bg-[#1A1A1E]">
                    <select
                      value={overrideExId}
                      onChange={(e) => setOverrideExId(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-lg bg-[#242429] text-[14px] text-[#F5F5F7]"
                    >
                      {exercises
                        .filter((e) => !e.isExcluded)
                        .map((e) => (
                          <option key={e.id} value={e.id} className="bg-[#1A1A1E]">
                            {e.name}
                          </option>
                        ))}
                    </select>
                    <label className="flex items-center gap-2 text-[14px] text-[#F5F5F7]">
                      <input
                        type="checkbox"
                        checked={overrideAvailable}
                        onChange={(e) => setOverrideAvailable(e.target.checked)}
                        className="accent-[#22C55E] w-4 h-4"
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
                            className="min-h-[44px] px-3 rounded-lg bg-[#242429] border border-transparent focus:border-[#F5F5F7] text-[14px] text-[#F5F5F7] tabular-nums placeholder:text-[#6E6E73] focus:outline-none"
                          />
                          <input
                            type="text"
                            inputMode="decimal"
                            value={overrideMaxWeight}
                            onChange={(e) => setOverrideMaxWeight(e.target.value)}
                            placeholder="Max. kg Limit (z. B. 105)"
                            className="min-h-[44px] px-3 rounded-lg bg-[#242429] border border-transparent focus:border-[#F5F5F7] text-[14px] text-[#F5F5F7] tabular-nums placeholder:text-[#6E6E73] focus:outline-none"
                          />
                        </div>
                        <input
                          type="text"
                          value={overrideSteps}
                          onChange={(e) => setOverrideSteps(e.target.value)}
                          placeholder="Explizite Stufen (z. B. 141, 157, 173)"
                          className="w-full min-h-[44px] px-3 rounded-lg bg-[#242429] border border-transparent focus:border-[#F5F5F7] text-[14px] text-[#F5F5F7] tabular-nums placeholder:text-[#6E6E73] focus:outline-none"
                        />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleSaveOverride(gym)}
                      className="w-full min-h-[44px] rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-[14px] font-semibold text-[#090D0A] transition-colors"
                    >
                      Anpassung speichern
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
