import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
import type { ActiveWorkoutSetDraft } from '../../types/domain';
import { revealRef } from '../../design/reveal';
import { cleanInput, enteredValues, readEntry, type EntryField, type EntryIssue } from '../../engine/entry';
import { formatKgDe, weightGainLabel } from '../../engine/progression';
import { ReserveChoices, reserveLabel } from './ReserveChoices';
import { SetCheck } from './SetCheck';

/** Somebody who has not typed for this long is finished with the number */
const TYPING_PAUSE_MS = 1000;

interface SetRowProps {
  set: ActiveWorkoutSetDraft;
  gridCols: string;
  showWeight: boolean;
  showPrevious: boolean;
  isFocus: boolean;
  isMenuOpen: boolean;
  onToggleMenu: () => void;
  onInteract: () => void;
  /** What has to be settled about these numbers before they count */
  issueOf: (set: ActiveWorkoutSetDraft) => EntryIssue | undefined;
  /** This set was tapped with a surprising number and waits for a yes */
  isAsked: boolean;
  onUpdateField: (field: EntryField, value: string, confirmed?: boolean) => void;
  onToggleComplete: () => void;
  /** „Ja, 1300 kg“: the only way a number Kilo doubts comes to count */
  onConfirm: () => void;
  onRemove: () => void;
  onStep: (field: 'weightKg' | 'reps', direction: 1 | -1) => void;
  onSetReserve: (value: number | undefined) => void;
  /** Another weight than suggested was entered here: take it over for the open sets with one tap */
  offer?: { label: string; onTake: () => void };
}

/** Centers the focused input once the soft keyboard is open (no auto-select, no copy overlay). */
function centerOnFocus(el: HTMLElement) {
  window.setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 250);
}

/**
 * One set. Left: which one (number on the edge of a plate, never changes). Right: its state,
 * see SetCheck. Only the one next set gets a raised field and big steppers.
 */
