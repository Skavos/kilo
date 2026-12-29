/**
 * The finger sees at once that it has hit something. `:active` is not enough: Firefox on the phone waits to see
 * whether the page will be scrolled, and by then a quick tap is over (measured: nothing to see at all).
 * A main action and the numbers next to it answer on touch. Everything else also lies where one scrolls: it waits a
 * moment and stays still if the page moves instead.
 */
const HOLD_MS = 70;
const WAIT_MS = 50;

export function setUpPress(): void {
  let down: HTMLElement | null = null;
  let wait = 0;
  const show = (el: HTMLElement) => {
    window.clearTimeout(wait);
    wait = 0;
    el.dataset.down = '';
  };
  const release = (tapped: boolean) => {
    const el = down;
    down = null;
    if (!el) return;
    if (wait && tapped) show(el);
    window.clearTimeout(wait);
    wait = 0;
    window.setTimeout(() => el !== down && delete el.dataset.down, HOLD_MS);
  };
  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !e.isPrimary || !(e.target instanceof Element)) return;
    release(false);
    const el = e.target.closest<HTMLElement>('button, a, label');
    if (!el || el.matches(':disabled') || e.target.matches('input, select, textarea')) return;
    down = el;
    if (el.matches('.btn-primary, .wo-go, .wo-keys button')) show(el);
    else wait = window.setTimeout(() => show(el), WAIT_MS);
  });
  document.addEventListener('pointerup', () => release(true));
  document.addEventListener('pointercancel', () => release(false));
}
