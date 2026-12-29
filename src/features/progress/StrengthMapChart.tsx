import { useState } from 'react';
import { pastDayDe } from '../../engine/dateLabel';
import { doneSetText } from '../../engine/setText';
import { formatE1rmDe, formatKgDe } from '../../engine/progression';
import { MAP_RESERVE, type StrengthMap } from '../../engine/strengthMap';

interface StrengthMapChartProps {
  map: StrengthMap;
  /** Next planned set, already normalised to the reserve of the map */
  target?: { reps: number; weightKg: number };
  /** Repetitions of that set as the plan names them */
  targetReps?: number;
}

const W = 360;
const H = 326;
const L = 38;
const R = 40;
const T = 30;
const B = 48;

/**
 * Contour map of strength. Every line joins all combinations of weight and repetitions that
 * need the same strength, like contour lines on a hiking map. Training means climbing.
 */
export function StrengthMapChart({ map, target, targetReps }: StrengthMapChartProps) {
  const { points, repsDomain, weightDomain, levels, weightTicks, repTicks, first, latest } = map;
  const [picked, setPicked] = useState<string | null>(null);
  const shown = points.find((p) => p.sessionId === picked) ?? latest;

  const [r0, r1] = repsDomain;
  const [w0, w1] = weightDomain;
  const x = (reps: number) => L + ((reps - r0) / (r1 - r0)) * (W - L - R);
  const y = (kg: number) => T + (1 - (kg - w0) / (w1 - w0)) * (H - T - B);
  const weightAt = (max: number, reps: number) => max / (1 + (reps + MAP_RESERVE) / 30);
  const line = (max: number, from = r0, to = r1) => {
    const steps = 24;
    return Array.from({ length: steps + 1 }, (_, i) => {
      const reps = from + ((to - from) * i) / steps;
      return `${x(reps).toFixed(1)} ${y(weightAt(max, reps)).toFixed(1)}`;
    }).join('L');
  };
  const [bottom, top] = [y(w0), y(w1)];
  const gained = latest.max > first.max + 0.05;
  const inside = (v: number) => v >= top - 0.5 && v <= bottom + 0.5;

  return (
    <figure>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto block select-none"
        role="img"
        aria-label={`Kraftlinien: ${points.length} Trainings, geschätztes Maximum von ${formatE1rmDe(first.max)} auf ${formatE1rmDe(latest.max)} kg`}
      >
        <defs>
          <clipPath id="map-clip">
            <rect x={L} y={top} width={W - L - R} height={bottom - top} />
          </clipPath>
        </defs>

        <g clipPath="url(#map-clip)">
          {/* What has been gained since the first point of the map */}
          {gained && (
            <path
              d={`M${line(latest.max)}L${line(first.max).split('L').reverse().join('L')}Z`}
              fill="var(--color-wine)"
              opacity="0.38"
            />
          )}
          {levels.map((lv) => (
            <path key={lv} d={`M${line(lv)}`} fill="none" stroke="var(--color-line)" strokeWidth="1.25" />
          ))}
          {gained && (
            <path d={`M${line(first.max)}`} fill="none" stroke="var(--color-steel)" strokeWidth="1.5" />
          )}
          <path d={`M${line(latest.max)}`} fill="none" stroke="var(--color-ink)" strokeWidth="2.5" />
        </g>

        {/* Value of each line at its right end */}
        {(() => {
          const yMax = y(weightAt(latest.max, r1));
          const labels = levels
            .map((lv) => ({ lv, ly: y(weightAt(lv, r1)) }))
            .filter((l) => inside(l.ly) && Math.abs(l.ly - yMax) > 15);
          let last = Infinity;
          return (
            <g fontSize="13" className="tabular-nums">
              {labels.map(({ lv, ly }) => {
                if (last - ly < 15) return null;
                last = ly;
                return (
                  <text key={lv} x={W - R + 5} y={ly + 4.5} fill="var(--color-ink-3)">
                    {formatKgDe(lv)}
                  </text>
                );
              })}
              {inside(yMax) && (
                <text x={W - R + 5} y={yMax + 5} fill="var(--color-ink)" fontWeight="800" fontSize="14">
                  {formatKgDe(Math.round(latest.max))}
                </text>
              )}
            </g>
          );
        })()}

        <g fontSize="13" fill="var(--color-ink-2)" className="tabular-nums">
          {weightTicks.map((t) => (
            <text key={t} x={L - 7} y={y(t) + 4.5} textAnchor="end">
              {formatKgDe(t)}
            </text>
          ))}
          {repTicks.map((t) => (
            <text key={t} x={x(t)} y={bottom + 18} textAnchor="middle">
              {t}
            </text>
          ))}
        </g>
        <g fontSize="13" fill="var(--color-ink-2)">
          <text x={L} y={14} textAnchor="middle">
            kg
          </text>
          {/* Every point lies where it would with the same reserve, so that all of them can be compared */}
          <text x={W - R} y={bottom + 34} textAnchor="end">
            Wdh. bei {MAP_RESERVE} in Reserve
          </text>
          <text x={W} y={14} textAnchor="end">
            Maximum
          </text>
        </g>
        <path d={`M${L} ${bottom}H${W - R}M${L} ${top}V${bottom}`} stroke="var(--color-steel)" strokeWidth="1.5" fill="none" />

        {/* The way so far: older = fainter */}
        {points.slice(1).map((p, i) => {
          const a = points[i];
          return (
            <line
              key={p.sessionId}
              x1={x(a.reps)}
              y1={y(a.weightKg)}
              x2={x(p.reps)}
              y2={y(p.weightKg)}
              stroke="var(--color-ink)"
              strokeWidth="1.5"
              opacity={0.2 + (0.55 * (i + 1)) / points.length}
            />
          );
        })}
        {points.map((p, i) => {
          const isLast = p === latest;
          return (
            <circle
              key={p.sessionId}
              cx={x(p.reps)}
              cy={y(p.weightKg)}
              r={isLast ? 7 : 4.5}
              fill={isLast ? 'var(--color-wine)' : 'var(--color-ink)'}
              stroke={isLast ? 'var(--color-ink)' : 'var(--color-ground)'}
              strokeWidth="2"
              opacity={isLast ? 1 : 0.45 + (0.5 * (i + 1)) / points.length}
            />
          );
        })}
        {target && (
          <circle
            cx={x(target.reps)}
            cy={y(target.weightKg)}
            r="8"
            fill="none"
            stroke="var(--color-ink)"
            strokeWidth="2.5"
            strokeDasharray="4 3"
          />
        )}
        {shown !== latest && (
          <circle cx={x(shown.reps)} cy={y(shown.weightKg)} r="9" fill="none" stroke="var(--color-ink)" strokeWidth="2" />
        )}

        {points.map((p) => (
          <circle
            key={`hit-${p.sessionId}`}
            cx={x(p.reps)}
            cy={y(p.weightKg)}
            r="20"
            fill="transparent"
            onClick={() => setPicked(p.sessionId)}
            onMouseEnter={() => setPicked(p.sessionId)}
          />
        ))}
      </svg>
      {/* Legend and reading of the tapped point in one line, instead of an explanation */}
      <figcaption className="mt-2 flex flex-wrap justify-between gap-x-5 gap-y-2 text-[0.9375rem] tabular-nums">
        <span className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className={`w-3.5 h-3.5 rounded-[50%] border-2 border-ink ${shown === latest ? 'bg-wine' : ''}`}
          />
          <span className="text-ink-2">{shown === latest ? 'Zuletzt' : shortDate(shown.dateUtc)}</span>
          <strong className="font-bold">{doneSetText(shown.lifted)}</strong>
        </span>
        {target && (
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="w-3.5 h-3.5 rounded-[50%] border-2 border-dashed border-ink" />
            <span className="text-ink-2">Nächster Satz</span>
            <strong className="font-bold">
              {doneSetText({ weightKg: target.weightKg, reps: targetReps ?? Math.round(target.reps) })}
            </strong>
          </span>
        )}
      </figcaption>
    </figure>
  );
}

const shortDate = (iso: string) => pastDayDe(new Date(iso), 'short');
