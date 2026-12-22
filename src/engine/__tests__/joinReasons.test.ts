import { describe, expect, it } from 'vitest';
import { joinReasons } from '../progression';

describe('joinReasons', () => {
  const up = '87,5 kg statt 85 kg';
  it('says the same thing only once', () => {
    expect(joinReasons([1, 2, 3].map((set) => ({ set, text: up })), 3)).toBe(`Alle 3 Sätze: ${up}.`);
    expect(joinReasons([1, 2].map((set) => ({ set, text: up })), 2)).toBe(`Beide Sätze: ${up}.`);
  });
  it('names the sets when they differ', () => {
    expect(joinReasons([{ set: 1, text: up }, { set: 2, text: up }, { set: 3, text: '80 kg' }], 3)).toBe(`Satz 1 und 2: ${up}. Satz 3: 80 kg.`);
    expect(joinReasons([{ set: 1, text: up }], 1)).toBe(`Satz 1: ${up}.`);
  });
});
