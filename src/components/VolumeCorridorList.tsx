import type { MuscleVolumeSummary } from '../engine/volume';

interface VolumeCorridorListProps {
  items: MuscleVolumeSummary[];
  emptyText: string;
}

const MAX_SCALE = 20;

export function VolumeCorridorList({ items, emptyText }: VolumeCorridorListProps) {
  if (items.length === 0) {
    return <p className="text-sm text-[#A1A1AA]">{emptyText}</p>;
  }

  const mainItems = items.filter((item) => item.tier === 'main');
  const secondaryItems = items.filter((item) => item.tier === 'secondary');

  return (
    <div className="space-y-5">
      {/* Block 1: Main Muscle Groups with 0 | 10 | 16 | 20+ Scale & Target Corridor */}
      {mainItems.length > 0 && (
        <div className="space-y-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
            Hauptmuskelgruppen · Ziel 10–16
          </div>

          <div className="relative h-5 text-[11px] font-medium tabular-nums text-[#71717A]">
            <span className="absolute left-0">0</span>
            <span className="absolute left-[50%] -translate-x-1/2 text-[#34D399] font-semibold">
              10
            </span>
            <span className="absolute left-[80%] -translate-x-1/2 text-[#34D399] font-semibold">
              16
            </span>
            <span className="absolute right-0">20+</span>
          </div>

          <div className="space-y-3">
            {mainItems.map((item) => {
              const clampedPct = Math.min(100, (item.sets / MAX_SCALE) * 100);
              const remainingToMin = Math.max(0, Number((10 - item.sets).toFixed(1)));

              const barColor =
                item.status === 'optimal'
                  ? 'bg-[#34D399]'
                  : item.status === 'high'
                    ? 'bg-[#D97706]'
                    : 'bg-[#71717A]';

              const statusText =
                item.status === 'optimal'
                  ? 'Im Ziel'
                  : item.status === 'high'
                    ? 'Über 16'
                    : `Noch ${remainingToMin.toString().replace('.', ',')} bis 10`;

              const statusColor =
                item.status === 'optimal'
                  ? 'text-[#34D399]'
                  : item.status === 'high'
                    ? 'text-[#D97706]'
                    : 'text-[#A1A1AA]';

              return (
                <div key={item.muscle} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-medium text-[#F4F4F5] truncate">
                      {item.muscle}
                    </span>
                    <div className="flex items-baseline gap-2.5 shrink-0 tabular-nums text-xs">
                      <span className={`font-medium ${statusColor}`}>{statusText}</span>
                      <span className="text-[#F4F4F5] font-semibold w-10 text-right">
                        {item.sets.toFixed(1).replace('.', ',')}
                      </span>
                    </div>
                  </div>

                  {/* Scale rail with 10..16 target corridor */}
                  <div className="relative h-2 bg-[#18181B] overflow-hidden">
                    <div
                      aria-hidden="true"
                      className="absolute inset-y-0 left-[50%] w-[30%] bg-[#34D399]/10 border-x border-[#34D399]/50"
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

      {/* Block 2: Secondary Muscle Groups (purely informative, no deficit label, no target corridor) */}
      {secondaryItems.length > 0 && (
        <div
          className={`space-y-3 ${
            mainItems.length > 0 ? 'pt-4 border-t border-[#27272A]' : ''
          }`}
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
            Nebengruppen · informativ
          </div>

          <div className="space-y-2.5">
            {secondaryItems.map((item) => {
              const clampedPct = Math.min(100, (item.sets / MAX_SCALE) * 100);
              return (
                <div key={item.muscle} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm text-[#F4F4F5] truncate">{item.muscle}</span>
                    <span className="text-xs text-[#A1A1AA] font-medium tabular-nums shrink-0">
                      {item.sets.toFixed(1).replace('.', ',')} Sätze
                    </span>
                  </div>
                  <div className="relative h-1.5 bg-[#18181B] overflow-hidden">
                    <div
                      className="h-full bg-[#52525B] transition-all duration-300"
                      style={{ width: `${clampedPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
