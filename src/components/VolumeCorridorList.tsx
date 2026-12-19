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
    return <p className="text-sm text-[#918E86]">{emptyText}</p>;
  }

  const mainItems = items.filter((item) => item.tier === 'main');
  const secondaryItems = items.filter((item) => item.tier === 'secondary');

  return (
    <div className="space-y-4">
      {/* Main Muscle Groups: clean 0 | 10 | 16 | 20+ axis, no repetitive deficit text */}
      {mainItems.length > 0 && (
        <div className="space-y-3">
          <div className="relative h-4 text-[11px] font-mono tabular-nums text-[#5E5C56]">
            <span className="absolute left-0">0</span>
            <span className="absolute left-[50%] -translate-x-1/2 text-[#3FA36C]">
              10
            </span>
            <span className="absolute left-[80%] -translate-x-1/2 text-[#3FA36C]">
              16
            </span>
            <span className="absolute right-0">20+</span>
          </div>

          <div className="space-y-3">
            {mainItems.map((item) => {
              const clampedPct = Math.min(100, (item.sets / MAX_SCALE) * 100);

              const barColor =
                item.status === 'optimal'
                  ? 'bg-[#3FA36C]'
                  : item.status === 'high'
                    ? 'bg-[#D97706]'
                    : 'bg-[#5E5C56]';

              return (
                <div key={item.muscle} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm text-[#EDEAE4] truncate">
                      {item.muscle}
                    </span>
                    <div className="flex items-baseline gap-2.5 shrink-0 text-xs">
                      {item.status === 'optimal' && (
                        <span className="text-[#3FA36C] font-medium">Im Ziel</span>
                      )}
                      {item.status === 'high' && (
                        <span className="text-[#D97706] font-medium">Über 16</span>
                      )}
                      <span className="text-[#EDEAE4] font-mono font-medium tabular-nums w-9 text-right">
                        {item.sets.toFixed(1).replace('.', ',')}
                      </span>
                    </div>
                  </div>

                  {/* Scale rail with 10..16 target corridor */}
                  <div className="relative h-1.5 bg-[#242320] overflow-hidden rounded-full">
                    <div
                      aria-hidden="true"
                      className="absolute inset-y-0 left-[50%] w-[30%] bg-[#3FA36C]/15 border-x border-[#3FA36C]/50"
                    />
                    <div
                      className={`relative z-10 h-full transition-all duration-300 ${barColor}`}
                      style={{ width: `${clampedPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Secondary Muscle Groups: collapsed by default in 1 calm row */}
      {secondaryItems.length > 0 && (
        <div className={mainItems.length > 0 ? 'pt-2 border-t border-[#2C2B27]' : ''}>
          <button
            type="button"
            aria-expanded={showSecondary}
            onClick={() => setShowSecondary((prev) => !prev)}
            className="w-full min-h-[40px] flex items-center justify-between text-xs text-[#918E86] hover:text-[#EDEAE4] transition-colors"
          >
            <span>
              {showSecondary
                ? 'Weitere Muskeln ausblenden'
                : 'Weitere Muskeln anzeigen'}
            </span>
            {showSecondary ? (
              <ChevronUp className="w-4 h-4 text-[#5E5C56]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#5E5C56]" />
            )}
          </button>

          {showSecondary && (
            <div className="pt-2 space-y-2.5">
              {secondaryItems.map((item) => {
                const clampedPct = Math.min(100, (item.sets / MAX_SCALE) * 100);
                return (
                  <div key={item.muscle} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-sm text-[#918E86] truncate">
                        {item.muscle}
                      </span>
                      <span className="text-xs text-[#918E86] font-mono tabular-nums shrink-0">
                        {item.sets.toFixed(1).replace('.', ',')}
                      </span>
                    </div>
                    <div className="relative h-1.5 bg-[#242320] overflow-hidden rounded-full">
                      <div
                        className="h-full bg-[#5E5C56] transition-all duration-300"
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
