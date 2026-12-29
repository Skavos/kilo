/** One training day as a small plate, seen from the front. A rim is planned, full is done */
export function Disc({ done = false, size = 34 }: { done?: boolean; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 40 40" className="shrink-0">
      <circle cx="20" cy="20" r={done ? 20 : 17.5} fill={done ? 'var(--color-wine)' : 'none'} stroke={done ? 'none' : 'var(--color-wine)'} strokeWidth="5" />
      <circle cx="20" cy="20" r="4.5" fill={done ? 'var(--color-ground)' : 'var(--color-wine)'} />
    </svg>
  );
}
