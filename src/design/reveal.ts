/**
 * Ref for something that just unfolded: brings it into view above the fixed bottom bar,
 * and only as far as needed. Without this, new choices would open unseen behind the bar.
 */
export function revealRef(el: HTMLElement | null): void {
  if (!el) return;
  window.requestAnimationFrame(() => {
    const bar = document.querySelector<HTMLElement>('[data-bottom-bar]');
    const limit = (bar ? bar.getBoundingClientRect().top : window.innerHeight) - 12;
    const rect = el.getBoundingClientRect();
    const delta = Math.min(rect.bottom - limit, rect.top - window.innerHeight * 0.25);
    if (delta > 4) window.scrollBy({ top: delta, behavior: 'smooth' });
  });
}
