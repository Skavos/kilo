import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { CX, CY, HEIGHT, WIDTH, edge, pieces, pushApart, shortNames, stacking } from './rim';

export interface PlateRow {
  name: string;
  sets: number;
}

interface PlateProps {
  /** The exercises with their sets, the first one at the top */
  rows: PlateRow[];
  /** Planned = iron with a coloured rim, done = full colour */
  done?: boolean;
  /** The sets roll in once and pile up: quickly when Kilo opens, slowly after a workout */
  play?: 'quick' | 'slow';
}

const at = (deg: number, radius: number) => {
  const a = (deg * Math.PI) / 180;
  return `${(CX + radius * Math.sin(a)).toFixed(2)} ${(CY - radius * Math.cos(a)).toFixed(2)}`;
};
const RIM = 88;

const isStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Front view of the plate of a day, cut off by the screen. For screen readers the same facts stand around it. */
export function Plate({ rows, done = false, play }: PlateProps) {
  const key = rows.map((r) => r.sets).join();
  // Only what is there when it appears rolls in: whatever changes later simply stands there
  const [first] = useState(() => ({ key, play: play && !isStill() ? play : undefined }));
  const [isOver, setIsOver] = useState(false);
  const [landed, setLanded] = useState(0);
  const plays = isOver || first.key !== key ? undefined : first.play;
  const sets = useMemo(() => key.split(',').map(Number), [key]);
  const all = useMemo(() => pieces(sets), [sets]);
  const art = useRef<SVGGElement | null>(null);

  useEffect(() => {
    if (!plays) return;
    const { way, fall, land, full } = stacking(sets, plays === 'quick');
    const moves = [...(art.current?.children ?? [])].map((el, i) => {
      const duration = fall[i] + 80;
      return el.animate(
        [
          { transform: `rotate(${way[i]}deg)`, easing: 'cubic-bezier(0.333, 0, 0.667, 0.333)' },
          { transform: 'rotate(0deg)', offset: fall[i] / duration, easing: 'ease-out' }, // touches
          { transform: 'rotate(0.9deg)', offset: (fall[i] + 35) / duration, easing: 'ease-in' },
          { transform: 'rotate(0deg)' },
        ],
        { duration, delay: land[i] - fall[i], fill: 'backwards' }
      );
    });
    const timers = land.map((ms) => window.setTimeout(() => setLanded((n) => n + 1), ms));
    timers.push(window.setTimeout(() => setIsOver(true), full));
    return () => {
      moves.forEach((m) => m.cancel());
      timers.forEach((t) => window.clearTimeout(t));
      setLanded(0);
    };
  }, [plays, sets]);

  const count = plays ? Math.min(landed, all.length) : all.length;
  const full = done && !plays;
  // They pile up from below: the last exercise is there first
  const isThere = (row: number) => !done || all.slice(all.length - count).some((p) => p.exercise === row);

  return (
    <div className="plate" data-done={full || undefined} data-rolling={plays}>
      <Names rows={rows} isThere={isThere} />
      <svg aria-hidden="true" viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
        <circle cx={CX} cy={CY} r="100" className="p-edge" />
        <circle cx={CX} cy={CY} r="96.5" className="p-groove" />
        <g className="p-slot">
          {all.map((p) => (
            <path key={p.from} d={`M${at(p.from, RIM)}A${RIM} ${RIM} 0 0 1 ${at(p.to, RIM)}`} />
          ))}
        </g>
        <g ref={art} className="p-set">
          {all.map((p) => (
            <path key={p.from} d={`M${at(p.from, RIM)}A${RIM} ${RIM} 0 0 1 ${at(p.to, RIM)}`} />
          ))}
        </g>
        <circle cx={CX} cy={CY} r="79" className="p-edge" />
        <circle cx={CX} cy={CY} r="76" className="p-face" />
        <circle cx={CX} cy={CY} r="28" className="p-hub" />
        <circle cx={CX} cy={CY} r="19" fill="var(--color-steel)" />
        <circle cx={CX} cy={CY} r="15" fill="var(--color-ground)" />
        {full && <circle cx={CX} cy={CY} r="13" fill="var(--color-ink-2)" />}
        <g className="p-text" textAnchor="middle">
          <text x="145" y="106" className="digits p-count">
            {count}
          </text>
          <text x="145" y="121" className="p-word">
            {count === 1 ? 'Satz' : 'Sätze'}
          </text>
        </g>
      </svg>
    </div>
  );
}

/** The day of another sport: small and light, as it hangs on the bar of the week. It slides on from the side */
export function SportPlate({ done = false, play = false }: { done?: boolean; play?: boolean }) {
  return (
    <div className="plate" data-sport={done ? 'done' : 'planned'}>
      <svg aria-hidden="true" viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
        <g className={play ? 'animate-slide-on' : undefined}>
          <circle cx={CX} cy={CY} r="62" className="p-sport" />
          <circle cx={CX} cy={CY} r="28" className="p-hub" />
        </g>
        <circle cx={CX} cy={CY} r="19" fill="var(--color-steel)" />
        <circle cx={CX} cy={CY} r="15" fill="var(--color-ground)" />
      </svg>
    </div>
  );
}

/** The exercises from top to bottom like their sets, all the same distance apart. If there is no room for all of them, none stands there */
function Names({ rows, isThere }: { rows: PlateRow[]; isThere: (row: number) => boolean }) {
  const list = useRef<HTMLOListElement | null>(null);
  const [places, setPlaces] = useState<CSSProperties[]>();
  const names = shortNames(rows.map((r) => r.name));
  const text = names.join('\n');

  useLayoutEffect(() => {
    const ol = list.current;
    if (!ol) return;
    const place = () => {
      const [width, height] = [ol.clientWidth, ol.clientHeight];
      const unit = Math.min(width / WIDTH, height / HEIGHT);
      if (unit === 0) return;
      const items = [...ol.children] as HTMLElement[];
      const centres = items.map((_, i) => ((i + 0.5) / items.length) * height);
      const room = (top: number, bottom: number) => width - (WIDTH - edge(top / unit, bottom / unit)) * unit - 28;
      // The room decides on the lines, the lines on the place, and the place on the room
      let tops: number[] | undefined = centres;
      let widths = centres.map((c) => room(c, c));
      for (let round = 0; round < 3 && tops; round += 1) {
        items.forEach((li, i) => (li.style.width = `${Math.max(0, widths[i])}px`));
        const heights = items.map((li) => li.offsetHeight);
        tops = pushApart(centres, heights, height, 4);
        if (tops) widths = tops.map((t, i) => Math.min(widths[i], room(t, t + heights[i])));
      }
      const fits = tops && items.every((li) => li.scrollWidth <= li.clientWidth + 1);
      setPlaces(fits ? tops!.map((top, i) => ({ top, width: widths[i] })) : undefined);
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(ol);
    let gone = false;
    void document.fonts?.ready.then(() => !gone && place());
    return () => {
      gone = true;
      watch.disconnect();
    };
  }, [text]);

  return (
    <ol ref={list} aria-hidden="true">
      {names.map((name, i) => (
        <li key={i} style={{ ...places?.[i], visibility: places ? undefined : 'hidden', opacity: isThere(i) ? 1 : 0.35 }}>
          {name}
        </li>
      ))}
    </ol>
  );
}
