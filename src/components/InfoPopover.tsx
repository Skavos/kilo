import { X } from 'lucide-react';

interface InfoPopoverProps {
  title: string;
  body: string;
  onClose: () => void;
}

export function InfoPopover({ title, body, onClose }: InfoPopoverProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#111113]/80 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[448px] rounded-lg bg-[#1A1A1E] border border-[#2E2E36] p-4 space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-sm font-semibold text-[#F4F4F5] tracking-tight">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="min-w-[44px] min-h-[44px] -mt-2 -mr-2 flex items-center justify-center text-[#9A9AA6] hover:text-[#F4F4F5]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-sm leading-relaxed text-[#9A9AA6]">{body}</p>
        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[48px] rounded-md bg-[#111113] border border-[#2E2E36] text-sm font-medium text-[#F4F4F5] hover:border-[#84A98C] transition-colors"
        >
          Verstanden
        </button>
      </div>
    </div>
  );
}
