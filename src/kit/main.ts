/**
 * Interface kit page (kit.html): the hero assembled from the kit, then every
 * element with its states. Dev-only service page, not part of the site build.
 *
 * The dock at the bottom left moves the light from Sunspire to the Void.
 */
import { loadFonts } from '../core/fonts.ts';
import '../styles/tokens.css';
import '../styles/base.css';
import '../styles/ui.css';
import '../styles/hero.css';
import './kit.css';

import { gsap, ScrollTrigger } from '../core/gsap.ts';
import { initScroll } from '../core/scroll.ts';
import { setLight, onLightChange } from '../core/light.ts';
import { initGlStage } from '../gl/stage.ts';
import { initUi, initCursor, initHeader, runeDecode } from '../ui/index.ts';
import { refreshFrames } from '../ui/frame.ts';
import { initHero } from '../sections/hero.ts';

// Placeholder art: calibration renders from references/tests until the real
// images (E01, C01, C07) are generated and processed into public/img.
import skyUrl from '../../references/tests/r3-sunspire.webp';

const ART: Record<string, string> = { sky: skyUrl };

const RAMPS: Array<[string, string[]]> = [
  ['Base', ['950', '900', '850', '800', '700', '600', '500'].map((s) => `--base-${s}`)],
  ['Text', ['50', '100', '200', '300', '400', '500', '600'].map((s) => `--text-${s}`)],
  ['Metal', ['50', '100', '200', '300', '400', '500', '600', '700', '800'].map((s) => `--metal-${s}`)],
  ['Sun', ['50', '100', '200', '300', '400', '500', '600', '700', '800'].map((s) => `--sun-${s}`)],
  ['Void', ['50', '100', '200', '300', '400', '500', '600', '700', '800'].map((s) => `--void-${s}`)],
  ['Accent', ['50', '100', '200', '300', '400', '500', '600', '700', '800'].map((s) => `--accent-${s}`)],
];

function buildRamps(): void {
  const host = document.querySelector('[data-kit="ramps"]');
  if (!host) return;
  host.innerHTML = RAMPS.map(
    ([name, vars]) => `
      <div class="kit-ramp">
        <span class="label">${name}</span>
        <div class="kit-ramp__swatches">
          ${vars.map((v) => `<div class="kit-ramp__swatch" style="background: var(${v})"><span>${v.replace('--', '')}</span></div>`).join('')}
        </div>
      </div>`,
  ).join('');
}

function initDock(): void {
  const dock = document.querySelector<HTMLElement>('.kit-dock');
  const toggle = dock?.querySelector<HTMLButtonElement>('.kit-dock__toggle');
  const range = dock?.querySelector<HTMLInputElement>('.kit-dock__range');
  const value = dock?.querySelector<HTMLOutputElement>('.kit-dock__value');
  if (!dock || !toggle || !range || !value) return;

  toggle.addEventListener('click', () => {
    const open = !dock.classList.contains('is-open');
    dock.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
  });

  range.addEventListener('input', () => setLight(range.valueAsNumber));
  onLightChange((v) => {
    range.value = String(v);
    value.textContent = v.toFixed(2);
  });

  const proxy = { v: 0 };
  for (const button of dock.querySelectorAll<HTMLButtonElement>('[data-light-preset]')) {
    button.addEventListener('click', () => {
      proxy.v = Number(range.value);
      gsap.to(proxy, {
        v: Number(button.dataset.lightPreset),
        duration: 1.6,
        ease: 'oath.inOut',
        onUpdate: () => setLight(proxy.v),
      });
    });
  }
}

function initReplays(): void {
  const runes = document.querySelector<HTMLElement>('[data-kit-runes]');
  const replayRunes = (): void => {
    if (runes) runeDecode(runes, { duration: 1.2 });
  };
  const replayLines = (): void => {
    gsap.fromTo('.kit-line-demo .oline__rule', { scaleX: 0 }, { scaleX: 1, duration: 1.4, ease: 'oath.out' });
    gsap.fromTo('.kit-line-demo .oline__node', { opacity: 0, scale: 0.5 }, { opacity: 1, scale: 1, duration: 0.8, ease: 'oath.out' });
  };

  document.querySelector('[data-kit-replay="runes"]')?.addEventListener('click', replayRunes);
  document.querySelector('[data-kit-replay="lines"]')?.addEventListener('click', replayLines);

  // Play both once when they first come into view.
  ScrollTrigger.create({ trigger: runes, start: 'top 85%', once: true, onEnter: replayRunes });
  ScrollTrigger.create({ trigger: '.kit-line-demo', start: 'top 85%', once: true, onEnter: replayLines });
}

async function boot(): Promise<void> {
  for (const img of document.querySelectorAll<HTMLImageElement>('img[data-art]')) {
    const src = ART[img.dataset.art ?? ''];
    if (src) img.src = src;
  }

  buildRamps();

  initScroll();
  const canvas = document.querySelector<HTMLCanvasElement>('.gl-stage');
  const stage = canvas ? initGlStage(canvas) : null;

  initUi();
  // No music here: the buttons only change their look.
  for (const el of document.querySelectorAll('.sound-toggle')) {
    el.addEventListener('click', () => el.setAttribute('aria-pressed', String(el.getAttribute('aria-pressed') !== 'true')));
  }
  initCursor();
  initHeader(document.querySelector<HTMLElement>('.site-header'));
  initDock();
  initReplays();

  const heroEl = document.querySelector<HTMLElement>('.hero');
  if (!heroEl) return;
  const hero = initHero(heroEl, stage);

  const heroImages = [...heroEl.querySelectorAll('img')].map((img) => img.decode().catch(() => undefined));
  await Promise.all([loadFonts(), ...heroImages]);
  refreshFrames();
  ScrollTrigger.refresh();

  void hero.intro();
  document.documentElement.classList.remove('is-loading');
}

void boot();
