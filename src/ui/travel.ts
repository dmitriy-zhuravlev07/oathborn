/**
 * The way to a chapter by a link: header, dots, menu, footer.
 *
 * A near target is scrolled to. A far one is not: the pinned scenes on the way
 * would all run past at many times their speed. The page sinks into the dark,
 * stands at the chapter, and comes back out of it. The header stays above the
 * dark. While it is dark the chapter gets ready (textures, pictures).
 *
 * A section may ask to be entered further in than its top, where its scene
 * already has something to show: --land in its styles is that distance in screens.
 */
import { playSound } from '../audio/sound.ts';
import { env } from '../core/env.ts';
import { prepareNow } from '../core/prepare.ts';
import { getLenis, jumpTo, scrollTo } from '../core/scroll.ts';

/** Nearer than this (in screens) the page just scrolls. */
const NEAR = 1.3;
/** The chapter is shown after this long, ready or not. */
const PATIENCE = 900;

let veil: HTMLElement | null = null;
let trip = 0;
let travelling = false;

/** True while a link moves the page, so the header does not take it for reading on. */
export const isTravelling = (): boolean => travelling;

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const frames = (n: number): Promise<void> =>
  new Promise((resolve) => {
    const next = (left: number): void => {
      if (left <= 0) resolve();
      else requestAnimationFrame(() => next(left - 1));
    };
    next(n);
  });

function placeOf(target: HTMLElement | 0): number {
  if (target === 0) return 0;
  const style = getComputedStyle(target);
  const top = target.getBoundingClientRect().top + window.scrollY - (parseFloat(style.scrollMarginTop) || 0);
  const land = (parseFloat(style.getPropertyValue('--land')) || 0) * window.innerHeight;
  const max = document.documentElement.scrollHeight - window.innerHeight;
  return Math.min(max, Math.max(0, Math.round(top + land)));
}

/** Takes the page to `target` (0: the top). `covered`: something opaque already hides the page. */
export async function travelTo(target: HTMLElement | 0, covered = false): Promise<void> {
  const mine = ++trip;
  const ready = target ? prepareNow(target) : Promise.resolve();
  if (env.reducedMotion) {
    jumpTo(placeOf(target));
    return;
  }
  const to = placeOf(target);
  if (!travelling && !covered && Math.abs(to - window.scrollY) < window.innerHeight * NEAR) {
    scrollTo(to, 1.2);
    return;
  }

  if (!veil) {
    veil = document.createElement('div');
    veil.className = 'travel-veil';
    veil.setAttribute('aria-hidden', 'true');
    document.body.append(veil);
  }
  travelling = true;
  // The menu has made its own sound.
  if (!covered) playSound('travel');
  getLenis()?.stop();
  veil.classList.toggle('is-instant', covered);
  void veil.offsetWidth;
  veil.classList.add('is-on');
  await Promise.all([wait(covered ? 60 : 360), Promise.race([ready, wait(PATIENCE)])]);
  if (mine !== trip) return;

  // Measured again: a chapter may have changed its height while it got ready.
  jumpTo(placeOf(target));
  // The scenes and the stage draw themselves at the new place under the dark.
  await frames(4);
  if (mine !== trip) return;
  veil.classList.remove('is-on', 'is-instant');
  getLenis()?.start();
  travelling = false;
}
