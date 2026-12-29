/** At least so much of the scale is always in the picture, as a share of the value and never less than SPAN_MIN */
const SPAN_SHARE = 0.05;
const SPAN_MIN = 4;

/**
 * Round numbers for the side of a chart, from at or below the lowest value to at or above the highest. Values that
 * hardly differ get room above and below: always the same is a level line in the middle, and one kilogram more on
 * 160 is a small step and not a climb from edge to edge.
 */
export function axisTicks(lo: number, hi: number): number[] {
  const least = Math.max(SPAN_MIN, hi * SPAN_SHARE);
  if (hi - lo < least) {
    lo = Math.max(0, (lo + hi - least) / 2);
    hi = Math.max(hi, lo + least);
  }
  const step = [1, 2, 5, 10, 20, 25, 50, 100].find((s) => (hi - lo) / s <= 4) ?? 200;
  const out: number[] = [];
  for (let v = Math.floor(lo / step) * step; v < hi + step; v += step) out.push(v);
  return out;
}
