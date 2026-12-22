import { useLayoutEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import type { RestTimerState } from '../../hooks/useRestTimer';

/** The set the big bottom button will complete (the one focus set of the workout). */
export interface FocusSetInfo {
  /** e.g. "Satz 2" or "Aufwärmsatz" */
  label: string;
  /** e.g. "140 kg × 11": exactly what will be saved */
  valueLabel: string;
  exerciseName: string;
}

/** The working set just finished: its reserve can be added with one tap during the rest (optional). */
export interface ReservePromptInfo {
  setLabel: string;
  exerciseName: string;
  value?: number;
}

export const RESERVE_CHOICES = [
  { label: '0', value: 0 },
  { label: '1', value: 1 },
  { label: '2', value: 2 },
  { label: '3+', value: 3 },
];

interface RestTimerBarProps {
  timer: RestTimerState;
  /** Rest of the current exercise, used by the manual "Pause" button */
  restSec: number;
  focusSet: FocusSetInfo | null;
  onCompleteFocusSet: () => void;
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

const quiet =
  'min-h-[48px] px-3 rounded-[3px] btn-secondary text-[min(0.9375rem,4.6vw)] font-semibold tabular-nums';

/**
 * Bottom thumb zone of the active workout: the rest (when running) and one big "Satz fertig"
 * button that never changes its place (Fitts: large and close to the thumb).
 */
export function RestTimerBar({
  timer,
  restSec,
  focusSet,
  onCompleteFocusSet,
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

  return (
    <div
      ref={barRef}
      role="region"
      data-bottom-bar=""
      aria-label={isActive ? 'Pause und nächster Satz' : 'Nächster Satz'}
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
              <div className="flex items-center gap-1.5 ml-auto">
                <button type="button" onClick={() => onAdjust(-15)} aria-label="−15 Sekunden" className={quiet}>
                  −15
                </button>
                <button type="button" onClick={() => onAdjust(15)} aria-label="+15 Sekunden" className={quiet}>
                  +15
                </button>
                <button type="button" onClick={onSkip} aria-label="Weiter, Pause beenden" className={quiet}>
                  Weiter
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {timer.isRunning && reservePrompt && onSetReserve && (
        <div className="px-4 pt-3">
          <p className="text-[0.9375rem] text-ink-2 leading-snug">
            {reservePrompt.setLabel}: Wie viele wären noch gegangen?
          </p>
          <div
            role="group"
            aria-label={`${reservePrompt.exerciseName}, ${reservePrompt.setLabel}: Wiederholungen in Reserve, freiwillig`}
            className="mt-1.5 grid grid-cols-4 gap-1.5"
          >
            {RESERVE_CHOICES.map((choice) => {
              const active = reservePrompt.value === choice.value;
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
        </div>
      )}

      <div className="px-4 pt-3 flex flex-wrap items-stretch gap-2">
        {!isActive && (
          <button
            type="button"
            onClick={() => onStart(restSec, focusSet?.exerciseName)}
            aria-label="Pause starten"
            className="min-h-[60px] px-3 rounded-[3px] btn-secondary text-[0.9375rem] font-semibold"
          >
            Pause
          </button>
        )}
        {focusSet && (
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
