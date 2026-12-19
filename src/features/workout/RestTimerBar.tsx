import { Minus, Plus, SkipForward } from 'lucide-react';
import type { RestTimerState } from '../../hooks/useRestTimer';

interface RestTimerBarProps {
  timer: RestTimerState;
  defaultRestSec: number;
  onStart: (sec: number, label?: string) => void;
  onAdjust: (deltaSec: number) => void;
  onSkip: () => void;
}

function formatMMSS(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function RestTimerBar({
  timer,
  onStart,
  onAdjust,
  onSkip,
}: RestTimerBarProps) {
  const isActive = timer.isRunning || timer.justFinished;
  const isWarning = timer.isRunning && timer.remainingSec > 0 && timer.remainingSec <= 10;
  const progressPct =
    timer.isRunning && timer.totalSec > 0
      ? Math.max(0, Math.min(100, (timer.remainingSec / timer.totalSec) * 100))
      : timer.justFinished
        ? 100
        : 0;

  // Slim idle bar when no timer is running
  if (!isActive) {
    return (
      <div
        role="region"
        aria-label="Pause"
        className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] z-30 bg-[#1C1B19]/98 backdrop-blur-md border-t border-[#2C2B27] pb-safe"
      >
        <div className="px-4 py-2.5 flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-[#918E86]">Pause</span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onStart(60, 'Kurzpause')}
              className="min-h-[40px] px-3.5 rounded-md bg-[#242320] hover:bg-[#2C2B27] text-[#EDEAE4] text-xs font-mono font-medium tabular-nums active:scale-95 transition-all"
            >
              1:00
            </button>
            <button
              type="button"
              onClick={() => onStart(150, 'Pause')}
              className="min-h-[40px] px-3.5 rounded-md bg-[#242320] hover:bg-[#2C2B27] text-[#EDEAE4] text-xs font-mono font-medium tabular-nums active:scale-95 transition-all"
            >
              2:30
            </button>
          </div>
        </div>
      </div>
    );
  }

  const barColor = isWarning ? 'bg-[#D97706]' : 'bg-[#E85D2A]';
  const digitColor = isWarning ? 'text-[#D97706]' : 'text-[#EDEAE4]';

  return (
    <div
      role="region"
      aria-label="Pausen-Timer"
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] z-30 bg-[#1C1B19]/98 backdrop-blur-md border-t border-[#2C2B27] pb-safe"
    >
      {/* 2px Signal Orange hardware progress rail */}
      <div className="h-[2px] w-full bg-[#2C2B27] overflow-hidden">
        <div
          className={`h-full transition-all duration-200 ${barColor}`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="px-4 pt-2.5 pb-2 flex items-center justify-between gap-3">
        <div className="flex flex-col min-w-0 flex-1">
          <span className="text-[11px] font-medium text-[#918E86] truncate">
            {timer.justFinished
              ? 'Pause beendet'
              : isWarning
                ? 'Gleich bereit'
                : timer.label || 'Pause'}
          </span>
          <div
            className={`text-[34px] leading-none font-mono font-semibold tracking-[-0.02em] tabular-nums mt-1 ${digitColor}`}
          >
            {formatMMSS(timer.remainingSec)}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {timer.isRunning ? (
            <>
              <button
                type="button"
                onClick={() => onAdjust(-15)}
                aria-label="15 Sekunden weniger"
                className="min-w-[50px] min-h-[44px] px-2.5 rounded-md bg-[#242320] hover:bg-[#2C2B27] text-[#EDEAE4] text-xs font-mono font-medium tabular-nums inline-flex items-center justify-center gap-0.5 active:scale-95 transition-all"
              >
                <Minus className="w-3.5 h-3.5" />
                15s
              </button>
              <button
                type="button"
                onClick={() => onAdjust(15)}
                aria-label="15 Sekunden mehr"
                className="min-w-[50px] min-h-[44px] px-2.5 rounded-md bg-[#242320] hover:bg-[#2C2B27] text-[#EDEAE4] text-xs font-mono font-medium tabular-nums inline-flex items-center justify-center gap-0.5 active:scale-95 transition-all"
              >
                <Plus className="w-3.5 h-3.5" />
                15s
              </button>
              <button
                type="button"
                onClick={onSkip}
                aria-label="Pause überspringen"
                className="min-h-[44px] px-3 rounded-md bg-[#EDEAE4] hover:bg-[#DDD9D0] text-[#141312] text-xs font-semibold inline-flex items-center justify-center gap-1 active:scale-95 transition-all"
              >
                <SkipForward className="w-4 h-4" />
                <span>Weiter</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onSkip}
              className="min-h-[44px] px-4 rounded-md bg-[#EDEAE4] hover:bg-[#DDD9D0] text-[#141312] text-xs font-semibold active:scale-95 transition-all"
            >
              Weiter
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
