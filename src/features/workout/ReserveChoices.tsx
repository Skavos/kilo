const RESERVE_CHOICES = [
  { label: '0', value: 0 },
  { label: '1', value: 1 },
  { label: '2', value: 2 },
  { label: '3+', value: 3 },
];

interface ReserveChoicesProps {
  label: string;
  value?: number;
  onChange: (value: number | undefined) => void;
}

/** Repetitions in reserve, one tap. Tapping the chosen value again clears it. */
export function ReserveChoices({ label, value, onChange }: ReserveChoicesProps) {
  return (
    <div role="group" aria-label={label} className="choice">
      {RESERVE_CHOICES.map((choice) => {
        const active = value === choice.value;
        return (
          <button
            key={choice.label}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(active ? undefined : choice.value)}
            className={`tabular-nums ${active ? 'seg-on' : 'seg-off'}`}
          >
            {choice.label}
          </button>
        );
      })}
    </div>
  );
}
