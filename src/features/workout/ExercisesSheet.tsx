import { useState, type ReactNode } from 'react';
import { Grip } from '../../components/Grip';
import { SetValue } from '../../components/SetValue';
import { Sheet } from '../../components/Sheet';
import { Swipe } from '../../components/Swipe';
import { Tick } from '../../components/Tick';
import { Glyph, type GlyphName } from '../../design/Glyph';
import { splitName } from '../../design/rim';
import { SetRing } from '../../design/SetDisc';
import { enteredValues } from '../../engine/entry';
import { hasOpenWork } from '../../engine/workoutDraft';
import { useDragOrder } from '../../hooks/useDragOrder';
import type { ActiveWorkoutExerciseDraft, ActiveWorkoutSetDraft } from '../../types/domain';
import { loadText, setName, setState, setValue, weightStep } from './labels';
import { RoundButton, marksOf } from './parts';

export interface ExerciseEntry {
  draft: ActiveWorkoutExerciseDraft;
  name: string;
  isHelp: boolean;
  /** „Jetzt machen“, or „Später machen“ for the one that is up */
  move?: { when: 'now' | 'later'; warning?: string; onMove: () => void };
  /** What follows from it, once it is finished */
  promise?: string;
  /** Behind „Mehr“: what the numbers are based on */
  explanation: string;
  /** Rare things, in this order */
  more: { glyph: GlyphName; label: string; onDo: () => void }[];
  onSwap?: () => void;
  onAddSet: () => void;
}

interface ExercisesSheetProps {
  title: string;
  subtitle: string;
  entries: ExerciseEntry[];
  currentId?: string;
  currentSetId?: string;
  recordIds: ReadonlySet<string>;
  /** The exercise that was tapped. From the bar all of them are closed: the question is which one, not how */
  unfolded?: string;
  onTick: (exerciseId: string, setId: string) => void;
  onEditSet: (exerciseId: string, setId: string) => void;
  onRemoveSet: (exerciseId: string, setId: string) => void;
  onReorder: (ids: string[]) => void;
  onAdd: () => void;
  /** The gym of this workout and the way to throw it away */
  rare: ReactNode;
  footer: ReactNode;
  onClose: () => void;
}

/**
 * Everything about this workout behind one door. Closed rows answer what one looks for between two sets: which
 * exercises there are, how far each is and how much weight it takes. Tapping one unfolds it.
 */