export function SetRow({
  set,
  gridCols,
  showWeight,
  showPrevious,
  isFocus,
  isMenuOpen,
  onToggleMenu,
  onInteract,
  issueOf,
  isAsked,
  onUpdateField,
  onToggleComplete,
  onConfirm,
  onRemove,
  onStep,
  onSetReserve,
  offer,
}: SetRowProps) {
  const isWarmup = set.setType === 'warmup';
  const setLabel = isWarmup ? `Aufwärmsatz ${set.setIndex}` : `Satz ${set.setIndex}`;
  // Only a finished working set has a reserve to ask for
  const asksReserve = set.completed && !isWarmup;
  // Last time's reserve stays in the calculation, but would only be noise here
  const prevMain =
    isWarmup || ['Warm-up', 'Aufwärmen', '—', 'Zusatzsatz'].includes(set.previousLabel)
      ? ''
      : set.previousLabel.split(' · ')[0];

  // Follows the field: with − back to last time's weight, the mark is gone
  const gain =
    prevMain && !set.completed ? weightGainLabel(enteredValues(set).weightKg, set.previousWeightKg) : undefined;

  // A finished set keeps its stored numbers until somebody has finished typing: on the way to 1000
  // there is a 10, on the way to „62,5,5“ a 62,5. What stands here afterwards is what counts.
  const [typing, setTyping] = useState<{ field: EntryField; text: string } | null>(null);
  const [refused, setRefused] = useState<{ field: EntryField; text: string; issue: EntryIssue } | null>(null);
  const correct = (field: EntryField, raw: string) => {
    const text = cleanInput(field, raw);
    setTyping({ field, text });
    setRefused(null);
  };
  const typedIssue = typing ? issueOf({ ...set, [typing.field]: typing.text }) : undefined;
  const leave = () => {
    if (!typing) return;
    setRefused(typedIssue ? { ...typing, issue: typedIssue } : null);
    if (!typedIssue && typeof readEntry(typing.field, typing.text) === 'number' && typing.text !== set[typing.field]) {
      onUpdateField(typing.field, typing.text);
    }
    setTyping(null);
  };
  // Put away in the middle of it: what is typed so far and clear counts, as when leaving the field
  const leaveRef = useRef(leave);
  leaveRef.current = leave;
  useEffect(() => {
    const onHidden = () => document.visibilityState === 'hidden' && leaveRef.current();
    document.addEventListener('visibilitychange', onHidden);
    return () => document.removeEventListener('visibilitychange', onHidden);
  }, []);
  /** „Fertig“ on the keyboard */
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') e.currentTarget.blur();
  };
  // The keyboard can be put away without leaving the field: then it has to be said as well
  useEffect(() => {
    if (!typing || !typedIssue) return;
    const pause = window.setTimeout(() => setRefused({ ...typing, issue: typedIssue }), TYPING_PAUSE_MS);
    return () => window.clearTimeout(pause);
  }, [typing]);
  const shown = (field: EntryField) => (set.completed && typing?.field === field ? typing.text : set[field]);
  const change = (field: EntryField, raw: string) =>
    set.completed ? correct(field, raw) : onUpdateField(field, raw);

  const issue = set.completed ? undefined : issueOf(set);
  const hint = issue && (issue.kind === 'unclear' || isAsked) ? issue : undefined;
  const hintId = useId();
  const invalid = (field: EntryField) =>
    hint?.field === field ? { 'aria-invalid': true, 'aria-describedby': hintId } : {};

  // Not at every digit: „6“ on the way to „60“ is nothing to take over
  const [isSettled, setIsSettled] = useState(false);
  useEffect(() => {
    if (!offer) return setIsSettled(false);
    const pause = window.setTimeout(() => setIsSettled(true), TYPING_PAUSE_MS);
    return () => window.clearTimeout(pause);
  }, [offer?.label]);

  const input = `w-full min-h-[48px] px-1 rounded-[3px] text-center text-[1.1875rem] tabular-nums border-2 placeholder:text-ink-3 focus:border-ink focus:outline-none aria-invalid:border-ink ${
    set.completed
      ? 'bg-transparent border-transparent font-bold'
      : isFocus
        ? 'bg-ground border-line-strong font-bold'
        : 'bg-transparent border-line font-medium'
  }`;

  return (
    <div data-set-id={set.id} className={isFocus && !set.completed ? 'bg-raised py-2' : 'py-0.5'}>
      <div className={`grid ${gridCols} items-center gap-2 px-4`}>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleMenu();
          }}
          aria-expanded={isMenuOpen}
          aria-label={asksReserve ? `${setLabel}: Reserve eintragen oder löschen` : `${setLabel}: löschen`}
          className="-ml-2 w-11 h-12 flex items-center justify-center"
        >
          <span
            className="flex items-center justify-center rounded-[3px] font-bold tabular-nums"
            style={{
              width: isWarmup ? 22 : 28,
              height: isWarmup ? 30 : 42,
              ...(isMenuOpen
                ? { background: 'var(--color-ink)', color: 'var(--color-ground)' }
                : {
                    background: 'var(--color-ground)',
                    boxShadow: `inset 0 0 0 ${isWarmup ? 1.5 : 3}px ${isWarmup ? 'var(--color-steel)' : 'var(--tag)'}`,
                  }),
            }}
          >
            {set.setIndex}
          </span>
        </button>

        {/* Before the set: last time. After it: the reserve, because last time is settled then */}
        {asksReserve ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleMenu();
            }}
            aria-expanded={isMenuOpen}
            aria-label={
              set.rir === undefined
                ? `${setLabel}: Reserve eintragen`
                : `${setLabel}: ${reserveLabel(set.rir)} in Reserve, ändern`
            }
            className={`min-w-0 min-h-[48px] text-left text-[min(0.875rem,4.4vw)] leading-tight tabular-nums ${
              set.rir === undefined ? 'btn-text !text-ink-2' : 'font-bold'
            }`}
          >
            {set.rir === undefined ? 'Reserve' : `Reserve ${reserveLabel(set.rir)}`}
          </button>
        ) : (
          <div className="min-w-0 truncate text-[0.875rem] leading-tight text-ink-2 tabular-nums">
            {showPrevious && prevMain}
            {gain && (
              <span className="mt-0.5 block font-bold text-ink">
                {gain.replace(' kg', '')}
                {/* Very narrow phones: the number fits, and „kg“ is the column next to it */}
                <span className="max-[359px]:sr-only"> kg</span>
                <span className="sr-only"> mehr als letztes Mal</span>
              </span>
            )}
          </div>
        )}

        {showWeight && (
          <input
            type="text"
            inputMode="decimal"
            aria-label={`${setLabel}: Gewicht in kg`}
            value={shown('weightKg').replace('.', ',')}
            {...invalid('weightKg')}
            placeholder={formatKgDe(set.targetWeightKg)}
            onFocus={(e) => {
              onInteract();
              centerOnFocus(e.currentTarget);
            }}
            onChange={(e) => change('weightKg', e.target.value)}
            onKeyDown={onKeyDown}
            onBlur={leave}
            className={input}
          />
        )}

        <div>
          <input
            type="text"
            inputMode="numeric"
            aria-label={`${setLabel}: Wiederholungen`}
            value={shown('reps')}
            {...invalid('reps')}
            placeholder={String(set.targetReps)}
            onFocus={(e) => {
              onInteract();
              centerOnFocus(e.currentTarget);
            }}
            onChange={(e) => change('reps', e.target.value)}
            onKeyDown={onKeyDown}
            onBlur={leave}
            className={input}
          />
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleComplete();
          }}
          aria-label={set.completed ? `${setLabel} wieder öffnen` : `${setLabel} abhaken`}
          aria-pressed={set.completed}
          className="set-hit w-12 h-12 -mr-1.5 justify-self-end flex items-center justify-center rounded-full"
        >
          <SetCheck done={set.completed} isFocus={isFocus} />
        </button>
      </div>

      {hint && (
        <Question
          id={hintId}
          text={hint.text}
          yes={yesLabel(hint.field, set[hint.field])}
          // Never on the tick or the big button: an impatient second tap there would be a yes
          onYes={hint.kind === 'unlikely' ? onConfirm : undefined}
        />
      )}
      {set.completed && refused && (
        <Question
          text={`${refused.issue.text} Noch nicht geändert.`}
          yes={yesLabel(refused.field, refused.text)}
          onYes={
            refused.issue.kind === 'unlikely'
              ? () => {
                  onUpdateField(refused.field, refused.text, true);
                  setRefused(null);
                  setTyping(null);
                }
              : undefined
          }
        />
      )}

      {isFocus && !set.completed && (
        <div className="mt-2 px-4 grid grid-cols-2 gap-4">
          {showWeight ? (
            <Stepper unit="kg" setLabel={setLabel} onStep={(d) => onStep('weightKg', d)} />
          ) : (
            <span aria-hidden="true" />
          )}
          <Stepper unit="Wdh." setLabel={setLabel} onStep={(d) => onStep('reps', d)} />
        </div>
      )}

      {offer && (isSettled || set.completed) && (
        <div className="px-4">
          <button
            type="button"
            onClick={offer.onTake}
            className="btn-text min-h-[48px] py-2 text-left text-[0.9375rem] leading-snug tabular-nums"
          >
            {offer.label}
          </button>
        </div>
      )}

      {isMenuOpen && (
        <div ref={revealRef} onClick={(e) => e.stopPropagation()} className="mx-4 my-2 py-3 border-y border-line">
          {asksReserve && (
            <>
              <p className="text-[0.9375rem] text-ink-2">Wie viele Wiederholungen wären noch gegangen?</p>
              <ReserveChoices
                label={`Reserve für ${setLabel}`}
                value={set.rir}
                onChange={onSetReserve}
                className="mt-2"
              />
            </>
          )}
          <button
            type="button"
            onClick={onRemove}
            className="mt-1 min-h-[48px] inline-flex items-center gap-2 text-[0.9375rem] font-medium"
          >
            <Trash2 aria-hidden="true" className="w-[18px] h-[18px] text-ink-2" />
            {isWarmup ? 'Aufwärmsatz löschen' : 'Satz löschen'}
          </button>
        </div>
      )}
    </div>
  );
}

