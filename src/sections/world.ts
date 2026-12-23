/**
 * Chapter IV, Aurelis: the road through the six regions.
 *
 * A long section with a screen that holds while the page scrolls through the
 * regions. Each region is a full-screen picture; the next one burns its way
 * in over the one before along a torn edge that sweeps across the screen from
 * the right: a charred rim on the old picture, a line of fire in the colour of
 * the new region along the tear, embers flying off it (a 2D canvas over the
 * pictures). The old picture drifts away and darkens; the new one settles.
 * Each region's weather is drawn in code (src/sections/weather.ts).
 *
 * The name and the line of a region show only once its picture is open, and
 * leave as soon as the next one starts to burn in. In the corner, the map of
 * Aurelis: the region on screen is lit on the map with its name, and the marks
 * on the map take the page to their region.
 *
 * The pictures, the weather and the fire sit in the sticky backdrop, behind
 * the WebGL stage; the copy and the map in the sticky stage in front of it.
 * One scrubbed timeline moves everything through `pos` (0..5).
 */
import { gsap, ScrollTrigger } from '../core/gsap.ts';
import { env } from '../core/env.ts';
import { onScreenChange } from '../core/on-screen.ts';
import { seeded } from '../core/random.ts';
import { scrollTo } from '../core/scroll.ts';
import { initChapterLabel } from '../ui/chapter-label.ts';
import { createWeather, type WeatherLayer } from './weather.ts';
import { REGIONS } from './world-data.ts';

/** Timeline units: a hold on each region, a move between them. */
const HOLD = 0.6;
const MOVE = 1;
/** How far past the screen the tear starts and ends, in percent of the width. */
const MARGIN = 12;
/** The tear leans: its foot runs ahead of its head by this much (percent). */
const TILT = 7;

/** A torn edge: x offsets (percent of the width) down the height of the screen:
 * a slow sway, fine ragged fibres, now and then a small notch. */
function tornEdge(rand: () => number, steps = 90): number[] {
  const xs: number[] = [];
  const phase = rand() * Math.PI * 2;
  let drift = 0;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    drift = drift * 0.72 + (rand() - 0.5) * 0.75;
    const notch = rand() < 0.08 ? (rand() - 0.4) * 1.6 : 0;
    xs.push(Math.sin(t * Math.PI * 1.6 + phase) * 2.2 + drift + notch);
  }
  return xs;
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Points of the tear (percent of the screen) when the region is `p` of the way in. */
function tearLine(tear: number[], p: number, shift = 0, jitter?: number[]): [number, number][] {
  const steps = tear.length - 1;
  const x0 = 100 + MARGIN - p * (100 + MARGIN * 2) + shift;
  return tear.map((off, k) => {
    const y = (k / steps) * 100;
    return [x0 + off + TILT * (y / 100 - 0.5) - (jitter?.[k] ?? 0), y];
  });
}

