import { useState } from 'react';
import type { WeekDaySlot } from '../../engine/weekSchedule';
import type { ExternalIntensity } from '../../types/domain';

export const EXTERNAL_CHOICES: { id: ExternalIntensity; label: string }[] = [
  { id: 'hard_sparring', label: 'Sparring' },
  { id: 'light_tech', label: 'Technik' },
  { id: 'skipped', label: 'Ausgefallen' },
];

export function intensityLabel(intensity: ExternalIntensity): string {
  return EXTERNAL_CHOICES.find((c) => c.id === intensity)?.label ?? '';
}

const seg = (active: boolean) =>
  `flex-1 min-h-[48px] px-1 rounded-[3px] text-[0.9375rem] font-medium ${active ? 'seg-on' : 'seg-off'}`;

/** BJJ (or another sport) of exactly this day: log, correct or cancel it with one tap. */
export function DayExternalControl({
  label,
  slot,
  defaultIntensity,
  onSetOverride,
}: {
  label: string;
  slot: WeekDaySlot;
  defaultIntensity: 'light_tech' | 'hard_sparring';
  onSetOverride: (intensity: ExternalIntensity | null) => void;
}) {
  const override = slot.externalOverrideSession?.externalIntensity;
  const [open, setOpen] = useState(false);

  if (slot.externalSlot) {
    // Until answered, the default counts automatically once the slot has started.
    const effective = override ?? slot.effectiveExternalIntensity;
    return (
      <div className="space-y-2">
        <div className="flex gap-2">
          {EXTERNAL_CHOICES.map((choice) => (
            <button
              key={choice.id}
              type="button"
              aria-pressed={effective === choice.id}
              onClick={() => onSetOverride(choice.id)}
              className={seg(effective === choice.id)}
            >
              {choice.label}
            </button>
          ))}
        </div>
        {!override && slot.effectiveExternalIntensity && (
          <p className="text-[0.875rem] text-ink-2">
            Zählt als {intensityLabel(defaultIntensity)}, solange du nichts anderes antippst.
          </p>
        )}
      </div>
    );
  }

  const active = override === 'light_tech' || override === 'hard_sparring';
  if (!active && !open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-text min-h-[48px] text-[0.9375rem]">
        {slot.isPast ? `${label} nachtragen` : `${label} heute eintragen`}
      </button>
    );
  }
  return (
    <div className="space-y-2">
      <p className="text-[0.9375rem] text-ink-2">{label} an diesem Tag</p>
      <div className="flex gap-2">
        {EXTERNAL_CHOICES.slice(0, 2).map((choice) => (
          <button
            key={choice.id}
            type="button"
            aria-pressed={override === choice.id}
            onClick={() => onSetOverride(override === choice.id ? null : choice.id)}
            className={seg(override === choice.id)}
          >
            {choice.label}
          </button>
        ))}
      </div>
    </div>
  );
}
