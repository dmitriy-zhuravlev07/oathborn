/**
 * Chapter VI, The Houses: four banners and the war for the throne.
 *
 * The hall: on the left, the lead and the card of the chosen House (crest,
 * name, motto, region, a line about it); on the right, the four banners
 * of the ancient Houses, hanging from their rods and moving in the wind
 * (WebGL cloth, src/gl/banners.ts). Pointing at a banner (or focusing it)
 * chooses its House: the banner lifts into the light, the others dim, the
 * card changes, and the accent of the chapter takes the colour of the House.
 *
 * Below, the siege: on the left a framed picture of a castle under attack,
 * drifting inside its frame with the scroll; on the right the copy and the
 * three numbers of the war, one to a row under a line of light, counted up.
 *
 * The banners are drawn once on 2D canvases (cloth, hems, a crest); those
 * canvases are the WebGL textures, and stand in the page when there is no
 * WebGL or motion is reduced.
 */
import { gsap, ScrollTrigger } from '../core/gsap.ts';
import { arrive, SEEN } from '../core/arrive.ts';
import { playSound } from '../audio/sound.ts';
import { env } from '../core/env.ts';
import { getImage, pictureUrl } from '../core/images.ts';
import { onScreenChange } from '../core/on-screen.ts';
import { gpuTurn, prepare } from '../core/prepare.ts';
import { createBanners, type Banners } from '../gl/banners.ts';
import type { GlStage } from '../gl/stage.ts';
import { countUp } from '../ui/count-up.ts';
import { initChapterLabel } from '../ui/chapter-label.ts';
import { HOUSES, type House } from './houses-data.ts';

/** Size of a banner's picture; the slots keep the same 1:2. */
const BW = 512;
const BH = 1024;

function loadCrest(id: string): Promise<HTMLImageElement | null> {
  const entry = getImage(id);
  if (!entry) return Promise.resolve(null);
  const img = new Image();
  img.decoding = 'async';
  img.src = pictureUrl(entry, 512);
  return img.decode().then(
    () => img,
    () => null,
  );
}

/** A four-pointed spark, centred on x, y. */
function spark(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const w = r * 0.22;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + w, y - w, x + r, y);
  ctx.quadraticCurveTo(x + w, y + w, x, y + r);
  ctx.quadraticCurveTo(x - w, y + w, x - r, y);
  ctx.quadraticCurveTo(x - w, y - w, x, y - r);
  ctx.fill();
}

/** The outline of the banner, `inset` pixels inside its edge: a flat top, a point below. */
function bannerPath(ctx: CanvasRenderingContext2D, inset: number): void {
  const shoulder = BH * 0.8;
  const tip = BH - 6;
  ctx.beginPath();
  ctx.moveTo(inset, inset);
  ctx.lineTo(BW - inset, inset);
  ctx.lineTo(BW - inset, shoulder - inset * 0.3);
  ctx.lineTo(BW / 2, tip - inset * 1.9);
  ctx.lineTo(inset, shoulder - inset * 0.3);
  ctx.closePath();
}

