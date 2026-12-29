import type { ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';

/** Name of the page, large at the top. On a page behind another one it starts with the way back. */
export function PageHead({ title, sub, onBack, children }: { title: string; sub?: ReactNode; onBack?: () => void; children?: ReactNode }) {
  return (
    <header className="px-4 pt-safe flex items-start justify-between gap-2">
      {onBack && (
        <button type="button" onClick={onBack} aria-label="Zurück" className="-ml-3 w-11 h-12 shrink-0 grid place-items-center">
          <ChevronLeft aria-hidden="true" className="w-7 h-7" />
        </button>
      )}
      <div className={`min-w-0 flex-1 ${onBack ? 'pt-2' : 'pt-1'}`}>
        <h1 className={`cast leading-[1.1] break-words hyphens-auto ${onBack ? 'text-[min(1.5rem,7vw)]' : 'text-[min(1.9rem,8.6vw)]'}`}>
          {title}
        </h1>
        {sub && <p className="mt-0.5 leading-snug text-ink-2">{sub}</p>}
      </div>
      {children && <div className="flex shrink-0 -mr-3">{children}</div>}
    </header>
  );
}
