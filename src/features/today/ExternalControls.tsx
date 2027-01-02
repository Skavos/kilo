import { useState } from 'react';
import { Choice } from '../../components/Choice';
import type { getRecentScheduledExternalBanner } from '../../engine/externalLoad';
import type { WeekDaySlot } from '../../engine/weekSchedule';
import type { ExternalIntensity } from '../../types/domain';

export const EXTERNAL_CHOICES: { id: ExternalIntensity; label: string }[] = [
  { id: 'hard_sparring', label: 'Sparring' },
  { id: 'light_tech', label: 'Technik' },
  { id: 'skipped', label: 'Ausgefallen' },
];
const OPTIONS = EXTERNAL_CHOICES.map((c) => ({ value: c.id, label: c.label }));

export function intensityLabel(intensity: ExternalIntensity): string {
  return EXTERNAL_CHOICES.find((c) => c.id === intensity)?.label ?? '';
}

/** BJJ (or another sport) of exactly this day: log, correct or cancel it with one tap. */
export function DayExternalControl({
  label,
  slot,
  onSetOverride,
}: {
  label: string;
  slot: WeekDaySlot;
  onSetOverride: (intensity: ExternalIntensity | null) => void;
}) {
  const override = slot.externalOverrideSession?.externalIntensity;
  const [open, setOpen] = useState(false);

  if (slot.externalSlot) {
    // Until answered, the default counts once the slot has started: it is the one that is lit
    const effective = override ?? slot.effectiveExternalIntensity;
    return (
      <Choice label={`${label} an diesem Tag`} value={effective} options={OPTIONS} onChange={onSetOverride} />
    );
  }

  const active = override === 'light_tech' || override === 'hard_sparring';
  if (!active && !open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-secondary min-h-[48px] self-start">
        {slot.isPast ? `${label} nachtragen` : `${label} heute eintragen`}
      </button>
    );
  }
  return (
    <div>
      <p className="mb-1.5 text-ink-2">{label} an diesem Tag</p>
      <Choice
        label={`${label} an diesem Tag`}
        value={override}
        options={OPTIONS.slice(0, 2)}
        onChange={onSetOverride}
        onClear={() => {
          onSetOverride(null);
          setOpen(false);
        }}
      />
    </div>
  );
}

/** Asked once per date, gone as soon as it is answered. */
export function ExternalQuestion({
  label,
  question,
  onAnswer,
}: {
  label: string;
  question: ReturnType<typeof getRecentScheduledExternalBanner>;
  onAnswer: (dateKey: string, intensity: ExternalIntensity) => void;
}) {
  const [answered, setAnswered] = useState<string | null>(null);
  if (answered) {
    return (
      <p role="status" className="mt-4">
        {answered}
      </p>
    );
  }
  if (!question) return null;
  const day = question.isToday ? 'heute' : 'gestern';
  return (
    <section aria-label={`${label} eintragen`} className="mt-4">
      <p className="font-bold">
        Wie war {label} {day}?
      </p>
      {/* Three answers of equal weight, none is chosen before */}
      <div className="tiles mt-1.5">
        {EXTERNAL_CHOICES.map((choice) => (
          <button
            key={choice.id}
            type="button"
            onClick={() => {
              onAnswer(question.dateKey, choice.id);
              const text = `${label} ${day}: ${choice.label}`;
              setAnswered(text);
              window.setTimeout(() => setAnswered((cur) => (cur === text ? null : cur)), 2500);
            }}
          >
            {choice.label}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-[0.9375rem] text-ink-2">Ohne Antwort zählt {intensityLabel(question.defaultIntensity)}.</p>
    </section>
  );
}
