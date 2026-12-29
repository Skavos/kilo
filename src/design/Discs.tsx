/** Small plates, one per set. Full is done, a rim is planned */
export function Discs({ sets, done = 0 }: { sets: number; done?: number }) {
  return (
    <span aria-hidden="true" className="flex shrink min-w-0 items-center gap-[2.5px]">
      {Array.from({ length: sets }, (_, i) => (
        <i
          key={i}
          className="block flex-[0_1_6px] min-w-0 w-1.5 h-[18px] rounded-[2.5px]"
          style={i < done ? { background: 'var(--color-wine)' } : { boxShadow: 'inset 0 0 0 1.5px var(--color-steel)' }}
        />
      ))}
    </span>
  );
}
