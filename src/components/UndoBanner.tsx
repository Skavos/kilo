export interface UndoAction {
  id: string;
  message: string;
  onUndo: () => void;
}

/** Long enough to read and reach it, as in the other apps; the bar in index.css runs just as long */
export const UNDO_MS = 7000;

interface UndoBannerProps {
  action: UndoAction | null;
  /** During a workout the bottom bar changes its height, so the banner sits right above it */
  aboveBar?: boolean;
}

export function UndoBanner({ action, aboveBar = false }: UndoBannerProps) {
  if (!action) return null;

  return (
    <div
      key={action.id}
      role="status"
      aria-live="polite"
      className="fixed left-1/2 -translate-x-1/2 w-[calc(100%-1rem)] max-w-[464px] z-[60]"
      style={{ bottom: aboveBar ? 'calc(var(--bottom-bar-h, 90px) + 8px)' : '76px' }}
    >
      <div className="animate-banner relative overflow-hidden rounded-[3px] bg-ink text-ground pl-4 pr-1 py-1 flex items-center justify-between gap-3">
        <span className="py-2 leading-snug break-words min-w-0">{action.message}</span>
        <button
          type="button"
          onClick={action.onUndo}
          className="shrink-0 px-3 min-h-[48px] font-bold underline underline-offset-4 focus-visible:outline-ground"
        >
          Rückgängig
        </button>
        <div aria-hidden="true" className="absolute bottom-0 inset-x-0 h-[4px] bg-ground/70 animate-undo-bar" />
      </div>
    </div>
  );
}
