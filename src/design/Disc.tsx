export type DayState = 'planned' | 'done' | 'open' | 'free';

/**
 * One day as a plate seen from the front. A thick rim is planned, full is done, a thin rim was planned and is still
 * open, a dot is a free day. Another sport is smaller and light.
 */
export function Disc({
  state = 'planned',
  sport = false,
  size = 34,
  className = '',
}: {
  state?: DayState;
  sport?: boolean;
  size?: number;
  className?: string;
}) {
  const colour = sport ? 'var(--color-ink)' : 'var(--color-wine)';
  const r = sport ? 12 : 19;
  const rim = state === 'open' ? 1.75 : 4.75;
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 40 40" className={`block shrink-0 ${className}`} data-day={state}>
      {state === 'free' ? (
        <circle cx="20" cy="20" r="2.5" fill="var(--color-steel)" />
      ) : state === 'done' ? (
        <>
          <circle cx="20" cy="20" r={r} fill={colour} />
          <circle cx="20" cy="20" r="4" fill="var(--hole, var(--color-ground))" />
        </>
      ) : (
        <>
          <circle cx="20" cy="20" r={r - rim / 2} fill="none" stroke={state === 'open' ? 'var(--color-steel)' : colour} strokeWidth={rim} />
          {state === 'planned' && !sport && <circle cx="20" cy="20" r="3.5" fill={colour} />}
        </>
      )}
    </svg>
  );
}
