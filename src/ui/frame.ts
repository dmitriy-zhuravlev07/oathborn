/**
 * Frames: soft double contours drawn in SVG to the exact size of an element.
 *
 * <a class="btn" data-frame="point"> gets an outer and an inner contour and
 * matching clip paths for its fill (--frame-clip) and content
 * (--frame-clip-inner). Every corner is rounded. Shapes:
 *   point    shallow pointed ends (buttons, tags)   --frame-size = tip length
 *   bevel    softly cut corners                     --frame-size = cut size
 *   rect     rounded rectangle (media, panels)
 *   lozenge  rhombus (icon buttons)
 *   pill     fully rounded ends
 *   card     rectangle whose inner contour has concave corners (media, panels)
 *                                                   --frame-size = corner cut
 *   plaque   rectangle with concave corners, the inner contour of a card on
 *            its own (fields and choices inside a card)  --frame-size = corner cut
 * --frame-gap is the distance between the two contours (0 = single contour),
 * --frame-round the corner radius. All three are lengths registered in ui.css.
 * A third path, .frame__bloom, repeats the inner contour; CSS can blur it
 * into a soft inner light (buttons).
 * Cards also get .frame__corners when --frame-corner is set: a calligraphic
 * bracket in each corner that echoes the concave corner of the inner contour
 * and tapers off along both edges, drawn in the frame's own coordinates so it
 * is part of the contour, not an ornament placed over it.
 */
import { brush } from './ornaments.ts';


type Point = readonly [number, number];
type Shape = 'point' | 'bevel' | 'rect' | 'lozenge' | 'pill' | 'card' | 'plaque';

function shapePoints(shape: Shape, w: number, h: number, size: number): Point[] {
  switch (shape) {
    case 'point': {
      const t = Math.min(size, w / 2);
      return [[t, 0], [w - t, 0], [w, h / 2], [w - t, h], [t, h], [0, h / 2]];
    }
    case 'bevel': {
      const c = Math.min(size, w / 2, h / 2);
      return [[c, 0], [w - c, 0], [w, c], [w, h - c], [w - c, h], [c, h], [0, h - c], [0, c]];
    }
    case 'lozenge':
      return [[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]];
    case 'rect':
    case 'pill':
    case 'card':
    case 'plaque':
      return [[0, 0], [w, 0], [w, h], [0, h]];
  }
}

const cross = (ax: number, ay: number, bx: number, by: number): number => ax * by - ay * bx;

/** Offsets a convex, clockwise (screen space) polygon inwards by d. */
function insetPolygon(points: Point[], d: number): Point[] {
  if (d === 0) return points;
  const n = points.length;
  const lines = points.map((p, i) => {
    const q = points[(i + 1) % n] as Point;
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const len = Math.hypot(dx, dy) || 1;
    // Inward normal for a clockwise polygon with y pointing down.
    const nx = -dy / len;
    const ny = dx / len;
    return { ox: p[0] + nx * d, oy: p[1] + ny * d, dx, dy };
  });
  return lines.map((cur, i) => {
    const prev = lines[(i - 1 + n) % n]!;
    const denom = cross(prev.dx, prev.dy, cur.dx, cur.dy);
    if (Math.abs(denom) < 1e-6) return [cur.ox, cur.oy] as const;
    const s = cross(cur.ox - prev.ox, cur.oy - prev.oy, cur.dx, cur.dy) / denom;
    return [prev.ox + prev.dx * s, prev.oy + prev.dy * s] as const;
  });
}

const f = (n: number): string => n.toFixed(2);

/**
 * Path through the polygon with every corner rounded: each vertex is replaced
 * by a curve that starts and ends r away from it along the two edges.
 */
function roundedPath(points: Point[], r: number): string {
  const n = points.length;
  if (r <= 0) return `M${points.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}Z`;
  let d = '';
  for (let i = 0; i < n; i++) {
    const p = points[i]!;
    const prev = points[(i - 1 + n) % n]!;
    const next = points[(i + 1) % n]!;
    const lp = Math.hypot(prev[0] - p[0], prev[1] - p[1]) || 1;
    const ln = Math.hypot(next[0] - p[0], next[1] - p[1]) || 1;
    const rp = Math.min(r, lp / 2);
    const rn = Math.min(r, ln / 2);
    const a = [p[0] + ((prev[0] - p[0]) / lp) * rp, p[1] + ((prev[1] - p[1]) / lp) * rp];
    const b = [p[0] + ((next[0] - p[0]) / ln) * rn, p[1] + ((next[1] - p[1]) / ln) * rn];
    d += `${i === 0 ? 'M' : 'L'}${f(a[0]!)} ${f(a[1]!)}Q${f(p[0])} ${f(p[1])} ${f(b[0]!)} ${f(b[1]!)}`;
  }
  return `${d}Z`;
}

/** Rectangle inset by d whose corners are cut by quarter circles of radius c, centred on the corners. */
function concaveRect(w: number, h: number, d: number, c: number): string {
  const x0 = d;
  const y0 = d;
  const x1 = w - d;
  const y1 = h - d;
  const r = Math.max(0, Math.min(c, (x1 - x0) / 2, (y1 - y0) / 2));
  const a = `A${f(r)} ${f(r)} 0 0 0`;
  return (
    `M${f(x0 + r)} ${f(y0)}H${f(x1 - r)}${a} ${f(x1)} ${f(y0 + r)}V${f(y1 - r)}${a} ${f(x1 - r)} ${f(y1)}` +
    `H${f(x0 + r)}${a} ${f(x0)} ${f(y1 - r)}V${f(y0 + r)}${a} ${f(x0 + r)} ${f(y0)}Z`
  );
}

