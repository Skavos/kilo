import type { PointerEvent } from 'react';
import { axisTicks } from '../../engine/axis';
import { pastDayDe } from '../../engine/dateLabel';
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

const shortDate = (iso: string) => pastDayDe(new Date(iso), 'short');

/** One value per session over real time (gaps stay visible as gaps). The page above says what was done at the white point. */
export function TrendChart({ points, shownId, onPick, unit, label, by }: {
  points: TrendPoint[];
  shownId: string;
  onPick: (id: string) => void;
  unit: string;
  label: string;
  by: 'max' | 'reps' | 'help';
}) {
  const colour = by === 'reps' ? 'var(--color-reps)' : 'var(--color-kg)';
  const last = points[points.length - 1];
  const values = points.map((p) => p.value);
  const ticks = axisTicks(Math.min(...values), Math.max(...values));
  const [v0, v1] = [ticks[0], ticks[ticks.length - 1]];
  const t0 = new Date(points[0].dateUtc).getTime();
  const t1 = new Date(last.dateUtc).getTime();
  const x = (iso: string) =>
    t1 === t0 ? (L + W - R) / 2 : L + 8 + ((new Date(iso).getTime() - t0) / (t1 - t0)) * (W - L - R - 16);
  const y = (v: number) => T + (1 - (v - v0) / (v1 - v0)) * (H - T - B);

  // The nearest workout answers, also while the finger moves along: with a year of them each one alone would be 3 px wide
  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const at = ((e.clientX - box.left) / box.width) * W;
    onPick(points.reduce((a, b) => (Math.abs(x(b.dateUtc) - at) < Math.abs(x(a.dateUtc) - at) ? b : a)).id);
  };

  return (
    <figure>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto block select-none touch-pan-y cursor-pointer"
        onPointerDown={pick}
        onPointerMove={pick}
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
          stroke={colour}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {points.map((p) => (
          <circle
            key={p.id}
            cx={x(p.dateUtc)}
            cy={y(p.value)}
            r={p.id === shownId ? 6.5 : 3.5}
            fill={p.id === shownId ? 'var(--color-ink)' : colour}
            stroke="var(--color-tile)"
            strokeWidth={p.id === shownId ? 2.5 : 1.5}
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
      </svg>
    </figure>
  );
}
