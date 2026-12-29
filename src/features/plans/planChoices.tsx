import type { EquipmentPreference } from '../../types/domain';

interface ChoiceProps<T> {
  value: T;
  onChange: (value: T) => void;
}

function Choice<T extends string | number>({
  label,
  options,
  value,
  onChange,
  className,
}: ChoiceProps<T> & { label: string; options: { id: T; label: string }[]; className: string }) {
  return (
    <div role="group" aria-label={label} className="space-y-1.5">
      <span className="block text-[0.875rem] text-ink-2">{label}</span>
      <div className="grid grid-cols-3 gap-2">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => onChange(o.id)}
            aria-pressed={value === o.id}
            className={`min-h-[48px] rounded-[3px] ${className} ${value === o.id ? 'seg-on' : 'seg-off'}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function MinutesChoice(props: ChoiceProps<number>) {
  return (
    <Choice
      label="Minuten je Training, höchstens"
      options={[45, 60, 75].map((m) => ({ id: m, label: String(m) }))}
      className="text-[1.0625rem] font-semibold tabular-nums"
      {...props}
    />
  );
}

export function EquipmentChoice(props: ChoiceProps<EquipmentPreference>) {
  return (
    <Choice
      label="Am liebsten mit"
      options={[
        { id: 'maschinen_kabel', label: 'Maschinen, Kabel' },
        { id: 'gemischt', label: 'Beidem' },
        { id: 'freihantel', label: 'Freien Hanteln' },
      ]}
      className="px-1 text-[min(0.9375rem,4.2vw)] font-medium"
      {...props}
    />
  );
}
