import { calculatePlatesPerSide } from '../engine/plates';
import { formatKgDe } from '../engine/progression';
import type { GymProfile } from '../types/domain';

interface PlateCalcPanelProps {
  targetWeightKg: number;
  gymProfile?: GymProfile;
}

export function PlateCalcPanel({ targetWeightKg, gymProfile }: PlateCalcPanelProps) {
  const barWeight = gymProfile?.barWeightKg ?? 20;
  const plates = gymProfile?.availablePlatesKg ?? [25, 20, 15, 10, 5, 2.5, 1.25];
  const calc = calculatePlatesPerSide(targetWeightKg, barWeight, plates);

  if (targetWeightKg <= 0) {
    return (
      <p className="text-xs text-[#94A3B8]">
        Eigengewicht / 0 kg – keine Hantelscheiben erforderlich.
      </p>
    );
  }

  return (
    <div className="rounded-md bg-[#0F172A] border border-[#334155] p-3 space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#94A3B8] uppercase tracking-wider font-medium">
          Scheiben pro Seite ({gymProfile?.name ?? 'Standard'})
        </span>
        <span className="text-[#F8FAFC] tabular-nums font-medium">
          Stange {formatKgDe(barWeight)} kg → {formatKgDe(calc.achievableWeightKg)} kg
        </span>
      </div>

      {calc.isBelowBar ? (
        <p className="text-xs text-[#94A3B8]">
          Zielgewicht ({formatKgDe(targetWeightKg)} kg) liegt unter dem Stangengewicht ({formatKgDe(barWeight)} kg).
        </p>
      ) : calc.perSide.length === 0 ? (
        <p className="text-xs text-[#94A3B8]">Leere Stange ({formatKgDe(barWeight)} kg), keine Scheiben.</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {calc.perSide.map((item) => (
            <span
              key={item.plateKg}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1E293B] border border-[#334155] text-xs font-medium text-[#F8FAFC] tabular-nums"
            >
              <span className="text-[#38BDF8]">{item.count}×</span>
              <span>{formatKgDe(item.plateKg)} kg</span>
            </span>
          ))}
        </div>
      )}

      {calc.remainderKg > 0 && !calc.isBelowBar && (
        <p className="text-[11px] text-[#F59E0B] tabular-nums">
          Abweichung zum Ziel: {formatKgDe(calc.remainderKg)} kg (mit verfügbaren Scheiben).
        </p>
      )}
    </div>
  );
}
