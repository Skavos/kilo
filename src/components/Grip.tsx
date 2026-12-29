import type { ComponentProps } from 'react';

/** The handle for dragging, the same everywhere. Arrow keys up and down do the same */
export function Grip({ label, ...rest }: { label: string } & ComponentProps<'button'>) {
  return (
    <button
      type="button"
      aria-label={label}
      className="plain w-13 -mr-3 self-stretch min-h-[52px] shrink-0 grid place-content-center gap-[5px] touch-none cursor-grab"
      {...rest}
    >
      {[0, 1, 2].map((i) => (
        <i key={i} aria-hidden="true" className="block w-6 h-[2.5px] rounded-full bg-ink-2" />
      ))}
    </button>
  );
}
