/**
 * The ground: one continuous background under the whole page.
 *
 * A fixed layer behind all the art. Every chapter has its own quiet scene in
 * it: a dark air of its colour and, once the picture is there (G01..G06),
 * a dim place that fits it. The scenes are stacked in page order,
 * each opaque; the next one fades in over the one before while the border
 * between two chapters crosses the screen, so there is never an empty stretch
 * or an edge between them. The same mist drifts over all of them and thickens
 * at every border.
 *
 * The art of a chapter lies above the ground. A pinned backdrop is held (HELD):
 * it stands still for the whole border, fades out where it stands, and only
 * then does the next one come up in the same place. Nothing slides over
 * anything, so there is no line between two pictures and no double exposure.
 * The Crown alone leaves with the page (`melt`): its light and the Hollow
 * belong to the ring, which moves with it, and only fade on the way.
 *
 * Only opacity and transform change, so a frame costs the compositor nothing
 * but the layers on show; covered scenes are hidden.
 */
import { gsap, ScrollTrigger } from '../core/gsap.ts';
import { env } from '../core/env.ts';
import { createPicture, getImage } from '../core/images.ts';

interface SceneData {
  /** Name for the CSS (.ground__scene--<name>), which holds its colours. */
  name: string;
  /** Where the chapter starts on the page. */
  from: string;
  /** How much earlier it comes in, in screens: its colour then follows on from the end of the chapter before. */
  lead?: number;
  /** Its picture, if it has one. */
  image?: string;
  /** The chapter is pinned: its picture stands still with it, however the page gets from one end to the other. */
  pinned?: boolean;
}

/** In page order. Before the first of them the page is its own plain colour: the hero and the Crown bring their light. */
const SCENES: SceneData[] = [
  { name: 'oathborn', from: '.oathborn' },
  { name: 'classes', from: '.classes', image: 'G01' },
  { name: 'world', from: '.world' },
  { name: 'threat', from: '.threat', lead: 1 },
  { name: 'houses', from: '.houses', image: 'G02' },
  { name: 'siege', from: '.siege', image: 'G03' },
  { name: 'features', from: '.features', image: 'G04', pinned: true },
  { name: 'gallery', from: '.gallery', image: 'G05' },
  { name: 'oath', from: '.oath' },
  { name: 'pledge', from: '.oath__pledge', image: 'G06' },
];

/**
 * The held backdrops: where on the screen (from 0 at the top to 1 at the
 * bottom) the start of the section is while the art fades in, and its end
 * while the art fades out. The ends of one and the start of the next must
 * leave a breath between them; --chapter-gap (0.16) lies between the sections.
 */
interface HeldData {
  section: string;
  art: string;
  in: [number, number];
  out?: [number, number];
  /** What stands in front and must not pass over the next art: it fades by the same end of the section. */
  front?: string;
  frontOut?: [number, number];
}

const HELD: HeldData[] = [
  { section: '.oathborn', art: '.oathborn__backdrop', in: [1, 0.6], out: [1, 0.5] },
  { section: '.world', art: '.world__backdrop', in: [0.82, 0.42], out: [1, 0.34], front: '.world__stage', frontOut: [0.78, 0.4] },
  { section: '.threat', art: '.threat__backdrop', in: [0.76, 0.5], out: [1, 0.38] },
  { section: '.oath', art: '.oath__backdrop', in: [0.72, 0.18] },
];

interface Held extends HeldData {
  root: HTMLElement;
  el: HTMLElement;
  frontEl: HTMLElement | null;
  top: number;
  bottom: number;
  shown: number;
}

interface Scene extends SceneData {
  el: HTMLElement;
  art: HTMLElement | null;
  anchor: HTMLElement;
  start: number;
  /** How far the page scrolls while the chapter is pinned. */
  hold: number;
  shown: number;
}

const smooth = (t: number): number => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

/**
 * A tile of soft fog that repeats sideways, as an image URL. It fades out at
 * the top and the bottom by itself: a CSS mask over the two drifting layers
 * cost two passes over the whole screen on every frame of the page.
 */
