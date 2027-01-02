import { Gain } from '../../components/Gain';
import { SetValue } from '../../components/SetValue';
import { Tick } from '../../components/Tick';
import { Glyph, type GlyphName } from '../../design/Glyph';
import { splitName } from '../../design/rim';
import type { SetMarkState } from '../../design/SetDisc';
import { enteredValues } from '../../engine/entry';
import { formatKgDe } from '../../engine/progression';
import { hasOpenWork } from '../../engine/workoutDraft';
import type { ActiveWorkoutExerciseDraft, ActiveWorkoutSetDraft } from '../../types/domain';
import { ReserveChoices } from './ReserveChoices';
import { setState, setValue } from './labels';

/** Too long for one line at full size */
const LONG = 16;

/** The exercise that is up. Tapping its name opens it in the list: its sets, and everything one can do with it */
export function NameButton({ name, onOpen }: { name: string; onOpen: () => void }) {
  const { name: short, device } = splitName(name);
  return (
    <h2>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${name}. Alle Übungen ansehen`}
        className={`wo-name cast ${short.length > LONG ? 'is-long' : ''}`}
      >
        {short}
        {device && <small> {device}</small>}
      </button>
    </h2>
  );
}

/** How far the workout is, one piece per exercise. Behind it are all of them */
export function WorkoutBar({
  exercises,
  currentId,
  recordIds,
  onOpen,
}: {
  exercises: ActiveWorkoutExerciseDraft[];
  currentId?: string;
  recordIds: ReadonlySet<string>;
  onOpen: () => void;
}) {
  const withWork = exercises.filter((e) => e.sets.some((s) => s.setType === 'work'));
  const all = withWork.flatMap((e) => e.sets.filter((s) => s.setType === 'work'));
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${all.filter((s) => s.completed).length} von ${all.length} Sätzen geschafft${recordIds.size > 0 ? `, ${recordIds.size === 1 ? 'ein Rekord' : `${recordIds.size} Rekorde`}` : ''}. Alle Übungen ansehen`}
      className="wo-bar"
    >
      {withWork.map((e) => (
        <i
          key={e.planDayExerciseId}
          className={
            !hasOpenWork(e) && e.sets.some((s) => s.completed) ? 'is-done' : e.planDayExerciseId === currentId ? 'is-now' : ''
          }
        />
      ))}
    </button>
  );
}

/** The sets of one kind as pieces of a rim: working sets, or the warm-ups while one is warming up */
export function marksOf(
  sets: readonly ActiveWorkoutSetDraft[],
  setType: ActiveWorkoutSetDraft['setType'],
  currentSetId?: string,
  recordIds?: ReadonlySet<string>
): SetMarkState[] {
  return sets
    .filter((s) => s.setType === setType)
    .map((s) =>
      s.completed ? (recordIds?.has(s.id) ? 'record' : 'done') : s.skipped ? 'skipped' : s.id === currentSetId ? 'now' : 'open'
    );
}

/** What was better about a set: „+1 Wdh.“, „+10 kg“, and gold only for a weight never lifted before */
export interface SetMark {
  isRecord: boolean;
  gain?: string;
}

/** One set that is done and its numbers, the whole line is the button */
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
  exercise: string;
  isHelp?: boolean;
  mark?: SetMark;
  onEdit: () => void;
}) {
  const values = enteredValues(set);
  const better = [mark?.isRecord && 'Rekord', mark?.gain].filter(Boolean).join(' ');
  return (
    <button
      type="button"
      onClick={onEdit}
      aria-label={`${exercise}, ${label}, ${setValue(values, true, isHelp)}, ${setState(set)}${better && `, ${better}`}. Ändern`}
      className="wo-line"
    >
      <Tick on={set.completed} />
      <SetValue {...values} isHelp={isHelp} />
      <Gain text={mark?.gain} isRecord={mark?.isRecord} />
      <Glyph name="open" size={19} />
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

interface NumberRowProps {
  label: string;
  kind: 'kg' | 'reps';
  /** Five of them, always in the same place. Everything else is behind the last key */
  numbers: readonly number[];
  value: number;
  /** Gets a point as long as another number is chosen, e.g. the goal */
  mark?: { value: number; label: string };
  /** „Wiederholungen“, read aloud with every number */
  word: (n: number) => string;
  unit: string;
  /** Kilos that are not simply the weight: „kg Hilfe“ */
  caption?: string;
  onPick: (n: number) => void;
  onOther: () => void;
  otherLabel: string;
}

/** Five numbers to tap and a key for all others, the same for weight and repetitions */
export function NumberRow({ label, kind, numbers, value, mark, word, unit, caption, onPick, onOther, otherLabel }: NumberRowProps) {
  const same = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  const isFar = !numbers.some((n) => same(n, value));
  const face = (n: number) => (
    <>
      <b>{formatKgDe(n)}</b>
      <small>{unit}</small>
    </>
  );
  return (
    <div role="group" aria-label={label} className={`wo-nums is-${kind}`}>
      {caption && <p className="col-span-full px-2 pt-1 pb-1 font-bold">{caption}</p>}
      {numbers.map((n) => {
        const isMark = mark !== undefined && same(n, mark.value);
        const isOn = same(n, value);
        return (
          <button
            key={n}
            type="button"
            aria-pressed={isOn}
            aria-label={`${formatKgDe(n)} ${word(n)}${isMark ? `, ${mark.label}` : ''}`}
            onClick={() => onPick(n)}
          >
            {isOn ? face(n) : <b>{formatKgDe(n)}</b>}
            {isMark && !isOn && <i className="wo-goal" />}
          </button>
        );
      })}
      <button
        type="button"
        aria-pressed={isFar}
        aria-label={`${isFar ? `${formatKgDe(value)} ${word(value)}. ` : ''}${otherLabel}`}
        onClick={onOther}
      >
        {isFar ? face(value) : <Glyph name="keys" size={22} />}
      </button>
    </div>
  );
}

/** The five numbers around one, without going below the smallest */
export function fiveAround(list: readonly number[], at: number): number[] {
  const i = list.findIndex((n) => Math.abs(n - at) < 1e-6);
  const from = Math.max(0, Math.min(i - 2, list.length - 5));
  return list.slice(from, from + 5);
}

/** „Alle Übungen“ next to the main action, near the thumb */
export function ListButton({ onOpen }: { onOpen: () => void }) {
  return <RoundButton glyph="list" label="Alle Übungen" onClick={onOpen} />;
}

export function RoundButton({
  glyph,
  label,
  onClick,
  pressed,
  expanded,
}: {
  glyph: GlyphName;
  label: string;
  onClick: () => void;
  pressed?: boolean;
  expanded?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} aria-label={label} aria-pressed={pressed} aria-expanded={expanded} className="btn-round">
      <Glyph name={glyph} size={23} weight={2.4} />
    </button>
  );
}

