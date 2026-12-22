import { useState } from 'react';
import type { MuscleVolumeSummary } from '../engine/volume';

interface VolumeCorridorListProps {
  items: MuscleVolumeSummary[];
  emptyText: string;
}

const SLOTS = 20;
const MIN = 10;
const MAX = 16;
const PITCH = 10;
const PLATE = 7.5;
const pct = (v: number) => `${(v / SLOTS) * 100}%`;

/**
 * Weekly sets per muscle, one thin plate per set (a set that only helps along counts half).
 * The lighter field between 10 and 16 is the range that works well for most people.
 */
export function VolumeCorridorList({ items, emptyText }: VolumeCorridorListProps) {
  const [showSecondary, setShowSecondary] = useState(false);
  if (items.length === 0) return <p className="text-ink-2">{emptyText}</p>;

  const main = items.filter((item) => item.tier === 'main');
  const secondary = items.filter((item) => item.tier === 'secondary');

  return (
    <div>
      {main.length > 0 && (
        <>
          <div aria-hidden="true" className="relative h-5 text-[0.875rem] text-ink-2 tabular-nums">
            <span className="absolute right-[calc(50%+4px)]">Ziel</span>
            <span className="absolute" style={{ left: pct(MIN) }}>
              {MIN}
            </span>
            <span className="absolute -translate-x-full" style={{ left: pct(MAX) }}>
              {MAX}
            </span>
          </div>
          <ul className="space-y-4">
            {main.map((item) => (
              <Muscle key={item.muscle} item={item} zone />
            ))}
          </ul>
        </>
      )}

      {secondary.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={showSecondary}
            onClick={() => setShowSecondary((v) => !v)}
            className="btn-text mt-3 min-h-[48px] text-[0.9375rem]"
          >
            {showSecondary ? 'Kleinere Muskeln ausblenden' : 'Kleinere Muskeln anzeigen'}
          </button>
          {showSecondary && (
            <ul className="mt-1 space-y-4">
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
  const full = Math.floor(shown + 1e-6);
  const rest = shown - full;
  const note = !zone ? '' : item.status === 'optimal' ? 'im Ziel' : item.status === 'high' ? 'über 16' : '';
  return (
    <li>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="min-w-0">{item.muscle}</span>
        <span className="shrink-0 tabular-nums">
          {note && <span className="text-[0.9375rem] text-ink-2">{note} </span>}
          <strong className="font-bold">{item.sets.toFixed(1).replace('.', ',').replace(',0', '')}</strong>
          <span className="sr-only"> Sätze</span>
        </span>
      </div>
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${SLOTS * PITCH} 14`}
        preserveAspectRatio="none"
        className="block w-full h-[20px] mt-1"
      >
        {zone && <rect x={MIN * PITCH - 1.2} width={(MAX - MIN) * PITCH} height="14" fill="var(--color-raised-2)" />}
        <rect x="0" y="6.2" width={SLOTS * PITCH} height="1.6" fill="var(--color-steel)" />
        {Array.from({ length: full }, (_, i) => (
          <rect key={i} x={i * PITCH} y="1" width={PLATE} height="12" fill="var(--color-ink)" />
        ))}
        {rest > 0.05 && <rect x={full * PITCH} y="1" width={PLATE * rest} height="12" fill="var(--color-ink)" />}
      </svg>
    </li>
  );
}
