import type { ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { enteredValues } from '../../engine/entry';
import type { ActiveWorkoutExerciseDraft, ActiveWorkoutSetDraft } from '../../types/domain';
import { ReserveChoices } from './ReserveChoices';
import { setName, setState, setValue } from './labels';

/** Tapping this opens something */
export function Arrow() {
  return <ChevronDown aria-hidden="true" className="wo-arrow" strokeWidth={2.6} />;
}

/** Too long for one line at full size */
const LONG = 22;

/** The exercise that is up. Tapping its name opens the list of all, like the bar above it */
export function NameButton({ name, level = 2, onOpen }: { name: string; level?: 1 | 2; onOpen: () => void }) {
  const Heading = level === 1 ? 'h1' : 'h2';
  const words = name.split(' ');
  return (
    <Heading>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${name}. Alle Übungen ansehen`}
        className={`wo-name cast ${name.length > LONG ? 'is-long' : ''}`}
      >
        {words.slice(0, -1).join(' ')}{' '}
        <span className="whitespace-nowrap">
          {words.at(-1)}
          <Arrow />
        </span>
      </button>
    </Heading>
  );
}

/** The bar of this workout, from one edge of the screen to the other: every plate is a set, every pack an exercise */
export function WorkoutBar({
  exercises,
  currentId,
  currentSetId,
  freshId,
  recordIds,
  onOpen,
}: {
  exercises: ActiveWorkoutExerciseDraft[];
  currentId?: string;
  currentSetId?: string;
  /** Done a moment ago: this plate slides on */
  freshId?: string;
  /** Heavier than ever before: these plates are golden */
  recordIds: ReadonlySet<string>;
  onOpen: () => void;
}) {
  const packs = exercises
    .map((e) => ({ id: e.planDayExerciseId, sets: e.sets.filter((s) => s.setType === 'work') }))
    .filter((p) => p.sets.length > 0);
  const all = packs.flatMap((p) => p.sets);
  // While warming up it is the first working set that is coming up
  const pack = packs.find((p) => p.id === currentId)?.sets;
  const nowId = pack?.find((s) => s.id === currentSetId)?.id ?? pack?.find((s) => !s.completed && !s.skipped)?.id;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${all.filter((s) => s.completed).length} von ${all.length} Sätzen geschafft${recordIds.size > 0 ? `, ${recordIds.size === 1 ? 'ein Rekord' : `${recordIds.size} Rekorde`}` : ''}. Alle Übungen ansehen`}
      className="wo-bar plain"
    >
      {packs.map((p) => (
        <span key={p.id} style={{ '--n': p.sets.length } as React.CSSProperties}>
          {p.sets.map((s) => (
            <i
              key={s.id}
              className={`${s.completed ? (recordIds.has(s.id) ? 'is-record' : 'is-done') : s.skipped ? 'is-skipped' : s.id === nowId ? 'is-now' : ''} ${
                s.id === freshId ? 'is-fresh' : ''
              }`}
            />
          ))}
        </span>
      ))}
    </button>
  );
}

/** What was better about a set: „+1 Wdh.“, „+10 kg“, and gold only for a weight never lifted before */
export interface SetMark {
  isRecord: boolean;
  gain?: string;
}

/** One set and its numbers, the whole line is the button */
export function SetLine({
  label,
  set,
  exercise,
  isHelp,
  mark,
  onEdit,
}: {
  label: string;
  set: ActiveWorkoutSetDraft;
  /** Said as well where the label does not name it */
  exercise?: string;
  isHelp?: boolean;
  mark?: SetMark;
  onEdit: () => void;
}) {
  const value = setValue(enteredValues(set), !set.completed, isHelp);
  const better = [mark?.isRecord && 'Rekord', mark?.gain].filter(Boolean).join(' ');
  return (
    <button
      type="button"
      onClick={onEdit}
      aria-label={`${exercise ? `${exercise}, ` : ''}${label}, ${value}, ${setState(set)}${better && `, ${better}`}. Ändern`}
      className="wo-line plain"
    >
      {set.completed && (
        <i className="wo-ok">
          <Check aria-hidden="true" className="w-[17px] h-[17px]" strokeWidth={3.6} />
        </i>
      )}
      <span>
        {label}
        {better && <strong className={mark?.isRecord ? 'text-gold' : ''}>{better}</strong>}
      </span>
      <b className="cast">
        {value}
        <Arrow />
      </b>
    </button>
  );
}

/** What else would have been possible: one tap, never asked for, always for the set entered last */
export function ReserveLine({
  label,
  value,
  onChange,
}: {
  label: string;
  value?: number;
  onChange: (value: number | undefined) => void;
}) {
  return (
    <div className="wo-reserve">
      <p aria-hidden="true">In Reserve</p>
      <ReserveChoices
        label={`${label}: Wie viele Wiederholungen wären noch gegangen? Freiwillig`}
        value={value}
        onChange={onChange}
      />
    </div>
  );
}

/** The sets of one exercise in a row. During the warm-up it is the warm-up that counts */
export function SetStrip({
  sets,
  currentSetId,
  onEdit,
}: {
  sets: ActiveWorkoutSetDraft[];
  currentSetId: string;
  onEdit: (setId: string) => void;
}) {
  const work = sets.filter((s) => s.setType === 'work');
  const now = sets.find((s) => s.id === currentSetId);
  const shown = now?.setType === 'work' || work.some((s) => s.completed) ? work : sets.filter((s) => s.setType === 'warmup');
  return (
    <div role="group" aria-label="Sätze dieser Übung" className="wo-sets">
      {shown.map((set, i) => {
        const isNow = set.id === currentSetId;
        const values = enteredValues(set);
        const name = setName(set, sets);
        const before = shown[i - 1];
        const short = String(set.setIndex);
        let text: ReactNode = isNow ? name : short;
        if (set.completed) {
          text = (
            <>
              <Check aria-hidden="true" className="w-[15px] h-[15px] shrink-0" strokeWidth={3.4} />
              {setValue(values)}
            </>
          );
        } else if (set.skipped) {
          text = <s>{short}</s>;
        } else if (!isNow && before && enteredValues(before).weightKg !== values.weightKg) {
          // Another weight than the set before: worth knowing before it is up
          text = (
            <>
              <small>{short}</small>
              {setValue(values, true).split('\u00a0×')[0]}
            </>
          );
        }
        return (
          <button
            key={set.id}
            type="button"
            data-set-id={set.id}
            aria-current={isNow ? 'step' : undefined}
            onClick={() => onEdit(set.id)}
            aria-label={`${name}, ${setValue(values, true)}, ${isNow ? 'dran' : setState(set)}. Ändern`}
            className={set.completed ? 'is-done' : isNow ? 'is-now' : ''}
          >
            {text}
          </button>
        );
      })}
    </div>
  );
}
