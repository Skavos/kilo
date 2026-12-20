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
      <div className="relative overflow-hidden rounded-xl bg-[#18181B] border border-[#26262B] px-4 py-3 flex items-center justify-between gap-3">
        <span className="text-[15px] text-[#F5F5F7] truncate">{action.message}</span>
        <button
          type="button"
          onClick={action.onUndo}
          className="shrink-0 inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-[#090D0A] text-[14px] font-semibold active:scale-95 transition-all"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Rückgängig
        </button>
        <div
          aria-hidden="true"
          className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#22C55E] animate-undo-bar"
        />
      </div>
    </div>
  );
}
