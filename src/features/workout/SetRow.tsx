import { Check, Minus, Plus, Trash2 } from 'lucide-react';
import type { ActiveWorkoutSetDraft } from '../../types/domain';
import { revealRef } from '../../design/reveal';
import { RESERVE_CHOICES } from './RestTimerBar';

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
 * One set. Its number sits on the edge of a plate: coloured rim = to do, full colour = done.
 * Only the one next set gets a raised field and big steppers.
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
  const reserve =
    !isWarmup && set.rir !== undefined ? `noch ${set.rir === 3 ? '3+' : set.rir}` : null;
  // Last time's reserve stays in the calculation, but would only be noise here
  const prevMain =
    isWarmup || ['Warm-up', 'Aufwärmen', '—', 'Zusatzsatz'].includes(set.previousLabel)
      ? ''
      : set.previousLabel.split(' · ')[0];

  const input = `w-full min-h-[48px] px-1 rounded-[3px] text-center text-[1.1875rem] tabular-nums border-2 focus:border-ink focus:outline-none ${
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
          aria-label={`${setLabel}: Reserve eintragen oder löschen`}
          className="-ml-2 w-11 h-12 flex items-center justify-center"
        >
          <span
            className="flex items-center justify-center rounded-[3px] font-bold tabular-nums"
            style={{
              width: isWarmup ? 22 : 28,
              height: isWarmup ? 30 : 42,
              ...(isMenuOpen
                ? { background: 'var(--color-ink)', color: 'var(--color-ground)' }
                : set.completed
                  ? { background: 'var(--tag)', color: 'var(--on-tag)' }
                  : {
                      background: 'var(--color-ground)',
                      boxShadow: `inset 0 0 0 ${isWarmup ? 1.5 : 3}px ${isWarmup ? 'var(--color-steel)' : 'var(--tag)'}`,
                    }),
            }}
          >
            {set.setIndex}
          </span>
        </button>

        {showPrevious && (
          <div className="min-w-0 text-[0.875rem] leading-tight text-ink-2 tabular-nums">
            <div className="truncate">{prevMain}</div>
          </div>
        )}

        {showWeight && (
          <input
            type="text"
            inputMode="decimal"
            aria-label={`${setLabel}: Gewicht in kg`}
            value={set.weightKg.replace('.', ',')}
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
            onFocus={(e) => {
              onInteract();
              centerOnFocus(e.currentTarget);
            }}
            onChange={(e) => onUpdateField('reps', e.target.value)}
            className={input}
          />
          {reserve && (
            <div className="-mt-1.5 pb-1 text-center text-[0.8125rem] leading-none text-ink-2 tabular-nums">
              {reserve}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleComplete();
          }}
          aria-label={set.completed ? `${setLabel} wieder öffnen` : `${setLabel} abhaken`}
          aria-pressed={set.completed}
          className="w-12 h-12 -mr-1 justify-self-end flex items-center justify-center"
        >
          <span
            className={`w-9 h-9 rounded-[3px] flex items-center justify-center ${
              set.completed ? 'text-ink' : 'border-2 border-line-strong'
            }`}
          >
            {set.completed && <Check aria-hidden="true" className="w-6 h-6" strokeWidth={3} />}
          </span>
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
          {!isWarmup && (
            <>
              <p className="text-[0.9375rem] text-ink-2">Wie viele Wiederholungen wären noch gegangen?</p>
              <div role="group" aria-label={`Reserve für ${setLabel}`} className="mt-2 grid grid-cols-4 gap-1.5">
                {RESERVE_CHOICES.map((choice) => {
                  const active = set.rir === choice.value;
                  return (
                    <button
                      key={choice.label}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onSetReserve(active ? undefined : choice.value)}
                      className={`min-h-[48px] rounded-[3px] font-bold tabular-nums ${active ? 'seg-on' : 'seg-off'}`}
                    >
                      {choice.label}
                    </button>
                  );
                })}
              </div>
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
  const btn = 'flex-1 min-w-11 max-w-14 h-14 rounded-[3px] btn-secondary flex items-center justify-center active:bg-raised-2';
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
