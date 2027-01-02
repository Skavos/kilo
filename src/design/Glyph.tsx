import type { ReactNode } from 'react';

const dots = (at: [number, number][], r: number) => (
  <g fill="currentColor" stroke="none">
    {at.map(([x, y]) => (
      <circle key={`${x} ${y}`} cx={x} cy={y} r={r} />
    ))}
  </g>
);
const KEYS = [5, 12, 19].flatMap((y) => [5, 12, 19].map((x): [number, number] => [x, y]));

/**
 * The signs of Kilo, drawn on a grid of 24 with one weight of line. One sign means one thing in the whole app
 * (the table in docs/DESIGN.md), and except for plus, cross, tick and the arrows a word always stands next to it.
 */
const GLYPHS = {
  // What there is
  dumbbell: (
    <g fill="currentColor" stroke="none">
      <rect x="1" y="8.5" width="2.6" height="7" rx="1.3" />
      <rect x="4.6" y="5" width="3.4" height="14" rx="1.6" />
      <rect x="8" y="10.8" width="8" height="2.4" />
      <rect x="16" y="5" width="3.4" height="14" rx="1.6" />
      <rect x="20.4" y="8.5" width="2.6" height="7" rx="1.3" />
    </g>
  ),
  plate: (
    <>
      <circle cx="12" cy="12" r="7.6" strokeWidth="4" />
      <circle cx="12" cy="12" r="1.9" fill="currentColor" stroke="none" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="4" />
      <path d="M3.5 10.3h17M8 2.8v4M16 2.8v4" />
    </>
  ),
  chart: (
    <g fill="currentColor" stroke="none">
      <rect x="3" y="13" width="4.8" height="8" rx="1.5" />
      <rect x="9.6" y="8" width="4.8" height="13" rx="1.5" />
      <rect x="16.2" y="3" width="4.8" height="18" rx="1.5" />
    </g>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.8" />
      <path d="M12 7v5.3l3.3 2" />
    </>
  ),
  flame: (
    <path
      fill="currentColor"
      strokeWidth="1"
      d="M12.2 2.5c.5 3.7 5.6 5.7 5.6 11.1a5.8 5.8 0 0 1-11.6.4c0-2.7 1.4-4.1 2.3-5.4.3 1.4 1 2.1 1.8 2.4-.3-3.3.1-6.3 1.9-8.5Z"
    />
  ),
  note: <path d="M5 3.8h14v16.4H5zM8.5 8.5h7M8.5 12.5h7M8.5 16.3h4" />,
  list: (
    <>
      {dots([[4.2, 6], [4.2, 12], [4.2, 18]], 1.8)}
      <path d="M9.5 6h11M9.5 12h11M9.5 18h11" />
    </>
  ),
  gear: (
    <>
      <path d="M9.8 2.4L14.2 2.4L14.1 5.1L15.4 5.6L17.2 3.6L20.4 6.8L18.4 8.6L18.9 9.9L21.6 9.8L21.6 14.2L18.9 14.1L18.4 15.4L20.4 17.2L17.2 20.4L15.4 18.4L14.1 18.9L14.2 21.6L9.8 21.6L9.9 18.9L8.6 18.4L6.8 20.4L3.6 17.2L5.6 15.4L5.1 14.1L2.4 14.2L2.4 9.8L5.1 9.9L5.6 8.6L3.6 6.8L6.8 3.6L8.6 5.6L9.9 5.1Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  house: <path d="M4 11.2 12 4l8 7.2V20h-5.4v-5.2H9.4V20H4Z" />,
  person: (
    <>
      <circle cx="12" cy="7.6" r="4" />
      <path d="M4.5 20.5c.6-4.2 3.5-6.3 7.5-6.3s6.9 2.1 7.5 6.3" />
    </>
  ),
  bell: <path d="M12 3.2a5.8 5.8 0 0 0-5.8 5.8c0 5-2 6.8-2 8h15.6c0-1.2-2-3-2-8A5.8 5.8 0 0 0 12 3.2ZM9.8 20.5h4.4" />,
  shield: <path d="M12 3 4.8 5.8v5.7c0 4.7 3 7.8 7.2 9.5 4.2-1.7 7.2-4.8 7.2-9.5V5.8ZM8.7 11.8l2.4 2.4 4.3-4.5" />,
  // What can be done
  play: <path fill="currentColor" d="M7.5 5v14l11.5-7Z" />,
  skip: (
    <>
      <path fill="currentColor" d="M5 5.5v13l9.5-6.5Z" />
      <path d="M19 5.5v13" strokeWidth="3" />
    </>
  ),
  check: <path d="m5 12.8 4.6 4.6L19.2 7" />,
  flag: (
    <>
      <path fill="currentColor" d="M5.5 13.5v-9c4-2 7 2 13 0v9c-6 2-9-2-13 0Z" />
      <path d="M5.5 4.5V21" />
    </>
  ),
  swap: <path d="M7 3.8 3.5 7.3 7 10.8M4 7.3h15M17 13.2l3.5 3.5L17 20.2M20 16.7H5" />,
  first: <path d="M5 3.8h14M12 20.5V9M6.5 14 12 8.5l5.5 5.5" />,
  later: <path d="M5 20.2h14M12 3.5V15M6.5 10l5.5 5.5L17.5 10" />,
  sort: <path d="M8 4v16M4.3 7.7 8 4l3.7 3.7M16 20V4M12.3 16.3 16 20l3.7-3.7" />,
  tune: (
    <>
      <path d="M3.5 7h8M17.5 7h3M3.5 17h3M12.5 17h8" />
      <circle cx="14.5" cy="7" r="2.8" />
      <circle cx="9.5" cy="17" r="2.8" />
    </>
  ),
  pen: <path d="M4 20l1-4.5L16.3 4.2a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19ZM14.5 6l3.5 3.5" />,
  trash: <path d="M4 6.5h16M9 6.2V4h6v2.2M6.2 6.5 7 20h10l.8-13.5M10 10.5V16M14 10.5V16" />,
  undo: <path d="M8.5 4 4 8.5 8.5 13M4.5 8.5H14A5.75 5.75 0 0 1 14 20H8" />,
  erase: <path d="M8.5 5H21v14H8.5L2.5 12ZM11.8 9.5l5 5M16.8 9.5l-5 5" />,
  copy: (
    <>
      <rect x="8" y="8" width="12.5" height="12.5" rx="3.2" />
      <path d="M5 15.5A1.8 1.8 0 0 1 3.5 13.7V6.5a3 3 0 0 1 3-3h7.2A1.8 1.8 0 0 1 15.5 5" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m15.5 15.5 5 5" />
    </>
  ),
  keys: dots(KEYS, 2),
  more: dots([[5, 12], [12, 12], [19, 12]], 2),
  plus: <path d="M12 4.5v15M4.5 12h15" />,
  minus: <path d="M4.5 12h15" />,
  cross: <path d="M6 6l12 12M18 6 6 18" />,
  // Which way
  up: <path d="M12 20V5M5.5 11.2 12 4.7l6.5 6.5" />,
  down: <path d="M12 4v15M5.5 12.8 12 19.3l6.5-6.5" />,
  change: <path d="m7.5 9 4.5-4.5L16.5 9M7.5 15l4.5 4.5 4.5-4.5" />,
  open: <path d="m9 5.5 6.5 6.5L9 18.5" />,
  back: <path d="M15 5.5 8.5 12l6.5 6.5" />,
  fold: <path d="m5.5 9 6.5 6.5L18.5 9" />,
} satisfies Record<string, ReactNode>;

export type GlyphName = keyof typeof GLYPHS;

interface GlyphProps {
  name: GlyphName;
  /** In px, or as text: „1.1em“ grows with large type */
  size?: number | string;
  weight?: number;
  className?: string;
}

export function Glyph({ name, size = 22, weight = 2.2, className = '' }: GlyphProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`glyph ${className}`}
      style={{ width: size, height: size }}
    >
      {GLYPHS[name]}
    </svg>
  );
}
