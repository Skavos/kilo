import { formatKgDe } from '../engine/progression';

interface SetValueProps {
  weightKg: number;
  reps: number;
  /** „40 kg × 8“ where the number stands alone */
  unit?: boolean;
  /** Assisted: the kilos are help, not load */
  isHelp?: boolean;
  className?: string;
}

/** „40 × 8“: weight in its colour, repetitions in theirs. For screen readers the same words stand around it */
export function SetValue({ weightKg, reps, unit = false, isHelp = false, className = '' }: SetValueProps) {
  if (weightKg <= 0) {
    return (
      <b className={`wo-val ${className}`}>
        <span>
          {reps}
          <small>&nbsp;Wdh.</small>
        </span>
      </b>
    );
  }
  return (
    <b className={`wo-val ${className}`}>
      <span>
        {formatKgDe(weightKg)}
        {(unit || isHelp) && <small>&nbsp;kg{isHelp ? ' Hilfe' : ''}</small>}
      </span>{' '}
      <i>×</i> <span>{reps}</span>
    </b>
  );
}
