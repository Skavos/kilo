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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#141312]/80 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[448px] rounded-lg bg-[#1C1B19] border border-[#2C2B27] p-4 space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-sm font-semibold text-[#EDEAE4] tracking-[-0.02em]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="min-w-[40px] min-h-[40px] -mt-2 -mr-2 flex items-center justify-center text-[#918E86] hover:text-[#EDEAE4]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-sm leading-relaxed text-[#918E86]">{body}</p>
        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[46px] rounded-md bg-[#242320] hover:bg-[#2C2B27] text-sm font-medium text-[#EDEAE4] transition-colors"
        >
          Verstanden
        </button>
      </div>
    </div>
  );
}
