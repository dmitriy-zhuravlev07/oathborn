/**
 * Hero: intro sequence on load, scroll-out as the page moves on, the
 * looping clip of the hero and the ember layer on the WebGL stage.
 */
import { gsap, ScrollTrigger, SplitText } from '../core/gsap.ts';
import { env } from '../core/env.ts';
import { onScreenChange } from '../core/on-screen.ts';
import { createEmbers } from '../gl/embers.ts';
import type { GlStage } from '../gl/stage.ts';
import { runeDecode } from '../ui/rune-text.ts';

export interface Hero {
  /** Plays the intro. Resolves when the main beats have landed. */
  intro(): Promise<void>;
  /** Puts the blur of the letters in place, so it is painted before the intro. */
  setStage(): void;
  /** Compiles the embers' shader, so the intro does not stop for it. */
  warm(): Promise<void>;
}

type Query = <T extends Element = HTMLElement>(selector: string) => T | null;
type QueryAll = <T extends Element = HTMLElement>(selector: string) => T[];

export function initHero(root: HTMLElement, stage: GlStage | null): Hero {
  const $: Query = (selector) => root.querySelector(selector);
  const $$: QueryAll = (selector) => [...root.querySelectorAll(selector)] as never[];

  // Embers run only while the hero is on screen.
  let onScreen = true;
  onScreenChange(root, (visible) => (onScreen = visible));
  const embers = stage && !env.reducedMotion ? createEmbers({ isActive: () => onScreen }) : null;
  if (stage && embers) stage.add(embers);

  // The wordmark: the sigil O, then the rest split into letters.
  const rest = $('.wordmark__rest');
  const chars: Element[] = rest ? new SplitText(rest, { type: 'chars', charsClass: 'char' }).chars : [];

  initScrollOut(root, embers);

  return {
    setStage: () => {
      if (env.reducedMotion) return;
      gsap.set(chars, { filter: 'blur(10px)' });
    },
    intro: () => {
      gsap.set(chars, { clearProps: 'filter' });
      initFigureVideo(root, () => onScreen);
      return playIntro(root, $, $$, chars, embers);
    },
    warm: async () => {
      if (stage && embers) await embers.warm(stage.renderer);
    },
  };
}

/** Hero loop, rendered from the still and keyed: scripts/process-video.mjs. */
const FIGURE_VIDEO = `${import.meta.env.BASE_URL}video/v01-warden-loop.webm`;

/**
 * Brings the hero to life with a looping clip laid exactly over his picture.
 * The picture is the first frame of the clip, so nobody sees the change-over:
 * the clip fades in standing still, and only then begins to move. The
 * picture stays as the fallback for Safari (no alpha in WebM), reduced motion
 * and slow loads. The clip is fetched during the intro, once the first screen
 * is in, and handed to the player when the intro has landed: starting a
 * decoder takes frames. Plays only while on screen.
 */
function initFigureVideo(root: HTMLElement, isOnScreen: () => boolean): void {
  const figure = root.querySelector<HTMLElement>('.hero__figure');
  if (!figure || env.reducedMotion || !env.alphaVideo) return;
  void fetch(FIGURE_VIDEO, { priority: 'low' })
    .then((response) => (response.ok ? response.blob() : Promise.reject(new Error(String(response.status)))))
    .then(
      (clip) => whenLanded(() => attachFigureVideo(URL.createObjectURL(clip), figure, root, isOnScreen)),
      () => undefined, // The picture stays.
    );
}

function attachFigureVideo(src: string, figure: HTMLElement, root: HTMLElement, isOnScreen: () => boolean): void {
  const video = document.createElement('video');
  video.className = 'hero__video';
  video.src = src;
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.setAttribute('aria-hidden', 'true');
  figure.append(video);

  let shown = false;
  const sync = (): void => {
    if (shown && isOnScreen() && !document.hidden) void video.play().catch(() => undefined);
    else video.pause();
  };
  video.addEventListener(
    'canplaythrough',
    () => {
      figure.classList.add('has-video');
      // When the fade (hero.css) is over.
      gsap.delayedCall(0.5, () => {
        shown = true;
        sync();
      });
    },
    { once: true },
  );
  video.addEventListener('error', () => video.remove(), { once: true });
  new IntersectionObserver(sync).observe(root);
  document.addEventListener('visibilitychange', sync);
}

/** As the hero scrolls away, layers part by depth and the interface lifts off. */
function initScrollOut(root: HTMLElement, embers: { intensity: number } | null): void {
  if (env.reducedMotion) return;
  const tl = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: root, start: 'top top', end: 'bottom top', scrub: true },
  });
  // The background lags behind the page more than the hero does.
  const depth: Array<[string, gsap.TweenVars]> = [
    ['.hero__bg', { yPercent: 14 }],
    ['.hero__cut', { yPercent: 6 }],
    ['.hero__title', { y: -120, opacity: 0 }],
    ['.hero__content', { y: -60, opacity: 0 }],
  ];
  for (const [selector, vars] of depth) {
    const targets = root.querySelectorAll(selector);
    if (targets.length) tl.to(targets, vars, 0);
  }
  if (embers) {
    ScrollTrigger.create({
      trigger: root,
      start: 'top top',
      end: 'bottom top',
      onUpdate: (self) => {
        if (introDone) embers.intensity = 1 - self.progress * 0.8;
      },
    });
  }
}

let introDone = false;
const landed: Array<() => void> = [];

/** Runs the callback when the main beats of the intro are over. */
function whenLanded(callback: () => void): void {
  if (introDone) callback();
  else landed.push(callback);
}

