import { useEffect, useState } from 'react';
import { Sheet } from '../../components/Sheet';
import { Glyph, type GlyphName } from '../../design/Glyph';
import { carryOver, type CarryOver } from '../../engine/carryOver';
import { changeSet, enteredValues, entryIssue, type EntryField, type SetChange } from '../../engine/entry';
import { listDe } from '../../engine/listDe';
import { formatKgDe, isAssisted, resolveDeviceWeightSpec, stepWeightKg, type DeviceWeightSpec } from '../../engine/progression';
import type { ActiveWorkoutExerciseDraft, ActiveWorkoutSetDraft, Exercise, GymProfile } from '../../types/domain';
import { setName, setValue, startIsReplaced } from './labels';
import { NumberRow, ReserveLine, RoundButton, fiveAround } from './parts';

interface SetSheetProps {
  draft: Pick<ActiveWorkoutExerciseDraft, 'sets' | 'progressionExplanation' | 'hasReason'>;
  set: ActiveWorkoutSetDraft;
  exercise: Exercise;
  gymProfile?: GymProfile;
  startWith?: EntryField;
  /** A promise: whether it could be stored. The sheet stays open until then */
  onChange: (change: SetChange, confirmed: EntryField[]) => void | Promise<boolean>;
  /** Only in a running workout. In a finished one the numbers are put right, nothing else */
  running?: {
    /** This set is up right now: nothing to jump to */
    isCurrent: boolean;
    onCarryOver: (change: SetChange, confirmed: EntryField[], offer: CarryOver) => void;
    onJump: () => void;
    onSkip: () => void;
    onReopen: () => void;
  };
  onRemove: () => void;
  onClose: () => void;
}

const same = (a: number, b: number) => Math.abs(a - b) < 1e-6;

