import { Check } from 'lucide-react';

/** A circle is something to tick, empty or full, the same everywhere */
export function Tick({ on }: { on: boolean }) {
  return (
    <i
      aria-hidden="true"
      className={`grid place-items-center shrink-0 w-7 h-7 rounded-full ${on ? 'bg-wine text-white' : 'shadow-[inset_0_0_0_2px_var(--color-steel)]'}`}
    >
      {on && <Check className="w-[18px] h-[18px]" strokeWidth={3.4} />}
    </i>
  );
}
