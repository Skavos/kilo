import { Minus, Plus, SkipForward, Timer } from 'lucide-react';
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
  defaultRestSec,
  onStart,
  onAdjust,
  onSkip,
}: RestTimerBarProps) {
  const isWarning = timer.isRunning && timer.remainingSec > 0 && timer.remainingSec <= 10;
  const progressPct =
    timer.isRunning && timer.totalSec > 0
      ? Math.max(0, Math.min(100, (timer.remainingSec / timer.totalSec) * 100))
      : timer.justFinished
        ? 100
        : 0;

  const barColor = timer.justFinished
    ? 'bg-[#52B788]'
    : isWarning
      ? 'bg-[#F59E0B]'
      : 'bg-[#84A98C]';

  const digitColor = timer.justFinished
    ? 'text-[#52B788]'
    : isWarning
      ? 'text-[#F59E0B]'
      : timer.isRunning
        ? 'text-[#F4F4F5]'
        : 'text-[#9A9AA6]';

  return (
    <div
      role="region"
      aria-label="Pausen-Timer"
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] z-30 bg-[#1A1A1E]/98 backdrop-blur-md border-t border-[#2E2E36] pb-safe"
    >
      {/* Top progress rail */}
      <div className="h-[3px] w-full bg-[#222228] overflow-hidden">
        <div
          className={`h-full transition-all duration-200 ${barColor}`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="px-4 pt-2.5 pb-2 flex items-center justify-between gap-3">
        {/* Left: Huge bench-readable tabular-nums readout with safe truncation */}
        <div className="flex flex-col min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#9A9AA6] min-w-0">
            <Timer className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {timer.justFinished
                ? 'Pause beendet'
                : isWarning
                  ? 'Gleich bereit'
                  : timer.isRunning
                    ? timer.label || 'Pause läuft'
                    : 'Pausen-Timer'}
            </span>
          </div>
          <div
            className={`text-[38px] leading-none font-bold tracking-tight tabular-nums mt-0.5 ${digitColor}`}
          >
            {formatMMSS(timer.remainingSec)}
          </div>
        </div>

        {/* Right: Thumb-zone controls (>= 48x48, >= 8px gap, never squeezed) */}
        {timer.isRunning ? (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onAdjust(-15)}
              aria-label="15 Sekunden weniger"
              className="min-w-[52px] min-h-[48px] px-2.5 rounded-md bg-[#222228] border border-[#2E2E36] text-[#F4F4F5] text-xs font-semibold tabular-nums inline-flex items-center justify-center gap-0.5 active:scale-95 transition-transform"
            >
              <Minus className="w-3.5 h-3.5" />
              15s
            </button>
            <button
              type="button"
              onClick={() => onAdjust(15)}
              aria-label="15 Sekunden mehr"
              className="min-w-[52px] min-h-[48px] px-2.5 rounded-md bg-[#222228] border border-[#2E2E36] text-[#F4F4F5] text-xs font-semibold tabular-nums inline-flex items-center justify-center gap-0.5 active:scale-95 transition-transform"
            >
              <Plus className="w-3.5 h-3.5" />
              15s
            </button>
            <button
              type="button"
              onClick={onSkip}
              aria-label="Pause überspringen"
              className="min-h-[48px] px-3 rounded-md bg-[#84A98C]/15 border border-[#84A98C]/55 text-[#84A98C] text-xs font-semibold inline-flex items-center justify-center gap-1 active:scale-95 transition-transform"
            >
              <SkipForward className="w-4 h-4" />
              <span>Weiter</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onStart(60, 'Kurzpause')}
              className="min-w-[52px] min-h-[48px] px-3 rounded-md bg-[#222228] border border-[#2E2E36] text-[#F4F4F5] text-xs font-semibold tabular-nums active:scale-95 transition-transform"
            >
              1:00
            </button>
            <button
              type="button"
              onClick={() => onStart(defaultRestSec || 120, 'Pause')}
              className="min-h-[48px] px-3.5 rounded-md bg-[#84A98C]/15 border border-[#84A98C]/60 text-[#84A98C] text-xs font-semibold tabular-nums active:scale-95 transition-transform"
            >
              Start {formatMMSS(defaultRestSec || 120)}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
