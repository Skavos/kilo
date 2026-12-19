import type { MuscleVolumeSummary } from '../engine/volume';

interface VolumeCorridorListProps {
  items: MuscleVolumeSummary[];
  emptyText: string;
}

const MAX_SCALE = 20;

export function VolumeCorridorList({ items, emptyText }: VolumeCorridorListProps) {
  if (items.length === 0) {
    return <p className="text-sm text-[#94A3B8]">{emptyText}</p>;
  }

  return (
    <div className="space-y-3.5">
      {/* Unmistakable Scale Header: 0 | 10 (Ziel-Start) | 16 (Ziel-Ende) | 20 */}
      <div className="relative h-5 text-[11px] font-medium tabular-nums text-[#94A3B8]">
        <span className="absolute left-0">0</span>
        <span className="absolute left-[50%] -translate-x-1/2 text-[#22C55E] font-semibold">
          10
        </span>
        <span className="absolute left-[80%] -translate-x-1/2 text-[#22C55E] font-semibold">
          16
        </span>
        <span className="absolute right-0">20+</span>
      </div>

      <div className="space-y-3">
        {items.map((item) => {
          const clampedPct = Math.min(100, (item.sets / MAX_SCALE) * 100);
          const remainingToMin = Math.max(0, Number((10 - item.sets).toFixed(1)));

          const barColor =
            item.status === 'optimal'
              ? 'bg-[#22C55E]'
              : item.status === 'high'
                ? 'bg-[#F59E0B]'
                : 'bg-[#38BDF8]';

          const statusText =
            item.status === 'optimal'
              ? 'Im Ziel'
              : item.status === 'high'
                ? 'Über 16'
                : `Noch ${remainingToMin.toString().replace('.', ',')} bis 10`;

          const statusColor =
            item.status === 'optimal'
              ? 'text-[#22C55E]'
              : item.status === 'high'
                ? 'text-[#F59E0B]'
                : 'text-[#94A3B8]';

          return (
            <div key={item.muscle} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-medium text-[#F8FAFC] truncate">
                  {item.muscle}
                </span>
                <div className="flex items-baseline gap-2.5 shrink-0 tabular-nums text-xs">
                  <span className={`font-semibold ${statusColor}`}>{statusText}</span>
                  <span className="text-[#F8FAFC] font-semibold w-10 text-right">
                    {item.sets.toFixed(1).replace('.', ',')}
                  </span>
                </div>
              </div>

              {/* Scale rail with unmistakable 10..16 target corridor */}
              <div className="relative h-2.5 bg-[#1E293B] overflow-hidden">
                {/* Highlighted target zone 10..16 (50%..80%) */}
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 left-[50%] w-[30%] bg-[#22C55E]/15 border-x border-[#22C55E]/70"
                />
                {/* Actual volume bar */}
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
  );
}
