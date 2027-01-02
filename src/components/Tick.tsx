import { Glyph } from '../design/Glyph';

/** A circle is something to tick, empty or full, the same everywhere */
export function Tick({ on, size = 28 }: { on: boolean; size?: number }) {
  return (
    <i
      aria-hidden="true"
      style={{ width: size, height: size }}
      className={`grid place-items-center shrink-0 rounded-full ${on ? 'bg-wine text-white' : 'shadow-[inset_0_0_0_2px_var(--color-steel)]'}`}
    >
      {on && <Glyph name="check" size={size * 0.6} weight={3.4} />}
    </i>
  );
}
