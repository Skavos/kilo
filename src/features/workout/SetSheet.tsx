import { useEffect, useState } from 'react';
import { Delete } from 'lucide-react';
import { Sheet } from '../../components/Sheet';
import { carryOver, type CarryOver } from '../../engine/carryOver';
import { changeSet, enteredValues, entryIssue, type EntryField, type SetChange } from '../../engine/entry';
import { listDe } from '../../engine/listDe';
import { formatKgDe, isAssisted, resolveDeviceWeightSpec, stepWeightKg, type DeviceWeightSpec } from '../../engine/progression';
import type { ActiveWorkoutExerciseDraft, ActiveWorkoutSetDraft, Exercise, GymProfile } from '../../types/domain';
import { setName, startIsReplaced } from './labels';
import { ReserveLine } from './parts';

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
function weightChoices(around: number, spec: DeviceWeightSpec, mayBeNothing: boolean): number[] {
  const list = [around];
  for (const direction of [-1, 1] as const) {
    const wanted = direction < 0 ? 5 : 8;
    while (list.length < wanted) {
      const edge = direction < 0 ? list[0] : list[list.length - 1];
      const next = stepWeightKg(edge, direction, spec);
      if (same(next, edge) || (direction < 0 && next <= 0 && !mayBeNothing)) break;
      if (direction < 0) list.unshift(next);
      else list.push(next);
    }
  }
  return list;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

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
  const [field, setField] = useState<EntryField>(startWith ?? (set.completed || was.weightKg <= 0 ? 'reps' : 'weightKg'));
  const [now, setNow] = useState(was);
  /** Digits typed one by one, instead of choosing a number */
  const [typed, setTyped] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<EntryField[]>([]);
  const [failed, setFailed] = useState(false);

  const name = setName(set, draft.sets);
  const isWork = set.setType === 'work';
  const spec = resolveDeviceWeightSpec(exercise, gymProfile);
  const isWeight = field === 'weightKg';

  const put = (which: EntryField, value: number) => {
    setNow((n) => ({ ...n, [which]: value }));
    setConfirmed((list) => list.filter((f) => f !== which));
  };
  const show = (which: EntryField) => {
    setField(which);
    setTyped(null);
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
  const others = isWork ? draft.sets.filter((s) => s.setType === 'work' && s.id !== set.id && !s.completed && !s.skipped) : [];
  const isChanged = Object.keys(change).length > 0 || confirmed.length > 0;

  const save = async () => {
    const stored = onChange(change, confirmed);
    if (stored && (await stored) === false) return setFailed(true);
    onClose();
  };

  const press = (key: string) => {
    const old = typed ?? '';
    const next =
      key === 'back'
        ? old.slice(0, -1)
        : key === ',' && (old.includes(',') || !isWeight)
          ? old
          : `${old}${key}`.replace(/^,/, '0,').replace(/^0(\d)/, '$1').slice(0, isWeight ? 6 : 3);
    setTyped(next);
    const value = next === '' ? was[field] : parseFloat(next.replace(',', '.'));
    put(field, Math.round(value * 100) / 100);
  };
  // With a real keyboard the digits go the same way
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === ',' || e.key === '.') press(',');
      else if (e.key === 'Backspace' && typed !== null) press('back');
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const weights = weightChoices(was.weightKg, spec, exercise.isBodyweight);
  const firstReps = was.reps > 16 ? was.reps - 12 : 0;

  const fields: { field: EntryField; value: string; unit: string }[] = [
    { field: 'weightKg', value: formatKgDe(now.weightKg), unit: isAssisted(exercise) ? 'kg Hilfe' : exercise.isBodyweight ? 'kg Zusatz' : 'kg' },
    { field: 'reps', value: String(now.reps), unit: now.reps === 1 ? 'Wiederholung' : 'Wiederholungen' },
  ];

  return (
    <Sheet
      title={name}
      subtitle={exercise.name}
      onClose={onClose}
      footer={
        issue?.kind === 'unlikely' ? (
          <div role="alert">
            <p className="pb-2 font-semibold leading-snug">{issue.text}</p>
            <button
              type="button"
              onClick={() => setConfirmed((list) => [...list, issue.field])}
              className="btn-secondary mb-1 w-full min-h-[60px]"
            >
              Ja, {issue.field === 'weightKg' ? `${formatKgDe(now.weightKg)} kg` : `${now.reps} Wdh.`}
            </button>
          </div>
        ) : (
          <div className="grid gap-2 pb-1">
            {failed && (
              <p role="alert" className="font-semibold leading-snug">
                Noch nicht gespeichert. Ist der Speicher vom Handy voll?
              </p>
            )}
            {running && isWeight && others.length > 0 && (
              <button
                type="button"
                disabled={!offer}
                onClick={() => {
                  if (offer) running.onCarryOver(change, confirmed, offer);
                  onClose();
                }}
                className="btn-secondary min-h-[56px] px-3 py-1.5 leading-snug tabular-nums"
              >
                {offer?.label ?? `Auch für Satz ${listDe(others.map((s) => s.setIndex))}`}
              </button>
            )}
            <button
              type="button"
              disabled={!isChanged}
              onClick={() => void save()}
              className="btn-primary min-h-[60px] px-3 text-[1.0625rem]"
            >
              {isWeight && others.length > 0 ? 'Nur ' : ''}
              {name} ändern
            </button>
          </div>
        )
      }
    >
      <div className="px-4">
        {running ? (
          <div className="tiles pt-1">
            {set.completed ? (
              <button type="button" onClick={running.onReopen}>
                Wieder öffnen
              </button>
            ) : (
              <>
                {!running.isCurrent && (
                  <button type="button" onClick={running.onJump}>
                    {set.skipped ? 'Doch machen' : 'Jetzt machen'}
                  </button>
                )}
                {!set.skipped && (
                  <button type="button" onClick={running.onSkip}>
                    Überspringen
                  </button>
                )}
              </>
            )}
            <button type="button" onClick={onRemove}>
              Löschen
            </button>
          </div>
        ) : (
          // The same word in the same place as during the workout, but small: it is not what one came for
          <button type="button" onClick={onRemove} className="btn-text min-h-[44px]">
            Löschen
          </button>
        )}

        {isWork && !set.completed && draft.hasReason && !startIsReplaced(set) && (
          <p className="mt-3 text-[0.9375rem] leading-snug text-ink-2">{draft.progressionExplanation}</p>
        )}

        <div className="mt-2 grid grid-cols-2 gap-1">
          {fields.map((f) => (
            <button
              key={f.field}
              type="button"
              aria-pressed={f.field === field}
              aria-label={`${f.field === 'weightKg' ? 'Gewicht' : 'Wiederholungen'}: ${f.value}`}
              onClick={() => show(f.field)}
              className={`min-w-0 min-h-[64px] px-3 py-2 rounded-lg text-left leading-tight ${
                f.field === field ? 'bg-raised' : 'text-ink-2'
              }`}
            >
              <b className="digits block text-[min(1.9rem,9cqw)] leading-none">{f.value}</b>
              <span className="text-[min(0.9375rem,4vw)]">{f.unit}</span>
            </button>
          ))}
        </div>

        <div className="mt-1.5">
          {typed !== null ? (
            <div className="pad grid-cols-3">
              {[...KEYS, isWeight ? ',' : '', '0', 'back'].map((key) =>
                key === '' ? (
                  <span key="none" />
                ) : (
                  <button
                    key={key}
                    type="button"
                    onClick={() => press(key)}
                    aria-label={key === 'back' ? 'Letzte Ziffer löschen' : key === ',' ? 'Komma' : undefined}
                    className="min-h-[54px]"
                  >
                    {key === 'back' ? <Delete aria-hidden="true" className="w-6 h-6" /> : key}
                  </button>
                )
              )}
            </div>
          ) : isWeight ? (
            <div role="group" aria-label="Gewicht" className="pad grid-cols-3">
              {weights.map((kg) => {
                const note =
                  isWork && set.previousWeightKg !== undefined && same(kg, set.previousWeightKg)
                    ? 'letztes Mal'
                    : isWork && same(kg, set.targetWeightKg) && !same(kg, was.weightKg)
                      ? 'Vorschlag'
                      : undefined;
                return (
                  <button
                    key={kg}
                    type="button"
                    aria-pressed={same(kg, now.weightKg)}
                    onClick={() => put('weightKg', kg)}
                    className="min-h-[58px]"
                  >
                    {formatKgDe(kg)}
                    {note && <small className="text-[0.8125rem] font-medium">{note}</small>}
                  </button>
                );
              })}
              <button type="button" onClick={() => setTyped('')} className="min-h-[58px]">
                <span className="text-[0.9375rem] font-medium">Andere</span>
              </button>
            </div>
          ) : (
            <div role="group" aria-label="Wiederholungen" className="pad grid-cols-5">
              {Array.from({ length: 19 }, (_, i) => firstReps + i).map((n) => (
                <button key={n} type="button" aria-pressed={n === now.reps} onClick={() => put('reps', n)}>
                  {n}
                </button>
              ))}
              <button type="button" onClick={() => setTyped('')}>
                <span className="text-[0.875rem] font-medium">Andere</span>
              </button>
            </div>
          )}
        </div>
        {typed !== null && (
          <div className="tiles mt-1.5">
            <button type="button" onClick={() => setTyped(null)}>
              Zahlen zeigen
            </button>
          </div>
        )}
        {set.completed && isWork && typed === null && (
          <div className="mt-3">
            <ReserveLine label={`${exercise.name}, ${name}`} value={now.rir} onChange={(rir) => setNow((n) => ({ ...n, rir }))} />
          </div>
        )}
      </div>
    </Sheet>
  );
}

/** „Andere“ below the five numbers: every number that can be meant, one tap and back */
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
      <div className="px-4 pt-1 pb-4">
        <div role="group" aria-label="Wiederholungen" className="pad grid-cols-5">
          {Array.from({ length: 25 }, (_, i) => first + i).map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={n === reps}
              onClick={() => {
                onPick(n);
                onClose();
              }}
              className="min-h-[54px]"
            >
              {n}
              {n === target && <small className="text-[0.8125rem] font-medium">Ziel</small>}
            </button>
          ))}
        </div>
      </div>
    </Sheet>
  );
}
