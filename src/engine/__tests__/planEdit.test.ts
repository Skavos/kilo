import { describe, expect, it } from 'vitest';
import { REP_RANGES, repRangeIssue, repRangesFor, setChoicesFor } from '../planEdit';

describe('what the plan offers', () => {
  it('a range that runs backwards is not saved, one repetition alone is fine', () => {
    expect(repRangeIssue(15, 12)).toBe('Von 15 bis 12 geht nicht. Die zweite Zahl muss mindestens so groß sein.');
    expect(repRangeIssue(12, 15)).toBeUndefined();
    expect(repRangeIssue(5, 5)).toBeUndefined();
    for (const [a, b] of REP_RANGES) expect(repRangeIssue(a, b)).toBeUndefined();
  });
  it('the own range is always there, also one an older Kilo saved the wrong way round', () => {
    expect(repRangesFor({ repMin: 8, repMax: 12 })).toEqual([[5, 8], [8, 12], [10, 15], [12, 20]]);
    expect(repRangesFor({ repMin: 6, repMax: 9 })[0]).toEqual([6, 9]);
    expect(repRangesFor({ repMin: 15, repMax: 12 })).toEqual([[15, 12], [5, 8], [8, 12], [10, 15], [12, 20]]);
  });
  it('the number of sets there is can always be seen, and one more', () => {
    expect(setChoicesFor(3)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(setChoicesFor(0)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(setChoicesFor(8)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(setChoicesFor(12)).toHaveLength(12);
    expect(setChoicesFor(15)).toHaveLength(15);
  });
});
