import type { ReactNode } from 'react';
import { Glyph } from '../design/Glyph';

/** At most one per page. What can be done about it is a button below, the cross makes it go away. */
export function Hint({ children, action, onClose }: { children: ReactNode; action?: { label: string; run: () => void }; onClose?: () => void }) {
  return (
    <div className="tile p-3.5 leading-snug text-ink-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 px-0.5">{children}</div>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Hinweis ausblenden" className="-mt-2 -mr-2 w-11 h-11 shrink-0 grid place-items-center">
            <Glyph name="cross" size={18} weight={2.6} />
          </button>
        )}
      </div>
      {action && (
        <button type="button" onClick={action.run} className="btn-secondary mt-2.5 w-full min-h-[48px]">
          {action.label}
        </button>
      )}
    </div>
  );
}
