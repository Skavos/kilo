/**
 * The rim of the plate of a day: one red piece is one set, a wider gap lies between two exercises. The plate is cut
 * off by the right edge of its surface. Angles in degrees, 0 is at the top, clockwise. Lengths in units of the drawing.
 */
export const WIDTH = 190;
export const HEIGHT = 200;
export const CX = 196;
export const CY = 100;
export const RADIUS = 100;

export interface Piece {
  exercise: number;
  from: number;
  to: number;
}

/** From setting off until the plate has landed in the week: 60 % of 520 ms (`load-plate` in index.css) */
export const SLIDE_MS = 312;

/** Where every set lies, the first exercise at the top */
export function pieces(sets: readonly number[]): Piece[] {
  const total = sets.reduce((a, b) => a + b, 0);
  if (total === 0) return [];
  const [low, high] = [184, 356];
  const between = sets.length > 1 ? 4 : 0;
  const one = (high - low - between * sets.length) / total;
  const gap = Math.min(2, one / 4);
  const all: Piece[] = [];
  let at = high - between / 2;
  sets.forEach((n, exercise) => {
    for (let i = 0; i < n; i += 1, at -= one) all.push({ exercise, from: at - one + gap / 2, to: at - gap / 2 });
    at -= between;
  });
  return all;
}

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

/** Left edge of the plate between two heights */
export function edge(top: number, bottom: number): number {
  const off = Math.max(0, top - CY, CY - bottom);
  return off >= RADIUS ? WIDTH : Math.min(WIDTH, CX - Math.sqrt(RADIUS ** 2 - off ** 2));
}

/** Names next to the plate, pushed apart where they would touch. Undefined if they do not fit at all */
export function pushApart(centres: readonly number[], heights: readonly number[], total: number, gap: number): number[] | undefined {
  if (heights.reduce((a, b) => a + b, 0) + gap * (heights.length - 1) > total) return undefined;
  const tops = centres.map((c, i) => c - heights[i] / 2);
  let free = 0;
  for (let i = 0; i < tops.length; i += 1) {
    tops[i] = Math.max(tops[i], free);
    free = tops[i] + heights[i] + gap;
  }
  let end = total;
  for (let i = tops.length - 1; i >= 0; i -= 1) {
    tops[i] = Math.min(tops[i], end - heights[i]);
    end = tops[i] - gap;
  }
  return tops;
}

export interface Stacking {
  /** Per set, in the order of `pieces`: how far it rolls, how long that takes and when it lands (ms) */
  way: number[];
  fall: number[];
  land: number[];
  /** The last one lies, and a moment later the whole plate is there */
  end: number;
  full: number;
}

/**
 * The sets roll in at the top and pile up from below. All are pulled the same, so none overtakes another, and between
 * two exercises there is a breath. `quick` is for opening the app, the slow one for a finished workout.
 */
export function stacking(sets: readonly number[], quick = false): Stacking {
  const all = pieces(sets);
  const way = all.map((p) => 371 - (p.from + p.to) / 2);
  const fall = way.map((w) => (quick ? 25 : 33) * Math.sqrt(w));
  const beat = quick ? Math.min(30, 420 / all.length) : Math.min(82, 1150 / all.length);
  const breath = quick ? 25 : 85;
  const land: number[] = new Array<number>(all.length).fill(0);
  let at = 0;
  for (let i = all.length - 1; i >= 0; i -= 1) {
    if (i === all.length - 1) at = fall[i] + (quick ? 40 : 200);
    else at += beat + (all[i].exercise === all[i + 1].exercise ? 0 : breath);
    land[i] = at;
  }
  return { way, fall, land, end: at, full: at + (quick ? 20 : 110) };
}
