import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { MuscleVolumeSummary } from '../engine/volume';

interface VolumeCorridorListProps {
  items: MuscleVolumeSummary[];
  emptyText: string;
}

const MAX_SCALE = 20;
const CORRIDOR_MIN = 10;
const CORRIDOR_MAX = 16;
const pct = (v: number) => `${(v / MAX_SCALE) * 100}%`;

export function VolumeCorridorList({ items, emptyText }: VolumeCorridorListProps) {
  const [showSecondary, setShowSecondary] = useState(false);

  if (items.length === 0) {
    return <p className="text-[15px] text-[#A1A1AA]">{emptyText}</p>;
  }

  const mainItems = items.filter((item) => item.tier === 'main');
  const secondaryItems = items.filter((item) => item.tier === 'secondary');

  return (
    <div className="space-y-4">
      {/* Main Muscle Groups: clean slim bars using single green accent #22C55E */}
      {mainItems.length > 0 && (
        <div className="space-y-3.5">
          {/* One-time scale marks above the first bar */}
          <div aria-hidden="true" className="relative h-4 text-[13px] text-[#A1A1AA] tabular-nums">
            <span className="absolute -translate-x-1/2" style={{ left: pct(CORRIDOR_MIN) }}>
              {CORRIDOR_MIN}
            </span>
            <span className="absolute -translate-x-1/2" style={{ left: pct(CORRIDOR_MAX) }}>
              {CORRIDOR_MAX}
            </span>
          </div>
          {mainItems.map((item) => {
            const clampedPct = Math.min(100, (item.sets / MAX_SCALE) * 100);

            const barColor =
              item.status === 'optimal'
                ? 'bg-[#22C55E]'
                : item.status === 'high'
                  ? 'bg-[#F59E0B]'
                  : 'bg-[#8E8E93]';

            return (
              <div key={item.muscle} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[15px] text-[#F5F5F7] truncate">
                    {item.muscle}
                  </span>
                  <div className="flex items-baseline gap-2.5 shrink-0">
                    {item.status === 'optimal' && (
                      <span className="text-[13px] text-[#22C55E] font-medium">
                        Im Ziel
                      </span>
                    )}
                    {item.status === 'high' && (
                      <span className="text-[13px] text-[#F59E0B] font-medium">
                        Über 16
                      </span>
                    )}
                    <span className="text-[14px] text-[#F5F5F7] font-medium tabular-nums w-10 text-right">
                      {item.sets.toFixed(1).replace('.', ',')}
                    </span>
                  </div>
                </div>

                <div className="relative h-2 bg-[#242429] rounded-full">
                  {/* Target corridor 10–16: tinted band + fine high-contrast markers (≥ 3:1) */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-y-0 bg-[#22C55E]/[0.28]"
                    style={{ left: pct(CORRIDOR_MIN), width: pct(CORRIDOR_MAX - CORRIDOR_MIN) }}
                  />
                  <div
                    className={`relative z-10 h-full rounded-full transition-all duration-300 ${barColor}`}
                    style={{ width: `${clampedPct}%` }}
                  />
                  <span
                    aria-hidden="true"
                    className="absolute z-20 -top-0.5 -bottom-0.5 w-px bg-[#A1A1AA]"
                    style={{ left: pct(CORRIDOR_MIN) }}
                  />
                  <span
                    aria-hidden="true"
                    className="absolute z-20 -top-0.5 -bottom-0.5 w-px bg-[#A1A1AA]"
                    style={{ left: pct(CORRIDOR_MAX) }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Secondary Muscle Groups: collapsed by default */}
      {secondaryItems.length > 0 && (
        <div className={mainItems.length > 0 ? 'pt-2 border-t border-[#26262B]' : ''}>
          <button
            type="button"
            aria-expanded={showSecondary}
            onClick={() => setShowSecondary((prev) => !prev)}
            className="w-full min-h-[44px] flex items-center justify-between text-[14px] text-[#A1A1AA] hover:text-[#F5F5F7] transition-colors"
          >
            <span>
              {showSecondary ? 'Nebengruppen ausblenden' : 'Nebengruppen anzeigen'}
            </span>
            {showSecondary ? (
              <ChevronUp className="w-4 h-4 text-[#A1A1AA]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#A1A1AA]" />
            )}
          </button>

          {showSecondary && (
            <div className="pt-2 space-y-3">
              {secondaryItems.map((item) => {
                const clampedPct = Math.min(100, (item.sets / MAX_SCALE) * 100);
                return (
                  <div key={item.muscle} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[15px] text-[#A1A1AA] truncate">
                        {item.muscle}
                      </span>
                      <span className="text-[14px] text-[#A1A1AA] tabular-nums shrink-0">
                        {item.sets.toFixed(1).replace('.', ',')}
                      </span>
                    </div>
                    <div className="relative h-2 bg-[#242429] overflow-hidden rounded-full">
                      <div
                        className="h-full rounded-full bg-[#8E8E93] transition-all duration-300"
                        style={{ width: `${clampedPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
