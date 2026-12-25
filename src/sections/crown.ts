/**
 * Chapter I, The Sundered Crown: a pinned scene in three beats.
 *
 * The Crown hangs inside the Veil, drawn as a ring of runes and light.
 *   1. For a thousand years the Crown held the Veil: the ring is whole, light
 *      runs around it and a gold arc fills it as the beat plays.
 *   2. The Crown shatters: light leaks through its seams, then the shards fly
 *      out into the dark (WebGL, src/gl/shatter.ts). A few large shards stay
 *      and hang in the ring while a violet arc creeps round it.
 *   3. The Veil breaks: the ring splits where cracks start, the last shards
 *      fly out, violet cracks run across the screen, the Hollow opens inside
 *      the ring and shows through the cracks, and the light of the whole page
 *      turns from Sunspire to the Void.
 * The ring turns with the scroll, so every step of it moves something.
 * The section is tall and its two layers are sticky: the backdrop is drawn
 * behind the WebGL stage (--z-art), the stage with the text in front of it.
 * One scrubbed timeline runs the beats.
 */
import { gsap, ScrollTrigger, SplitText } from '../core/gsap.ts';
import { env } from '../core/env.ts';
import { scrollCues } from '../audio/cues.ts';
import { setLight } from '../core/light.ts';
import { getImage, pickWidth, pictureUrl } from '../core/images.ts';
import { onScreenChange } from '../core/on-screen.ts';
import { prepare } from '../core/prepare.ts';
import { seeded } from '../core/random.ts';
import { createEmbers, type Embers } from '../gl/embers.ts';
import { createShatter, type Shatter } from '../gl/shatter.ts';
import type { GlStage } from '../gl/stage.ts';
import { sparkPath } from '../ui/ornaments.ts';
import { initChapterLabel } from '../ui/chapter-label.ts';
import { RUNES } from '../ui/rune-text.ts';

/** Where the ring breaks (degrees, clockwise from 3 o'clock). Cracks start here. */
const BREAKS = [-140, -84, -24, 26, 152];

/** The gem of the Crown, where it breaks first (picture space). */
const IMPACT: [number, number] = [0.5, 0.68];

const f = (n: number): string => n.toFixed(1);

/* ── The Veil: a ring of runes between two hairlines ──────────────────── */

const C = 500;
const R_OUT = 486;
const R_RUNE = 461;
const R_IN = 438;

/** A full circle from 12 o'clock, clockwise, as one path (for dashes). */
function loopPath(r: number): string {
  const p = (a: number): string => {
    const t = (a * Math.PI) / 180;
    return `${f(C + r * Math.cos(t))} ${f(C + r * Math.sin(t))}`;
  };
  return `M${p(-90)}A${r} ${r} 0 0 1 ${p(30)}A${r} ${r} 0 0 1 ${p(150)}A${r} ${r} 0 0 1 ${p(270)}`;
}

function arcPath(r: number, a0: number, a1: number): string {
  const p = (a: number): string => {
    const t = (a * Math.PI) / 180;
    return `${f(C + r * Math.cos(t))} ${f(C + r * Math.sin(t))}`;
  };
  return `M${p(a0)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${p(a1)}`;
}

/** Builds the ring as one group per segment between two breaks, so it can split. */
function buildVeil(svg: SVGSVGElement): SVGGElement[] {
  const rand = seeded(311);
  const segments: SVGGElement[] = [];
  const marks = [-90, 0, 90, 180];
  svg.setAttribute('viewBox', '0 0 1000 1000');
  let html = '';
  BREAKS.forEach((a0, i) => {
    let a1 = BREAKS[(i + 1) % BREAKS.length] ?? a0;
    if (a1 <= a0) a1 += 360;
    const id = `veil-rune-${i}`;
    const length = ((a1 - a0) / 360) * 2 * Math.PI * R_RUNE;
    const count = Math.floor(length / 21);
    const runes = Array.from({ length: count }, () => RUNES[Math.floor(rand() * RUNES.length)]).join('');
    const sparks = marks
      .map((m) => {
        const a = ((m - a0 + 360) % 360) + a0;
        if (a <= a0 + 2 || a >= a1 - 2) return '';
        const t = (a * Math.PI) / 180;
        return `<path class="veil__spark" d="${sparkPath(C + R_OUT * Math.cos(t), C + R_OUT * Math.sin(t), [14, 9, 14, 9], 1.6, a + 90)}"/>`;
      })
      .join('');
    html += `<g class="veil__seg" data-mid="${(a0 + a1) / 2}">
      <path class="veil__line" pathLength="1" d="${arcPath(R_OUT, a0, a1)}"/>
      <path class="veil__line veil__line--soft" pathLength="1" d="${arcPath(R_IN, a0, a1)}"/>
      <path id="${id}" class="veil__track" d="${arcPath(R_RUNE, a0, a1)}"/>
      <text class="veil__runes"><textPath href="#${id}" startOffset="1%">${runes}</textPath></text>
      ${sparks}
    </g>`;
  });
  html += `<path class="veil__charge veil__charge--sun" pathLength="1" d="${loopPath(R_OUT)}"/>
    <path class="veil__charge veil__charge--void" pathLength="1" d="${loopPath(R_IN)}"/>
    <path class="veil__head veil__head--sun" d="${sparkPath(0, 0, [16, 7, 16, 7], 1.6)}"/>
    <path class="veil__head veil__head--void" d="${sparkPath(0, 0, [14, 6, 14, 6], 1.6)}"/>`;
  svg.innerHTML = `<g class="veil__spin">${html}</g>`;
  segments.push(...svg.querySelectorAll<SVGGElement>('.veil__seg'));
  return segments;
}