/**
 * Corner brackets of a card. g is the inset of the inner contour, c the radius
 * of its concave corners, len how far each bracket runs along the edges.
 */
function cornerBrackets(w: number, h: number, g: number, c: number, len: number): string {
  const i = 4; // distance from the inner contour
  const x0 = g + i;
  // The bracket's radius keeps it clear of the concave corner.
  const r = Math.max(c * 2.3, 18);
  const end = Math.max(len, r + 8);
  const k = r * 0.448; // control distance for a quarter circle
  type P = readonly [number, number];
  const corners: Array<(p: P) => P> = [
    (p) => p,
    (p) => [w - p[0], p[1]],
    (p) => [w - p[0], h - p[1]],
    (p) => [p[0], h - p[1]],
  ];
  let d = '';
  for (const m of corners) {
    d += brush(m([x0, x0 + r]), m([x0, x0 + r - k]), m([x0 + r - k, x0]), m([x0 + r, x0]), 1, 1, 1.9);
    d += brush(m([x0 + r, x0]), m([x0 + r + (end - r) * 0.3, x0]), m([x0 + r + (end - r) * 0.7, x0]), m([x0 + end, x0]), 1, 0, 0.6);
    d += brush(m([x0, x0 + r]), m([x0, x0 + r + (end - r) * 0.3]), m([x0, x0 + r + (end - r) * 0.7]), m([x0, x0 + end]), 1, 0, 0.6);
  }
  return d;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function readLength(style: CSSStyleDeclaration, name: string, fallback: number): number {
  const value = parseFloat(style.getPropertyValue(name));
  return Number.isFinite(value) ? value : fallback;
}

const observer = new ResizeObserver((entries) => {
  drawFrames(entries.map((entry) => entry.target as HTMLElement));
});

interface Measured {
  el: HTMLElement;
  svg: SVGSVGElement;
  shape: Shape;
  w: number;
  h: number;
  size: number;
  gap: number;
  round: number;
  len: number;
}

function measureFrame(el: HTMLElement): Measured | null {
  const svg = el.querySelector<SVGSVGElement>(':scope > .frame');
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  if (!svg || w === 0 || h === 0) return null;
  const style = getComputedStyle(el);
  const shape = (el.dataset.frame || 'point') as Shape;
  return {
    el,
    svg,
    shape,
    w,
    h,
    size: readLength(style, '--frame-size', h * 0.3),
    gap: readLength(style, '--frame-gap', 3),
    round: shape === 'pill' ? h / 2 : readLength(style, '--frame-round', 3),
    len: readLength(style, '--frame-corner', 0),
  };
}

/** All are measured first and drawn after: one by one, each would make the browser lay the page out again. */
function drawFrames(els: HTMLElement[]): void {
  for (const measured of els.map(measureFrame)) if (measured) drawFrame(measured);
}

function drawFrame({ el, svg, shape, w, h, size, gap, round, len }: Measured): void {
  const base = shapePoints(shape, w, h, size);
  // Inner contours keep the same visual centre of curvature.
  const at = (inset: number): string =>
    shape === 'plaque' ? concaveRect(w, h, inset, size) : roundedPath(insetPolygon(base, inset), Math.max(round - inset * 0.45, 0.5));

  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.querySelector('.frame__outer')?.setAttribute('d', at(0.5));
  const innerD = gap <= 0 ? null : shape === 'card' ? concaveRect(w, h, gap + 0.5, size) : at(gap + 0.5);
  for (const part of svg.querySelectorAll('.frame__inner, .frame__bloom')) {
    if (innerD) part.setAttribute('d', innerD);
    else part.removeAttribute('d');
  }
  const corners = svg.querySelector('.frame__corners');
  if (corners) {
    if (shape === 'card' && gap > 0 && len > 0) corners.setAttribute('d', cornerBrackets(w, h, gap + 0.5, size, len));
    else corners.removeAttribute('d');
  }
  el.style.setProperty('--frame-clip', `path('${shape === 'plaque' ? at(0) : roundedPath(base, round)}')`);
  // Content clip sits just inside the inner contour.
  el.style.setProperty('--frame-clip-inner', `path('${at(gap + 1.5)}')`);
}

/** The empty contour; drawFrames gives it its shape. */
function addFrame(el: HTMLElement): void {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'frame');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('preserveAspectRatio', 'none');
  for (const part of ['bloom', 'outer', 'inner']) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('class', `frame__${part}`);
    path.setAttribute('pathLength', '1');
    svg.append(path);
  }
  if (el.dataset.frame === 'card') {
    const corners = document.createElementNS(SVG_NS, 'path');
    corners.setAttribute('class', 'frame__corners');
    svg.append(corners);
  }
  el.append(svg);
}

/** Adds the double contour and keeps it fitted on resize. */
export function attachFrame(...els: HTMLElement[]): void {
  const fresh = els.filter((el) => !el.querySelector(':scope > .frame'));
  for (const el of fresh) addFrame(el);
  drawFrames(fresh);
  for (const el of fresh) observer.observe(el);
}

/** Every element that asks for a contour gets one. */
export function attachFrames(root: ParentNode = document): void {
  attachFrame(...root.querySelectorAll<HTMLElement>('[data-frame]'));
}

/** Redraws every frame, e.g. after web fonts change the size of labels. */
export function refreshFrames(root: ParentNode = document): void {
  drawFrames([...root.querySelectorAll<HTMLElement>('[data-frame]')]);
}
