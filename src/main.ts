/**
 * The landing page. Boot order, behind the loader: art slots get their
 * pictures, the shared WebGL stage and smooth scroll start, the interface is
 * enhanced, the sections set up their scroll scenes (one per task, so the
 * loader keeps counting). Once the fonts and art of the first screen are in,
 * the loader lifts and the hero intro plays. Everything the later chapters
 * need is fetched after that, in turn (src/core/prepare.ts).
 */
import { loadFonts } from './core/fonts.ts';
import './styles/tokens.css';
import './styles/base.css';
import './styles/ui.css';
import './styles/hero.css';
import './styles/crown.css';
import './styles/oathborn.css';
import './styles/classes.css';
import './styles/world.css';
import './styles/threat.css';
import './styles/houses.css';
import './styles/features.css';
import './styles/gallery.css';
import './styles/oath.css';
import './styles/ground.css';
import './styles/notice.css';
import './styles/reveal.css';
import './styles/menu.css';
import './styles/page.css';
import './styles/rest.css';

import { ScrollTrigger } from './core/gsap.ts';
import { initLightScopes } from './core/light.ts';
import { awaitTurn, startPreparing } from './core/prepare.ts';
import { restFarChapters } from './core/rest.ts';
import { getLenis, initScroll } from './core/scroll.ts';
import { mountImages, whenLoaded } from './core/images.ts';
import { initGlStage } from './gl/stage.ts';
import { initUi, initCursor, initHeader } from './ui/index.ts';
import { initLoader, type Loader } from './ui/loader.ts';
import { initMenu } from './ui/menu.ts';
import { initNotice } from './ui/notice.ts';
import { initReveal } from './ui/reveal.ts';
import { travelTo } from './ui/travel.ts';
import { refreshFrames } from './ui/frame.ts';
import { initHero } from './sections/hero.ts';
import { initCrown } from './sections/crown.ts';
import { initOathborn } from './sections/oathborn.ts';
import { initClasses, renderClasses } from './sections/classes.ts';
import { initWorld, renderWorld } from './sections/world.ts';
import { initThreat } from './sections/threat.ts';
import { initHouses, renderHouses } from './sections/houses.ts';
import { initFeatures, renderFeatures } from './sections/features.ts';
import { initGallery, renderGallery } from './sections/gallery.ts';
import { initOath, renderOath } from './sections/oath.ts';
import { initGround } from './sections/ground.ts';
import { initChapterNav } from './ui/chapter-nav.ts';
import { initSound } from './audio/sound.ts';

/** The keyboard and screen readers go on from the chapter a link led to, not from the link. */
function focusChapter(chapter: HTMLElement | null): void {
  if (!chapter) return;
  chapter.tabIndex = -1;
  chapter.focus({ preventScroll: true });
  chapter.addEventListener('blur', () => chapter.removeAttribute('tabindex'), { once: true });
}

/** In-page links lead to their chapter (src/ui/travel.ts). */
function initAnchors(): void {
  document.addEventListener('click', (event) => {
    // With a key held the link opens elsewhere, as the reader asked.
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href^="#"]');
    const hash = link?.getAttribute('href');
    if (!link || !hash || hash === '#') return;
    const target = hash === '#top' ? 0 : document.querySelector<HTMLElement>(hash);
    if (target === null) return;
    event.preventDefault();
    // From the menu the page is hidden already: the menu closes over the new place.
    void travelTo(target, !!link.closest('.menu'));
    focusChapter(target || document.querySelector<HTMLElement>('#page'));
  });
}

/** Lets the browser draw a frame of the loader between two pieces of work. */
const breathe = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

/** Resolves when the browser has handed a frame to the graphics card. */
const painted = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));

/**
 * Waits for frames to run evenly again. On a first visit the graphics card
 * takes up to a second to set up the hero, and the ring would close unseen.
 */
