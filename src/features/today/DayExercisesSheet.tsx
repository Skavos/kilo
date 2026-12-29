import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Sheet } from '../../components/Sheet';
import { formatKgDe, weightGainLabel } from '../../engine/progression';
import type { PlannedIncrease } from '../../engine/weekSchedule';
import type { PlanDay } from '../../types/domain';

export interface DayExerciseRow {
  id: string;
  name: string;
  /** Already trained: the best set stands there right away */
  value?: string;
  /** Still to do: only the names, the numbers come with a tap */
  plan?: PlanDay['exercises'][number];
  up?: PlannedIncrease;
}

/** Which exercises this day has. More weight than last time stands next to the name, everything else inside. */
export function DayExercisesSheet({ rows, onClose }: { rows: DayExerciseRow[]; onClose: () => void }) {
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <Sheet title="Übungen" onClose={onClose}>
      <ul className="px-4 pt-1 pb-4">
        {rows.map(({ id, name, value, plan, up }) => {
          const isOpen = openId === id;
          if (!plan) {
            return (
              <li key={id} className="min-h-[54px] py-2 flex flex-wrap items-center justify-between gap-x-4">
                <span className="font-semibold leading-tight">{name}</span>
                <span className="text-ink-2 tabular-nums">{value}</span>
              </li>
            );
          }
          return (
            <li key={id}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenId(isOpen ? null : id)}
                className="plain w-full min-h-[54px] py-2 flex items-center justify-between gap-3 text-left"
              >
                <span className="min-w-0 flex-1 flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="font-semibold leading-tight break-words hyphens-auto">{name}</span>
                  {up && <strong className="shrink-0 font-bold tabular-nums">{weightGainLabel(up.weightKg, up.previousKg)}</strong>}
                </span>
                <ChevronDown aria-hidden="true" className={`w-5 h-5 shrink-0 text-steel ${isOpen ? 'rotate-180' : ''}`} strokeWidth={2.6} />
              </button>
              {isOpen && (
                <p className="pb-3 leading-snug text-ink-2 tabular-nums">
                  {plan.targetSets} {plan.targetSets === 1 ? 'Satz' : 'Sätze'} mit {plan.repMin} bis {plan.repMax} Wiederholungen
                  {up && `, ${formatKgDe(up.weightKg)} kg statt ${formatKgDe(up.previousKg)} kg`}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
