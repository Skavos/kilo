import { Choice } from '../../components/Choice';
import type { EquipmentPreference } from '../../types/domain';

interface ChoiceProps<T> {
  value: T;
  onChange: (value: T) => void;
}

const LABEL = 'mb-1.5 text-[0.9375rem] text-ink-2';

export function MinutesChoice(props: ChoiceProps<number>) {
  const label = 'Minuten je Training, höchstens';
  return (
    <div>
      <p aria-hidden="true" className={LABEL}>
        {label}
      </p>
      <Choice label={label} options={[45, 60, 75].map((m) => ({ value: m, label: m }))} {...props} />
    </div>
  );
}

export function EquipmentChoice(props: ChoiceProps<EquipmentPreference>) {
  const label = 'Am liebsten mit';
  return (
    <div>
      <p aria-hidden="true" className={LABEL}>
        {label}
      </p>
      <Choice
        label={label}
        options={[
          { value: 'maschinen_kabel' as const, label: 'Maschinen' },
          { value: 'gemischt' as const, label: 'Beidem' },
          { value: 'freihantel' as const, label: 'Hanteln' },
        ]}
        {...props}
      />
    </div>
  );
}
