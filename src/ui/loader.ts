/**
 * The loader: the mark of the game, the O of its wordmark, is drawn stroke by
 * stroke as the first screen arrives, and the runes around it light up. At a
 * hundred the ring is closed; then it opens outwards and dissolves into sparks,
 * and the dark lifts off the hero.
 *
 * Markup and styles are in index.html, so it is there from the first frame.
 * All of its motion is CSS transitions of transform and opacity: they run on
 * the compositor and stay smooth while the page is being built underneath.
 * Progress is real: every part of the first screen is a share of it.
 */
import { gsap } from '../core/gsap.ts';
import { env } from '../core/env.ts';

export interface Loader {
  /** Counts `weight` when the promise settles, and hands the promise on. */
  track<T>(weight: number, part: Promise<T>): Promise<T>;
  /** Counts `weight` now. */
  step(weight: number): void;
  /** The ring closes. Resolves when the first screen may begin. */
  finish(): Promise<void>;
  /** The dark lifts, and the loader is gone. */
  leave(): void;
}

/** What the inline script in index.html has already shown. */
const HEAD_START = 0.14;
/** The end of the ring is drawn in CSS (0.45s); then a beat of light. */
const CLOSE_MS = 320;
const LIGHT_MS = 80;

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export function initLoader(total: number): Loader {
  const el = document.querySelector<HTMLElement>('.loader');
  const count = el?.querySelector<HTMLElement>('.loader__count');
  const shown = { value: 0 };
  let done = 0;

  void document.fonts.load('1em "Marcellus SC"').then(() => el?.classList.add('has-type'));

  const show = (value: number, duration: number): void => {
    if (!el) return;
    el.style.setProperty('--p', value.toFixed(3));
    el.setAttribute('aria-valuenow', String(Math.round(value * 100)));
    gsap.to(shown, {
      value: value * 100,
      duration,
      ease: 'power1.out',
      overwrite: true,
      onUpdate: () => {
        if (count) count.textContent = String(Math.round(shown.value));
      },
    });
  };

  const step = (weight: number): void => {
    done = Math.min(total, done + weight);
    // The last few per cent belong to finish().
    show(HEAD_START + (0.96 - HEAD_START) * (done / total), 0.6);
  };

  return {
    step,
    track(weight, part) {
      const counted = (): void => step(weight);
      part.then(counted, counted);
      return part;
    },
    async finish() {
      if (!el) return;
      show(1, 0.3);
      if (env.reducedMotion) return;
      await wait(CLOSE_MS);
      el.classList.add('is-whole');
      await wait(LIGHT_MS);
    },
    leave() {
      if (!el) return;
      el.classList.add('is-leaving');
      setTimeout(() => el.remove(), 1700);
    },
  };
}
