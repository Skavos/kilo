import type { ReactNode } from 'react';
import { Glyph } from '../design/Glyph';

/** Name of the page, large at the top. On a page behind another one it starts with the way back. */
export function PageHead({ title, sub, onBack, children }: { title: string; sub?: ReactNode; onBack?: () => void; children?: ReactNode }) {
  return (
    <header className="px-4 pt-safe flex items-start justify-between gap-2">
      {onBack && (
        <button type="button" onClick={onBack} aria-label="Zurück" className="-ml-3 w-11 h-12 shrink-0 grid place-items-center">
          <Glyph name="back" size={26} weight={2.4} />
        </button>
      )}
      <div className={`min-w-0 flex-1 ${onBack ? 'pt-2' : 'pt-1'}`}>
        <h1
          className={`cast break-words hyphens-auto ${
            onBack
              ? 'leading-[1.1] text-[min(1.5rem,7vw)]'
              : // A long name keeps to two lines
                title.length > 22
                ? 'leading-[1.05] text-[min(1.75rem,8vw)]'
                : 'leading-[1.05] text-[min(2.35rem,10.4vw)]'
          }`}
        >
          {title}
        </h1>
        {sub && <div className="mt-1 leading-snug text-ink-2">{sub}</div>}
      </div>
      {children && <div className="flex shrink-0 -mr-3">{children}</div>}
    </header>
  );
}
