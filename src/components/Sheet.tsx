import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useBack } from '../hooks/useBack';
import { useBottomBar } from '../hooks/useBottomBar';

interface SheetProps {
  title: string;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** Always as tall as the screen allows: what is in it folds and unfolds */
  tall?: boolean;
}

/** Sheets on top of each other: Escape closes only the one in front */
const open: object[] = [];

/** Shared bottom sheet: the page underneath stays put, Escape, back and a tap outside close it. */
export function Sheet({ title, subtitle, onClose, children, footer, tall = false }: SheetProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useBack(true, onClose);
  const footRef = useRef<HTMLDivElement | null>(null);
  useBottomBar(footRef, '--sheet-bar-h');

  useEffect(() => {
    const me = {};
    open.push(me);
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (!panelRef.current?.contains(document.activeElement)) panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open.at(-1) === me) closeRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      open.splice(open.indexOf(me), 1);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      before?.focus?.({ preventScroll: true });
    };
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 bg-black/65 flex items-end justify-center animate-backdrop"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`w-full max-w-[480px] ${tall ? 'h-[94dvh]' : 'max-h-[92dvh]'} flex flex-col rounded-t-2xl bg-surface overflow-hidden outline-none animate-sheet`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pl-4 pr-3 pt-3.5 pb-2 flex items-start justify-between gap-2 shrink-0">
          <div className="min-w-0 pt-1">
            <h2 className="cast text-[min(1.375rem,7.4vw)] leading-tight break-words hyphens-auto">{title}</h2>
            {subtitle && <p className="text-[0.9375rem] leading-snug text-ink-2 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="w-11 h-11 -mt-0.5 shrink-0 grid place-items-center"
          >
            <span className="grid place-items-center w-[34px] h-[34px] rounded-full bg-raised">
              <X aria-hidden="true" className="w-[18px] h-[18px]" strokeWidth={2.6} />
            </span>
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">{children}</div>
        <div ref={footRef} className={footer ? 'px-4 pt-2 pb-safe shrink-0' : 'shrink-0 pb-[env(safe-area-inset-bottom)]'}>
          {footer}
        </div>
      </div>
    </div>
  );
}
