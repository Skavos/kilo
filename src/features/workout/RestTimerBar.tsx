import { useLayoutEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import type { RestTimerState } from '../../hooks/useRestTimer';
import { ReserveChoices } from './ReserveChoices';

/** The set the big bottom button will complete (the one focus set of the workout). */
export interface FocusSetInfo {
  /** e.g. "Satz 2" or "Aufwärmsatz" */
  label: string;
  /** e.g. "140 kg × 11": exactly what will be saved */
  valueLabel: string;
  exerciseName: string;
}

/** The working set done last: its reserve can be added with one tap until the next set is done (optional). */
export interface ReservePromptInfo {
  setLabel: string;
  exerciseName: string;
  /** The next set belongs to another exercise: say which one is meant */
  otherExercise: boolean;
  value?: number;
}

interface RestTimerBarProps {
  timer: RestTimerState;
  /** Rest of the current exercise, used by the manual "Pause" button */
  restSec: number;
  focusSet: FocusSetInfo | null;
  onCompleteFocusSet: () => void;
  /** All working sets are done: the big button finishes the workout, at the same place */
  onFinish?: () => void;
  onStart: (sec: number, label?: string) => void;
  onAdjust: (deltaSec: number) => void;
  onSkip: () => void;
  reservePrompt?: ReservePromptInfo | null;
  onSetReserve?: (value: number | undefined) => void;
}

function formatTimerDisplay(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

// Rarely needed, so quieter than the reserve and the big button
const quiet = 'btn-text min-w-11 min-h-[48px] px-1.5 text-[min(0.9375rem,4.6vw)] font-medium tabular-nums';

/**
 * Bottom thumb zone of the active workout: the rest (when running) and one big "Satz fertig"
 * button that never changes its place (Fitts: large and close to the thumb).
 */
export function RestTimerBar({
  timer,
  restSec,
  focusSet,
  onCompleteFocusSet,
  onFinish,
  onStart,
  onAdjust,
  onSkip,
  reservePrompt,
  onSetReserve,
}: RestTimerBarProps) {
  const isActive = timer.isRunning || timer.justFinished;
  const left = timer.totalSec > 0 ? Math.max(0, Math.min(1, timer.remainingSec / timer.totalSec)) : 0;

  // Page padding and the undo banner follow the real height of this bar
  const barRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const root = document.documentElement;
    const update = () => root.style.setProperty('--bottom-bar-h', `${Math.round(el.offsetHeight)}px`);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty('--bottom-bar-h');
    };
  }, []);
  // Also before paint: the workout measures right after a set is done
  useLayoutEffect(() => {
    if (barRef.current) {
      document.documentElement.style.setProperty('--bottom-bar-h', `${Math.round(barRef.current.offsetHeight)}px`);
    }
  });

  // The finish button appears under a thumb that has just ticked the last set: ignore a double tap
  const canFinish = onFinish !== undefined;
  const finishSinceRef = useRef(0);
  useLayoutEffect(() => {
    if (canFinish) finishSinceRef.current = performance.now();
  }, [canFinish]);

  return (
    <div
      ref={barRef}
      role="region"
      data-bottom-bar=""
      aria-label={onFinish ? 'Training abschließen' : isActive ? 'Pause und nächster Satz' : 'Nächster Satz'}
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] z-30 bg-ground border-t border-line pb-safe"
    >
      {isActive && (
        <>
          {/* The rest as a steel bar that gets shorter */}
          <div aria-hidden="true" className="-mt-px h-[5px] bg-line">
            <div
              className="h-full bg-ink origin-left transition-transform duration-1000 ease-linear"
              style={{ transform: `scaleX(${left})` }}
            />
          </div>
          <div className="px-4 pt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div className="flex items-baseline gap-2 min-w-0">
              <span role="timer" className="cast text-[2.25rem] leading-none">
                {formatTimerDisplay(timer.remainingSec)}
              </span>
              {timer.justFinished && <span className="font-semibold">Pause vorbei</span>}
            </div>
            {timer.isRunning && (
              <div className="flex items-center gap-2 ml-auto -mr-1.5">
                <button type="button" onClick={() => onAdjust(-15)} aria-label="−15 Sekunden" className={quiet}>
                  −15
                </button>
                <button type="button" onClick={() => onAdjust(15)} aria-label="+15 Sekunden" className={quiet}>
                  +15
                </button>
                <button type="button" onClick={onSkip} aria-label="Pause überspringen" className={quiet}>
                  Überspringen
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {reservePrompt && onSetReserve && (
        <div className="px-4 pt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <p className="flex-[1_1_6rem] min-w-0 leading-tight">
            <span className="block font-semibold">In Reserve</span>
            <span className="block truncate text-[0.875rem] text-ink-2">
              {reservePrompt.setLabel}
              {reservePrompt.otherExercise && `, ${reservePrompt.exerciseName}`}
            </span>
          </p>
          <ReserveChoices
            label={`${reservePrompt.exerciseName}, ${reservePrompt.setLabel}: Wie viele Wiederholungen wären noch gegangen? Freiwillig`}
            value={reservePrompt.value}
            onChange={onSetReserve}
            className="flex-[2_1_12.5rem]"
          />
        </div>
      )}

      <div className="px-4 pt-3 flex flex-wrap items-stretch gap-2">
        {onFinish && (
          <button
            type="button"
            onClick={() => {
              if (performance.now() - finishSinceRef.current > 700) onFinish();
            }}
            className="flex-1 min-h-[60px] px-3.5 py-2 rounded-[3px] btn-primary text-left text-[1.0625rem]"
          >
            Training abschließen
          </button>
        )}
        {!isActive && !onFinish && (
          <button
            type="button"
            onClick={() => onStart(restSec, focusSet?.exerciseName)}
            aria-label="Pause starten"
            className="min-h-[60px] px-3 rounded-[3px] btn-secondary text-[0.9375rem] font-semibold"
          >
            Pause
          </button>
        )}
        {focusSet && !onFinish && (
          <button
            type="button"
            onClick={onCompleteFocusSet}
            aria-label={`${focusSet.label} fertig: ${focusSet.valueLabel}`}
            className="flex-[1_1_12.5rem] min-w-0 min-h-[60px] px-3.5 py-2 rounded-[3px] btn-primary flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-left"
          >
            <span className="inline-flex min-w-0 items-center gap-2 text-[1.0625rem] break-words hyphens-auto">
              <Check aria-hidden="true" className="w-5 h-5 shrink-0" strokeWidth={3} />
              {focusSet.label} fertig
            </span>
            <span className="text-[1.0625rem] tabular-nums whitespace-nowrap">{focusSet.valueLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
}
