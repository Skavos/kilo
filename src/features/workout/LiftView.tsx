import { useRef, type CSSProperties } from 'react';
import { Glyph } from '../../design/Glyph';
import { splitName } from '../../design/rim';
import { SetDisc } from '../../design/SetDisc';
import { enteredValues } from '../../engine/entry';
import { formatKgDe, isAssisted } from '../../engine/progression';
import { useBottomBar } from '../../hooks/useBottomBar';
import type { ActiveWorkoutExerciseDraft, ActiveWorkoutSetDraft, Exercise } from '../../types/domain';
import { reasonLine, setName, weightStep } from './labels';
import { ListButton, NameButton, NumberRow, marksOf } from './parts';

interface LiftViewProps {
  draft: ActiveWorkoutExerciseDraft;
  set: ActiveWorkoutSetDraft;
  exercise: Exercise;
  note?: string;
  /** The exercise after this one */
  next?: string;
  /** Its last set is up: now one wants to know where to go next */
  isLastSet: boolean;
  recordIds: ReadonlySet<string>;
  held: boolean;
  onOpenExercise: () => void;
  onOpenList: () => void;
  onOpenNote: () => void;
  onEditSet: (setId: string) => void;
  onPickReps: (reps: number) => void;
  onOtherReps: () => void;
  onDone: () => void;
}

/** A comma is half as wide as a digit */
const widthOf = (text: string) => Math.max(2, text.replace(',', '').length + (text.includes(',') ? 0.5 : 0));

/** Before the set: what to lift. After it one tap on the big button, or first another number */
export function LiftView({
  draft,
  set,
  exercise,
  note,
  next,
  isLastSet,
  recordIds,
  held,
  onOpenExercise,
  onOpenList,
  onOpenNote,
  onEditSet,
  onPickReps,
  onOtherReps,
  onDone,
}: LiftViewProps) {
  const footRef = useRef<HTMLElement | null>(null);
  useBottomBar(footRef);

  const { weightKg, reps } = enteredValues(set);
  const name = setName(set, draft.sets);
  const marks = marksOf(draft.sets, set.setType, set.id, recordIds);
  const isBody = weightKg <= 0;
  const big = isBody ? String(reps) : formatKgDe(weightKg);
  const unit = isBody ? 'Wdh.' : isAssisted(exercise) ? 'kg Hilfe' : 'kg';
  const step = weightStep(set);
  const reason = reasonLine(draft, set);
  const first = Math.max(0, set.targetReps - 2);
  const isWarmup = set.setType === 'warmup';

  return (
    <>
      <div className="wo-main">
        <div>
          <NameButton name={exercise.name} onOpen={onOpenExercise} />
          {note && (
            <button type="button" onClick={onOpenNote} aria-label={`Notiz: ${note}. Ändern`} className="wo-note">
              <Glyph name="note" size="1.15em" />
              {note}
            </button>
          )}
          {draft.gripWarning && !draft.sets.some((s) => s.completed) && (
            <p className="wo-about pb-1">Braucht viel Griffkraft, und dein Sparring war hart.</p>
          )}
        </div>
        <button
          type="button"
          className={`wo-hero ${isBody ? 'is-body' : ''}`}
          style={{ '--n': widthOf(big) } as CSSProperties}
          onClick={() => onEditSet(set.id)}
          aria-label={`${big} ${isBody ? (reps === 1 ? 'Wiederholung' : 'Wiederholungen') : unit}${
            step === 0 ? '' : `, ${formatKgDe(Math.abs(step))} kg ${step > 0 ? 'mehr' : 'weniger'} als letztes Mal`
          }, ${name} von ${marks.length}. Ändern`}
        >
          <SetDisc sets={marks} />
          <span aria-hidden="true" className="wo-fig">
            {isWarmup ? (
              <span>
                <Glyph name="flame" size="0.85em" />
                Aufwärmen
              </span>
            ) : (
              step !== 0 && (
                <span>
                  <Glyph name={step > 0 ? 'up' : 'down'} size="0.85em" weight={3.2} className="-ml-[0.12em]" />
                  {formatKgDe(Math.abs(step))}
                </span>
              )
            )}
            <b>{big}</b>
            <span>
              {unit}
              <Glyph name="change" size="0.85em" weight={2.6} className="opacity-80" />
            </span>
          </span>
        </button>
        <NumberRow
          label="Geschaffte Wiederholungen"
          kind="reps"
          numbers={[0, 1, 2, 3, 4].map((i) => first + i)}
          value={reps}
          mark={{ value: set.targetReps, label: 'Ziel' }}
          word={(n) => (n === 1 ? 'Wiederholung' : 'Wiederholungen')}
          unit="Wdh."
          onPick={onPickReps}
          onOther={onOtherReps}
          otherLabel="Andere Zahl"
        />
        {reason ? (
          <p className="wo-below">{reason}</p>
        ) : (
          next && (
            <button type="button" onClick={onOpenList} className={`wo-below ${isLastSet ? '' : 'is-early'}`} aria-label={`Danach ${next}. Alle Übungen ansehen`}>
              Danach <b>{splitName(next).name}</b>
            </button>
          )
        )}
      </div>
      <footer ref={footRef} data-bottom-bar="" className="wo-foot">
        <ListButton onOpen={onOpenList} />
        <button
          type="button"
          onClick={onDone}
          aria-disabled={held || undefined}
          aria-label={`${name} eintragen`}
          className="btn-primary wo-go"
        >
          <Glyph name="check" size="1.35em" weight={3.2} />
          Eintragen
        </button>
      </footer>
    </>
  );
}
