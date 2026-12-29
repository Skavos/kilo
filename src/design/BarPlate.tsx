import type { CSSProperties } from 'react';

interface BarPlateProps {
  width: number;
  height: number;
  state: 'planned' | 'done' | 'open';
  /** Another sport: light instead of red */
  quiet?: boolean;
  style?: CSSProperties;
  className?: string;
}

/**
 * Side view of a plate on the bar. planned = coloured rim, done = full colour,
 * open = planned but the day is over (thin steel rim, never red).
 */
export function BarPlate({ width, height, state, quiet = false, style, className = '' }: BarPlateProps) {
  const colour = quiet ? 'var(--color-ink)' : 'var(--color-wine)';
  return (
    <span
      aria-hidden="true"
      className={`relative block ${className}`}
      style={{
        width,
        height,
        borderRadius: Math.min(7, width * 0.28),
        ...(state === 'done'
          ? { backgroundColor: colour }
          : {
              backgroundColor: 'var(--color-ground)',
              boxShadow: state === 'planned' ? `inset 0 0 0 ${width < 20 ? 2.5 : 3}px ${colour}` : 'inset 0 0 0 1.5px var(--color-steel)',
            }),
        ...style,
      }}
    />
  );
}

/** The bar itself, laid behind the plates (parent must be `relative`). */
export function BarSteel({ className = '' }: { className?: string }) {
  return <span aria-hidden="true" className={`absolute inset-x-0 top-1/2 -translate-y-1/2 h-[5px] bg-rod ${className}`} />;
}
