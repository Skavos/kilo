import type { CSSProperties } from 'react';

export interface Tag {
  name: string;
  fill: string;
  /** Text on the fill, always ≥ 4.5:1 (checked in tags.test.ts) */
  on: string;
}

/**
 * Colours of competition weight plates. Each training day of a plan keeps one of them,
 * in the order of the plan, everywhere in the app. A colour never carries meaning alone:
 * the name of the day (OK 1, UK 2 …) always stands next to it.
 */
export const TAGS: readonly Tag[] = [
  { name: 'Blau', fill: '#2F6BD3', on: '#FFFFFF' },
  { name: 'Gelb', fill: '#E5AB2C', on: '#191816' },
  { name: 'Rot', fill: '#CF3A29', on: '#FFFFFF' },
  { name: 'Grün', fill: '#27845A', on: '#FFFFFF' },
  { name: 'Weiß', fill: '#EDE8DB', on: '#191816' },
  { name: 'Stahl', fill: '#A8B0B5', on: '#191816' },
];

/** Workouts without a (still known) training day */
export const PLAIN_TAG: Tag = { name: 'Eisen', fill: '#9A958A', on: '#191816' };

export function tagFor(orderIndex: number | undefined): Tag {
  if (orderIndex === undefined || orderIndex < 0) return PLAIN_TAG;
  return TAGS[orderIndex % TAGS.length];
}

/** Sets the accent of a whole area to the colour of one training day. */
export function tagStyle(orderIndex: number | undefined): CSSProperties {
  const tag = tagFor(orderIndex);
  return { '--tag': tag.fill, '--on-tag': tag.on } as CSSProperties;
}
