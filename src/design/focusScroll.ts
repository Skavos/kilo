/**
 * How far the page has to move after a set is done. Positive = down. All values are viewport
 * positions in px, measured after the layout has settled (a finished exercise is already folded).
 */

/** Next set in the same exercise: only as far as needed, never under the sticky header. */
export function deltaForSet(p: {
  rowTop: number;
  rowBottom: number;
  topLimit: number;
  bottomLimit: number;
}): number {
  let delta = 0;
  if (p.rowBottom > p.bottomLimit) delta = p.rowBottom - p.bottomLimit;
  if (p.rowTop - delta < p.topLimit) delta = p.rowTop - p.topLimit;
  return delta;
}

/**
 * Next exercise: it always starts at the same place, right below the header with the finished
 * exercise still visible above it. Further only if its next set would hide behind the bottom bar.
 * The finished one is then gone completely: half a line of text looks broken.
 */
export function deltaForExercise(p: {
  sectionTop: number;
  headerBottom: number;
  /** Height of the folded exercise above, 0 if there is none */
  peek: number;
  /** Height of the sticky name of the exercise */
  headHeight: number;
  rowTop: number;
  rowBottom: number;
  bottomLimit: number;
}): number {
  const aligned = p.sectionTop - p.headerBottom - p.peek;
  const further = deltaForSet({
    rowTop: p.rowTop - aligned,
    rowBottom: p.rowBottom - aligned,
    topLimit: p.headerBottom + p.headHeight,
    bottomLimit: p.bottomLimit,
  });
  return aligned + (further > 0 ? Math.max(further, p.peek) : further);
}
