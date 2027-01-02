/** Something that is on or off, a row of a list (`rows`). The same switch everywhere */
export function ToggleRow({
  title,
  hint,
  checked,
  onToggle,
}: {
  title: string;
  hint?: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className="row justify-between"
    >
      <span className="leading-snug">
        <b>{title}</b>
        {hint && <span className="block mt-0.5 text-[0.9375rem] text-ink-2">{hint}</span>}
      </span>
      <span
        aria-hidden="true"
        className={`relative w-[52px] h-[32px] shrink-0 rounded-full transition-colors ${checked ? 'bg-ink' : 'shadow-[inset_0_0_0_2px_var(--color-steel)]'}`}
      >
        <span
          className={`absolute left-0 top-[5px] w-[22px] h-[22px] rounded-full transition-transform ${
            checked ? 'translate-x-[25px] bg-ground' : 'translate-x-[5px] bg-steel'
          }`}
        />
      </span>
    </button>
  );
}