const yesLabel = (field: EntryField, text: string) => `Ja, ${text.replace('.', ',')} ${field === 'weightKg' ? 'kg' : 'Wdh.'}`;

/** Right at the field it is about */
function Question({ id, text, yes, onYes }: { id?: string; text: string; yes: string; onYes?: () => void }) {
  return (
    <div role="alert" className="mt-1.5 px-4 flex flex-wrap items-center gap-x-4 text-[0.9375rem] leading-snug tabular-nums">
      <p id={id} className="py-0.5">
        {text}
      </p>
      {onYes && (
        <button type="button" onClick={onYes} className="btn-text min-h-[48px]">
          {yes}
        </button>
      )}
    </div>
  );
}

/** Big − and + for the next set: adjust with a sweaty thumb, no keyboard needed. */
function Stepper({
  unit,
  setLabel,
  onStep,
}: {
  unit: 'kg' | 'Wdh.';
  setLabel: string;
  onStep: (direction: 1 | -1) => void;
}) {
  const what = unit === 'kg' ? 'Gewicht' : 'Wiederholungen';
  const btn = 'flex-1 min-w-[44px] max-w-14 h-14 rounded-[3px] btn-secondary flex items-center justify-center active:bg-raised-2';
  return (
    <div className="flex items-center justify-between gap-1">
      <button type="button" onClick={() => onStep(-1)} aria-label={`${setLabel}: ${what} weniger`} className={btn}>
        <Minus aria-hidden="true" className="w-6 h-6" strokeWidth={2.5} />
      </button>
      <span aria-hidden="true" className="min-w-0 truncate text-[0.9375rem] text-ink-2">
        {unit}
      </span>
      <button type="button" onClick={() => onStep(1)} aria-label={`${setLabel}: ${what} mehr`} className={btn}>
        <Plus aria-hidden="true" className="w-6 h-6" strokeWidth={2.5} />
      </button>
    </div>
  );
}
