import { tagFor } from '../../design/tags';
import { estimateMinutes, type GeneratedPlanResult } from '../../engine/planBuilder';
import { DAY_OF_WEEK_LABELS, type Exercise } from '../../types/domain';

const listDe = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} und ${names[names.length - 1]}`;

/** What a suggested plan consists of, before anybody trains by it */
export function PlanPreview({ result, exercisesById }: { result: GeneratedPlanResult; exercisesById: Map<string, Exercise> }) {
  return (
    <div className="space-y-4">
      {result.schedulingNote && <div className="pl-3 border-l-[3px] border-ink leading-snug">{result.schedulingNote}</div>}

      {result.missing.length > 0 && (
        <p className="leading-snug">
          Für {listDe(result.missing)} ist keine passende Übung dabei. Du kannst im Plan selbst eine hinzufügen.
        </p>
      )}

      <div className="space-y-3">
        {result.days.map((day, index) => (
          <section key={day.id} aria-label={day.name} className="pt-3 border-t border-line space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2.5 text-[1.0625rem] font-bold">
                <span aria-hidden="true" className="w-[9px] h-6 rounded-[2px]" style={{ background: tagFor(index).fill }} />
                {day.name}
              </h2>
              <span className="text-[0.875rem] font-medium text-ink-2 text-right">
                {day.defaultWeekday !== undefined && day.defaultWeekday !== null
                  ? DAY_OF_WEEK_LABELS[day.defaultWeekday]
                  : 'flexibel'}
                , etwa {estimateMinutes(day)} Minuten
              </span>
            </div>
            <ul className="space-y-1.5">
              {day.exercises.map((pe) => (
                <li key={pe.id} className="flex items-center justify-between text-[0.9375rem] text-ink-2">
                  <span className="min-w-0">{exercisesById.get(pe.exerciseId)?.name ?? pe.exerciseId}</span>
                  <span className="tabular-nums shrink-0 ml-2">
                    {pe.targetSets} × {pe.repMin}–{pe.repMax}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
