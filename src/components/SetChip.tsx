import { Glyph } from '../design/Glyph';
import { SetValue } from './SetValue';

interface SetChipProps {
  /** Said aloud: which set it is, its numbers and its state */
  label: string;
  weightKg: number;
  reps: number;
  rir?: number;
  isHelp?: boolean;
  isWarmup: boolean;
  /** Not done: only a rim. Left out: struck through as well */
  state?: 'done' | 'open' | 'skipped';
  setId?: string;
  onEdit: () => void;
}

/** One set among all of a workout, at the end of it and weeks later. A tap opens its numbers */
export function SetChip({ label, weightKg, reps, rir, isHelp, isWarmup, state = 'done', setId, onEdit }: SetChipProps) {
  return (
    <button
      type="button"
      data-set-id={setId}
      onClick={onEdit}
      aria-label={label}
      className={`min-h-[46px] px-3 py-1 rounded-lg leading-tight ${
        state === 'done' ? 'bg-raised' : 'shadow-[inset_0_0_0_1.5px_var(--color-raised-2)] opacity-85'
      } ${state === 'skipped' ? 'line-through' : ''}`}
    >
      <span className="flex items-center justify-center gap-1.5">
        {isWarmup && <Glyph name="flame" size={15} className="text-ink-2" />}
        <SetValue weightKg={weightKg} reps={reps} isHelp={isHelp} />
      </span>
      {rir !== undefined && <span className="block text-[0.8125rem] text-ink-2">{rir >= 3 ? '3+' : rir} in Reserve</span>}
    </button>
  );
}
