import { useId } from 'react';

interface PlateProps {
  /** Diameter in px */
  size: number;
  /** One rim segment per working set */
  sets: number;
  /** Planned = iron with a coloured rim, done = full colour */
  done?: boolean;
  /** Cast around the top edge, e.g. "8 Übungen" */
  arc?: string;
  className?: string;
}

/**
 * Front view of a weight plate. The rim has exactly one segment per working set, the number
 * cast on the face is that count: the "weight" of the day. Decorative for screen readers,
 * the same facts stand next to it as text.
 */
export function Plate({ size, sets, done = false, arc, className }: PlateProps) {
  const id = useId();
  const r = 100;
  const rim = 93.5;
  const n = Math.max(1, sets);
  const gap = n === 1 ? 0 : Math.min(2.4, 90 / n);
  const at = (deg: number, radius: number) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return `${(r + radius * Math.cos(a)).toFixed(2)} ${(r + radius * Math.sin(a)).toFixed(2)}`;
  };
  const ink = done ? 'var(--on-tag)' : 'var(--color-ink)';
  const groove = done ? 'rgb(0 0 0 / 0.22)' : 'var(--color-line)';

  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 200 200"
      className={className}
    >
      <circle cx={r} cy={r} r={r} fill={done ? 'var(--tag)' : 'var(--color-raised)'} />
      {n === 1 ? (
        <circle cx={r} cy={r} r={rim} fill="none" stroke={done ? groove : 'var(--tag)'} strokeWidth="9" />
      ) : (
        Array.from({ length: n }, (_, i) => (
          <path
            key={i}
            d={`M${at((i / n) * 360 + gap / 2, rim)}A${rim} ${rim} 0 0 1 ${at(((i + 1) / n) * 360 - gap / 2, rim)}`}
            fill="none"
            stroke={done ? groove : 'var(--tag)'}
            strokeWidth="9"
          />
        ))
      )}
      <circle cx={r} cy={r} r="84" fill="none" stroke={groove} strokeWidth="1.5" />
      <circle cx={r} cy={r} r="56" fill="none" stroke={groove} strokeWidth="1.5" />
      <circle cx={r} cy={r} r="19" fill="none" stroke={groove} strokeWidth="4" />
      <circle cx={r} cy={r} r="14" fill="var(--color-ground)" />
      {arc && (
        <>
          <defs>
            <path id={`${id}t`} d={`M${r - 64} ${r}A64 64 0 0 1 ${r + 64} ${r}`} />
            <path id={`${id}b`} d={`M${r - 75} ${r}A75 75 0 0 0 ${r + 75} ${r}`} />
          </defs>
          <g fill={ink} textAnchor="middle" style={{ fontStretch: '125%', fontWeight: 800 }}>
            <text fontSize="16" letterSpacing="1.6">
              <textPath href={`#${id}t`} startOffset="50%">
                {arc.toUpperCase()}
              </textPath>
            </text>
            <text fontSize="16" letterSpacing="1.6">
              <textPath href={`#${id}b`} startOffset="50%">
                {sets === 1 ? 'SATZ' : 'SÄTZE'}
              </textPath>
            </text>
            <text x="50" y="112" fontSize="33" letterSpacing="-1">
              {sets}
            </text>
            <text x="150" y="112" fontSize="33" letterSpacing="-1">
              {sets}
            </text>
          </g>
        </>
      )}
    </svg>
  );
}