export function ExercisesSheet({
  title,
  subtitle,
  entries,
  currentId,
  currentSetId,
  recordIds,
  unfolded,
  onTick,
  onEditSet,
  onRemoveSet,
  onReorder,
  onAdd,
  rare,
  footer,
  onClose,
}: ExercisesSheetProps) {
  const [openId, setOpenId] = useState<string | null>(unfolded ?? null);
  const [moreFor, setMoreFor] = useState<string | null>(null);
  const [isSorting, setIsSorting] = useState(false);
  const [said, setSaid] = useState('');
  const canMove = entries.filter((e) => hasOpenWork(e.draft)).length > 1;
  const sorts = isSorting && canMove;
  const { listRef, isMoving, heldIndex, rowStyle, grip } = useDragOrder<HTMLUListElement>(
    entries.map((e) => e.draft.planDayExerciseId),
    (ids, from, to) => {
      onReorder(ids);
      setSaid(`${entries[from].name}, Platz ${to + 1} von ${entries.length}`);
    }
  );

  return (
    <Sheet
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      footer={footer}
      tall
      actions={
        <>
          {canMove && (
            <RoundButton
              glyph={sorts ? 'check' : 'sort'}
              label={sorts ? 'Fertig geordnet' : 'Reihenfolge ändern'}
              pressed={sorts}
              onClick={() => {
                setIsSorting(!sorts);
                setOpenId(null);
              }}
            />
          )}
          <RoundButton glyph="plus" label="Übung hinzufügen" onClick={onAdd} />
        </>
      }
    >
      <ul ref={listRef} className={`hub grid grid-cols-1 gap-2 px-3.5 ${isMoving ? 'is-moving' : ''}`}>
        {entries.map((entry, index) => {
          const { draft, name, isHelp } = entry;
          const id = draft.planDayExerciseId;
          const work = draft.sets.filter((s) => s.setType === 'work');
          const done = work.filter((s) => s.completed).length;
          const isOpen = hasOpenWork(draft);
          const isCurrent = id === currentId && isOpen;
          const isUnfolded = openId === id && !sorts;
          const { name: short, device } = splitName(name);
          const about = [
            device,
            draft.exerciseId !== draft.plannedExerciseId ? 'ersetzt' : null,
            draft.isAdHoc ? 'nur heute' : null,
          ].filter(Boolean);
          const load = loadText(draft);
          // More than last time, as long as it still lies ahead
          const isMore = isOpen && !isHelp && work.some((s) => !s.completed && weightStep(s) > 0);
          return (
            <li
              key={id}
              data-order-id={id}
              style={rowStyle(index)}
              className={`${heldIndex === index ? 'is-held-row' : ''} ${isCurrent ? 'shadow-[inset_0_0_0_2px_var(--color-ink)]' : ''}`}
              aria-label={name}
            >
              <div data-row-head="" className={`flex items-center ${sorts && isOpen ? 'pr-4' : ''}`}>
                <button
                  type="button"
                  aria-expanded={isUnfolded}
                  aria-label={`${name}, ${isOpen ? `${isCurrent ? 'dran, ' : ''}${done} von ${work.length} Sätzen` : 'fertig'}${
                    load ? `, ${load}${isMore ? ', mehr als letztes Mal' : ''}` : ''
                  }`}
                  disabled={sorts}
                  onClick={() => {
                    setOpenId(isUnfolded ? null : id);
                    setMoreFor(null);
                  }}
                  className="flex-1 min-w-0 min-h-[62px] py-2 pl-3 pr-4 flex flex-wrap items-center gap-x-3 text-left leading-tight"
                >
                  {isOpen || done === 0 ? <SetRing sets={marksOf(draft.sets, 'work', isCurrent ? currentSetId : undefined, recordIds)} /> : <Tick on size={34} />}
                  <span className="flex-[1_1_6.5em] min-w-0">
                    <b className={`block text-[1.0625rem] break-words hyphens-auto ${isOpen ? '' : 'font-normal text-ink-2'}`}>{short}</b>
                    {about.length > 0 && <span className="text-[max(13px,0.875rem)] text-ink-2">{about.join(', ')}</span>}
                  </span>
                  <span className={`ml-auto flex items-center gap-1 font-bold ${isOpen ? (load.includes('Wdh.') ? 'text-reps' : 'text-kg') : 'font-normal text-ink-2'}`}>
                    {isMore && <Glyph name="up" size="0.95em" weight={3.2} />}
                    {load}
                  </span>
                </button>
                {sorts && isOpen && (
                  <Grip label={`${name} verschieben, Platz ${index + 1} von ${entries.length}`} {...grip(index)} />
                )}
              </div>

              {isUnfolded && (
                <div className="hub-body px-2.5 pb-2.5">
                  <div className="acts">
                    {entry.move && (
                      <button
                        type="button"
                        onClick={entry.move.onMove}
                        aria-label={entry.move.when === 'now' ? 'Jetzt machen' : 'Später machen'}
                      >
                        <Glyph name={entry.move.when === 'now' ? 'first' : 'later'} />
                        {entry.move.when === 'now' ? 'Jetzt' : 'Später'}
                      </button>
                    )}
                    {entry.onSwap && (
                      <button type="button" onClick={entry.onSwap}>
                        <Glyph name="swap" />
                        Ersetzen
                      </button>
                    )}
                    <button type="button" onClick={entry.onAddSet} aria-label="Noch ein Satz">
                      <Glyph name="plus" weight={2.6} />
                      Satz
                    </button>
                    <button
                      type="button"
                      aria-expanded={moreFor === id}
                      onClick={() => setMoreFor((m) => (m === id ? null : id))}
                    >
                      <Glyph name="more" />
                      Mehr
                    </button>
                  </div>
                  {entry.move?.warning && <p className="px-1.5 pt-2 text-ink-2 leading-snug">{entry.move.warning}</p>}
                  {moreFor === id && (
                    <div ref={(el) => el?.scrollIntoView({ block: 'nearest' })} className="pt-1.5">
                      <ul>
                        {entry.more.map((m) => (
                          <li key={m.label}>
                            <button
                              type="button"
                              onClick={() => {
                                setMoreFor(null);
                                m.onDo();
                              }}
                              className="w-full min-h-[48px] px-2 flex items-center gap-3 rounded-lg text-left font-bold leading-snug"
                            >
                              <Glyph name={m.glyph} size={20} className="text-ink-2" />
                              {m.label}
                            </button>
                          </li>
                        ))}
                      </ul>
                      <p className="px-2 pt-1 pb-2 leading-snug text-ink-2">{entry.explanation}</p>
                    </div>
                  )}
                  <ol className="pt-1.5">
                    {draft.sets.map((set) => (
                      <li key={set.id} data-set-id={set.id}>
                        <SetItem
                          set={set}
                          name={setName(set, draft.sets)}
                          exercise={name}
                          isHelp={isHelp}
                          isCurrent={set.id === currentSetId}
                          onTick={() => onTick(id, set.id)}
                          onEdit={() => onEditSet(id, set.id)}
                          onRemove={() => onRemoveSet(id, set.id)}
                        />
                      </li>
                    ))}
                  </ol>
                  {entry.promise && <p className="px-1.5 pt-1 pb-1.5 font-bold">{entry.promise}</p>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {/* Room for „Rückgängig“ below the last row */}
      <div className="px-3.5 pt-5 pb-20">{rare}</div>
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
  isHelp,
  isCurrent,
  onTick,
  onEdit,
  onRemove,
}: {
  set: ActiveWorkoutSetDraft;
  name: string;
  exercise: string;
  isHelp: boolean;
  isCurrent: boolean;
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
        className="w-12 h-[50px] shrink-0 grid place-items-center"
      >
        <Tick on={set.completed} />
      </button>
      <button
        type="button"
        onClick={onEdit}
        aria-label={`${exercise}, ${name}, ${setValue(values, true)}, ${setState(set)}. Ändern`}
        className="flex-1 min-w-0 min-h-[50px] pl-1 pr-1.5 flex flex-wrap items-center content-center justify-between gap-x-3 text-left"
      >
        <span className={isCurrent ? 'font-bold' : 'text-ink-2'}>{name}</span>
        {set.skipped ? (
          <span className="text-ink-2">übersprungen</span>
        ) : (
          <SetValue {...values} isHelp={isHelp} className="text-[1.125rem]" />
        )}
      </button>
    </Swipe>
  );
}
