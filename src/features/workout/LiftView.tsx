import { useRef, type CSSProperties } from 'react';
import { useBottomBar } from '../../hooks/useBottomBar';
import { enteredValues } from '../../engine/entry';
import { formatKgDe, isAssisted } from '../../engine/progression';
import type { ActiveWorkoutExerciseDraft, ActiveWorkoutSetDraft, Exercise } from '../../types/domain';
import { setName, whyLine } from './labels';
import { Arrow, NameButton, SetStrip } from './parts';

interface LiftViewProps {
  draft: ActiveWorkoutExerciseDraft;
  set: ActiveWorkoutSetDraft;
  exercise: Exercise;
  note?: string;
  held: boolean;
  onOpenList: () => void;
  onEditSet: (setId: string) => void;
  onPickReps: (reps: number) => void;
  onOtherReps: () => void;
  onDone: () => void;
}

/** A comma is half as wide as a digit */
const digits = (text: string) => text.replace(',', '').length + (text.includes(',') ? 0.5 : 0);

/** Before the set: what to lift. After it one tap on the big button, or first another number */
export function LiftView({
  draft,
  set,
  exercise,
  note,
  held,
  onOpenList,
  onEditSet,
  onPickReps,
  onOtherReps,
  onDone,
}: LiftViewProps) {
  const footRef = useRef<HTMLElement | null>(null);
  useBottomBar(footRef);

  const { weightKg, reps } = enteredValues(set);
  const name = setName(set, draft.sets);
  const why = whyLine(draft, set, exercise);
  const kg = formatKgDe(weightKg);
  const unit = isAssisted(exercise) ? 'kg Hilfe' : 'kg';
  // Five numbers around the goal, always in the same place. Everything else is behind the last key
  const first = Math.max(0, set.targetReps - 2);
  const near = [0, 1, 2, 3, 4].map((i) => first + i);
  const isFar = !near.includes(reps);

  return (
    <>
      <div className="wo-main">
        <NameButton name={exercise.name} onOpen={onOpenList} />
        {note && <p className="wo-about">{note}</p>}
        {draft.gripWarning && !draft.sets.some((s) => s.completed) && (
          <p className="wo-about">Braucht viel Griffkraft, und dein Sparring war hart.</p>
        )}
        <SetStrip sets={draft.sets} currentSetId={set.id} onEdit={onEditSet} />
        <div className="wo-hero">
          <button
            type="button"
            className="plain"
            style={{ '--n': Math.max(3, digits(kg)) } as CSSProperties}
            onClick={() => onEditSet(set.id)}
            aria-label={`${weightKg > 0 ? `${kg} ${unit}, ` : ''}${reps} ${reps === 1 ? 'Wiederholung' : 'Wiederholungen'}. Ändern`}
          >
            {weightKg > 0 && (
              <span className={`wo-kg ${unit === 'kg' ? '' : 'is-help'}`}>
                <b className="digits">{kg}</b>
                <span>{unit}</span>
                <Arrow />
              </span>
            )}
            <span className={`wo-reps ${weightKg > 0 ? '' : 'is-alone'}`}>
              {weightKg > 0 && (
                <span aria-hidden="true" className="wo-times">
                  ×
                </span>
              )}
              <b className="digits">{reps}</b>
              <span className="wo-word">{reps === 1 ? 'Wiederholung' : 'Wiederholungen'}</span>
              {weightKg === 0 && <Arrow />}
            </span>
          </button>
        </div>
        {why && (
          <p className="wo-why">
            {why.text}
            {why.strong && <b>{why.strong}</b>}
          </p>
        )}
      </div>
      <div className="wo-slot" />
      <footer ref={footRef} data-bottom-bar="" className="wo-foot">
        <div role="group" aria-label="Geschaffte Wiederholungen" className="wo-keys">
          {near.map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={n === reps}
              aria-label={`${n} ${n === 1 ? 'Wiederholung' : 'Wiederholungen'}${n === set.targetReps ? ', Ziel' : ''}`}
              onClick={() => onPickReps(n)}
              className={n === reps ? 'seg-on' : 'seg-off'}
            >
              <b>{n}</b>
              {n === set.targetReps && <small>Ziel</small>}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={isFar}
            aria-label={`${isFar ? `${reps} Wiederholungen. ` : ''}Andere Zahl`}
            onClick={onOtherReps}
            className={isFar ? 'seg-on' : 'seg-off'}
          >
            {isFar && <b>{reps}</b>}
            <small>Andere</small>
          </button>
        </div>
        <button type="button" onClick={onDone} aria-disabled={held || undefined} className="btn-primary wo-go">
          {name} eintragen
        </button>
      </footer>
    </>
  );
}
