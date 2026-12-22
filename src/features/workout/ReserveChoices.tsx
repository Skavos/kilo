const RESERVE_CHOICES = [
  { label: '0', value: 0 },
  { label: '1', value: 1 },
  { label: '2', value: 2 },
  { label: '3+', value: 3 },
];

/** "2" or "3+", the same words as on the buttons */
export function reserveLabel(value: number): string {
  return RESERVE_CHOICES.find((c) => c.value === value)?.label ?? String(value);
}

interface ReserveChoicesProps {
  label: string;
  value?: number;
  onChange: (value: number | undefined) => void;
  className?: string;
}

/** Repetitions in reserve, one tap. Tapping the chosen value again clears it. */
export function ReserveChoices({ label, value, onChange, className = '' }: ReserveChoicesProps) {
  return (
    <div role="group" aria-label={label} className={`grid grid-cols-4 gap-1.5 ${className}`}>
      {RESERVE_CHOICES.map((choice) => {
        const active = value === choice.value;
        return (
          <button
            key={choice.label}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(active ? undefined : choice.value)}
            className={`min-w-11 min-h-[48px] rounded-[3px] font-bold tabular-nums ${active ? 'seg-on' : 'seg-off'}`}
          >
            {choice.label}
          </button>
        );
      })}
    </div>
  );
}
