/**
 * The 404 page: the visitor has ended up in the Hollow. The art of the Hollow
 * (E09, framed with an empty middle), the figure 404 whose zero is the sigil of
 * the logo, and ways back.
 *
 * Built apart from the landing page (see vite.config.ts) and kept light: no
 * three.js, no sound. The rising motes are plain CSS.
 */
import { loadFonts } from '../core/fonts.ts';
import '../styles/tokens.css';
import '../styles/base.css';
import '../styles/ui.css';
import './not-found.css';

import { gsap } from '../core/gsap.ts';
import { env } from '../core/env.ts';
import { mountImages, whenLoaded } from '../core/images.ts';
import { initCursor, initUi, runeDecode } from '../ui/index.ts';

const MOTES = 34;

/** Violet sparks rising out of the depth, each on its own clock. */
function addMotes(box: HTMLElement): void {
  if (env.reducedMotion) return;
  const between = (a: number, b: number): number => a + Math.random() * (b - a);
  for (let i = 0; i < MOTES; i++) {
    const mote = document.createElement('i');
    const near = Math.random() ** 3;
    const time = between(9, 20);
    mote.style.cssText = `left:${between(0, 100).toFixed(1)}%;--s:${(1.5 + near * 4).toFixed(1)}px;--x:${between(-7, 9).toFixed(1)}vw;--o:${between(0.35, 0.95).toFixed(2)};animation-duration:${time.toFixed(1)}s;animation-delay:${(-Math.random() * time).toFixed(1)}s`;
    box.append(mote);
  }
}

function intro(root: HTMLElement): void {
  const $ = (selector: string): HTMLElement => root.querySelector<HTMLElement>(selector)!;
  const label = $('.lost__label');
  const decode = runeDecode(label, { duration: 1 });
  const tl = gsap
    .timeline({ defaults: { ease: 'oath.out' } })
    .from($('.lost__art'), { opacity: 0, scale: 1.06, duration: 2.2, ease: 'power2.out' }, 0)
    .add(decode, 0.25)
    .from(root.querySelectorAll('.lost__code > span:not(.lost__zero)'), { opacity: 0, x: (i: number) => (i ? 50 : -50), duration: 1.3 }, 0.3)
    // The ring closes as far as it can, then the oath goes through it.
    .fromTo(root.querySelector('.lost__zero .sigil-draw'), { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.3, ease: 'power2.inOut' }, 0.25)
    .from(root.querySelector('.lost__zero .sigil-oath'), { scaleY: 0, transformOrigin: '50% 0%', duration: 0.9 }, 0.95)
    .from(root.querySelectorAll('.lost__zero .o-fill, .lost__zero .o-core'), { opacity: 0, scale: 0, transformOrigin: '50% 50%', duration: 0.8, stagger: 0.12 }, 0.85)
    .from([$('.lost__title'), $('.lost__text'), $('.lost__home'), $('.lost__links')], { opacity: 0, y: 16, duration: 0.9, stagger: 0.09 }, 0.7);
  if (env.reducedMotion) tl.progress(1);
}

async function boot(): Promise<void> {
  const root = document.querySelector<HTMLElement>('.lost');
  if (!root) return;
  const images = mountImages(root, true);
  addMotes(root.querySelector<HTMLElement>('.lost__motes')!);
  initUi();
  initCursor();
  const slow = new Promise((resolve) => setTimeout(resolve, 2500));
  await Promise.race([Promise.all([loadFonts(), ...images.map((img) => whenLoaded(img))]), slow]);
  document.documentElement.classList.remove('is-loading');
  intro(root);
}

void boot()
  .catch((error: unknown) => console.error(error))
  // Whatever happens, the way back is in sight.
  .finally(() => document.documentElement.classList.remove('is-loading'));
