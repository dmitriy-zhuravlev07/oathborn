/**
 * The menu of narrow screens: a button in the header and, over the page, the
 * nine chapters with the way to pre-registration. The header stays above it,
 * so the button that opened it closes it. The links are taken from the
 * chapter navigation, which is hidden on these screens; it also marks the
 * current one (src/ui/chapter-nav.ts, by the class .menu__link).
 */
import { gsap } from '../core/gsap.ts';
import { playSound } from '../audio/sound.ts';
import { env } from '../core/env.ts';
import { lockScroll } from '../core/scroll.ts';
import { attachFrame } from './frame.ts';
import { ornaments } from './ornaments.ts';

/** Builds the button and the menu. Call before initUi(), which draws its button, and before initAnchors(). */
export function initMenu(header: HTMLElement | null): void {
  const actions = header?.querySelector<HTMLElement>('.site-header__actions');
  const items = [...document.querySelectorAll<HTMLAnchorElement>('.chapter-nav__item')];
  if (!header || !actions || !items.length) return;

  const button = document.createElement('button');
  button.className = 'menu-toggle';
  button.type = 'button';
  button.dataset.frame = 'lozenge';
  button.setAttribute('aria-label', 'Menu');
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-controls', 'menu');
  button.innerHTML = '<span class="menu-toggle__fill" aria-hidden="true"></span><span class="menu-toggle__lines" aria-hidden="true"><i></i><i></i></span>';
  actions.append(button);
  attachFrame(button);

  const box = document.createElement('div');
  box.className = 'menu';
  box.id = 'menu';
  box.hidden = true;
  // On a short screen the list itself scrolls.
  box.dataset.lenisPrevent = '';
  box.innerHTML = `<div class="menu__backdrop" aria-hidden="true"><span class="menu__sigil" data-ornament="sigil"></span></div>
    <nav class="menu__body" aria-label="Chapters">
      <ol class="menu__list">${items
        .map((item) => {
          const label = item.querySelector('.chapter-nav__label');
          const numeral = label?.querySelector('b')?.textContent ?? '';
          const name = label?.lastChild?.textContent ?? '';
          return `<li><a class="menu__link" href="${item.getAttribute('href') ?? ''}"><i class="menu__mark" aria-hidden="true">${ornaments.spark()}</i><span class="menu__num">${numeral}</span><span class="menu__name">${name}</span></a></li>`;
        })
        .join('')}</ol>
      <a class="btn btn--primary menu__cta" href="#oath">Pre-register</a>
    </nav>`;
  header.after(box);

  const backdrop = box.querySelector<HTMLElement>('.menu__backdrop');
  const rows = [...box.querySelectorAll<HTMLElement>('.menu__list li, .menu__cta')];
  /** Everything the menu covers: out of reach while it is open. */
  const covered = [...document.querySelectorAll<HTMLElement>('#page, .site-footer, .chapter-nav, .site-header__logo')];

  let shown = false;
  let motion: gsap.core.Timeline | null = null;

  const set = (on: boolean): void => {
    shown = on;
    playSound(on ? 'open' : 'close');
    button.setAttribute('aria-expanded', String(on));
    header.classList.toggle('is-menu', on);
    for (const el of covered) el.inert = on;
    lockScroll(on);
  };

  const show = (): void => {
    if (shown) return;
    set(true);
    motion?.kill();
    box.hidden = false;
    box.scrollTop = 0;
    motion = gsap
      .timeline({ defaults: { ease: 'oath.out' } })
      .fromTo(backdrop, { opacity: 0 }, { opacity: 1, duration: 0.45, ease: 'power1.out' }, 0)
      .fromTo(rows, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.7, stagger: 0.035 }, 0.08);
    if (env.reducedMotion) motion.progress(1);
  };

  const hide = (): void => {
    if (!shown) return;
    set(false);
    motion?.kill();
    motion = gsap
      .timeline({ onComplete: () => void (box.hidden = true) })
      .to(rows, { opacity: 0, duration: 0.2, ease: 'power1.in' }, 0)
      .to(backdrop, { opacity: 0, duration: 0.35, ease: 'power1.in' }, 0.08);
    if (env.reducedMotion) motion.progress(1);
  };

  button.addEventListener('click', () => (shown ? hide() : show()));
  // The page is let go first, then the link takes it to its chapter (initAnchors).
  box.addEventListener('click', (event) => {
    if ((event.target as Element).closest('a')) hide();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !shown) return;
    hide();
    button.focus({ preventScroll: true });
  });
  // The header's own links are back (menu.css has the same query).
  window.matchMedia('(orientation: portrait), (max-width: 1023px)').addEventListener('change', (event) => {
    if (!event.matches) hide();
  });
}
