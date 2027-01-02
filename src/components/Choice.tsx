import type { ReactNode } from 'react';

interface ChoiceProps<T extends string | number | boolean> {
  label: string;
  /** `undefined`: nothing chosen yet */
  value: T | undefined;
  options: readonly { value: T; label: ReactNode; sub?: string; name?: string }[];
  onChange: (value: T) => void;
  /** Where nothing is a valid answer: tapping what is chosen takes it back */
  onClear?: () => void;
  /** So many side by side, if the letters leave room for it. Without it as many as fit */
  perRow?: 2 | 4;
  className?: string;
}

/** One of a few: always the same strip, what is chosen lies light in it. Tapping it again changes nothing, except with `onClear` */
export function Choice<T extends string | number | boolean>({ label, value, options, onChange, onClear, perRow, className = '' }: ChoiceProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`choice ${perRow === 2 ? '[--choice-basis:40%]' : perRow === 4 ? '[--choice-basis:22%]' : ''} ${className}`}
    >
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={o.value === value}
          aria-label={o.name}
          onClick={() => (o.value === value ? onClear?.() : onChange(o.value))}
          className={`tabular-nums ${o.value === value ? 'seg-on' : 'seg-off'}`}
        >
          {o.label}
          {o.sub && <span className="block text-[0.8125rem]">{o.sub}</span>}
        </button>
      ))}
    </div>
  );
}
