import { Minus, Plus, Trash2 } from 'lucide-react';
import type { ActiveWorkoutSetDraft } from '../../types/domain';
import { revealRef } from '../../design/reveal';
import { enteredValues } from '../../engine/workoutDraft';
import { formatKgDe, weightGainLabel } from '../../engine/progression';
import { ReserveChoices, reserveLabel } from './ReserveChoices';
import { SetCheck } from './SetCheck';

interface SetRowProps {
  set: ActiveWorkoutSetDraft;
  gridCols: string;
  showWeight: boolean;
  showPrevious: boolean;
  isFocus: boolean;
  isMenuOpen: boolean;
  onToggleMenu: () => void;
  onInteract: () => void;
  onUpdateField: (field: 'weightKg' | 'reps', value: string) => void;
  onToggleComplete: () => void;
  onRemove: () => void;
  onStep: (field: 'weightKg' | 'reps', direction: 1 | -1) => void;
  onSetReserve: (value: number | undefined) => void;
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
  onUpdateField,
  onToggleComplete,
  onRemove,
  onStep,
  onSetReserve,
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

  const input = `w-full min-h-[48px] px-1 rounded-[3px] text-center text-[1.1875rem] tabular-nums border-2 placeholder:text-ink-3 focus:border-ink focus:outline-none ${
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
            value={set.weightKg.replace('.', ',')}
            placeholder={formatKgDe(set.targetWeightKg)}
            onFocus={(e) => {
              onInteract();
              centerOnFocus(e.currentTarget);
            }}
            onChange={(e) => onUpdateField('weightKg', e.target.value)}
            className={input}
          />
        )}

        <div>
          <input
            type="text"
            inputMode="numeric"
            aria-label={`${setLabel}: Wiederholungen`}
            value={set.reps}
            placeholder={String(set.targetReps)}
            onFocus={(e) => {
              onInteract();
              centerOnFocus(e.currentTarget);
            }}
            onChange={(e) => onUpdateField('reps', e.target.value)}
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
