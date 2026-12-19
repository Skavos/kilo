interface SparklinePoint {
  label: string;
  value: number;
}

interface SparklineProps {
  points: SparklinePoint[];
  height?: number;
  accentColor?: string;
}

export function Sparkline({
  points,
  height = 88,
  accentColor = '#F4F4F5',
}: SparklineProps) {
  if (points.length === 0) {
    return (
      <div
        style={{ height }}
        className="flex items-center justify-center rounded-md bg-[#111113] border border-[#27272A] text-xs text-[#A1A1AA]"
      >
        Noch keine Datenpunkte
      </div>
    );
  }

  const width = 320;
  const padX = 12;
  const padY = 14;
  const values = points.map((p) => p.value);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(maxVal - minVal, 1);

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? width / 2
        : padX + (idx / (points.length - 1)) * (width - padX * 2);
    const y = padY + (1 - (p.value - minVal) / span) * (height - padY * 2);
    return { x, y, ...p };
  });

  const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');

  return (
    <div className="rounded-md bg-[#111113] border border-[#27272A] p-2">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        style={{ height }}
        role="img"
        aria-label="e1RM Verlauf"
      >
        {/* Horizontal baseline guides */}
        <line
          x1={padX}
          y1={padY}
          x2={width - padX}
          y2={padY}
          stroke="#27272A"
          strokeDasharray="2 4"
          strokeWidth="1"
        />
        <line
          x1={padX}
          y1={height - padY}
          x2={width - padX}
          y2={height - padY}
          stroke="#27272A"
          strokeDasharray="2 4"
          strokeWidth="1"
        />

        {coords.length > 1 && (
          <polyline
            fill="none"
            stroke={accentColor}
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={polyline}
          />
        )}

        {coords.map((c, idx) => (
          <circle
            key={`${c.label}-${idx}`}
            cx={c.x}
            cy={c.y}
            r={idx === coords.length - 1 ? 3.5 : 2.25}
            fill={idx === coords.length - 1 ? accentColor : '#111113'}
            stroke={accentColor}
            strokeWidth="1.8"
          />
        ))}
      </svg>
      <div className="flex items-center justify-between text-[11px] text-[#A1A1AA] tabular-nums px-1 pt-1">
        <span>{points[0].label}</span>
        <span>
          Min {minVal.toFixed(1).replace('.', ',')} · Max {maxVal.toFixed(1).replace('.', ',')} kg
        </span>
        <span>{points[points.length - 1].label}</span>
      </div>
    </div>
  );
}
