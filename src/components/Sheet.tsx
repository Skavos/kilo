import type { ReactNode } from 'react';
import { X } from 'lucide-react';

interface SheetProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}

/** Shared bottom sheet / modal shell (same look everywhere). */
export function Sheet({ title, subtitle, onClose, children, footer }: SheetProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 bg-[#0D0D0F]/85 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[464px] max-h-[88dvh] flex flex-col rounded-xl bg-[#1A1A1E] border border-[#26262B] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-[#26262B] flex items-start justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2 className="text-[18px] font-semibold text-[#F5F5F7] truncate">{title}</h2>
            {subtitle && <p className="text-[13px] text-[#A1A1AA] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="min-w-[44px] min-h-[44px] -mt-1.5 -mr-2 flex items-center justify-center text-[#A1A1AA] hover:text-[#F5F5F7]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto">{children}</div>
        {footer && <div className="p-3.5 border-t border-[#26262B] shrink-0">{footer}</div>}
      </div>
    </div>
  );
}
