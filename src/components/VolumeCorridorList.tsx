import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { MuscleVolumeSummary } from '../engine/volume';

interface VolumeCorridorListProps {
  items: MuscleVolumeSummary[];
  emptyText: string;
}

const MAX_SCALE = 20;

export function VolumeCorridorList({ items, emptyText }: VolumeCorridorListProps) {
  const [showSecondary, setShowSecondary] = useState(false);

  if (items.length === 0) {
    return <p className="text-[15px] text-[#8E8E93]">{emptyText}</p>;
  }

  const mainItems = items.filter((item) => item.tier === 'main');
  const secondaryItems = items.filter((item) => item.tier === 'secondary');

  return (
    <div className="space-y-4">
      {/* Main Muscle Groups: clean slim bars using single green accent #22C55E */}
      {mainItems.length > 0 && (
        <div className="space-y-3.5">
          {mainItems.map((item) => {
            const clampedPct = Math.min(100, (item.sets / MAX_SCALE) * 100);

            const barColor =
              item.status === 'optimal'
                ? 'bg-[#22C55E]'
                : item.status === 'high'
                  ? 'bg-[#F59E0B]'
                  : 'bg-[#52525B]';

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

                <div className="relative h-1.5 bg-[#18181B] overflow-hidden rounded-full">
                  <div
                    aria-hidden="true"
                    className="absolute inset-y-0 left-[50%] w-[30%] bg-[#22C55E]/[0.14]"
                  />
                  <div
                    className={`relative z-10 h-full rounded-full transition-all duration-300 ${barColor}`}
                    style={{ width: `${clampedPct}%` }}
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
            className="w-full min-h-[44px] flex items-center justify-between text-[14px] text-[#8E8E93] hover:text-[#F5F5F7] transition-colors"
          >
            <span>
              {showSecondary
                ? 'Weitere Muskeln ausblenden'
                : 'Weitere Muskeln anzeigen'}
            </span>
            {showSecondary ? (
              <ChevronUp className="w-4 h-4 text-[#71717A]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#71717A]" />
            )}
          </button>

          {showSecondary && (
            <div className="pt-2 space-y-3">
              {secondaryItems.map((item) => {
                const clampedPct = Math.min(100, (item.sets / MAX_SCALE) * 100);
                return (
                  <div key={item.muscle} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[15px] text-[#8E8E93] truncate">
                        {item.muscle}
                      </span>
                      <span className="text-[14px] text-[#8E8E93] tabular-nums shrink-0">
                        {item.sets.toFixed(1).replace('.', ',')}
                      </span>
                    </div>
                    <div className="relative h-1.5 bg-[#18181B] overflow-hidden rounded-full">
                      <div
                        className="h-full rounded-full bg-[#52525B] transition-all duration-300"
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