/** The share each spark was last placed at. */
const placed = new WeakMap<SVGElement, number>();

/** Puts a spark on the head of an arc that has drawn `t` of the circle. */
function placeHead(head: SVGElement | null, r: number, t: number): void {
  // Setting an attribute lays the ring out anew, even to the value it has.
  if (!head || placed.get(head) === t) return;
  placed.set(head, t);
  const a = -90 + t * 360;
  const rad = (a * Math.PI) / 180;
  head.setAttribute('transform', `translate(${f(C + r * Math.cos(rad))} ${f(C + r * Math.sin(rad))}) rotate(${f(a + 90)})`);
}

/* ── Cracks: grown from the breaks of the ring, in viewport pixels ─────── */

interface Crack {
  d: string;
  t0: number;
  dt: number;
  w: number;
}

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Cracks run out from the breaks of the ring with a jagged step and branch now
 * and then. Each crack is cut into a few pieces that get thinner towards its
 * end and draw one after another, so it tapers like a real crack instead of
 * keeping one width like a bolt of lightning. Cracks stop at the boxes in
 * avoid (the beat text, the chapter label).
 */
function growCracks(cx: number, cy: number, r: number, width: number, height: number, avoid: Box[]): Crack[] {
  const rand = seeded(907);
  const cracks: Crack[] = [];
  const scale = Math.min(width, height) / 1000;
  const blocked = (x: number, y: number): boolean =>
    avoid.some((b) => x > b.left && x < b.right && y > b.top && y < b.bottom) ||
    x < -40 ||
    x > width + 40 ||
    y < -40 ||
    y > height + 40;

  const grow = (x0: number, y0: number, base: number, len: number, w: number, t0: number, dt: number, depth: number): void => {
    const pts: Array<[number, number]> = [[x0, y0]];
    let x = x0;
    let y = y0;
    let a = base;
    let total = 0;
    while (total < len) {
      const step = (7 + rand() * 17) * scale;
      a += (rand() - 0.5) * 1.15;
      a = a * 0.72 + base * 0.28;
      const nx = x + Math.cos(a) * step;
      const ny = y + Math.sin(a) * step;
      if (blocked(nx, ny)) break;
      x = nx;
      y = ny;
      total += step;
      pts.push([x, y]);
      if (depth < 2 && total > len * 0.15 && total < len * 0.75 && rand() < 0.07) {
        const side = rand() < 0.5 ? -1 : 1;
        grow(x, y, a + side * (0.5 + rand() * 0.6), (len - total) * (0.3 + rand() * 0.3), w * 0.6, t0 + dt * (total / len), dt * 0.6, depth + 1);
      }
    }
    if (pts.length < 3) return;
    // Pieces, thinner towards the end; each draws in its share of the time.
    const pieces = Math.min(4, pts.length - 1);
    const done = total / len;
    for (let i = 0; i < pieces; i++) {
      const from = Math.floor(((pts.length - 1) * i) / pieces);
      const to = Math.floor(((pts.length - 1) * (i + 1)) / pieces);
      const part = pts.slice(from, to + 1);
      cracks.push({
        d: `M${part.map(([px, py]) => `${f(px)} ${f(py)}`).join('L')}`,
        t0: t0 + dt * done * (i / pieces),
        dt: (dt * done) / pieces,
        w: w * (1 - i * 0.22),
      });
    }
  };

  BREAKS.forEach((deg, i) => {
    const a = (deg * Math.PI) / 180;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    const reach = Math.hypot(width, height) * (0.32 + rand() * 0.16);
    grow(x, y, a + (rand() - 0.5) * 0.5, reach, 1, i * 0.05, 0.62, 0);
    grow(x, y, a + Math.PI + (rand() - 0.5) * 0.7, r * (0.25 + rand() * 0.2), 0.6, i * 0.05 + 0.04, 0.3, 1);
  });
  return cracks;
}

