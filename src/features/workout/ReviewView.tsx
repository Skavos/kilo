import { useRef } from 'react';
import { useBottomBar } from '../../hooks/useBottomBar';
import { enteredValues } from '../../engine/entry';
import type { ActiveWorkoutExerciseDraft } from '../../types/domain';
import { setName, setState, setValue } from './labels';
import { ReserveLine, SetLine } from './parts';
import type { SetInHand } from './RestView';

interface ReviewViewProps {
  exercises: { draft: ActiveWorkoutExerciseDraft; name: string }[];
  last?: SetInHand;
  /** Working sets nobody has done or left out on purpose */
  openSets: number;
  /** Something of it was trained */
  anyDone: boolean;
  held: boolean;
  onEditSet: (exerciseId: string, setId: string) => void;
  onReserve: (value: number | undefined) => void;
  onGoOn?: () => void;
  onAddExercise: () => void;
  onFinish: () => void;
}

/** One look at everything that was entered, before it counts */
export function ReviewView({
  exercises,
  last,
  openSets,
  anyDone,
  held,
  onEditSet,
  onReserve,
  onGoOn,
  onAddExercise,
  onFinish,
}: ReviewViewProps) {
  const footRef = useRef<HTMLElement | null>(null);
  useBottomBar(footRef);
  const title =
    openSets === 1
      ? 'Ein Satz ist noch offen'
      : openSets > 1
        ? `${openSets} Sätze sind noch offen`
        : anyDone
          ? 'Alles eingetragen'
          : 'Noch nichts eingetragen';
  return (
    <>
      <div className="wo-main wo-review pb-16">
        <h2 className="cast text-[min(1.6em,7.4cqw)] leading-tight">{title}</h2>
        {last && (
          <section aria-label="Zuletzt eingetragen" className="mt-[0.5em]">
            <SetLine
              label={`${last.name}, ${setName(last.set, last.draft.sets)}`}
              set={last.set}
              isHelp={last.isHelp}
              onEdit={() => onEditSet(last.draft.planDayExerciseId, last.set.id)}
            />
            {last.set.setType === 'work' && (
              <ReserveLine
                label={`${last.name}, ${setName(last.set, last.draft.sets)}`}
                value={last.set.rir}
                onChange={onReserve}
              />
            )}
          </section>
        )}
        <ul className="mt-[1em]">
          {exercises.map(({ draft, name }) => (
            <li key={draft.planDayExerciseId} className="pb-[0.9em]">
              <h3 className="py-[0.45em] font-semibold leading-tight">{name}</h3>
              <div className="flex flex-wrap gap-1.5">
                {draft.sets.map((s) => {
                  const values = enteredValues(s);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      data-set-id={s.id}
                      onClick={() => onEditSet(draft.planDayExerciseId, s.id)}
                      aria-label={`${name}, ${setName(s, draft.sets)}, ${setValue(values, true)}, ${setState(s)}. Ändern`}
                      className={`min-h-[46px] px-[0.65em] rounded-md tabular-nums ${
                        s.completed ? 'bg-wine text-white font-bold' : 'bg-track'
                      } ${s.skipped ? 'text-ink-2 line-through' : ''}`}
                    >
                      {s.setType === 'warmup' && 'Aufw. '}
                      {setValue(values)}
                    </button>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>
        {exercises.length === 0 && (
          <button type="button" onClick={onAddExercise} className="btn-secondary min-h-[56px] w-full">
            Übung hinzufügen
          </button>
        )}
      </div>
      <footer ref={footRef} data-bottom-bar="" className="wo-foot">
        {onGoOn && (
          <button type="button" onClick={onGoOn} className="btn-secondary mb-2 w-full min-h-[60px]">
            Weiter trainieren
          </button>
        )}
        <button type="button" onClick={onFinish} aria-disabled={held || undefined} className="btn-primary wo-go">
          {anyDone ? 'Training abschließen' : 'Training verwerfen'}
        </button>
      </footer>
    </>
  );
}