function mistTile(): Promise<string> {
  const w = 384;
  const h = 192;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve('');

  let seed = 4217;
  const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const wrap = (v: number, n: number): number => ((v % n) + n) % n;
  /** Smooth noise that wraps round the tile, over u and v from 0 to 1. */
  const noise = (cw: number, ch: number): ((u: number, v: number) => number) => {
    const grid = Array.from({ length: cw * ch }, random);
    const at = (x: number, y: number): number => grid[wrap(y, ch) * cw + wrap(x, cw)] ?? 0;
    return (u, v) => {
      const x = Math.floor(u * cw);
      const y = Math.floor(v * ch);
      const fx = smooth(u * cw - x);
      const fy = smooth(v * ch - y);
      return (at(x, y) * (1 - fx) + at(x + 1, y) * fx) * (1 - fy) + (at(x, y + 1) * (1 - fx) + at(x + 1, y + 1) * fx) * fy;
    };
  };
  const octaves = [noise(5, 4), noise(11, 9), noise(23, 19), noise(47, 37)];
  const bendX = [noise(4, 3), noise(9, 8)];
  const bendY = [noise(3, 4), noise(8, 9)];
  const pixels = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const level = (y + 0.5) / h;
    const fade = Math.min(1, level / 0.45, (1 - level) / 0.3);
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const v = y / h;
      // Bent by another noise, so the fog curls and shows no grid.
      const bx = u + ((bendX[0]?.(u, v) ?? 0) - 0.5) * 0.34 + ((bendX[1]?.(u, v) ?? 0) - 0.5) * 0.12;
      const by = v + ((bendY[0]?.(u, v) ?? 0) - 0.5) * 0.4 + ((bendY[1]?.(u, v) ?? 0) - 0.5) * 0.14;
      const sum = octaves.reduce((total, octave, k) => total + octave(bx, by) * 0.5 ** (k + 1), 0) / 0.9375;
      pixels.data.set([176, 188, 214, Math.round(smooth((sum - 0.32) / 0.42) * fade * 255)], (y * w + x) * 4);
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ? URL.createObjectURL(blob) : '')));
}

/** Fades the backdrop of the Crown as its chapter leaves. It is not shifted: what is in it must stay in the ring. */
function melt(section: string, backdrop: string): void {
  const el = document.querySelector<HTMLElement>(backdrop);
  const root = document.querySelector<HTMLElement>(section);
  if (!el || !root) return;
  gsap.fromTo(
    el,
    { opacity: 1 },
    {
      opacity: 0,
      ease: 'power1.in',
      immediateRender: false,
      scrollTrigger: { trigger: root, start: 'bottom bottom', end: 'bottom 12%', scrub: true },
    },
  );
}

