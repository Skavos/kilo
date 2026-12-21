import { Check, Minus, Plus, Timer } from 'lucide-react';
import type { RestTimerState } from '../../hooks/useRestTimer';

/** The set the big bottom button will complete (the one focus set of the workout). */
export interface FocusSetInfo {
  /** e.g. "Satz 2" or "Aufwärmsatz" */
  label: string;
  /** e.g. "140 kg × 11" – exactly what will be saved */
  valueLabel: string;
  exerciseName: string;
}

/** The working set just finished: its RIR can be added with one tap during the rest (optional). */
export interface RirPromptInfo {
  setLabel: string;
  exerciseName: string;
  value?: number;
  targetRir: number;
}

const RIR_CHOICES = [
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
  rirPrompt?: RirPromptInfo | null;
  onSetRir?: (value: number | undefined) => void;
}

function formatTimerDisplay(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Bottom thumb zone of the active workout: the rest timer (when running) and one big,
 * always-same-place "Satz fertig" button for the focus set (Fitts: large + near the thumb).
 */
export function RestTimerBar({
  timer,
  restSec,
  focusSet,
  onCompleteFocusSet,
  onStart,
  onAdjust,
  onSkip,
  rirPrompt,
  onSetRir,
}: RestTimerBarProps) {
  const isActive = timer.isRunning || timer.justFinished;
  const isWarning = timer.isRunning && timer.remainingSec > 0 && timer.remainingSec <= 10;
  const digitColor = isWarning ? 'text-[#F59E0B]' : 'text-[#F5F5F7]';

  return (
    <div
      role="region"
      data-bottom-bar=""
      aria-label={isActive ? 'Pausen-Timer und Satz' : 'Satz'}
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] z-30 bg-[#0D0D0F]/95 backdrop-blur-md border-t border-[#26262B] pb-safe"
    >
      {isActive && (
        <div className="px-4 pt-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2.5 min-w-0">
            <span
              className={`text-[30px] leading-none font-semibold tracking-[-0.02em] tabular-nums ${digitColor}`}
            >
              {formatTimerDisplay(timer.remainingSec)}
            </span>
            <span className="text-[13px] text-[#A1A1AA] truncate">
              {timer.justFinished ? 'Pause vorbei' : isWarning ? 'Gleich bereit' : 'Pause'}
            </span>
          </div>

          {timer.isRunning && (
            <div className="flex items-center gap-1.5 ml-auto">
              <button
                type="button"
                onClick={() => onAdjust(-15)}
                aria-label="15 Sekunden weniger"
                className="min-w-[52px] min-h-[44px] px-2 rounded-lg bg-[#18181B] hover:bg-[#242429] text-[#F5F5F7] text-[14px] font-medium tabular-nums inline-flex items-center justify-center gap-0.5 active:scale-95 transition-all"
              >
                <Minus className="w-3.5 h-3.5" />
                15s
              </button>
              <button
                type="button"
                onClick={() => onAdjust(15)}
                aria-label="15 Sekunden mehr"
                className="min-w-[52px] min-h-[44px] px-2 rounded-lg bg-[#18181B] hover:bg-[#242429] text-[#F5F5F7] text-[14px] font-medium tabular-nums inline-flex items-center justify-center gap-0.5 active:scale-95 transition-all"
              >
                <Plus className="w-3.5 h-3.5" />
                15s
              </button>
              <button
                type="button"
                onClick={onSkip}
                className="min-h-[44px] px-3 rounded-lg btn-secondary text-[14px] font-medium active:scale-95 transition-all"
              >
                Beenden
              </button>
            </div>
          )}
        </div>
      )}

      {timer.isRunning && rirPrompt && onSetRir && (
        <div className="px-4 pt-2 flex items-center gap-3">
          <div className="w-[112px] shrink-0 leading-tight">
            <div className="text-[14px] font-medium text-[#F5F5F7] whitespace-nowrap">
              RIR für {rirPrompt.setLabel}
            </div>
            <div className="text-[13px] text-[#A1A1AA] truncate">{rirPrompt.exerciseName}</div>
          </div>
          <div
            role="group"
            aria-label={`${rirPrompt.exerciseName} ${rirPrompt.setLabel}: Wiederholungen in Reserve (optional, Ziel ${rirPrompt.targetRir})`}
            className="flex-1 grid grid-cols-4 gap-1.5"
          >
            {RIR_CHOICES.map((choice) => {
              const active = rirPrompt.value === choice.value;
              return (
                <button
                  key={choice.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSetRir(active ? undefined : choice.value)}
                  className={`min-h-[44px] rounded-lg text-[15px] font-semibold tabular-nums transition-colors ${
                    active ? 'seg-on' : 'bg-[#18181B] text-[#F5F5F7] hover:bg-[#242429]'
                  }`}
                >
                  {choice.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="px-4 py-2.5 flex items-stretch gap-2">
        {!isActive && (
          <button
            type="button"
            onClick={() => onStart(restSec, focusSet?.exerciseName)}
            aria-label="Pause starten"
            className="min-w-[60px] min-h-[56px] px-3 rounded-xl bg-[#18181B] hover:bg-[#242429] text-[#F5F5F7] flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-all"
          >
            <Timer className="w-5 h-5" />
            <span className="text-[13px] text-[#A1A1AA]">Pause</span>
          </button>
        )}

        {focusSet && (
          <button
            type="button"
            onClick={onCompleteFocusSet}
            aria-label={`${focusSet.label} fertig: ${focusSet.valueLabel}`}
            className="flex-1 min-w-0 min-h-[56px] px-4 py-2 rounded-xl btn-primary flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-left active:scale-[0.99] transition-all"
          >
            <span className="inline-flex items-center gap-2 text-[17px] font-semibold">
              <Check className="w-5 h-5" strokeWidth={2.75} />
              {focusSet.label} fertig
            </span>
            <span className="text-[16px] font-semibold tabular-nums whitespace-nowrap">
              {focusSet.valueLabel}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
