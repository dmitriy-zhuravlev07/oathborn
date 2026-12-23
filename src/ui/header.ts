/**
 * Site header: hides while the reader scrolls down and returns on the way up.
 * Past the first screen it gets a denser backdrop so links stay readable.
 * Only the reader's own scrolling hides it: not the place the browser goes
 * back to after a reload, nor a jump by a link.
 */
import { ScrollTrigger } from '../core/gsap.ts';
import { isJumping } from '../core/scroll.ts';
import { isTravelling } from './travel.ts';

export function initHeader(header: HTMLElement | null): void {
  if (!header) return;
  let own = false;
  for (const name of ['wheel', 'touchmove', 'keydown', 'mousedown'] as const) {
    window.addEventListener(name, () => (own = true), { once: true, passive: true });
  }
  ScrollTrigger.create({
    start: 0,
    end: 'max',
    onUpdate(self) {
      const y = self.scroll();
      header.classList.toggle('is-scrolled', y > window.innerHeight * 0.6);
      // Within a scene (a feature picked from the list) it stays as it was.
      if (isJumping() && !isTravelling()) return;
      header.classList.toggle('is-hidden', own && !isTravelling() && self.direction === 1 && y > window.innerHeight * 0.25);
    },
  });
}
