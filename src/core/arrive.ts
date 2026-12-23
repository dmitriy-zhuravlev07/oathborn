/**
 * How things come in as the page is scrolled. Each one starts by its own place
 * on the screen, as soon as it shows at the bottom, not by the place of its
 * chapter: a chapter that is partly in view must never stand empty.
 */
import { gsap, ScrollTrigger } from './gsap.ts';
import { env } from './env.ts';

/** For the `start` of a ScrollTrigger whose trigger is the thing itself. */
export const SEEN = 'top 95%';

/** Fades the elements up, each when it is seen; those seen together come one after another. */
export function arrive(targets: Element[], { y = 24, duration = 0.9, stagger = 0.1 } = {}): void {
  if (env.reducedMotion || !targets.length) return;
  gsap.set(targets, { opacity: 0, y });
  ScrollTrigger.batch(targets, {
    // The shift is not part of the place.
    start: `top-=${y} ${SEEN.split(' ')[1]}`,
    once: true,
    onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration, stagger, ease: 'oath.out' }),
  });
}
