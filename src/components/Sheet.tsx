import { useEffect, useRef, type ReactNode } from 'react';
import { Glyph } from '../design/Glyph';
import { useBack } from '../hooks/useBack';
import { useBottomBar } from '../hooks/useBottomBar';

interface SheetProps {
  title: string;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** Round buttons next to the cross */
  actions?: ReactNode;
  /** Always as tall as the screen allows: what is in it folds and unfolds */
  tall?: boolean;
}

/** Sheets on top of each other: Escape closes only the one in front */
const open: object[] = [];

/** Shared bottom sheet: the page underneath stays put, Escape, back and a tap outside close it. */
export function Sheet({ title, subtitle, onClose, children, footer, actions, tall = false }: SheetProps) {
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
      className="fixed inset-0 z-50 bg-black/62 flex items-end justify-center animate-backdrop"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`w-full max-w-[480px] ${tall ? 'h-[calc(100dvh-30px)]' : 'max-h-[calc(100dvh-30px)]'} flex flex-col rounded-t-2xl bg-surface overflow-hidden outline-none animate-sheet`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pl-[18px] pr-3.5 pt-3.5 pb-2.5 flex items-start gap-2 shrink-0">
          <div className="min-w-0 flex-1 min-h-11 flex flex-col justify-center">
            <h2 className="cast text-[min(1.5rem,7.4vw)] leading-[1.1] break-words hyphens-auto">{title}</h2>
            {subtitle && <p className="leading-snug text-ink-2 mt-0.5">{subtitle}</p>}
          </div>
          {actions}
          <button type="button" onClick={onClose} aria-label="Schließen" className="btn-round">
            <Glyph name="cross" weight={2.6} />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">{children}</div>
        <div ref={footRef} className={footer ? 'px-3.5 pt-2.5 pb-safe shrink-0' : 'shrink-0 pb-[env(safe-area-inset-bottom)]'}>
          {footer}
        </div>
      </div>
    </div>
  );
}
