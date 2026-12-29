import { useState } from 'react';
import { formatDayLabelDe } from '../../engine/externalLoad';
import { formatE1rmDe } from '../../engine/progression';

export interface TrendPoint {
  id: string;
  dateUtc: string;
  value: number;
}

const W = 360;
const H = 220;
const L = 38;
const R = 14;
const T = 14;
const B = 30;

function niceTicks(lo: number, hi: number): number[] {
  const span = Math.max(hi - lo, 1);
  const step = [1, 2, 5, 10, 20, 25, 50, 100].find((s) => span / s <= 4) ?? 200;
  const out: number[] = [];
  for (let v = Math.floor(lo / step) * step; v < hi + step; v += step) out.push(v);
  return out;
}

const shortDate = (iso: string) =>
  new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short' }).format(new Date(iso));

/** One value per session over real time (gaps stay visible as gaps). */
export function TrendChart({ points, unit, label }: { points: TrendPoint[]; unit: string; label: string }) {
  const [picked, setPicked] = useState<string | null>(null);
  const last = points[points.length - 1];
  const shown = points.find((p) => p.id === picked) ?? last;
  const values = points.map((p) => p.value);
  const ticks = niceTicks(Math.min(...values), Math.max(...values));
  const [v0, v1] = [ticks[0], ticks[ticks.length - 1]];
  const t0 = new Date(points[0].dateUtc).getTime();
  const t1 = new Date(last.dateUtc).getTime();
  const x = (iso: string) =>
    t1 === t0 ? (L + W - R) / 2 : L + 8 + ((new Date(iso).getTime() - t0) / (t1 - t0)) * (W - L - R - 16);
  const y = (v: number) => T + (1 - (v - v0) / (v1 - v0)) * (H - T - B);

  return (
    <figure>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto block select-none"
        role="img"
        aria-label={`${label}: ${formatE1rmDe(points[0].value)} auf ${formatE1rmDe(last.value)} ${unit} in ${points.length} Trainings`}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--color-line)" />
            <text x={L - 7} y={y(t) + 4.5} textAnchor="end" fontSize="13" fill="var(--color-ink-2)">
              {t}
            </text>
          </g>
        ))}
        <path
          d={`M${points.map((p) => `${x(p.dateUtc).toFixed(1)} ${y(p.value).toFixed(1)}`).join('L')}`}
          fill="none"
          stroke="var(--color-ink)"
          strokeWidth="2.25"
          strokeLinejoin="round"
        />
        {points.map((p) => (
          <circle
            key={p.id}
            cx={x(p.dateUtc)}
            cy={y(p.value)}
            r={p === shown ? 6.5 : 3.5}
            fill={p === shown ? 'var(--color-lit)' : 'var(--color-ink)'}
            stroke={p === shown ? 'var(--color-ink)' : 'var(--color-ground)'}
            strokeWidth={p === shown ? 2 : 1.5}
          />
        ))}
        <g fontSize="13" fill="var(--color-ink-2)">
          <text x={L} y={H - 8}>
            {shortDate(points[0].dateUtc)}
          </text>
          {t1 !== t0 && (
            <text x={W - R} y={H - 8} textAnchor="end">
              {shortDate(last.dateUtc)}
            </text>
          )}
        </g>
        {points.map((p, i) => {
          const left = i === 0 ? L : (x(points[i - 1].dateUtc) + x(p.dateUtc)) / 2;
          const right = i === points.length - 1 ? W : (x(points[i + 1].dateUtc) + x(p.dateUtc)) / 2;
          return (
            <rect
              key={`hit-${p.id}`}
              x={left}
              y={0}
              width={Math.max(1, right - left)}
              height={H}
              fill="transparent"
              onClick={() => setPicked(p.id)}
              onMouseEnter={() => setPicked(p.id)}
            />
          );
        })}
      </svg>
      <figcaption className="mt-2 text-[0.9375rem] tabular-nums">
        <span className="text-ink-2">{formatDayLabelDe(new Date(shown.dateUtc))} </span>
        <strong className="font-bold">
          {formatE1rmDe(shown.value)} {unit}
        </strong>
      </figcaption>
    </figure>
  );
}