/** Real weights of this machine around the one that stood there: they stay in place while choosing */
function weightsAround(at: number, spec: DeviceWeightSpec, mayBeNothing: boolean): number[] {
  const list = [at];
  for (const direction of [-1, 1] as const) {
    for (let i = 0; i < 4; i += 1) {
      const edge = direction < 0 ? list[0] : list[list.length - 1];
      const next = stepWeightKg(edge, direction, spec);
      if (same(next, edge) || (direction < 0 && next <= 0 && !mayBeNothing)) break;
      if (direction < 0) list.unshift(next);
      else list.push(next);
    }
  }
  return fiveAround(list, at);
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
const wordOf = (n: number) => (n === 1 ? 'Wiederholung' : 'Wiederholungen');

/** The numbers of one set. Nothing of it counts before the button at the bottom says so. */
export function SetSheet({
  draft,
  set,
  exercise,
  gymProfile,
  startWith,
  onChange,
  running,
  onRemove,
  onClose,
}: SetSheetProps) {
  // As it was when the sheet opened: the keys must not move because something else changed meanwhile
  const [was] = useState(() => ({ ...enteredValues(set), rir: set.rir }));
  const [now, setNow] = useState(was);
  /** Digits typed one by one, instead of choosing one of the five */
  const [pad, setPad] = useState<{ field: EntryField; typed: string } | null>(startWith ? { field: startWith, typed: '' } : null);
  const [isMore, setIsMore] = useState(false);
  const [confirmed, setConfirmed] = useState<EntryField[]>([]);
  const [failed, setFailed] = useState(false);

  const name = setName(set, draft.sets);
  const isWork = set.setType === 'work';
  const spec = resolveDeviceWeightSpec(exercise, gymProfile);
  /** With a real keyboard the digits go to what is open, otherwise to what one came for */
  const field: EntryField = pad?.field ?? (set.completed || was.weightKg <= 0 ? 'reps' : 'weightKg');
  const isWeight = field === 'weightKg';

  const put = (which: EntryField, value: number) => {
    setNow((n) => ({ ...n, [which]: value }));
    setConfirmed((list) => list.filter((f) => f !== which));
  };
  const change: SetChange = {
    ...(same(now.weightKg, was.weightKg) ? {} : { weightKg: String(now.weightKg) }),
    ...(now.reps === was.reps ? {} : { reps: String(now.reps) }),
    ...(now.rir === was.rir ? {} : { rir: now.rir }),
  };
  const sets = changeSet(draft.sets, set.id, change, confirmed);
  const issue = entryIssue(sets.find((s) => s.id === set.id) ?? set, sets, spec.maxWeightKg, running ? undefined : was);
  const offered = carryOver(sets, exercise, gymProfile);
  const offer = offered?.fromId === set.id ? offered : undefined;
  const isChanged = Object.keys(change).length > 0 || confirmed.length > 0;

  const save = async () => {
    const stored = onChange(change, confirmed);
    if (stored && (await stored) === false) return setFailed(true);
    onClose();
  };

  const press = (key: string) => {
    const old = pad?.typed ?? '';
    const next =
      key === 'back'
        ? old.slice(0, -1)
        : key === ',' && (old.includes(',') || !isWeight)
          ? old
          : `${old}${key}`.replace(/^,/, '0,').replace(/^0(\d)/, '$1').slice(0, isWeight ? 6 : 3);
    setPad({ field, typed: next });
    const value = next === '' ? was[field] : parseFloat(next.replace(',', '.'));
    put(field, Math.round(value * 100) / 100);
  };
  // With a real keyboard the digits go the same way
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === ',' || e.key === '.') press(',');
      else if (e.key === 'Backspace' && pad) press('back');
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const unit = isAssisted(exercise) ? 'kg Hilfe' : exercise.isBodyweight ? 'kg Zusatz' : 'kg';
  const [weights] = useState(() => weightsAround(was.weightKg, spec, exercise.isBodyweight));
  const firstReps = Math.max(0, was.reps - 2);
  const isReplaced = startIsReplaced(set);
  // What the number is measured by: the same set last time, and why it is another one today
  const before =
    isWork && !set.completed && set.previousWeightKg !== undefined && set.previousReps !== undefined
      ? setValue({ weightKg: set.previousWeightKg, reps: set.previousReps }, true, isAssisted(exercise))
      : undefined;
  const reason = isWork && !set.completed && draft.hasReason && !isReplaced ? draft.progressionExplanation : undefined;
  const suggestion = isWork && !same(set.targetWeightKg, was.weightKg) ? { value: set.targetWeightKg, label: 'Vorschlag' } : undefined;
  const others = isWork ? draft.sets.filter((s) => s.setType === 'work' && s.id !== set.id && !s.completed && !s.skipped) : [];
  // Into a set that is done one looks for its own numbers: the offer comes only once its weight is another one
  const offersOthers = running && others.length > 0 && was.weightKg > 0 && (!set.completed || offer);

  return (
    <Sheet
      title={name}
      subtitle={exercise.name}
      onClose={onClose}
      actions={
        <RoundButton glyph="more" label="Mehr zu diesem Satz" expanded={isMore} onClick={() => setIsMore((m) => !m)} />
      }
      footer={
        issue?.kind === 'unlikely' ? (
          <div role="alert">
            <p className="px-1 pb-2.5 font-bold leading-snug">{issue.text}</p>
            <button
              type="button"
              onClick={() => setConfirmed((list) => [...list, issue.field])}
              className="btn-secondary w-full min-h-[60px]"
            >
              Ja, {issue.field === 'weightKg' ? `${formatKgDe(now.weightKg)} kg` : `${now.reps} Wdh.`}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2">
            {failed && (
              <p role="alert" className="px-1 font-bold leading-snug">
                Noch nicht gespeichert. Ist der Speicher vom Handy voll?
              </p>
            )}
            {offersOthers && (
              <button
                type="button"
                disabled={!offer}
                onClick={() => {
                  if (offer) running.onCarryOver(change, confirmed, offer);
                  onClose();
                }}
                className="btn-secondary min-h-[54px]"
              >
                {offer?.label ?? `Auch für Satz ${listDe(others.map((s) => s.setIndex))}`}
              </button>
            )}
            <button
              type="button"
              disabled={!isChanged}
              onClick={() => void save()}
              aria-label={`${offersOthers ? 'Nur ' : ''}${name} ändern`}
              className="btn-primary"
            >
              <Glyph name="check" size={24} weight={3.2} />
              {offersOthers ? `Nur ${name}` : 'Ändern'}
            </button>
          </div>
        )
      }
    >
      <div className="wo-sheet px-3.5 pb-1 grid grid-cols-1 gap-2.5">
        {isMore && (
          <ul className="rows [--color-tile:var(--color-raised)] [--color-line:var(--color-raised-2)]">
            {running &&
              (set.completed ? (
                <Rare glyph="undo" label="Wieder öffnen" onDo={running.onReopen} />
              ) : (
                <>
                  {!running.isCurrent && (
                    <Rare glyph="first" label={set.skipped ? 'Doch machen' : 'Jetzt machen'} onDo={running.onJump} />
                  )}
                  {!set.skipped && <Rare glyph="skip" label="Überspringen" onDo={running.onSkip} />}
                </>
              ))}
            <Rare glyph="trash" label="Löschen" onDo={onRemove} />
          </ul>
        )}
        {(reason || before) && (
          <p className="px-1 leading-snug text-ink-2">
            {reason ?? (
              <>
                Letztes Mal <b className="text-ink whitespace-nowrap">{before}</b>
              </>
            )}
          </p>
        )}
        {pad ? (
          <div className={`pad grid-cols-3 ${isWeight ? 'is-kg' : 'is-reps'}`}>
            <p role="status" className="col-span-3 flex-row! gap-1.5 items-baseline! font-bold">
              <b className="digits text-[1.7em] text-ink">{pad.typed || formatKgDe(now[pad.field])}</b>
              {isWeight ? unit : 'Wdh.'}
            </p>
            {[...KEYS, isWeight ? ',' : '', '0', 'back'].map((key) =>
              key === '' ? (
                <span key="none" />
              ) : (
                <button
                  key={key}
                  type="button"
                  onClick={() => press(key)}
                  aria-label={key === 'back' ? 'Letzte Ziffer löschen' : key === ',' ? 'Komma' : undefined}
                  className="text-ink"
                >
                  {key === 'back' ? <Glyph name="erase" size={25} /> : key}
                </button>
              )
            )}
          </div>
        ) : (
          <>
            <NumberRow
              label="Gewicht"
              kind="kg"
              numbers={weights}
              value={now.weightKg}
              mark={suggestion}
              word={() => unit}
              unit="kg"
              caption={unit === 'kg' ? undefined : unit}
              onPick={(kg) => put('weightKg', kg)}
              onOther={() => setPad({ field: 'weightKg', typed: '' })}
              otherLabel="Anderes Gewicht"
            />
            <NumberRow
              label="Wiederholungen"
              kind="reps"
              numbers={[0, 1, 2, 3, 4].map((i) => firstReps + i)}
              value={now.reps}
              mark={{ value: set.targetReps, label: 'Ziel' }}
              word={wordOf}
              unit="Wdh."
              onPick={(n) => put('reps', n)}
              onOther={() => setPad({ field: 'reps', typed: '' })}
              otherLabel="Andere Wiederholungen"
            />
            {set.completed && isWork && (
              <ReserveLine label={`${exercise.name}, ${name}`} value={now.rir} onChange={(rir) => setNow((n) => ({ ...n, rir }))} />
            )}
          </>
        )}
        {pad && (
          <button type="button" onClick={() => setPad(null)} className="btn-secondary min-h-[48px]">
            <Glyph name="back" size={20} weight={2.6} />
            Beide Zahlen
          </button>
        )}
      </div>
    </Sheet>
  );
}

function Rare({ glyph, label, onDo }: { glyph: GlyphName; label: string; onDo: () => void }) {
  return (
    <li>
      <button type="button" onClick={onDo} className="row font-bold">
        <Glyph name={glyph} size={21} className="text-ink-2" />
        {label}
      </button>
    </li>
  );
}

/** Behind the key next to the five numbers: every number that can be meant, one tap and back */
export function RepsSheet({
  target,
  reps,
  onPick,
  onClose,
}: {
  target: number;
  reps: number;
  onPick: (reps: number) => void;
  onClose: () => void;
}) {
  const first = target > 18 ? target - 14 : 0;
  return (
    <Sheet title="Wie viele geschafft?" onClose={onClose}>
      <div className="px-3.5 pt-1 pb-4">
        <div role="group" aria-label="Wiederholungen" className="pad is-reps grid-cols-5">
          {Array.from({ length: 25 }, (_, i) => first + i).map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={n === reps}
              onClick={() => {
                onPick(n);
                onClose();
              }}
            >
              {n}
              {n === target && <small className="text-[0.8125rem]">Ziel</small>}
            </button>
          ))}
        </div>
      </div>
    </Sheet>
  );
}