function playIntro(
  root: HTMLElement,
  $: Query,
  $$: QueryAll,
  chars: Element[],
  embers: { intensity: number } | null,
): Promise<void> {
  const header = document.querySelector('.site-header');
  const chapterItems = document.querySelectorAll('.chapter-nav li');
  const eyebrowText = $('.hero__eyebrow-text');
  const buttons = $$('.hero__buttons .btn');

  root.classList.add('is-ready');
  // CSS hover transitions would fight the intro tweens; switch them off until it lands.
  const chrome = [root, header, document.querySelector('.chapter-nav')].filter(Boolean) as Element[];
  for (const el of chrome) el.classList.add('is-intro');

  if (env.reducedMotion) {
    introDone = true;
    for (const el of chrome) el.classList.remove('is-intro');
    return Promise.resolve();
  }

  // The loader's mark dissolves first (index.html), then the dark lifts.
  const tl = gsap.timeline({ delay: 0.25, defaults: { ease: 'oath.out' } });

  // The loader's dark lifts off the whole picture at once; under it the hero
  // is already in full light and the kingdom behind him brightens last.
  // Pictures move, not layers: the layers belong to the scroll-out. The dark
  // is a veil that fades (opacity only), not a filter on the full-screen
  // picture, which would repaint every frame.
  const bg = $('.hero__bg');
  const veil = document.createElement('div');
  veil.className = 'hero__veil';
  bg?.append(veil);
  tl.from($('.hero__bg picture'), { scale: 1.1, duration: 3.2 }, 0)
    .to(veil, { opacity: 0, duration: 2.2, ease: 'power1.out', onComplete: () => veil.remove() }, 0.1)
    .from($('.hero__haze'), { opacity: 0, duration: 2 }, 0.2)
    // The figure, not the picture: the looping clip belongs to it.
    .from($$('.hero__figure'), { scale: 1.06, yPercent: 2, transformOrigin: '50% 100%', duration: 2.8 }, 0);
  if (embers) tl.to(embers, { intensity: 1, duration: 2.4, ease: 'power1.inOut' }, 0.3);

  // The ring of the sigil closes, the oath pierces it, the letters gather.
  const ring = $('.wordmark__o .sigil-draw');
  const oath = $('.wordmark__o .sigil-oath');
  if (ring) tl.fromTo(ring, { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.4, ease: 'power2.inOut' }, 0.35);
  if (oath) tl.from(oath, { scaleY: 0, transformOrigin: '50% 50%', duration: 1.1 }, 0.9);
  tl.from($$('.wordmark__o .o-fill, .wordmark__o .o-core'), { opacity: 0, duration: 0.7 }, 1.3).from(
    chars,
    { opacity: 0, x: -10, filter: 'blur(10px)', duration: 1.2, stagger: 0.055, clearProps: 'filter' },
    0.7,
  );

  // Over the wordmark the light gathers first, then the subtitle resolves
  // from runes while its lines draw in.
  tl.from($$('.hero__eyebrow .glow-plate__haze'), { opacity: 0, scaleX: 0.3, duration: 1.8 }, 0.7)
    .from($$('.hero__eyebrow .glow-plate__motes'), { opacity: 0, duration: 1.6 }, 1.0);
  if (eyebrowText) tl.add(runeDecode(eyebrowText, { duration: 1.2 }), 1.0);
  tl.from($$('.hero__eyebrow .oline__rule'), { scaleX: 0, duration: 1.2 }, 1.0).from(
    $$('.hero__eyebrow .oline__node'),
    { opacity: 0, scale: 0.4, duration: 0.7 },
    1.2,
  );

  // Interface arrives last.
  if (header) {
    // Its parts move, not the header: GSAP would fold the `translate` that
    // hides it on the way down into a transform of its own, for good.
    tl.from(header, { opacity: 0, duration: 1.2 }, 1.0)
      .from(
        header.querySelectorAll('.site-header__logo, .site-header__nav, .site-header__actions'),
        { y: -24, duration: 1.2, clearProps: 'transform,translate,rotate,scale' },
        1.0,
      )
      .from(header.querySelector('.site-header__rule'), { scaleX: 0, duration: 1.4 }, 1.1);
  }
  tl.from($$('.hero__slogan span'), { y: 22, opacity: 0, duration: 1.1, stagger: 0.09 }, 1.2)
    .from(buttons, { '--frame-draw': 1, duration: 1.3, ease: 'power2.inOut', stagger: 0.1 }, 1.4)
    .from($$('.hero__buttons .btn__fill, .hero__buttons .btn__label, .hero__buttons .btn__glow'), { opacity: 0, duration: 0.9, clearProps: 'opacity' }, 1.7)
    // Explicit end values, then opacity is handed back to CSS for hover.
    .fromTo($$('.hero__buttons .btn__wing'), { opacity: 0 }, { opacity: 1, duration: 0.9, clearProps: 'opacity' }, 1.8)
    .from($('.hero__buttons .btn-reveal'), { opacity: 0, x: -12, duration: 1 }, 1.6)
    .from($('.hero__content .platforms'), { opacity: 0, duration: 1.2 }, 1.9)
    .from(chapterItems, { opacity: 0, x: 10, duration: 0.8, stagger: 0.04 }, 1.5);

  return new Promise((resolve) => {
    tl.call(
      () => {
        introDone = true;
        for (const callback of landed.splice(0)) callback();
        resolve();
      },
      [],
      2.6,
    );
    tl.call(() => {
      for (const el of chrome) el.classList.remove('is-intro');
    });
  });
}
