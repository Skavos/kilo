import { useLayoutEffect, useRef } from 'react';

export interface UndoAction {
  id: string;
  message: string;
  /** Something to settle instead of an undo: stays until it is */
  label?: string;
  onUndo: () => void;
}

/** Long enough to read and reach it, as in the other apps; the bar in index.css runs just as long */
export const UNDO_MS = 7000;

/**
 * Sits right above whatever stands at the bottom: a sheet's buttons, the big button, the navigation. In a workout it
 * comes from the top instead: at the bottom are the numbers and what comes next (index.css)
 */
export function UndoBanner({ action }: { action: UndoAction | null }) {
  // One that stays must not cover the last button of the page: the page gets longer by its height
  const ref = useRef<HTMLDivElement | null>(null);
  const stays = Boolean(action?.label);
  useLayoutEffect(() => {
    if (!stays) return;
    const root = document.documentElement;
    root.style.setProperty('--banner-h', `${(ref.current?.offsetHeight ?? 0) + 8}px`);
    return () => void root.style.removeProperty('--banner-h');
  }, [stays]);

  if (!action) return null;

  return (
    <div
      ref={ref}
      key={action.id}
      role="status"
      aria-live="polite"
      className="undo fixed left-1/2 -translate-x-1/2 w-[calc(100%-32px)] max-w-[448px] z-[60]"
    >
      <div className="animate-banner relative overflow-hidden rounded-xl bg-raised-2 text-ink pl-4 pr-1.5 py-1.5 flex flex-wrap items-center justify-between gap-x-3">
        <span className="flex-1 basis-[9em] py-2 leading-snug break-words min-w-0">{action.message}</span>
        <button
          type="button"
          onClick={action.onUndo}
          className="shrink-0 ml-auto px-3.5 min-h-[44px] rounded-md bg-ink text-ground font-bold"
        >
          {action.label ?? 'Rückgängig'}
        </button>
        {!action.label && (
          <div aria-hidden="true" className="absolute bottom-0 inset-x-0 h-[3px] bg-steel animate-undo-bar" />
        )}
      </div>
    </div>
  );
}
