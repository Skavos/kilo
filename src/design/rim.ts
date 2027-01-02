/** An arc around 100, 100, in degrees from the top, clockwise */
export function arcPath(from: number, to: number, radius: number): string {
  const at = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    return `${(100 + radius * Math.sin(a)).toFixed(2)} ${(100 - radius * Math.cos(a)).toFixed(2)}`;
  };
  return `M${at(from)}A${radius} ${radius} 0 ${to - from > 180 ? 1 : 0} 1 ${at(to)}`;
}

/** The part of the rim one sees of the plate of an exercise (SetDisc): from the top down, 132 degrees */
export const RIM_FROM = 336;
const RIM_WIDTH = 132;

/** Where every set lies on it, measured from the top down */
export function rimPieces(sets: number): [from: number, to: number][] {
  const one = RIM_WIDTH / Math.max(1, sets);
  const gap = sets > 1 ? Math.min(5, one / 4) : 0;
  return Array.from({ length: sets }, (_, i) => [i * one + gap / 2, (i + 1) * one - gap / 2]);
}

/** „Brustpresse (Maschine)“: the name, and the device apart from it */
export function splitName(name: string): { name: string; device?: string } {
  const m = name.match(/^(.+) \(([^)]*)\)$/);
  return m ? { name: m[1], device: m[2] } : { name };
}

/** Without the device in brackets, unless two of them would then be called the same */
export function shortNames(names: readonly string[]): string[] {
  const short = names.map((n) => n.replace(/ \([^)]*\)$/, ''));
  return names.map((n, i) => (short.filter((s) => s === short[i]).length > 1 ? n : short[i]));
}
