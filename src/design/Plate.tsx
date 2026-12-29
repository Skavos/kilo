interface PlateProps {
  /** Working sets: one rim segment each */
  sets: number;
  /** The same sets by exercise: a small gap between two exercises */
  groups?: number[];
  /** Planned = iron with a coloured rim, done = full colour with the number of sets on it */
  done?: boolean;
  className?: string;
}

const R = 100;
const RIM = 93.5;

const at = (deg: number, radius: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return `${(R + radius * Math.cos(a)).toFixed(2)} ${(R + radius * Math.sin(a)).toFixed(2)}`;
};

/** Front view of a weight plate. Decorative for screen readers, the same facts stand next to it as text. */
export function Plate({ sets, groups = [sets], done = false, className }: PlateProps) {
  const n = Math.max(1, sets);
  const parts = groups.reduce((sum, g) => sum + g, 0) === n ? groups.filter((g) => g > 0) : [n];
  const between = parts.length > 1 ? 7 : 0;
  const one = (360 - between * parts.length) / n;
  const gap = Math.min(2.4, one / 4);
  const starts: number[] = [];
  let pos = between / 2;
  for (const part of parts) {
    for (let i = 0; i < part; i++, pos += one) starts.push(pos);
    pos += between;
  }
  const groove = done ? 'rgb(0 0 0 / 0.22)' : 'var(--color-line)';
  const rim = done ? groove : 'var(--color-lit)';

  return (
    <svg aria-hidden="true" viewBox="0 0 200 200" className={className}>
      <circle cx={R} cy={R} r={R} fill={done ? 'var(--color-blood)' : 'var(--color-raised)'} />
      {n === 1 ? (
        <circle cx={R} cy={R} r={RIM} fill="none" stroke={rim} strokeWidth="9" />
      ) : (
        starts.map((start) => (
          <path
            key={start}
            d={`M${at(start + gap / 2, RIM)}A${RIM} ${RIM} 0 0 1 ${at(start + one - gap / 2, RIM)}`}
            fill="none"
            stroke={rim}
            strokeWidth="9"
          />
        ))
      )}
      <circle cx={R} cy={R} r="84" fill="none" stroke={groove} strokeWidth="1.5" />
      {done ? (
        <g fill="#fff" textAnchor="middle">
          <text x="100" y="110" className="digits" style={{ fontSize: 82, fontStretch: '100%', fontWeight: 720 }}>
            {sets}
          </text>
          <text x="100" y="146" style={{ fontSize: 27, fontWeight: 600 }}>
            {sets === 1 ? 'Satz' : 'Sätze'}
          </text>
        </g>
      ) : (
        <>
          <circle cx={R} cy={R} r="56" fill="none" stroke={groove} strokeWidth="1.5" />
          <circle cx={R} cy={R} r="19" fill="none" stroke={groove} strokeWidth="4" />
          <circle cx={R} cy={R} r="14" fill="var(--color-ground)" />
        </>
      )}
    </svg>
  );
}
