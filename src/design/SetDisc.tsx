import { RIM_FROM, arcPath, rimPieces } from './rim';

export type SetMarkState = 'open' | 'now' | 'done' | 'record' | 'skipped';

/** Thin is still to come, thick is done or up right now. So it can be told apart without any colour */
const isThick = (s: SetMarkState) => s !== 'open' && s !== 'skipped';

/**
 * The plate of one exercise, cut off by the right edge of its tile: every piece of the rim is a set, the first one
 * on top. Kept apart from `Plate`, which is a whole day.
 */
export function SetDisc({ sets }: { sets: readonly SetMarkState[] }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 62 200" className="set-disc">
      <g transform="translate(-1 0)">
        <circle cx="100" cy="100" r="98" className="d-face" />
        {rimPieces(sets.length).map(([from, to], i) => (
          <path key={from} d={arcPath(RIM_FROM - to, RIM_FROM - from, 84)} data-state={sets[i]} strokeWidth={isThick(sets[i]) ? 18 : 5} />
        ))}
      </g>
    </svg>
  );
}

/** The same rim once around, small: how far an exercise is */
export function SetRing({ sets, size = 34 }: { sets: readonly SetMarkState[]; size?: number }) {
  const n = sets.length;
  const one = 360 / Math.max(1, n);
  const gap = n > 1 ? Math.min(16, one / 3) : 0;
  return (
    <svg aria-hidden="true" viewBox="0 0 200 200" width={size} height={size} className="set-ring">
      {sets.map((s, i) =>
        n === 1 ? (
          <circle key="all" cx="100" cy="100" r="84" data-state={s} strokeWidth={isThick(s) ? 28 : 9} />
        ) : (
          <path key={i} d={arcPath(i * one + gap / 2, (i + 1) * one - gap / 2, 84)} data-state={s} strokeWidth={isThick(s) ? 28 : 9} />
        )
      )}
    </svg>
  );
}