/** The mask of a region: everything right of the tear. */
function tearPolygon(line: [number, number][]): string {
  const pts = line.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`);
  return `polygon(${pts.join(',')},${130}% 100%,${130}% 0%)`;
}

/** The regions' pictures, their copy and the map. Runs before the interface is enhanced. */
export function renderWorld(root: HTMLElement): void {
  const art = root.querySelector('.world__track');
  const copy = root.querySelector('.world__regions');
  const map = root.querySelector('.world__map-inner');
  if (!art || !copy || !map) return;

  art.innerHTML = REGIONS.map(
    (r, i) => `<div class="region-art" style="--i:${i}">
      <div class="region-art__char"></div>
      <div class="region-art__clip">
        <div class="region-art__img" data-image="${r.art}" data-sizes="max(112vw, 90vh)" data-alt=""></div>
        <canvas class="region-art__weather"></canvas>
        <div class="region-art__dim"></div>
      </div>
    </div>`,
  ).join('');
  art.insertAdjacentHTML('afterend', '<canvas class="world__fire"></canvas>');

  copy.innerHTML = REGIONS.map(
    (r, i) => `<li class="region" style="--i:${i}">
      <div class="region__copy">
        <h3 class="region__name">${r.name}</h3>
        <p class="region__text">${r.text}</p>
        <p class="label region__tag"><i class="sep"></i>${r.tag}</p>
      </div>
    </li>`,
  ).join('');

  map.insertAdjacentHTML(
    'beforeend',
    REGIONS.map(
      (r, i) => `<button class="world__mark${r.map[0] > 62 ? ' is-flip' : ''}" type="button" style="left:${r.map[0]}%;top:${r.map[1]}%;--edge:${r.edge}"
        data-region="${i}" aria-label="Go to ${r.name}">
        <span class="world__mark-dot" aria-hidden="true"></span>
        <span class="world__mark-name" aria-hidden="true">${r.name}</span>
      </button>`,
    ).join(''),
  );
}

interface Ember {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  age: number;
  size: number;
  rgb: string;
}

export function initWorld(root: HTMLElement): void {
  const $ = <T extends Element = HTMLElement>(s: string): T | null => root.querySelector<T>(s);
  const $$ = <T extends Element = HTMLElement>(s: string): T[] => [...root.querySelectorAll<T>(s)];
  const reduced = env.reducedMotion;

  const arts = $$('.region-art');
  const clips = $$('.region-art__clip');
  const chars = $$('.region-art__char');
  const imgs = $$('.region-art__img');
  const dims = $$('.region-art__dim');
  const copies = $$('.region__copy');
  const marks = $$<HTMLButtonElement>('.world__mark');
  const fire = $<HTMLCanvasElement>('.world__fire');
  const head = $('.world__head');
  const mapBox = $('.world__map');
  const n = REGIONS.length;
  if (!arts.length) return;

  // Each region has its own tear, the same on every visit, and a ragged rim
  // of char a little ahead of it.
  const rand = seeded(29);
  const tears = REGIONS.map(() => tornEdge(rand));
  const rims = tears.map((t) => t.map(() => 0.15 + rand() * 0.55));

  // ── The weather ───────────────────────────────────────────────────────
  const weather: (WeatherLayer | null)[] = arts.map((a, i) => {
    const canvas = a.querySelector<HTMLCanvasElement>('canvas');
    const kind = REGIONS[i]?.weather;
    return canvas && kind && !reduced ? createWeather(canvas, kind) : null;
  });

  // ── The fire along the tear ───────────────────────────────────────────
  const ctx = fire?.getContext('2d') ?? null;
  let fw = 0;
  let fh = 0;
  let dpr = 1;
  const sizeFire = (): void => {
    if (!fire) return;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    fw = fire.clientWidth;
    fh = fire.clientHeight;
    fire.width = Math.round(fw * dpr);
    fire.height = Math.round(fh * dpr);
  };
  sizeFire();
  const embers: Ember[] = [];
  /** The tear being burnt now: its points in pixels and its colour. */
  let burning: { line: [number, number][]; rgb: string; strength: number } | null = null;

  let clear = true;
  const drawFire = (dt: number): void => {
    if (!ctx) return;
    // Between two fires there is nothing to draw, and an empty canvas is left alone.
    const lit = !!burning || embers.length > 0;
    if (!lit && clear) return;
    clear = !lit;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, fw, fh);
    ctx.globalCompositeOperation = 'lighter';
    if (burning && burning.strength > 0.01) {
      const { line, rgb, strength } = burning;
      const path = new Path2D();
      line.forEach(([x, y], k) => (k ? path.lineTo(x, y) : path.moveTo(x, y)));
      // A wide soft glow, then the line of fire itself.
      ctx.lineJoin = 'round';
      ctx.shadowColor = `rgba(${rgb}, ${0.9 * strength})`;
      ctx.shadowBlur = 34;
      ctx.strokeStyle = `rgba(${rgb}, ${0.32 * strength})`;
      ctx.lineWidth = 9;
      ctx.stroke(path);
      ctx.shadowBlur = 10;
      ctx.strokeStyle = `rgba(255, 244, 226, ${0.9 * strength})`;
      ctx.lineWidth = 1.6;
      ctx.stroke(path);
      ctx.shadowBlur = 0;
      // New embers along the tear.
      const count = Math.round(dt * 140 * strength);
      for (let i = 0; i < count; i++) {
        const k = Math.floor(Math.random() * (line.length - 1));
        const a = line[k];
        const b = line[k + 1];
        if (!a || !b) continue;
        const f = Math.random();
        embers.push({
          x: a[0] + (b[0] - a[0]) * f,
          y: a[1] + (b[1] - a[1]) * f,
          vx: -20 - Math.random() * 60,
          vy: -15 - Math.random() * 45,
          life: 0.7 + Math.random() * 1.1,
          age: 0,
          size: 0.8 + Math.random() * 1.8,
          rgb,
        });
      }
    }
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i];
      if (!e) continue;
      e.age += dt;
      if (e.age >= e.life) {
        embers.splice(i, 1);
        continue;
      }
      e.vy -= 10 * dt;
      e.x += e.vx * dt + Math.sin((e.age + i) * 6) * 0.3;
      e.y += e.vy * dt;
      const k = 1 - e.age / e.life;
      const r = e.size * (2.5 + k * 2);
      const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, r);
      g.addColorStop(0, `rgba(255, 246, 230, ${0.95 * k})`);
      g.addColorStop(0.35, `rgba(${e.rgb}, ${0.6 * k})`);
      g.addColorStop(1, `rgba(${e.rgb}, 0)`);
      ctx.fillStyle = g;
      ctx.fillRect(e.x - r, e.y - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
  };

  let onScreen = false;
  onScreenChange(root, (visible) => {
    onScreen = visible;
    // The weather may start or rest without a scroll: after a jump the page already stands still.
    apply();
  });
  let clock = 0;
  gsap.ticker.add((_, deltaMs) => {
    if (!onScreen) return;
    const dt = Math.min(deltaMs, 50) / 1000;
    clock += dt;
    for (const w of weather) w?.frame(clock, dt);
    if (!reduced) drawFire(dt);
  });
  ScrollTrigger.addEventListener('refresh', () => {
    weather.forEach((w) => w?.resize());
    sizeFire();
    // The tear being burnt is kept in pixels of the old size.
    apply();
  });

  /** The part of the first dawn over which the copy comes in: with the light, not after it. */
  const HEAD = [0.28, 0.58] as const;

  // ── One state for everything: pos runs 0..n-1 over the regions ───────
  const fx = { pos: 0, enter: 0 };
  let current = -1;
  const apply = (): void => {
    const pos = fx.pos;
    const base = Math.min(n - 1, Math.floor(pos));
    // How far in the region after `base` has burnt (0 when holding on one).
    const p = pos - base;
    burning = null;

    for (let i = 0; i < n; i++) {
      // 1: fully in. The first comes in with the chapter.
      const inP = i === 0 ? 1 : i <= base ? 1 : i === base + 1 ? p : 0;
      // 1: covered by the next one.
      const outP = i < base ? 1 : i === base ? p : 0;
      const shown = inP > 0 && outP < 1;
      const art = arts[i];
      if (art) art.style.visibility = shown ? 'visible' : 'hidden';
      weather[i]?.setActive(shown && onScreen);

      const tear = tears[i];
      const rim = rims[i];
      if (shown && tear && i > 0 && inP < 1) {
        const line = tearLine(tear, inP);
        clips[i]?.style.setProperty('clip-path', tearPolygon(line));
        chars[i]?.style.setProperty('clip-path', tearPolygon(tearLine(tear, inP, -0.15, rim)));
        chars[i]?.style.setProperty('visibility', 'visible');
        burning = {
          line: line.map(([x, y]) => [(x / 100) * fw, (y / 100) * fh]),
          rgb: REGIONS[i]?.edge ?? '255, 255, 255',
          strength: smooth(0, 0.06, inP) * (1 - smooth(0.94, 1, inP)),
        };
      } else if (i === 0 && fx.enter < 1 && !reduced) {
        // The first dawns where it stands: the light spreads from its sun.
        clips[i]?.style.setProperty('clip-path', 'none');
        art?.classList.add('is-dawn');
        art?.style.setProperty('--dawn', smooth(0, 1, fx.enter).toFixed(4));
        chars[i]?.style.setProperty('visibility', 'hidden');
      } else {
        clips[i]?.style.setProperty('clip-path', 'none');
        chars[i]?.style.setProperty('visibility', 'hidden');
        if (i === 0) art?.classList.remove('is-dawn');
      }

      if (shown && !reduced) {
        const img = imgs[i];
        // Coming in: from the right and a little close; going: drifts left.
        const come = i === 0 ? 1 - fx.enter : 1 - inP;
        const x = (i === 0 ? 0 : come * 5) - outP * 4;
        const s = 1 + come * (i === 0 ? 0.1 : 0.07) + outP * 0.05;
        if (img) img.style.transform = `translate3d(${x.toFixed(3)}vw,0,0) scale(${s.toFixed(4)})`;
      }
      const dim = dims[i];
      if (dim) dim.style.opacity = (outP * 0.65).toFixed(3);

      // The copy waits for the picture to open and leaves as the next burns in.
      const c = copies[i];
      if (c) {
        const open = i === 0 ? smooth(...HEAD, fx.enter) : smooth(0.8, 1, inP);
        const gone = smooth(0, 0.22, outP);
        const a = open * (1 - gone);
        c.style.opacity = a.toFixed(3);
        c.style.visibility = a > 0.001 ? 'visible' : 'hidden';
        c.style.transform = `translate3d(${((1 - open) * 2.5 - gone * 2.5).toFixed(3)}rem,0,0)`;
      }
    }

    // The head of the chapter comes in as the first picture opens.
    if (!reduced) {
      const o = smooth(...HEAD, fx.enter);
      for (const el of [head, mapBox]) {
        if (!el) continue;
        el.style.opacity = o.toFixed(3);
        el.style.transform = `translate3d(0, ${((1 - o) * 1.2).toFixed(3)}rem, 0)`;
      }
    }

    const active = Math.round(pos);
    if (active !== current) {
      current = active;
      marks.forEach((m, i) => {
        m.classList.toggle('is-active', i === active);
        m.classList.toggle('is-past', i < active);
        if (i === active) m.setAttribute('aria-current', 'location');
        else m.removeAttribute('aria-current');
      });
    }
  };

  // ── The road through the regions ──────────────────────────────────────
  const tl = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: root, start: 'top top', end: 'bottom bottom', scrub: true },
    onUpdate: apply,
  });
  tl.set({}, {}, 0);
  for (let i = 1; i < n; i++) tl.to(fx, { pos: i, duration: MOVE, ease: 'power1.inOut' }, HOLD + (i - 1) * (HOLD + MOVE));
  tl.set({}, {}, HOLD + (n - 1) * (HOLD + MOVE));
  const st = tl.scrollTrigger;

  // The marks on the map take the page to their region.
  marks.forEach((m, i) =>
    m.addEventListener('click', () => {
      if (!st) return;
      const time = i === 0 ? 0 : HOLD + (i - 1) * (HOLD + MOVE) + MOVE;
      scrollTo(st.start + (time / tl.duration()) * (st.end - st.start) + 2);
    }),
  );

  // ── Arrival: the first region dawns as the chapter before leaves ──────
  gsap.timeline({
    scrollTrigger: { trigger: root, start: 'top 82%', end: 'top top', scrub: true },
    onUpdate: apply,
  }).fromTo(fx, { enter: 0 }, { enter: 1, ease: 'none' });

  // As the copy starts to come in (HEAD).
  initChapterLabel(root, 'world', { trigger: root, start: 'top 56%' });

  ScrollTrigger.addEventListener('refreshInit', () => {
    current = -1;
  });
  apply();
}
