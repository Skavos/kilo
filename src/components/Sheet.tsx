import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useBack } from '../hooks/useBack';

interface SheetProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}

/** Shared bottom sheet: the page underneath stays put, Escape, back and a tap outside close it. */
export function Sheet({ title, subtitle, onClose, children, footer }: SheetProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useBack(true, onClose);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (!panelRef.current?.contains(document.activeElement)) panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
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
      className="fixed inset-0 z-50 bg-black/70 flex items-end justify-center animate-backdrop"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="w-full max-w-[480px] max-h-[90dvh] flex flex-col bg-surface border-t-[3px] border-steel overflow-hidden outline-none animate-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pl-4 pr-2 pt-3 pb-3 border-b border-line flex items-start justify-between gap-2 shrink-0">
          <div className="min-w-0 pt-1.5">
            <h2 className="text-[1.25rem] font-bold leading-tight break-words">{title}</h2>
            {subtitle && <p className="text-[0.9375rem] leading-snug text-ink-2 mt-1">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="w-12 h-12 shrink-0 flex items-center justify-center text-ink-2"
          >
            <X className="w-6 h-6" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">{children}</div>
        {footer && (
          <div className="px-4 pt-3 pb-safe border-t border-line shrink-0">{footer}</div>
        )}
      </div>
    </div>
  );
}
