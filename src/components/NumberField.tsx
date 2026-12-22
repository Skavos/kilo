import { useState } from 'react';

interface NumberFieldProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onCommit: (value: number) => void;
}

/**
 * Whole number that can be cleared while typing. It is saved when the field is left, so
 * "12" never passes through "1" and an empty field simply keeps the old value.
 */
export function NumberField({ value, min, max, step = 1, onCommit }: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const n = parseInt(draft, 10);
    setDraft(null);
    if (Number.isFinite(n)) onCommit(Math.max(min, Math.min(max, n)));
  };
  return (
    <input
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      step={step}
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      className="field text-center font-semibold tabular-nums"
    />
  );
}
