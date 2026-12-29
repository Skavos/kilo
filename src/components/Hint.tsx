import type { ReactNode } from 'react';
import { X } from 'lucide-react';

/** At most one per page. What can be done about it is a button below, the cross makes it go away. */
export function Hint({ children, action, onClose }: { children: ReactNode; action?: { label: string; run: () => void }; onClose?: () => void }) {
  return (
    <div className="text-[0.9375rem] leading-snug text-ink-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">{children}</div>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Hinweis ausblenden" className="-mt-3 -mr-3 w-11 h-11 shrink-0 grid place-items-center">
            <X aria-hidden="true" className="w-5 h-5" />
          </button>
        )}
      </div>
      {action && (
        <button type="button" onClick={action.run} className="btn-text mt-2 min-h-[46px]">
          {action.label}
        </button>
      )}
    </div>
  );
}
