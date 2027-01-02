import { useState } from 'react';
import { Glyph } from '../design/Glyph';
import { listDe } from '../engine/listDe';
import type { MuscleVolumeSummary } from '../engine/volume';

interface VolumeCorridorListProps {
  items: MuscleVolumeSummary[];
  emptyText: string;
  /** Sets of the plan have a rim, sets really done are full */
  planned?: boolean;
  /** Big muscles without any set. One or two get a row like the others, more of them one line together */
  leftOut?: string[];
}

const SLOTS = 20;
/** Sets a week from which a muscle has enough, and from which more hardly helps */
export const MIN = 10;
const MAX = 16;
const pct = (v: number) => `${(v / SLOTS) * 100}%`;

/**
 * Weekly sets per muscle, one thin plate per set (a set that only helps along counts half).
 * The lighter field between 10 and 16 is the range that works well for most people.
 */
export function VolumeCorridorList({ items, emptyText, planned = false, leftOut = [] }: VolumeCorridorListProps) {
  const [showSecondary, setShowSecondary] = useState(false);
  if (items.length === 0) return <p className="text-ink-2">{emptyText}</p>;

  const none = (muscle: string): MuscleVolumeSummary => ({ muscle, sets: 0, directSets: 0, secondarySets: 0, tier: 'main', status: 'below' });
  const main = [...items.filter((item) => item.tier === 'main'), ...(leftOut.length <= 2 ? leftOut.map(none) : [])];
  const secondary = items.filter((item) => item.tier === 'secondary');

  return (
    <div>
      {main.length > 0 && (
        <>
          <div aria-hidden="true" className="relative h-6 text-[0.875rem] text-ink-2 tabular-nums">
            <span className="absolute right-[calc(50%+6px)]">Richtwert</span>
            <span className="absolute" style={{ left: `calc(${pct(MIN)} + 2px)` }}>
              {MIN}
            </span>
            <span className="absolute -translate-x-full" style={{ left: `calc(${pct(MAX)} - 4px)` }}>
              {MAX}
            </span>
          </div>
          <ul className="space-y-4">
            {main.map((item) => (
              <Muscle key={item.muscle} item={item} planned={planned} zone />
            ))}
          </ul>
          {leftOut.length > 2 && <p className="mt-4 leading-snug">Ohne Sätze: {listDe(leftOut)}</p>}
        </>
      )}

      {secondary.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={showSecondary}
            onClick={() => setShowSecondary((v) => !v)}
            className="plain mt-4 w-full min-h-[52px] flex items-center justify-between gap-3 text-left font-bold"
          >
            Kleinere Muskeln
            <Glyph name="fold" size={20} weight={2.6} className={`text-steel ${showSecondary ? 'rotate-180' : ''}`} />
          </button>
          {showSecondary && (
            <ul className="mt-2 space-y-4">
              {secondary.map((item) => (
                <Muscle key={item.muscle} item={item} planned={planned} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function Muscle({ item, planned, zone = false }: { item: MuscleVolumeSummary; planned: boolean; zone?: boolean }) {
  const shown = Math.min(SLOTS, item.sets);
  const note = !zone ? '' : item.status === 'optimal' ? 'im Richtwert' : item.status === 'high' ? 'über 16' : '';
  return (
    <li>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="min-w-0">{item.muscle}</span>
        <span className="shrink-0 tabular-nums">
          {note && <span className="sr-only">{note} </span>}
          <strong className="font-bold">{item.sets.toFixed(1).replace('.', ',').replace(',0', '')}</strong>
          <span className="sr-only"> Sätze</span>
        </span>
      </div>
      <span aria-hidden="true" className="relative mt-1 block h-[22px]">
        {zone && (
          <span
            className="absolute inset-y-0 -ml-0.5 rounded-[4px] bg-raised-2"
            style={{ left: pct(MIN), width: `calc(${pct(MAX - MIN)} + 1px)` }}
          />
        )}
        <span className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 bg-line" />
        {Array.from({ length: Math.ceil(shown - 0.05) }, (_, i) => {
          const part = Math.min(1, shown - i);
          return (
            <span
              key={i}
              className="absolute top-[2px] h-[18px] rounded-[2.5px]"
              style={{
                left: pct(i),
                width: `calc(${pct(part)} - 3px)`,
                ...(planned
                  ? { background: 'var(--color-ground)', boxShadow: 'inset 0 0 0 1.75px var(--color-wine)' }
                  : { background: 'var(--color-wine)' }),
              }}
            />
          );
        })}
      </span>
    </li>
  );
}
