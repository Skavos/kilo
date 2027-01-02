import { useState } from 'react';
import { Glyph } from '../design/Glyph';
import { listDe } from '../engine/listDe';
import type { MuscleVolumeSummary } from '../engine/volume';

interface VolumeCorridorListProps {
  items: MuscleVolumeSummary[];
  emptyText: string;
  /** Big muscles without any set. One or two get a row like the others, more of them one line together */
  leftOut?: string[];
}

const SLOTS = 20;
/** Sets a week from which a muscle has enough, and from which more hardly helps */
export const MIN = 10;
const MAX = 16;
const pct = (v: number) => `${(v / SLOTS) * 100}%`;

/**
 * Weekly sets per muscle, a bar each (a set that only helps along counts half). One band behind all of them, from 10 to
 * 16, is the range that works well for most people.
 */
export function VolumeCorridorList({ items, emptyText, leftOut = [] }: VolumeCorridorListProps) {
  const [showSecondary, setShowSecondary] = useState(false);
  if (items.length === 0) return <p className="text-ink-2">{emptyText}</p>;

  const none = (muscle: string): MuscleVolumeSummary => ({ muscle, sets: 0, directSets: 0, secondarySets: 0, tier: 'main', status: 'below' });
  const main = [...items.filter((item) => item.tier === 'main'), ...(leftOut.length <= 2 ? leftOut.map(none) : [])];
  const secondary = items.filter((item) => item.tier === 'secondary');

  return (
    <div>
      {main.length > 0 && (
        <div className="relative">
          <span aria-hidden="true" className="absolute top-7 -bottom-1 border-x border-steel/35 bg-raised/45" style={{ left: pct(MIN), width: pct(MAX - MIN) }} />
          <div aria-hidden="true" className="relative h-9 text-[0.875rem] text-ink-2 tabular-nums">
            <span className="absolute right-[calc(50%+6px)]">Richtwert</span>
            <span className="absolute" style={{ left: `calc(${pct(MIN)} + 2px)` }}>
              {MIN}
            </span>
            <span className="absolute -translate-x-full" style={{ left: `calc(${pct(MAX)} - 4px)` }}>
              {MAX}
            </span>
          </div>
          <ul className="relative space-y-4">
            {main.map((item) => (
              <Muscle key={item.muscle} item={item} zone />
            ))}
          </ul>
        </div>
      )}
      {main.length > 0 && leftOut.length > 2 && <p className="mt-6 leading-snug">Ohne Sätze: {listDe(leftOut)}</p>}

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
                <Muscle key={item.muscle} item={item} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function Muscle({ item, zone = false }: { item: MuscleVolumeSummary; zone?: boolean }) {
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
      <span aria-hidden="true" className="mt-1.5 block h-2.5">
        {shown > 0 && <span className="block h-full rounded-full bg-wine" style={{ width: pct(shown) }} />}
      </span>
    </li>
  );
}