function calm(maxMs: number): Promise<void> {
  return new Promise((resolve) => {
    const from = performance.now();
    let last = from;
    let even = 0;
    const frame = (): void => {
      const now = performance.now();
      even = now - last < 40 ? even + 1 : 0;
      last = now;
      if (even >= 4 || now - from > maxMs) resolve();
      else requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}

/** A slow line never holds the page back for good. */
const atMost = (ms: number, part: Promise<unknown>): Promise<unknown> => Promise.race([part, new Promise((resolve) => setTimeout(resolve, ms))]);

/** The later chapters get ready when the intro has landed, or the reader does not wait for it. */
function prepareAfter(intro: Promise<void>): void {
  const events = ['wheel', 'touchstart', 'keydown', 'scroll'] as const;
  const go = (): void => {
    for (const name of events) window.removeEventListener(name, go);
    startPreparing();
  };
  for (const name of events) window.addEventListener(name, go, { passive: true });
  void intro.then(go);
  // Reloaded further down the page, or opened at a chapter.
  if (window.scrollY > window.innerHeight * 0.5) go();
}

async function boot(loader: Loader): Promise<void> {
  // The first screen is shown while the loader still covers it. On a first
  // visit the graphics card needs a while to set up its type and light: it
  // does that now, beside the scripts and downloads, not after them.
  document.documentElement.classList.remove('is-loading');
  await painted();

  // The later chapters wait for their turn, their icons included.
  for (const chapter of document.querySelectorAll<HTMLElement>('#page > section:not(.hero)')) awaitTurn(chapter);

  // Markup built from data goes in first, so it gets its pictures and interface.
  const classesEl = document.querySelector<HTMLElement>('.classes');
  if (classesEl) renderClasses(classesEl);
  const worldEl = document.querySelector<HTMLElement>('.world');
  if (worldEl) renderWorld(worldEl);
  const housesEl = document.querySelector<HTMLElement>('.houses');
  if (housesEl) renderHouses(housesEl);
  const featuresEl = document.querySelector<HTMLElement>('.features');
  if (featuresEl) renderFeatures(featuresEl);
  const galleryEl = document.querySelector<HTMLElement>('.gallery');
  if (galleryEl) renderGallery(galleryEl);
  const oathEl = document.querySelector<HTMLElement>('.oath');
  if (oathEl) renderOath(oathEl);

  const heroEl = document.querySelector<HTMLElement>('.hero');
  const heroImages = heroEl ? mountImages(heroEl, true) : [];
  mountImages();
  const firstScreen = [loader.track(2, loadFonts()), ...heroImages.map((img) => loader.track(3, whenLoaded(img)))];
  await breathe();

  initScroll();
  getLenis()?.stop();
  const canvas = document.querySelector<HTMLCanvasElement>('.gl-stage');
  const stage = canvas ? initGlStage(canvas) : null;
  loader.step(1);
  await breathe();

  initNotice();
  initReveal();
  initMenu(document.querySelector<HTMLElement>('.site-header'));
  initUi();
  initCursor();
  initHeader(document.querySelector<HTMLElement>('.site-header'));
  initAnchors();
  initLightScopes(
    document.querySelectorAll<HTMLElement>('.page-ground, .site-header, .menu, .chapter-nav, #page > section, .site-footer, .lightbox, .notice, .reveal, .cursor, .cursor-frame, .cursor-mote'),
  );

  loader.step(1);
  await breathe();

  if (!heroEl) return;
  const hero = initHero(heroEl, stage);
  const crownEl = document.querySelector<HTMLElement>('.crown');
  const oathbornEl = document.querySelector<HTMLElement>('.oathborn');
  const threatEl = document.querySelector<HTMLElement>('.threat');
  const groundEl = document.querySelector<HTMLElement>('.page-ground');
  // In page order: the scroll scenes measure from the top down.
  const scenes = [
    () => crownEl && initCrown(crownEl, stage),
    () => oathbornEl && initOathborn(oathbornEl),
    () => classesEl && initClasses(classesEl, stage),
    () => worldEl && initWorld(worldEl),
    () => threatEl && initThreat(threatEl, stage),
    () => housesEl && initHouses(housesEl, stage),
    () => featuresEl && initFeatures(featuresEl),
    () => galleryEl && initGallery(galleryEl, stage),
    () => oathEl && initOath(oathEl),
    () => groundEl && initGround(groundEl),
    () => initChapterNav(document.querySelector<HTMLElement>('.chapter-nav')),
    () => initSound(),
  ];
  restFarChapters(document.querySelectorAll<HTMLElement>('#page > section'));
  for (const init of scenes) {
    init();
    loader.step(2 / scenes.length);
    await breathe();
  }

  await Promise.all([atMost(12000, Promise.all(firstScreen)), atMost(3000, hero.warm())]);
  refreshFrames();
  ScrollTrigger.refresh();
  hero.setStage();
  await atMost(2000, calm(1500));
  await loader.finish();

  prepareAfter(hero.intro());
}

/** Shares of the loader: fonts 2, the two pictures of the hero 3 each, building the page 4. */
const loader = initLoader(12);

void boot(loader)
  .catch((error: unknown) => console.error(error))
  .finally(() => {
    // Whatever happens, the page is never left behind the loader.
    getLenis()?.start();
    document.documentElement.classList.remove('is-loading');
    loader.leave();
  });
