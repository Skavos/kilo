import type { CSSProperties } from 'react';

interface BarPlateProps {
  width: number;
  height: number;
  state: 'planned' | 'done' | 'open';
  style?: CSSProperties;
  className?: string;
}

/**
 * Side view of a plate on the bar. planned = coloured rim, done = full colour,
 * open = planned but the day is over (thin iron rim, never red).
 */
export function BarPlate({ width, height, state, style, className = '' }: BarPlateProps) {
  return (
    <span
      aria-hidden="true"
      className={`relative block rounded-[3px] ${className}`}
      style={{
        width,
        height,
        ...(state === 'done'
          ? {
              backgroundColor: 'var(--tag)',
              backgroundImage:
                width >= 16
                  ? 'linear-gradient(90deg, transparent 22%, rgb(0 0 0 / .22) 22% 30%, transparent 30% 70%, rgb(0 0 0 / .22) 70% 78%, transparent 78%)'
                  : undefined,
            }
          : {
              backgroundColor: 'var(--color-ground)',
              boxShadow:
                state === 'planned'
                  ? 'inset 0 0 0 3px var(--tag)'
                  : 'inset 0 0 0 1.5px var(--color-steel)',
            }),
        ...style,
      }}
    />
  );
}

/** The steel bar itself, laid behind the plates (parent must be `relative`). */
export function BarSteel({ thickness = 7 }: { thickness?: number }) {
  return (
    <span
      aria-hidden="true"
      className="absolute inset-x-0 top-1/2 -translate-y-1/2 bg-steel"
      style={{ height: thickness, boxShadow: 'inset 0 2px 0 #c9c4b7' }}
    />
  );
}
