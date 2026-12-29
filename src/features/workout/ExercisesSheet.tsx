import { useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { Grip } from '../../components/Grip';
import { Sheet } from '../../components/Sheet';
import { Swipe } from '../../components/Swipe';
import { Discs } from '../../design/Discs';
import { enteredValues } from '../../engine/entry';
import { hasOpenWork } from '../../engine/workoutDraft';
import { useDragOrder } from '../../hooks/useDragOrder';
import type { ActiveWorkoutExerciseDraft, ActiveWorkoutSetDraft } from '../../types/domain';
import { setName, setState, setValue } from './labels';

export interface ExerciseEntry {
  draft: ActiveWorkoutExerciseDraft;
  name: string;
  /** „Jetzt machen“, or „Später machen“ for the one that is up */
  move?: { label: string; warning?: string; onMove: () => void };
  /** What follows from it, once it is finished */
  promise?: string;
  /** Behind „Mehr“: what the numbers are based on */
  explanation: string;
  /** Rare things, in this order */
  more: { label: string; onDo: () => void }[];
  onSwap?: () => void;
  onAddSet: () => void;
}

interface ExercisesSheetProps {
  title: string;
  subtitle: string;
  entries: ExerciseEntry[];
  currentId?: string;
  onTick: (exerciseId: string, setId: string) => void;
  onEditSet: (exerciseId: string, setId: string) => void;
  onRemoveSet: (exerciseId: string, setId: string) => void;
  onReorder: (ids: string[]) => void;
  /** The gym of this workout and the way to throw it away */
  rare: ReactNode;
  footer: ReactNode;
  onClose: () => void;
}

/**
 * Everything about this workout behind one door: the bar or the name of the exercise. Closed rows say only which
 * exercises there are and how far they are. Tapping one unfolds it.
 */
export function ExercisesSheet({
  title,
  subtitle,
  entries,
  currentId,
  onTick,
  onEditSet,
  onRemoveSet,
  onReorder,
  rare,
  footer,
  onClose,
}: ExercisesSheetProps) {
  const [openId, setOpenId] = useState<string | null>(currentId ?? null);
  const [moreFor, setMoreFor] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const canMove = entries.filter((e) => hasOpenWork(e.draft)).length > 1;
  const { listRef, isMoving, heldIndex, rowStyle, grip } = useDragOrder<HTMLUListElement>(
    entries.map((e) => e.draft.planDayExerciseId),
    (ids, from, to) => {
      onReorder(ids);
      setSaid(`${entries[from].name}, Platz ${to + 1} von ${entries.length}`);
    }
  );

  return (
    <Sheet title={title} subtitle={subtitle} onClose={onClose} footer={footer} tall>
      <ul ref={listRef} className={`hub px-4 ${isMoving ? 'is-moving' : ''}`}>
        {entries.map((entry, index) => {
          const { draft, name } = entry;
          const id = draft.planDayExerciseId;
          const work = draft.sets.filter((s) => s.setType === 'work');
          const done = work.filter((s) => s.completed).length;
          const isOpen = hasOpenWork(draft);
          const unfolded = openId === id;
          const tags = [
            draft.exerciseId !== draft.plannedExerciseId ? 'getauscht' : null,
            draft.isAdHoc ? 'nur heute' : null,
          ].filter(Boolean);
          return (
            <li
              key={id}
              data-order-id={id}
              style={rowStyle(index)}
              className={heldIndex === index ? 'is-held-row' : ''}
              aria-label={name}
            >
              <div data-row-head="" className="flex items-center">
                <button
                  type="button"
                  aria-expanded={unfolded}
                  aria-label={`${name}, ${
                    isOpen ? `${id === currentId ? 'dran, ' : ''}${done} von ${work.length} Sätzen` : 'fertig'
                  }`}
                  onClick={() => {
                    setOpenId(unfolded ? null : id);
                    setMoreFor(null);
                  }}
                  className="plain flex-1 min-w-0 min-h-[58px] py-1.5 flex items-center justify-between gap-3 text-left leading-tight"
                >
                  <span className="min-w-0">
                    <b
                      className={`block text-[1.0625rem] break-words hyphens-auto ${
                        id === currentId ? 'font-bold' : isOpen ? 'font-semibold' : 'font-medium text-ink-2'
                      }`}
                    >
                      {name}
                    </b>
                    {tags.length > 0 && <span className="text-[0.875rem] text-ink-2">{tags.join(', ')}</span>}
                  </span>
                  <Discs sets={work.length} done={done} />
                </button>
                {canMove && isOpen && (
                  <Grip label={`${name} verschieben, Platz ${index + 1} von ${entries.length}`} {...grip(index)} />
                )}
              </div>

              {unfolded && (
                <div className="hub-body pb-4">
                  {entry.move && (
                    <button
                      type="button"
                      onClick={entry.move.onMove}
                      className="btn-secondary mb-1.5 w-full min-h-[52px] px-3 py-1.5 rounded-lg leading-tight"
                    >
                      {entry.move.label}
                      {entry.move.warning && (
                        <span className="block text-[0.875rem] font-normal text-ink-2">{entry.move.warning}</span>
                      )}
                    </button>
                  )}
                  <ol className="mb-2">
                    {draft.sets.map((set) => (
                      <li key={set.id} data-set-id={set.id}>
                        <SetItem
                          set={set}
                          name={setName(set, draft.sets)}
                          exercise={name}
                          onTick={() => onTick(id, set.id)}
                          onEdit={() => onEditSet(id, set.id)}
                          onRemove={() => onRemoveSet(id, set.id)}
                        />
                      </li>
                    ))}
                  </ol>
                  {entry.promise && <p className="mb-3 font-semibold tabular-nums">{entry.promise}</p>}
                  <div className="tiles">
                    {entry.onSwap && (
                      <button type="button" onClick={entry.onSwap}>
                        Ersetzen
                      </button>
                    )}
                    <button type="button" onClick={entry.onAddSet}>
                      Noch ein Satz
                    </button>
                    <button
                      type="button"
                      aria-expanded={moreFor === id}
                      onClick={() => setMoreFor((m) => (m === id ? null : id))}
                    >
                      Mehr
                    </button>
                  </div>
                  {moreFor === id && (
                    <div ref={(el) => el?.scrollIntoView({ block: 'nearest' })} className="pt-2">
                      <ul>
                        {entry.more.map((m) => (
                          <li key={m.label}>
                            <button
                              type="button"
                              onClick={() => {
                                setMoreFor(null);
                                m.onDo();
                              }}
                              className="w-full min-h-[52px] py-1.5 text-left font-semibold leading-snug"
                            >
                              {m.label}
                            </button>
                          </li>
                        ))}
                      </ul>
                      <p className="pt-1 text-[0.9375rem] leading-snug text-ink-2 tabular-nums">{entry.explanation}</p>
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {/* Room for „Rückgängig“ below the last row */}
      <div className="px-4 pt-4 pb-20">{rare}</div>
      <p role="status" className="sr-only">
        {said}
      </p>
    </Sheet>
  );
}

function SetItem({
  set,
  name,
  exercise,
  onTick,
  onEdit,
  onRemove,
}: {
  set: ActiveWorkoutSetDraft;
  name: string;
  exercise: string;
  onTick: () => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const values = enteredValues(set);
  return (
    <Swipe label="Löschen" onSwipe={onRemove}>
      <button
        type="button"
        role="checkbox"
        aria-checked={set.completed}
        aria-label={`${exercise}, ${name} geschafft`}
        onClick={onTick}
        className="plain -ml-2 w-12 h-[52px] shrink-0 grid place-items-center"
      >
        <i
          aria-hidden="true"
          className={`grid place-items-center w-7 h-7 rounded-full ${
            set.completed ? 'bg-wine text-white' : 'shadow-[inset_0_0_0_2px_var(--color-steel)]'
          }`}
        >
          {set.completed && <Check className="w-[18px] h-[18px]" strokeWidth={3.4} />}
        </i>
      </button>
      <button
        type="button"
        onClick={onEdit}
        aria-label={`${exercise}, ${name}, ${setValue(values, true)}, ${setState(set)}. Ändern`}
        className="plain flex-1 min-w-0 min-h-[52px] pl-1 flex flex-wrap items-center content-center justify-between gap-x-3 text-left tabular-nums"
      >
        <span>{name}</span>
        {set.skipped ? (
          <span className="text-ink-2">übersprungen</span>
        ) : (
          <b className="font-semibold text-[1.0625rem]">{setValue(values)}</b>
        )}
      </button>
    </Swipe>
  );
}
