import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';

interface Drag {
  pointerId: number;
  from: number;
  to: number;
  /** Where the finger holds the row, seen from its middle */
  grab: number;
  /** How far the row is away from its place. It never leaves the list, or that would grow with it */
  shift: number;
  /** Middle and height of every row once everything is folded */
  rows: { middle: number; height: number }[];
  /** Room between two rows */
  gap: number;
}

/** This close to the edge the page or sheet scrolls by itself */
const EDGE_PX = 56;

const moved = (ids: string[], from: number, to: number) => {
  const next = [...ids];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

/**
 * Rows that can be put in another order. Only the grip drags, so the list still scrolls and nothing moves by
 * accident. A drag that is interrupted (call, back gesture, second finger) changes nothing. While one is on, rows
 * that are unfolded fold: `isMoving` has to hide everything but their head (`data-row-head`).
 */
export function useDragOrder<T extends HTMLElement>(ids: string[], onMove: (ids: string[], from: number, to: number) => void) {
  const listRef = useRef<T | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const clientY = useRef(0);

  const put = (next: Drag | null) => {
    dragRef.current = next;
    setDrag(next);
  };

  const follow = () => {
    const d = dragRef.current;
    const list = listRef.current;
    if (!d || !list) return;
    const row = d.rows[d.from];
    const last = d.rows[d.rows.length - 1];
    const first = d.rows[0];
    const lowest = first.middle - first.height / 2 + row.height / 2;
    const highest = last.middle + last.height / 2 - row.height / 2;
    const middle = Math.max(lowest, Math.min(highest, clientY.current - list.getBoundingClientRect().top - d.grab));
    // The row changes places once its edge has passed the middle of the next one
    let to = d.from;
    const half = row.height / 2;
    while (to < d.rows.length - 1 && middle + half > d.rows[to + 1].middle) to++;
    while (to > 0 && middle - half < d.rows[to - 1].middle) to--;
    const shift = middle - row.middle;
    if (shift !== d.shift || to !== d.to) put({ ...d, shift, to });
  };

  const isMoving = drag !== null;
  // The other rows have just folded: the one in hand is at the finger again before anybody sees it
  useLayoutEffect(() => {
    if (isMoving) follow();
  }, [isMoving]);
  // Long lists and large type: held at the edge, the list goes on
  useEffect(() => {
    if (!isMoving || !listRef.current) return;
    let scroller: HTMLElement = listRef.current;
    while (scroller.parentElement && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    const isPage = scroller === document.documentElement || scroller === document.body;
    let frame = requestAnimationFrame(function step() {
      const { top, bottom } = isPage ? { top: 0, bottom: window.innerHeight - 64 } : scroller.getBoundingClientRect();
      const over = Math.max(0, clientY.current - (bottom - EDGE_PX)) - Math.max(0, top + EDGE_PX - clientY.current);
      if (over !== 0) {
        const by = Math.max(-10, Math.min(10, over / 5));
        if (isPage) window.scrollBy({ top: by, behavior: 'instant' });
        else scroller.scrollTop += by;
        follow();
      }
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [isMoving]);

  const commit = (from: number, to: number) => {
    if (from !== to && ids.length === (dragRef.current?.rows.length ?? ids.length)) onMove(moved(ids, from, to), from, to);
  };

  const rowStyle = (index: number): CSSProperties | undefined => {
    if (!drag) return undefined;
    const { from, to, rows } = drag;
    const shift =
      index === from
        ? drag.shift
        : index > from && index <= to
          ? -(rows[from].height + drag.gap)
          : index < from && index >= to
            ? rows[from].height + drag.gap
            : 0;
    return {
      transform: `translateY(${shift}px)`,
      ...(index === from ? { zIndex: 1 } : { transition: 'transform 150ms' }),
    };
  };

  const grip = (index: number) => ({
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (dragRef.current) return put(null);
      const list = listRef.current;
      if (e.button !== 0 || !list) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      clientY.current = e.clientY;
      const gap = parseFloat(getComputedStyle(list).rowGap) || 0;
      let top = 0;
      const heads = Array.from(list.children, (el) => (el.querySelector<HTMLElement>('[data-row-head]') ?? (el as HTMLElement)).getBoundingClientRect());
      const rows = heads.map(({ height }) => {
        const middle = top + height / 2;
        top += height + gap;
        return { middle, height };
      });
      put({
        pointerId: e.pointerId, from: index, to: index, shift: 0, rows, gap,
        grab: e.clientY - heads[index].top - heads[index].height / 2,
      });
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (dragRef.current?.pointerId !== e.pointerId) return;
      clientY.current = e.clientY;
      follow();
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      const d = dragRef.current;
      if (d?.pointerId !== e.pointerId) return;
      commit(d.from, d.to);
      put(null);
    },
    onPointerCancel: () => put(null),
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      const to = index + (e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0);
      if (to === index) return;
      e.preventDefault();
      if (to >= 0 && to < ids.length) commit(index, to);
    },
  });

  return { listRef, isMoving, heldIndex: drag?.from ?? null, rowStyle, grip };
}
