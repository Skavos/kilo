import { Disc } from '../../design/Disc';
import { estimateMinutes } from '../../engine/dayLength';
import { listDe } from '../../engine/listDe';
import type { GeneratedPlanResult } from '../../engine/planBuilder';
import { DAY_OF_WEEK_LABELS, type Exercise } from '../../types/domain';

/** What a suggested plan consists of, before anybody trains by it */
export function PlanPreview({ result, exercisesById }: { result: GeneratedPlanResult; exercisesById: Map<string, Exercise> }) {
  return (
    <div className="space-y-4">
      {result.schedulingNote && <div className="font-bold leading-snug">{result.schedulingNote}</div>}

      {result.missing.length > 0 && (
        <p className="leading-snug">
          Für {listDe(result.missing)} ist keine passende Übung dabei. Du kannst im Plan selbst eine hinzufügen.
        </p>
      )}

      <div className="grid grid-cols-1 gap-2.5">
        {result.days.map((day) => (
          <section key={day.id} className="tile px-4 pt-3.5 pb-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-x-3">
              <h2 className="flex items-center gap-2.5 cast text-[1.2rem]">
                <Disc size={28} />
                {day.name}
              </h2>
              <span className="text-ink-2">
                {day.defaultWeekday !== undefined && day.defaultWeekday !== null
                  ? DAY_OF_WEEK_LABELS[day.defaultWeekday]
                  : 'flexibel'}
                , etwa {estimateMinutes(day)} Minuten
              </span>
            </div>
            <ul className="space-y-1.5">
              {day.exercises.map((pe) => (
                <li key={pe.id} className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="min-w-0 break-words hyphens-auto">{exercisesById.get(pe.exerciseId)?.name ?? pe.exerciseId}</span>
                  <span className="tabular-nums ml-auto whitespace-nowrap">
                    <b>{pe.targetSets}</b>
                    <span className="text-ink-2"> × </span>
                    <b className="text-reps">
                      {pe.repMin} bis {pe.repMax}
                    </b>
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