export function initGround(root: HTMLElement): void {
  const scenes: Scene[] = [];
  for (const data of SCENES) {
    const anchor = document.querySelector<HTMLElement>(data.from);
    if (!anchor) continue;
    const el = document.createElement('div');
    el.className = `ground__scene ground__scene--${data.name}`;
    let art: HTMLElement | null = null;
    if (data.image && getImage(data.image)) {
      art = document.createElement('div');
      art.className = 'ground__art';
      el.append(art);
    }
    root.append(el);
    scenes.push({ ...data, el, art, anchor, start: 0, hold: 0, shown: -1 });
  }

  const mist = document.createElement('div');
  mist.className = 'ground__mist';
  mist.innerHTML = '<i></i><i></i>';
  root.append(mist);
  void mistTile().then((url) => {
    if (url) root.style.setProperty('--mist', `url("${url}")`);
  });

  /** The picture is fetched when its chapter is the next one. */
  const load = (scene: Scene | undefined): void => {
    if (!scene?.art || scene.art.childElementCount > 0) return;
    const entry = getImage(scene.image ?? '');
    if (entry) scene.art.append(createPicture(entry, { sizes: '110vw', alt: '', eager: true }));
  };

  const held: Held[] = [];
  for (const data of HELD) {
    const section = document.querySelector<HTMLElement>(data.section);
    const el = document.querySelector<HTMLElement>(data.art);
    if (section && el) held.push({ ...data, root: section, el, frontEl: data.front ? document.querySelector<HTMLElement>(data.front) : null, top: 0, bottom: 0, shown: -1 });
  }

  let height = window.innerHeight;
  /** The end of the page, measured with the rest: asked for in draw() it would make the browser lay the page out again. */
  let pageEnd = 0;
  const measure = (): void => {
    height = window.innerHeight;
    pageEnd = document.documentElement.scrollHeight;
    for (const h of held) {
      const box = h.root.getBoundingClientRect();
      h.top = box.top + window.scrollY;
      h.bottom = box.bottom + window.scrollY;
    }
    for (const scene of scenes) {
      const box = scene.anchor.getBoundingClientRect();
      scene.start = box.top + window.scrollY - (scene.lead ?? 0) * height;
      scene.hold = scene.pinned && !env.stacked ? Math.max(0, box.height - height) : 0;
    }
    draw(window.scrollY);
  };

  const draw = (y: number): void => {
    // The border fades the next scene in from near the bottom of the screen to its upper third.
    const parts = scenes.map((s) => smooth((y + height * 0.95 - s.start) / (height * 0.7)));
    let border = 0;
    for (const [i, scene] of scenes.entries()) {
      const part = parts[i] ?? 0;
      const covered = (parts[i + 1] ?? 0) >= 1;
      // The scene to come is already there, too faint to see: the browser then
      // paints and uploads it ahead of time, not on the frame it first shows.
      const next = !covered && part === 0 && y + height * 2 > scene.start;
      const shown = covered ? 0 : next ? 0.002 : part;
      border = Math.max(border, 4 * part * (1 - part));
      if (shown !== scene.shown) {
        scene.shown = shown;
        scene.el.style.opacity = shown.toFixed(3);
        scene.el.style.visibility = shown > 0 ? 'visible' : 'hidden';
      }
      if (y + height * 2.5 > scene.start) load(scene);
      if (scene.art && shown > 0) {
        const end = scenes[i + 1]?.start ?? pageEnd;
        const held = Math.min(scene.hold, Math.max(0, y - scene.start));
        const along = (y + height - scene.start - held) / (end - scene.start + height - scene.hold);
        // One picture sinks into the mist before the next comes out of it, so two never show at full strength.
        const leaving = smooth((parts[i + 1] ?? 0) / 0.7);
        scene.art.style.opacity = Math.max(0.02, smooth((part - 0.25) / 0.75) * (1 - leaving)).toFixed(3);
        if (!env.reducedMotion) scene.art.style.transform = `translate3d(0, ${(3 - 6 * along).toFixed(2)}%, 0)`;
      }
    }
    for (const h of held) {
      const top = (h.top - y) / height;
      const bottom = (h.bottom - y) / height;
      const come = smooth((h.in[0] - top) / (h.in[0] - h.in[1]));
      const gone = h.out ? smooth((h.out[0] - bottom) / (h.out[0] - h.out[1])) : 0;
      const shown = come * (1 - gone);
      if (h.frontEl && h.frontOut) {
        const stay = 1 - smooth((h.frontOut[0] - bottom) / (h.frontOut[0] - h.frontOut[1]));
        h.frontEl.style.opacity = stay < 1 ? stay.toFixed(3) : '';
      }
      if (shown === h.shown) continue;
      h.shown = shown;
      h.el.style.opacity = shown.toFixed(3);
    }
    // No mist before the first border: the hero's own ground ends in the plain colour.
    mist.style.opacity = ((parts[0] ?? 0) * (0.5 + 0.5 * border)).toFixed(3);
  };

  melt('.crown', '.crown__backdrop');

  ScrollTrigger.addEventListener('refresh', measure);
  ScrollTrigger.create({ start: 0, end: 'max', onUpdate: (self) => draw(self.scroll()) });
  measure();
}
