/**
 * Smooth scroll (Lenis) driven by the GSAP ticker and kept in sync with ScrollTrigger.
 * One clock for everything: Lenis, ScrollTrigger, tweens and the WebGL stage
 * all advance on gsap.ticker.
 */
import Lenis from 'lenis';
import { gsap, ScrollTrigger } from './gsap.ts';
import { env } from './env.ts';

let lenis: Lenis | null = null;

export function initScroll(): Lenis | null {
  if (lenis) return lenis;

  // Native scrolling with reduced motion: no inertia, no smoothing.
  if (env.reducedMotion) {
    ScrollTrigger.refresh();
    return null;
  }

  lenis = new Lenis({
    autoRaf: false,
    lerp: 0.09,
    wheelMultiplier: 1,
    smoothWheel: true,
  });

  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis?.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);

  return lenis;
}

export function getLenis(): Lenis | null {
  return lenis;
}

let jumping = false;

/** True while jumpTo moves the page: nobody is scrolling it. */
export const isJumping = (): boolean => jumping;

/** Takes the page there at once. */
export function jumpTo(y: number): void {
  jumping = true;
  if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
  else window.scrollTo(0, y);
  ScrollTrigger.update();
  jumping = false;
}

/**
 * Scrolls to an element or position. Far targets go through `travelTo` (src/ui/travel.ts).
 * `onArrive` is not called if the reader takes over on the way.
 */
export function scrollTo(target: string | HTMLElement | number, duration = 1.6, onArrive?: () => void): void {
  if (lenis) {
    lenis.scrollTo(target, { duration, ...(onArrive && { onComplete: onArrive }) });
    return;
  }
  if (typeof target === 'number') {
    window.scrollTo({ top: target });
  } else {
    const el = typeof target === 'string' ? document.querySelector(target) : target;
    el?.scrollIntoView();
  }
  onArrive?.();
}

const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End']);

/** While an overlay is open: a wheel or a key outside its own scrolling parts and controls does nothing. */
function hold(event: Event): void {
  const target = event.target as Element | null;
  if (target?.closest('[data-lenis-prevent]')) return;
  if (event instanceof KeyboardEvent) {
    // The space bar presses a button, these keys move a slider.
    if (target?.closest(event.key === ' ' ? 'button, input' : 'input')) return;
    if (event.key !== ' ' && !SCROLL_KEYS.has(event.key)) return;
  }
  event.preventDefault();
}

/**
 * Holds the page still while an overlay (notice, viewer, menu) is open. A
 * scrollbar that takes up width stays where it is: hiding it, even with its
 * place kept, is seen as a jump. Wheel and keys are held back instead. Where
 * scrollbars lie over the page (phones) the page is simply not scrollable.
 */
export function lockScroll(locked: boolean): void {
  const root = document.documentElement;
  if (locked) lenis?.stop();
  else lenis?.start();
  root.classList.toggle('is-scroll-locked', locked && window.innerWidth <= root.clientWidth);
  const change = locked ? window.addEventListener : window.removeEventListener;
  change('wheel', hold, { passive: false } as AddEventListenerOptions);
  change('keydown', hold);
}