/** Each path keeps its place in `cracks` through the layers: drawCracks counts on the order. */
function crackMarkup(cracks: Crack[], className: string, widths: number[]): string {
  return widths
    .map(
      (w, layer) =>
        `<g class="${className} ${className}--${layer}">${cracks
          .map((c) => `<path pathLength="1" d="${c.d}" style="stroke-width:${(w * c.w).toFixed(2)}"/>`)
          .join('')}</g>`,
    )
    .join('');
}

/* ── The scene ────────────────────────────────────────────────────────── */

export function initCrown(root: HTMLElement, stage: GlStage | null): void {
  const $ = <T extends Element = HTMLElement>(s: string): T | null => root.querySelector<T>(s);
  const $$ = <T extends Element = HTMLElement>(s: string): T[] => [...root.querySelectorAll<T>(s)];

  const emblem = $('.crown__emblem');
  const piece = $('.crown__piece');
  const veilSvg = $<SVGSVGElement>('.crown__veil');
  const cracksSvg = $<SVGSVGElement>('.crown__cracks');
  const riftSvg = $<SVGSVGElement>('.crown__rift');
  if (!emblem || !piece || !veilSvg || !cracksSvg || !riftSvg) return;

  const segments = buildVeil(veilSvg);
  const reduced = env.reducedMotion;

  // The rift: the Hollow seen through the cracks. E09 is the Hollow framed for
  // this scene (open in the middle, art at the sides).
  const voidArt = getImage('E09');
  // Empty until the chapter's turn: the picture is not needed on the first screen.
  let voidUrl = '';

  // Values the timeline drives that are not CSS.
  const fx = { reveal: 0, crack: 0, burst: 0, drift: 0, fall: 0, cracks: 0, light: 0, embers: 0, charge: 0, drain: 0 };

  // Each path draws itself between its own t0 and t0 + dt. Written path by path
  // and only where something changed: as one CSS variable for all of them the
  // browser worked out some 500 paths, and the whole chapter, on every frame.
  let pieces: Array<{ el: SVGPathElement; t0: number; dt: number; strength: number; offset: string; opacity: string }> = [];
  let drawnAt = -1;
  const drawCracks = (at: number): void => {
    if (at === drawnAt) return;
    drawnAt = at;
    for (const p of pieces) {
      const offset = (1 - Math.min(1, Math.max(0, (at - p.t0) / p.dt))).toFixed(4);
      const opacity = (Math.min(1, Math.max(0, (at - p.t0) * 80)) * p.strength).toFixed(4);
      if (offset !== p.offset) p.el.style.strokeDashoffset = p.offset = offset;
      if (opacity !== p.opacity) p.el.style.opacity = p.opacity = opacity;
    }
  };

  const sceneEl = $('.crown__stage');
  const layoutCracks = (): void => {
    const box = sceneEl?.getBoundingClientRect();
    const e = emblem.getBoundingClientRect();
    if (!box) return;
    const w = box.width;
    const h = box.height;
    const cx = e.left - box.left + e.width / 2;
    const cy = e.top - box.top + e.height / 2;
    // Keep the cracks off the beat text.
    const text = root.querySelector<HTMLElement>('.crown__beats')?.getBoundingClientRect();
    const pad = 36;
    const avoid: Box = text
      ? { left: text.left - box.left - pad, top: text.top - box.top - pad * 2, right: text.right - box.left + pad, bottom: h + 100 }
      : { left: 0, top: h * 0.72, right: w, bottom: h + 100 };
    // The beats span the full width; the cracks need only keep off the words.
    const middle = Math.min(w * 0.3, 620);
    avoid.left = Math.max(avoid.left, cx - middle);
    avoid.right = Math.min(avoid.right, cx + middle);
    // And off the chapter label.
    const label = root.querySelector<HTMLElement>('.crown__label')?.getBoundingClientRect();
    const boxes = [avoid];
    if (label) {
      boxes.push({ left: -100, top: label.top - box.top - pad, right: label.right - box.left + pad, bottom: label.bottom - box.top + pad });
    }
    const cracks = growCracks(cx, cy, (e.width * R_OUT) / 1000, w, h, boxes);
    // The rift lies in the backdrop, which a browser's bar makes taller than the
    // stage; both start at the top of the screen, so the cracks still meet.
    const deep = Math.max(h, riftSvg.getBoundingClientRect().height);
    cracksSvg.setAttribute('viewBox', `0 0 ${f(w)} ${f(h)}`);
    riftSvg.setAttribute('viewBox', `0 0 ${f(w)} ${f(deep)}`);
    cracksSvg.innerHTML = crackMarkup(cracks, 'crack', [10, 4, 1.5]);
    riftSvg.innerHTML = `<defs><mask id="crown-rift-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="${f(w)}" height="${f(deep)}">${crackMarkup(
      cracks,
      'rift',
      [120, 56],
    )}</mask></defs>${
      voidUrl
        ? `<image class="rift__haze" href="${voidUrl}" width="${f(w)}" height="${f(deep)}" preserveAspectRatio="xMidYMid slice"/>
           <image class="rift__art" href="${voidUrl}" width="${f(w)}" height="${f(deep)}" preserveAspectRatio="xMidYMid slice" mask="url(#crown-rift-mask)"/>`
        : ''
    }`;
    // The widest band of the rift is the faintest.
    const layers: Array<[Element, string, number]> = [
      [cracksSvg, '.crack', 1],
      [riftSvg, '.rift--0', 0.35],
      [riftSvg, '.rift--1', 1],
    ];
    pieces = layers.flatMap(([svg, layer, strength]) =>
      [...svg.querySelectorAll<SVGPathElement>(`${layer} path`)].flatMap((el, i) => {
        const crack = cracks[i % cracks.length];
        return crack ? [{ el, t0: crack.t0, dt: crack.dt, strength, offset: '', opacity: '' }] : [];
      }),
    );
    drawnAt = -1;
    drawCracks(fx.cracks);
  };
  layoutCracks();
  ScrollTrigger.addEventListener('refreshInit', layoutCracks);
  // ScrollTrigger lets small changes of height on touch screens pass, but the
  // ring moves with them, and the cracks must keep to its centre.
  const sizes = new ResizeObserver(layoutCracks);
  for (const el of [sceneEl, emblem, riftSvg]) if (el) sizes.observe(el);
  prepare(root, () => {
    if (!voidArt) return;
    voidUrl = pictureUrl(voidArt, voidArt.widths[voidArt.widths.length - 1] ?? voidArt.width);
    layoutCracks();
  });

  // On screen: the scene and the start of the next chapter, where embers linger.
  let onScreen = false;
  onScreenChange(root, (visible) => (onScreen = visible));
  // The runes flicker only while the ring is seen: the chapter lies right under the hero and counts as near all the time there.
  onScreenChange(veilSvg, (visible) => veilSvg.classList.toggle('is-unseen', !visible), '-1px 0px');

  // The Crown on the WebGL stage; the DOM picture is the fallback.
  const crownArt = getImage('O01');
  let shatter: Shatter | null = null;
  if (stage && crownArt && !reduced) {
    const width = pickWidth(crownArt, piece.getBoundingClientRect().width || 600);
    shatter = createShatter({
      slot: piece,
      url: () => pictureUrl(crownArt, width),
      impact: IMPACT,
      isActive: () => onScreen,
      anchor: root,
      onReady: () => piece.classList.add('is-gl'),
    });
    stage.add(shatter);
    const layer = shatter;
    prepare(root, () => layer.load(stage.renderer));
  }

  let embers: Embers | null = null;
  if (stage && !reduced) {
    embers = createEmbers({ count: 150, isActive: () => onScreen, anchor: root });
    stage.add(embers);
  }

  // Beat text, split into words for the reveals.
  const beats = $$('.crown__beat').map((beat) => ({
    words: new SplitText(beat.querySelector('.crown__line'), { type: 'words', wordsClass: 'word' }).words,
    text: beat.querySelector('.crown__text'),
  }));

  initChapterLabel(root, 'crown', { duration: 1.2 });
  initCount(root);

  const chargeSun = $('.veil__charge--sun');
  const chargeVoid = $('.veil__charge--void');
  const headSun = veilSvg.querySelector<SVGElement>('.veil__head--sun');
  const headVoid = veilSvg.querySelector<SVGElement>('.veil__head--void');

  const apply = (): void => {
    if (shatter) {
      shatter.reveal = fx.reveal;
      shatter.crack = fx.crack;
      shatter.burst = fx.burst;
      shatter.drift = fx.drift;
      shatter.fall = fx.fall;
    }
    chargeSun?.style.setProperty('stroke-dashoffset', (1 - fx.charge).toFixed(4));
    chargeVoid?.style.setProperty('stroke-dashoffset', (1 - fx.drain).toFixed(4));
    placeHead(headSun, R_OUT, fx.charge);
    placeHead(headVoid, R_IN, fx.drain);
    if (embers) embers.intensity = fx.embers;
    drawCracks(fx.cracks);
    setLight(fx.light);
  };

  const wordsIn = (): gsap.TweenVars =>
    reduced ? { opacity: 0, duration: 0.6 } : { opacity: 0, yPercent: 45, filter: 'blur(10px)', duration: 0.7, stagger: 0.05 };
  const wordsOut: gsap.TweenVars = reduced
    ? { opacity: 0, duration: 0.5 }
    : { opacity: 0, yPercent: -35, filter: 'blur(8px)', duration: 0.55, stagger: 0.03, ease: 'power2.in' };

  // ── Arrival: the scene comes up while it scrolls into place ───────────
  const arrive = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: root, start: 'top 85%', end: 'top top', scrub: true },
  });
  arrive
    .fromTo(fx, { reveal: 0, embers: 0 }, { reveal: 1, embers: 0.55, duration: 1, onUpdate: apply }, 0)
    .from($('.crown__sun'), { opacity: 0, scale: 0.7, duration: 1 }, 0)
    .from($$('.veil__line'), { strokeDashoffset: 1, duration: 0.8, stagger: 0.04 }, 0.1)
    .from($$('.veil__runes, .veil__spark'), { opacity: 0, duration: 0.5, stagger: 0.03 }, 0.45);
  if (!shatter) arrive.from(piece, { opacity: 0, scale: 0.94, duration: 1 }, 0);
  const first = beats[0];
  if (first) {
    arrive
      .from(first.words, { ...wordsIn(), duration: 0.3, stagger: 0.025 }, 0.42)
      .from(first.text, { opacity: 0, y: 14, duration: 0.3 }, 0.55);
  }
  // The soft top of the backdrop closes last, when it is at the top of the screen.
  const rise = arrive.duration() * 0.2;
  arrive.fromTo($('.crown__backdrop'), { '--rise': 1 }, { '--rise': 0, duration: rise }, arrive.duration() - rise);

  // ── The three beats, scrubbed across the pinned scroll ────────────────
  const tl = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: root, start: 'top top', end: 'bottom bottom', scrub: true },
  });
  // The ring turns all the way through, so every step of the scroll shows.
  if (!reduced) tl.fromTo($('.veil__spin'), { rotation: 0 }, { rotation: -42, svgOrigin: `${C} ${C}`, duration: 10 }, 0);

  // Beat 1 holds: a gold arc fills the ring, the Crown comes closer and the
  // gem warms until its seams begin to show.
  tl.to(fx, { charge: 1, duration: 2.2, onUpdate: apply }, 0)
    .to(headSun, { opacity: 1, duration: 0.15 }, 0)
    .to(fx, { crack: 0.12, duration: 1.4, ease: 'power1.in', onUpdate: apply }, 0.8);
  if (!reduced) tl.fromTo(piece, { scale: 1 }, { scale: 1.06, duration: 3.1, ease: 'power1.in' }, 0);

  // Beat 2: the Crown cracks, then flies apart.
  const [b1, b2, b3] = beats;
  if (b1) tl.to(b1.words, wordsOut, 2.2).to(b1.text, { opacity: 0, y: -10, duration: 0.5, ease: 'power2.in' }, 2.2);
  tl.to(fx, { crack: 1, duration: 0.9, ease: 'power2.in', onUpdate: apply }, 2.2)
    .to([chargeSun, headSun], { opacity: 0, duration: 0.35 }, 3.0)
    .to($('.crown__sun'), { scale: 1.12, opacity: 1, duration: 0.9, ease: 'power2.in' }, 2.2)
    .fromTo($('.crown__flash'), { opacity: 0, scale: 0.5 }, { opacity: 1, scale: 1, duration: 0.18, ease: 'power3.out' }, 3.05)
    .to($('.crown__flash'), { opacity: 0, scale: 1.5, duration: 0.9, ease: 'power2.out' }, 3.23)
    .to(fx, { burst: 1, duration: 2.4, onUpdate: apply }, 3.1)
    .to(fx, { embers: 1, duration: 0.4, onUpdate: apply }, 3.1)
    .to(fx, { embers: 0.6, duration: 1.4, onUpdate: apply }, 3.6)
    .to($('.crown__sun'), { scale: 0.6, opacity: 0.3, duration: 1.6, ease: 'power2.out' }, 3.15);
  if (!shatter) tl.to(piece, { opacity: 0, scale: reduced ? 1 : 1.08, filter: reduced ? 'none' : 'blur(6px)', duration: 0.8 }, 3.1);
  if (b2) tl.from(b2.words, wordsIn(), 3.5).from(b2.text, { opacity: 0, y: 14, duration: 0.6 }, 3.75);

  // Beat 2 holds: the shards that stayed turn and drift, and a violet arc
  // creeps round the inside of the ring as the Veil weakens.
  tl.to(fx, { drift: 1, duration: 3, ease: 'power1.inOut', onUpdate: apply }, 3.4)
    .fromTo(fx, { drain: 0 }, { drain: 1, duration: 2.7, onUpdate: apply, immediateRender: false }, 3.5)
    .to(headVoid, { opacity: 1, duration: 0.2 }, 3.5)
    .to([chargeVoid, headVoid], { opacity: 0, duration: 0.3 }, 6.2);

  // Hold beat 2, then beat 3: the Veil breaks and the light turns.
  tl.set({}, {}, 6.2);
  if (b2) tl.to(b2.words, wordsOut, 6.2).to(b2.text, { opacity: 0, y: -10, duration: 0.5, ease: 'power2.in' }, 6.2);
  segments.forEach((seg, i) => {
    const mid = ((Number(seg.dataset.mid) || 0) * Math.PI) / 180;
    const drift = reduced ? 0 : 26 + (i % 3) * 10;
    tl.to(
      seg,
      {
        x: Math.cos(mid) * drift,
        y: Math.sin(mid) * drift,
        rotation: reduced ? 0 : (i % 2 ? 1 : -1) * (1.5 + i * 0.4),
        svgOrigin: `${C} ${C}`,
        opacity: 0.55,
        duration: 1.6,
        ease: 'power2.out',
      },
      6.4 + i * 0.05,
    );
  });
  // The last shards fly out to where the rifts will open; the Hollow opens
  // inside the ring.
  tl.to(fx, { fall: 1, duration: 1.4, ease: 'power1.in', onUpdate: apply }, 6.3)
    .fromTo(
      $('.crown__hollow'),
      { opacity: 0, scale: reduced ? 1 : 0.35 },
      { opacity: 1, scale: 1, duration: 1.8, ease: 'power2.out' },
      6.6,
    );
  if (!reduced) tl.to($('.crown__hollow'), { scale: 1.1, duration: 1.6 }, 8.4);
  tl.to(fx, { cracks: 1, duration: 2.6, ease: 'power1.inOut', onUpdate: apply }, 6.45)
    .to(fx, { light: 1, duration: 2.2, ease: 'power1.inOut', onUpdate: apply }, 6.5)
    .to($('.crown__rift'), { opacity: 1, duration: 1.6 }, 6.6);
  if (b3) tl.from(b3.words, wordsIn(), 7.2).from(b3.text, { opacity: 0, y: 14, duration: 0.6 }, 7.45);
  tl.set({}, {}, 10);

  // Heard where the timeline above (10 long) shows it: the seams, the burst, the Hollow in the ring.
  scrollCues(root, [
    [0.24, 'strain'],
    [0.31, 'shatter'],
    [0.66, 'rift'],
  ]);

  apply();
}

/** The beat counter: 01 / 03, with a hairline that fills across the scene. */
function initCount(root: HTMLElement): void {
  const current = root.querySelector('.crown__count b');
  const bar = root.querySelector<HTMLElement>('.crown__progress');
  if (!current) return;
  let beat = 0;
  ScrollTrigger.create({
    trigger: root,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: (self) => {
      // Matches the timeline: beat 2 lands at 3.1 / 10, beat 3 at 6.8 / 10.
      const next = self.progress < 0.29 ? 1 : self.progress < 0.67 ? 2 : 3;
      bar?.style.setProperty('--p', self.progress.toFixed(4));
      if (next === beat) return;
      beat = next;
      current.textContent = `0${beat}`;
    },
  });
}
