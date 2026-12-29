import { describe, expect, it } from 'vitest';
import { WriteQueue } from '../writeQueue';

/** A phone that refuses to store for a while */
function phone() {
  const stored = new Map<string, number>();
  const heard: boolean[] = [];
  const state = { full: false, writes: 0 };
  const queue = new WriteQueue((failed) => heard.push(failed));
  const put = (id: string, value: number) =>
    queue.add(async () => {
      state.writes += 1;
      await Promise.resolve();
      if (state.full) throw new Error('QuotaExceededError');
      stored.set(id, value);
    });
  return { stored, heard, state, queue, put };
}

describe('WriteQueue', () => {
  it('stores in the order of the taps, even if they come at once', async () => {
    const p = phone();
    const all = await Promise.all([p.put('a', 1), p.put('a', 2), p.put('b', 3), p.put('a', 4)]);
    expect(all).toEqual([true, true, true, true]);
    expect([...p.stored]).toEqual([['a', 4], ['b', 3]]);
    expect(p.heard).not.toContain(true);
  });

  it('says that a set is not stored, keeps it and stores it once when it works again', async () => {
    const p = phone();
    await p.put('a', 60);
    p.state.full = true;
    expect(await p.put('b', 60)).toBe(false);
    expect(await p.put('b', 65)).toBe(false); // corrected in the meantime
    expect(p.heard.at(-1)).toBe(true);
    expect([...p.stored.keys()]).toEqual(['a']);

    p.state.full = false;
    expect(await p.queue.flush()).toBe(true);
    expect(p.heard.at(-1)).toBe(false);
    expect([...p.stored]).toEqual([['a', 60], ['b', 65]]);

    const { writes } = p.state;
    expect(await p.queue.flush()).toBe(true);
    expect(p.state.writes).toBe(writes); // nothing is done a second time
  });

  it('the next set takes the one that failed along', async () => {
    const p = phone();
    p.state.full = true;
    await p.put('a', 1);
    p.state.full = false;
    expect(await p.put('b', 2)).toBe(true);
    expect([...p.stored]).toEqual([['a', 1], ['b', 2]]);
  });

  it('forgets nothing that is added right when a round ends', async () => {
    const p = phone();
    await p.put('a', 1).then(() => p.put('b', 2));
    const [, last] = [p.put('c', 3), p.queue.flush()];
    await last;
    expect(p.stored.size).toBe(3);
  });
});
