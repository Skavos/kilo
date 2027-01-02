import { useRef } from 'react';
import { ExerciseName } from '../../components/ExerciseName';
import { SetChip } from '../../components/SetChip';
import { Glyph } from '../../design/Glyph';
import { splitName } from '../../design/rim';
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
      <div className="wo-main pb-16">
        <h2 className="cast pt-1 text-[min(1.75em,8cqw)] leading-tight">{title}</h2>
        {last && (
          <section aria-label="Zuletzt eingetragen" className="tile px-3.5 pt-2.5 pb-2">
            <p className="font-bold">{splitName(last.name).name}</p>
            <SetLine
              label={setName(last.set, last.draft.sets)}
              exercise={last.name}
              set={last.set}
              isHelp={last.isHelp}
              onEdit={() => onEditSet(last.draft.planDayExerciseId, last.set.id)}
            />
            {last.set.setType === 'work' && (
              <div className="pb-1.5 [--choice-bg:var(--color-raised)]">
                <ReserveLine label={`${last.name}, ${setName(last.set, last.draft.sets)}`} value={last.set.rir} onChange={onReserve} />
              </div>
            )}
          </section>
        )}
        {exercises.length > 0 && (
          <ul className="rows">
            {exercises.map(({ draft, name }) => (
              <li key={draft.planDayExerciseId} className="px-4 pt-3 pb-3.5">
                <h3 className="pb-2 leading-tight">
                  <ExerciseName name={name} />
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {draft.sets.map((s) => {
                    const values = enteredValues(s);
                    return (
                      <SetChip
                        key={s.id}
                        setId={s.id}
                        label={`${name}, ${setName(s, draft.sets)}, ${setValue(values, true)}, ${setState(s)}. Ändern`}
                        {...values}
                        rir={s.rir}
                        isWarmup={s.setType === 'warmup'}
                        state={s.completed ? 'done' : s.skipped ? 'skipped' : 'open'}
                        onEdit={() => onEditSet(draft.planDayExerciseId, s.id)}
                      />
                    );
                  })}
                </div>
              </li>
            ))}
          </ul>
        )}
        {exercises.length === 0 && (
          <button type="button" onClick={onAddExercise} className="btn-secondary w-full">
            <Glyph name="plus" size={20} weight={2.6} />
            Übung hinzufügen
          </button>
        )}
      </div>
      <footer ref={footRef} data-bottom-bar="" className="wo-foot flex-col gap-2!">
        {onGoOn && (
          <button type="button" onClick={onGoOn} className="btn-secondary w-full min-h-[56px]">
            Weiter trainieren
          </button>
        )}
        <button type="button" onClick={onFinish} aria-disabled={held || undefined} className="btn-primary wo-go w-full flex-none!">
          <Glyph name={anyDone ? 'flag' : 'trash'} size={22} />
          {anyDone ? 'Training abschließen' : 'Training verwerfen'}
        </button>
      </footer>
    </>
  );
}