/** Paints a banner: dyed cloth with a woven grain, two hems of light, the crest. */
function paintBanner(house: House, crest: HTMLImageElement | null): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = BW;
  canvas.height = BH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // The cloth.
  bannerPath(ctx, 0);
  ctx.save();
  ctx.clip();
  const dye = ctx.createLinearGradient(0, 0, 0, BH);
  dye.addColorStop(0, house.cloth[0]);
  dye.addColorStop(1, house.cloth[1]);
  ctx.fillStyle = dye;
  ctx.fillRect(0, 0, BW, BH);
  // The weave: faint threads both ways.
  let seed = house.id.length * 977;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let x = 0; x < BW; x += 3) {
    ctx.fillStyle = `rgba(255,255,255,${(rand() * 0.035).toFixed(3)})`;
    ctx.fillRect(x, 0, 1, BH);
  }
  for (let y = 0; y < BH; y += 3) {
    ctx.fillStyle = `rgba(0,0,0,${(rand() * 0.06).toFixed(3)})`;
    ctx.fillRect(0, y, BW, 1);
  }
  // A soft light from above, and dark at the sides.
  const sheen = ctx.createRadialGradient(BW * 0.45, BH * 0.28, 0, BW * 0.45, BH * 0.28, BW * 0.9);
  sheen.addColorStop(0, 'rgba(255,255,255,0.14)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, BW, BH);
  const sides = ctx.createLinearGradient(0, 0, BW, 0);
  sides.addColorStop(0, 'rgba(0,0,0,0.35)');
  sides.addColorStop(0.2, 'rgba(0,0,0,0)');
  sides.addColorStop(0.8, 'rgba(0,0,0,0)');
  sides.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = sides;
  ctx.fillRect(0, 0, BW, BH);
  // The sleeve for the rod.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(0, 0, BW, 54);
  ctx.restore();

  // Two hems of light, as on the rest of the page.
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(235,238,250,0.75)';
  ctx.lineWidth = 2.5;
  ctx.shadowColor = house.color;
  ctx.shadowBlur = 10;
  bannerPath(ctx, 22);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(235,238,250,0.25)';
  ctx.lineWidth = 1.2;
  bannerPath(ctx, 34);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(235,238,250,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(22, 64);
  ctx.lineTo(BW - 22, 64);
  ctx.stroke();

  // The crest, with a glow of the House behind it.
  const cx = BW / 2;
  const cy = BH * 0.37;
  const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, BW * 0.42);
  halo.addColorStop(0, `${house.color}55`);
  halo.addColorStop(1, `${house.color}00`);
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, BW, BH);
  if (crest) {
    const size = BW * 0.66;
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.drawImage(crest, cx - size / 2, cy - size / 2, size, size);
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  }

  // Under the crest: a spark between two lines; a spark at the point.
  ctx.fillStyle = '#fff';
  ctx.shadowColor = house.color;
  ctx.shadowBlur = 12;
  spark(ctx, cx, BH * 0.64, 16);
  spark(ctx, cx, BH * 0.86, 11);
  ctx.shadowBlur = 0;
  const rule = (x0: number, x1: number): void => {
    const g = ctx.createLinearGradient(x0, 0, x1, 0);
    const toward = x1 > x0;
    g.addColorStop(0, toward ? 'rgba(235,238,250,0.7)' : 'rgba(235,238,250,0)');
    g.addColorStop(1, toward ? 'rgba(235,238,250,0)' : 'rgba(235,238,250,0.7)');
    ctx.fillStyle = g;
    ctx.fillRect(Math.min(x0, x1), BH * 0.64 - 0.75, Math.abs(x1 - x0), 1.5);
  };
  rule(cx + 26, BW - 70);
  rule(70, cx - 26);
  return canvas;
}

/** The banners and the card. Runs before the interface is enhanced. */
export function renderHouses(root: HTMLElement): void {
  const banners = root.querySelector('.houses__banners');
  const card = root.querySelector('.houses__card');
  if (!banners || !card) return;
  banners.innerHTML = HOUSES.map(
    (h, i) => `<button class="banner${i === 0 ? ' is-active' : ''}" type="button" role="tab" id="house-tab-${h.id}"
      aria-selected="${i === 0}" aria-controls="house-card" tabindex="${i === 0 ? 0 : -1}" style="--house:${h.color};--i:${i}">
      <span class="banner__rod" aria-hidden="true"></span>
      <span class="banner__cloth" aria-hidden="true"></span>
      <span class="visually-hidden">${h.name}</span>
    </button>`,
  ).join('');
  card.id = 'house-card';
  card.innerHTML = `
    <div class="house-card__crest" data-image="${HOUSES[0]?.crest ?? ''}" data-sizes="6rem" data-alt=""></div>
    <div class="house-card__body">
      <h3 class="house-card__name"></h3>
      <p class="house-card__motto"></p>
      <p class="house-card__text"></p>
      <p class="label house-card__region"><i class="sep"></i><span></span></p>
    </div>`;
}

