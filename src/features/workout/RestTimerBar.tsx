import { Minus, Plus } from 'lucide-react';
import type { RestTimerState } from '../../hooks/useRestTimer';

interface RestTimerBarProps {
  timer: RestTimerState;
  defaultRestSec: number;
  onStart: (sec: number, label?: string) => void;
  onAdjust: (deltaSec: number) => void;
  onSkip: () => void;
}

function formatTimerDisplay(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function RestTimerBar({
  timer,
  onStart,
  onAdjust,
  onSkip,
}: RestTimerBarProps) {
  const isActive = timer.isRunning || timer.justFinished;
  const isWarning = timer.isRunning && timer.remainingSec > 0 && timer.remainingSec <= 10;

  // Flat, unobtrusive idle bar when no timer is running
  if (!isActive) {
    return (
      <div
        role="region"
        aria-label="Pause"
        className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] z-30 bg-[#0D0D0F]/95 backdrop-blur-md border-t border-[#26262B] pb-safe"
      >
        <div className="px-4 py-2.5 flex items-center justify-between gap-3">
          <span className="text-[14px] text-[#8E8E93]">Pause</span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onStart(60, 'Kurzpause')}
              className="min-h-[42px] px-3.5 rounded-lg bg-[#18181B] hover:bg-[#242429] text-[#F5F5F7] text-[14px] font-medium tabular-nums active:scale-95 transition-all"
            >
              1:00
            </button>
            <button
              type="button"
              onClick={() => onStart(150, 'Pause')}
              className="min-h-[42px] px-3.5 rounded-lg bg-[#18181B] hover:bg-[#242429] text-[#F5F5F7] text-[14px] font-medium tabular-nums active:scale-95 transition-all"
            >
              2:30
            </button>
          </div>
        </div>
      </div>
    );
  }

  const digitColor = isWarning ? 'text-[#F59E0B]' : 'text-[#F5F5F7]';

  return (
    <div
      role="region"
      aria-label="Pausen-Timer"
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] z-30 bg-[#0D0D0F]/95 backdrop-blur-md border-t border-[#26262B] pb-safe"
    >
      <div className="px-4 py-3 flex items-center justify-between gap-2.5">
        <div className="flex flex-col min-w-0 flex-1">
          <span className="text-[13px] text-[#8E8E93] truncate">
            {timer.justFinished
              ? 'Pause beendet'
              : isWarning
                ? 'Gleich bereit'
                : timer.label || 'Pause'}
          </span>
          <div
            className={`text-[32px] leading-none font-semibold tracking-[-0.02em] tabular-nums mt-1 ${digitColor}`}
          >
            {formatTimerDisplay(timer.remainingSec)}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {timer.isRunning ? (
            <>
              <button
                type="button"
                onClick={() => onAdjust(-15)}
                aria-label="15 Sekunden weniger"
                className="min-w-[50px] min-h-[44px] px-2 rounded-lg bg-[#18181B] hover:bg-[#242429] text-[#F5F5F7] text-[14px] font-medium tabular-nums inline-flex items-center justify-center gap-0.5 active:scale-95 transition-all"
              >
                <Minus className="w-3.5 h-3.5" />
                15s
              </button>
              <button
                type="button"
                onClick={() => onAdjust(15)}
                aria-label="15 Sekunden mehr"
                className="min-w-[50px] min-h-[44px] px-2 rounded-lg bg-[#18181B] hover:bg-[#242429] text-[#F5F5F7] text-[14px] font-medium tabular-nums inline-flex items-center justify-center gap-0.5 active:scale-95 transition-all"
              >
                <Plus className="w-3.5 h-3.5" />
                15s
              </button>
              <button
                type="button"
                onClick={onSkip}
                aria-label="Pause überspringen"
                className="min-h-[44px] px-3.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-[#090D0A] text-[14px] font-semibold active:scale-95 transition-all"
              >
                Weiter
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onSkip}
              className="min-h-[44px] px-4 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-[#090D0A] text-[14px] font-semibold active:scale-95 transition-all"
            >
              Weiter
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
