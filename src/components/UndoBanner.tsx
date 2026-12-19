import { RotateCcw } from 'lucide-react';

export interface UndoAction {
  id: string;
  message: string;
  onUndo: () => void;
}

interface UndoBannerProps {
  action: UndoAction | null;
  aboveTimer?: boolean;
}

export function UndoBanner({ action, aboveTimer = false }: UndoBannerProps) {
  if (!action) return null;

  return (
    <div
      key={action.id}
      role="status"
      aria-live="polite"
      className={`fixed left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-[448px] z-40 ${
        aboveTimer ? 'bottom-[136px]' : 'bottom-20'
      }`}
    >
      <div className="relative overflow-hidden rounded-lg bg-[#1E293B] border border-[#334155] px-3.5 py-2.5 flex items-center justify-between gap-3">
        <span className="text-sm text-[#F8FAFC] truncate">{action.message}</span>
        <button
          type="button"
          onClick={action.onUndo}
          className="shrink-0 inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-md bg-[#0F172A] border border-[#38BDF8]/60 text-[#38BDF8] text-xs font-semibold tracking-wide uppercase active:scale-95 transition-transform"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Rückgängig
        </button>
        <div
          aria-hidden="true"
          className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#38BDF8] animate-undo-bar"
        />
      </div>
    </div>
  );
}
