import { useEffect, useRef, useState } from 'react';
import { GripVertical } from 'lucide-react';
import { Sheet } from '../../components/Sheet';

interface OrderSheetProps {
  /** What is still to do, in order */
  items: { id: string; name: string }[];
  onReorder: (ids: string[]) => void;
  onClose: () => void;
}

interface Drag {
  pointerId: number;
  from: number;
  to: number;
  /** Finger position inside the scrolled list when the drag began */
  startY: number;
  /** How far the row is away from its place. It never leaves the list, or that would grow with it */
  shift: number;
  /** Middle and height of every row before anything moved */
  rows: { middle: number; height: number }[];
}

/** This close to the edge of the list it scrolls by itself */
const EDGE_PX = 56;

const move = (ids: string[], from: number, to: number) => {
  const next = [...ids];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

/**
 * All open exercises of this workout in one short list. Only the grip drags, so the list still
 * scrolls and nothing moves by accident. Every drop is saved at once, a drag that is interrupted
 * (call, back gesture, second finger) changes nothing.
 */
export function OrderSheet({ items, onReorder, onClose }: OrderSheetProps) {
  const listRef = useRef<HTMLOListElement | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const clientY = useRef(0);
  const [said, setSaid] = useState('');
  const ids = items.map((i) => i.id);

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
    const top = row.middle - row.height / 2;
    const room = last.middle + last.height / 2 - row.height - top;
    const y = clientY.current - list.getBoundingClientRect().top;
    const shift = Math.max(-top, Math.min(room, y - d.startY));
    const middle = row.middle + shift;
    // The row changes places once its edge has passed the middle of the next one
    let to = d.from;
    const half = row.height / 2;
    while (to < d.rows.length - 1 && middle + half > d.rows[to + 1].middle) to++;
    while (to > 0 && middle - half < d.rows[to - 1].middle) to--;
    if (shift !== d.shift || to !== d.to) put({ ...d, shift, to });
  };

  // Long lists and large type: held at the edge, the list goes on
  const dragging = drag !== null;
  useEffect(() => {
    const scroller = listRef.current?.parentElement;
    if (!dragging || !scroller) return;
    let frame = requestAnimationFrame(function step() {
      const { top, bottom } = scroller.getBoundingClientRect();
      const over = Math.max(0, clientY.current - (bottom - EDGE_PX)) - Math.max(0, top + EDGE_PX - clientY.current);
      if (over !== 0) {
        scroller.scrollTop += Math.max(-10, Math.min(10, over / 5));
        follow();
      }
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [dragging]);

  const commit = (from: number, to: number) => {
    if (from === to) return;
    onReorder(move(ids, from, to));
    setSaid(`${items[from].name}, Platz ${to + 1} von ${items.length}`);
  };

  const shiftOf = (index: number) => {
    if (!drag) return 0;
    const { from, to, rows } = drag;
    if (index === from) return drag.shift;
    if (index > from && index <= to) return -rows[from].height;
    if (index < from && index >= to) return rows[from].height;
    return 0;
  };

  return (
    <Sheet
      title="Reihenfolge"
      subtitle="Nur für heute. Dein Plan bleibt, wie er ist."
      onClose={onClose}
      footer={
        <button type="button" onClick={onClose} className="btn-primary mb-3 w-full min-h-[56px] rounded-[3px] text-[1.0625rem]">
          Fertig
        </button>
      }
    >
      <ol ref={listRef} className="relative divide-y divide-line">
        {items.map((item, index) => {
          const held = drag?.from === index;
          return (
            <li
              key={item.id}
              data-order-id={item.id}
              style={{ transform: drag ? `translateY(${shiftOf(index)}px)` : undefined }}
              className={`relative flex items-center select-none ${held ? 'z-10 bg-raised' : 'bg-surface'} ${
                drag && !held ? 'transition-transform duration-150 motion-reduce:transition-none' : ''
              }`}
            >
              <span className="flex-1 min-w-0 pl-4 py-3 font-medium leading-snug break-words hyphens-auto">{item.name}</span>
              <button
                type="button"
                aria-label={`${item.name} verschieben, Platz ${index + 1} von ${items.length}`}
                className={`w-16 self-stretch min-h-[52px] shrink-0 flex items-center justify-center touch-none ${
                  held ? 'text-ink' : 'text-ink-2'
                }`}
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  if (dragRef.current) return put(null);
                  if (e.button !== 0 || !listRef.current) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  const top = listRef.current.getBoundingClientRect().top;
                  clientY.current = e.clientY;
                  put({
                    pointerId: e.pointerId,
                    from: index,
                    to: index,
                    startY: e.clientY - top,
                    shift: 0,
                    rows: Array.from(listRef.current.children, (el) => {
                      const r = el.getBoundingClientRect();
                      return { middle: r.top - top + r.height / 2, height: r.height };
                    }),
                  });
                }}
                onPointerMove={(e) => {
                  if (dragRef.current?.pointerId !== e.pointerId) return;
                  clientY.current = e.clientY;
                  follow();
                }}
                onPointerUp={(e) => {
                  const d = dragRef.current;
                  if (d?.pointerId !== e.pointerId) return;
                  put(null);
                  commit(d.from, d.to);
                }}
                onPointerCancel={() => put(null)}
                onKeyDown={(e) => {
                  const to = index + (e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0);
                  if (to === index) return;
                  e.preventDefault();
                  if (to >= 0 && to < items.length) commit(index, to);
                }}
              >
                <GripVertical aria-hidden="true" className="w-6 h-6" />
              </button>
            </li>
          );
        })}
      </ol>
      <p role="status" className="sr-only">
        {said}
      </p>
    </Sheet>
  );
}