export function initHouses(root: HTMLElement, stage: GlStage | null): void {
  const $ = <T extends Element = HTMLElement>(s: string): T | null => root.querySelector<T>(s);
  const $$ = <T extends Element = HTMLElement>(s: string): T[] => [...root.querySelectorAll<T>(s)];
  const reduced = env.reducedMotion;
  const tabs = $$<HTMLButtonElement>('.banner');
  const cloths = $$('.banner__cloth');
  const card = $('.houses__card');
  const hall = $('.houses__hall');
  if (!tabs.length || !card || !hall) return;

  // ── The card ──────────────────────────────────────────────────────────
  const crestSlot = $('.house-card__crest');
  const fill = (h: House): void => {
    const set = (sel: string, text: string): void => {
      const el = card.querySelector(sel);
      if (el) el.textContent = text;
    };
    set('.house-card__name', h.name);
    set('.house-card__motto', h.motto);
    set('.house-card__text', h.text);
    set('.house-card__region span', h.region);
    const img = crestSlot?.querySelector('img');
    const entry = getImage(h.crest);
    if (img && entry) {
      img.srcset = '';
      crestSlot?.querySelectorAll('source').forEach((s) => s.remove());
      // The file its banner was painted from: it is already here.
      img.src = pictureUrl(entry, 512);
    }
  };

  // ── The banners ───────────────────────────────────────────────────────
  let onScreen = false;
  onScreenChange($('.houses__banners') ?? hall, (visible) => (onScreen = visible), '10% 0px');
  let layer: Banners | null = null;
  prepare(root, async () => {
    const crests = await Promise.all(HOUSES.map((h) => loadCrest(h.crest)));
    const pictures: HTMLCanvasElement[] = [];
    for (const [i, h] of HOUSES.entries()) {
      await gpuTurn();
      const picture = paintBanner(h, crests[i] ?? null);
      pictures.push(picture);
      cloths[i]?.append(picture);
    }
    if (!stage || reduced) return;
    const banners = createBanners({ slots: cloths, pictures, isActive: () => onScreen, anchor: strip ?? hall });
    await banners.load(stage.renderer);
    layer = banners;
    stage.add(layer);
    hall.classList.add('is-gl');
    layer.hover[index] = 1;
    layer.dim = HOUSES.map((_, i) => (i === index ? 0 : 1));
    gsap.to(layer, { reveal: 1, duration: 0.6 });
  });

  let index = 0;
  let swap: gsap.core.Timeline | null = null;
  const select = (next: number, focus = false): void => {
    const h = HOUSES[next];
    if (!h || next === index) return;
    index = next;
    playSound('banner');
    tabs.forEach((t, i) => {
      const on = i === next;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    if (focus) tabs[next]?.focus();
    card.setAttribute('aria-labelledby', `house-tab-${h.id}`);
    root.style.setProperty('--house', h.color);
    if (layer) {
      const l = layer;
      HOUSES.forEach((_, i) => {
        gsap.to(l.hover, { [i]: i === next ? 1 : 0, duration: 0.7, ease: 'power2.out', overwrite: 'auto' });
        gsap.to(l.dim, { [i]: i === next ? 0 : 1, duration: 0.7, ease: 'power2.out', overwrite: 'auto' });
      });
    }
    swap?.kill();
    if (reduced) {
      fill(h);
      return;
    }
    const parts = card.querySelectorAll('.house-card__crest, .house-card__body > *');
    swap = gsap
      .timeline()
      .to(parts, { opacity: 0, y: -8, duration: 0.18, stagger: 0.02, ease: 'power1.in' })
      .add(() => fill(h))
      .fromTo(parts, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.5, stagger: 0.05, ease: 'oath.out' });
  };

  const strip = $('.houses__banners');
  /** The strip is held or on its way to a banner: its place does not choose one. */
  let led = false;
  /** How far the strip of a phone can be swiped; 0 where all the banners fit. */
  const reach = (): number => (strip ? Math.max(0, strip.scrollWidth - strip.clientWidth - 1) : 0);
  /** Where the strip stands when this banner is the chosen one. */
  const placeOf = (i: number): number => (reach() * i) / (tabs.length - 1);
  const toPlace = (i: number): void => {
    if (!strip || !reach()) return;
    led = true;
    gsap.to(strip, { scrollLeft: placeOf(i), duration: reduced ? 0 : 0.6, ease: 'power3.out', overwrite: true, onComplete: () => (led = false) });
  };

  const first = HOUSES[0];
  if (first) {
    fill(first);
    root.style.setProperty('--house', first.color);
    card.setAttribute('aria-labelledby', `house-tab-${first.id}`);
  }
  tabs.forEach((t, i) => {
    t.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse') select(i);
    });
    t.addEventListener('focus', () => select(i));
    t.addEventListener('click', () => {
      select(i);
      toPlace(i);
    });
  });
  // On a phone the banners are a strip: the first is chosen at its start, the last
  // at its end. A swipe, long or short, turns to the next banner and no further;
  // the strip gives way under the finger up to that one.
  let swipe: { id: number; x: number; y: number; left: number; on: boolean } | null = null;
  strip?.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' || !reach()) return;
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY, left: strip.scrollLeft, on: false };
  });
  strip?.addEventListener('pointermove', (event) => {
    if (!swipe || event.pointerId !== swipe.id) return;
    const dx = event.clientX - swipe.x;
    if (!swipe.on) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(event.clientY - swipe.y)) return;
      swipe.on = true;
      led = true;
      gsap.killTweensOf(strip);
      strip.setPointerCapture(event.pointerId);
    }
    const last = tabs.length - 1;
    const near = placeOf(Math.max(0, index - 1));
    const far = placeOf(Math.min(last, index + 1));
    strip.scrollLeft = Math.min(far, Math.max(near, swipe.left - dx * 0.7));
  });
  const release = (event: PointerEvent): void => {
    if (!swipe || event.pointerId !== swipe.id) return;
    const dx = event.clientX - swipe.x;
    const { on } = swipe;
    swipe = null;
    if (!on) return;
    if (event.type === 'pointerup' && Math.abs(dx) > 24) select(Math.min(tabs.length - 1, Math.max(0, index + (dx < 0 ? 1 : -1))));
    toPlace(index);
  };
  strip?.addEventListener('pointerup', release);
  strip?.addEventListener('pointercancel', release);
  // Moved in another way (a trackpad): the choice goes along.
  let settle = 0;
  strip?.addEventListener(
    'scroll',
    () => {
      cancelAnimationFrame(settle);
      settle = requestAnimationFrame(() => {
        if (led || !reach()) return;
        select(Math.round((strip.scrollLeft / reach()) * (tabs.length - 1)));
      });
    },
    { passive: true },
  );
  strip?.addEventListener('keydown', (event) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (event.key === 'Home') select(0, true);
    else if (event.key === 'End') select(HOUSES.length - 1, true);
    else if (step) select((index + step + HOUSES.length) % HOUSES.length, true);
    else return;
    event.preventDefault();
  });

  // ── Arrival ───────────────────────────────────────────────────────────
  if (!reduced) {
    arrive($$('.houses__title, .houses__intro, .houses__card, .houses__hint'));
    // The banners come down on their rods, one after another.
    gsap.from(tabs, {
      yPercent: -14,
      opacity: 0,
      duration: 1.2,
      stagger: 0.12,
      ease: 'oath.out',
      scrollTrigger: { trigger: strip, start: SEEN, once: true },
    });
  }
  initChapterLabel(root, 'houses');

  // ── The siege ─────────────────────────────────────────────────────────
  const siege = $('.siege');
  const siegeImg = $('.siege__img');
  if (siege && siegeImg && !reduced) {
    gsap.fromTo(
      siegeImg,
      { yPercent: -4 },
      { yPercent: 4, ease: 'none', scrollTrigger: { trigger: siege, start: 'top bottom', end: 'bottom top', scrub: true } },
    );
    arrive($$('.siege__title, .siege__text'), { y: 28, duration: 1, stagger: 0.12 });
    gsap.from('.siege__frame', {
      opacity: 0,
      scale: 0.96,
      duration: 1.4,
      ease: 'oath.out',
      scrollTrigger: { trigger: siege, start: SEEN, once: true },
    });
  }
  const figures = $$('.siege__figure');
  const counts = $$('.siege__num b[data-count]');
  if (figures.length && !reduced) {
    gsap.set(figures, { opacity: 0, x: -14 });
    ScrollTrigger.create({
      trigger: '.siege__figures',
      start: SEEN,
      once: true,
      onEnter: () => {
        gsap.to(figures, { opacity: 1, x: 0, duration: 0.9, stagger: 0.15, ease: 'oath.out' });
        counts.forEach((b) => countUp(b).delay(0.2).play());
      },
    });
  }
}
