import { useState } from 'react';
import { createId, db, nowIso } from '../db/database';
import type { GymProfile } from '../types/domain';
import { Sheet } from './Sheet';

export async function createGym(name: string): Promise<GymProfile> {
  const gym: GymProfile = { id: createId(), name: name.trim(), exerciseOverrides: {}, updatedAt: nowIso(), isDeleted: false };
  await db.gymProfiles.put(gym);
  return gym;
}

/** In another gym for the first time: a name is all it takes, everything else shows at the machine. */
export function NewGymSheet({ onSave, onClose }: { onSave: (name: string) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  return (
    <Sheet
      title="Neues Studio"
      onClose={onClose}
      footer={
        <button
          type="submit"
          form="new-gym"
          className="w-full min-h-[56px] px-4 rounded-[3px] btn-primary text-[1.0625rem] text-left"
        >
          Speichern
        </button>
      }
    >
      <form
        id="new-gym"
        className="p-4 space-y-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          onClose();
          onSave(name);
        }}
      >
        <label htmlFor="new-gym-name" className="block text-[0.875rem] text-ink-2">
          Name des Studios
        </label>
        <input
          id="new-gym-name"
          type="text"
          required
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="field"
        />
      </form>
    </Sheet>
  );
}
