/** Height of a plate on the bar: more working sets = bigger plate (share of the full height). */
export function plateHeight(sets: number): number {
  const s = Math.max(0, Math.min(30, sets));
  return 0.46 + (s / 30) * 0.54;
}
