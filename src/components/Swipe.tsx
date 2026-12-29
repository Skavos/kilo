import { useRef, type PointerEvent, type ReactNode } from 'react';

/** A good third of the width, never more than a thumb can do */
const NEEDED = 0.34;
const NEEDED_MAX_PX = 130;
/** Below this it may still become a scroll */
const START_PX = 12;

/**
 * A row that can be wiped away to the left. It counts only after a good third of the width, before that the row
 * springs back. Never the only way: the same action is always there as a button as well.
 */
export function Swipe({ label, onSwipe, children }: { label: string; onSwipe: () => void; children: ReactNode }) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const faceRef = useRef<HTMLDivElement | null>(null);
  const move = useRef<{ id: number; x: number; y: number; on: boolean; ready: boolean } | null>(null);
  /** A mouse still sends a click after the swipe */
  const swiped = useRef(false);

  const back = () => {
    const face = faceRef.current;
    if (!face) return;
    const from = face.style.translate;
    face.style.translate = '';
    delete boxRef.current?.dataset.ready;
    if (from && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      face.animate([{ translate: from }, { translate: '0 0' }], { duration: 200, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
    }
  };
  const end = (e: PointerEvent, counts: boolean) => {
    const m = move.current;
    if (m?.id !== e.pointerId) return;
    move.current = null;
    if (!m.on) return;
    swiped.current = true;
    window.setTimeout(() => (swiped.current = false), 60);
    back();
    if (counts && m.ready) onSwipe();
  };

  return (
    <div
      ref={boxRef}
      className="swipe"
      onPointerDown={(e) => {
        if (e.button !== 0 || move.current) return;
        move.current = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false, ready: false };
      }}
      onPointerMove={(e) => {
        const m = move.current;
        const [box, face] = [boxRef.current, faceRef.current];
        if (m?.id !== e.pointerId || !box || !face) return;
        const dx = e.clientX - m.x;
        const dy = Math.abs(e.clientY - m.y);
        if (!m.on) {
          if (dy > 10 && dy > Math.abs(dx)) return void (move.current = null);
          if (Math.abs(dx) < START_PX) return;
          m.on = true;
          box.setPointerCapture(e.pointerId);
        }
        face.style.translate = `${dx < 0 ? dx : dx * 0.1}px 0`;
        m.ready = -dx >= Math.min(NEEDED_MAX_PX, box.clientWidth * NEEDED);
        if (m.ready) box.dataset.ready = '';
        else delete box.dataset.ready;
      }}
      onPointerUp={(e) => end(e, true)}
      onPointerCancel={(e) => end(e, false)}
      onClickCapture={(e) => {
        if (!swiped.current) return;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <span aria-hidden="true" className="swipe-under">
        {label}
      </span>
      <div ref={faceRef} className="swipe-face">
        {children}
      </div>
    </div>
  );
}
