/**
 * A number that counts up from zero to its data-count, in its own time. It
 * keeps the width of the full number, so the words beside it do not move.
 */
import { gsap } from '../core/gsap.ts';

/** Sets the number to zero and returns the count, paused. */
export function countUp(el: HTMLElement): gsap.core.Tween {
  const end = Number(el.dataset.count ?? '0');
  el.textContent = String(end);
  // In em, so it holds when the size of the type changes.
  const width = el.getBoundingClientRect().width / (parseFloat(getComputedStyle(el).fontSize) || 16);
  if (width) el.style.minWidth = `${width.toFixed(3)}em`;
  const c = { v: 0 };
  const draw = (): void => {
    el.textContent = String(Math.round(c.v));
  };
  draw();
  return gsap.to(c, { v: end, duration: 1.6, ease: 'power2.out', paused: true, onUpdate: draw });
}
