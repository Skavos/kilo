import { describe, expect, it } from 'vitest';
import { deltaForExercise, deltaForSet } from '../../design/focusScroll';

describe('deltaForSet', () => {
  const limits = { topLimit: 200, bottomLimit: 600 };
  it('does not move while the set is visible', () => {
    expect(deltaForSet({ rowTop: 300, rowBottom: 430, ...limits })).toBe(0);
  });
  it('moves only as far as needed', () => {
    expect(deltaForSet({ rowTop: 510, rowBottom: 640, ...limits })).toBe(40);
    expect(deltaForSet({ rowTop: 150, rowBottom: 280, ...limits })).toBe(-50);
  });
  it('keeps the top of the set visible when there is too little room', () => {
    expect(deltaForSet({ rowTop: 250, rowBottom: 700, ...limits })).toBe(50);
  });
});

describe('deltaForExercise', () => {
  const base = { headerBottom: 115, peek: 60, headHeight: 70, bottomLimit: 600 };
  it('puts every next exercise at the same place, from above and from below', () => {
    for (const sectionTop of [-120, 175, 420]) {
      const delta = deltaForExercise({
        ...base,
        sectionTop,
        rowTop: sectionTop + 130,
        rowBottom: sectionTop + 260,
      });
      expect(sectionTop - delta).toBe(175);
    }
  });
  it('goes further only when the next set would hide behind the bar', () => {
    const delta = deltaForExercise({ ...base, sectionTop: 175, rowTop: 520, rowBottom: 650 });
    expect(delta).toBe(50);
  });
});
