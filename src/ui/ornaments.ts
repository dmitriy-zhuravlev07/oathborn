/**
 * The ornament set: every decorative detail of the interface comes from here.
 *
 * Language: light drawn in thin calligraphic strokes. Lines swell and taper
 * like a pen stroke instead of keeping one width, curves are concave and
 * converge to points, and every point of light is a four-pointed spark.
 * Parts:
 *   spark     the base sign: a point of light      dot      small spark, separators
 *   wing      button end: arcs meeting in a spark  node     centre of long lines
 *   endcap    end of a link bar
 *   sigil     the emblem and the O of the logo     play, chevron, soundBars
 *
 * Classes inside the SVGs:
 *   .o-fill  filled with currentColor (all calligraphic strokes are fills)
 *   .o-line  hairline stroked with currentColor
 *   .o-core  the white-hot centre of a spark
 *   .o-soft  a quieter second layer
 * Colour comes from the CSS `color` of the host element, the glow from CSS.
 */

type Point = readonly [number, number];

const svg = (viewBox: string, body: string, className = '', extra = ''): string =>
  `<svg class="ornament ${className}" viewBox="${viewBox}" aria-hidden="true" focusable="false"${extra}>${body}</svg>`;

const f = (n: number): string => n.toFixed(2);

/** A rhombus with rounded corners, centred on cx,cy with half-diagonal s and corner radius r. */
export function lozengePath(cx: number, cy: number, s: number, r: number): string {
  const k = r / Math.SQRT2;
  return (
    `M${f(cx - k)} ${f(cy - s + k)}Q${f(cx)} ${f(cy - s)} ${f(cx + k)} ${f(cy - s + k)}` +
    `L${f(cx + s - k)} ${f(cy - k)}Q${f(cx + s)} ${f(cy)} ${f(cx + s - k)} ${f(cy + k)}` +
    `L${f(cx + k)} ${f(cy + s - k)}Q${f(cx)} ${f(cy + s)} ${f(cx - k)} ${f(cy + s - k)}` +
    `L${f(cx - s + k)} ${f(cy + k)}Q${f(cx - s)} ${f(cy)} ${f(cx - s + k)} ${f(cy - k)}Z`
  );
}

/** An arc of a circle from angle a0 to a1 (degrees, clockwise from +x). */
export function arc(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const p = (a: number): string => {
    const t = (a * Math.PI) / 180;
    return `${f(cx + r * Math.cos(t))} ${f(cy + r * Math.sin(t))}`;
  };
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M${p(a0)}A${r} ${r} 0 ${large} 1 ${p(a1)}`;
}

/**
 * A ring drawn like the O of the typeface: thick at the sides, hairline at
 * the top and bottom, with pen-cut terminals where it breaks. Angles in
 * degrees, clockwise from +x; wMax and wMin are the stem and hairline.
 */
export function penRing(cx: number, cy: number, r: number, a0: number, a1: number, wMax: number, wMin: number): string {
  const steps = Math.max(8, Math.round((a1 - a0) / 3));
  const outer: string[] = [];
  const inner: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    const t = (a * Math.PI) / 180;
    // Terminals: the last 14 degrees at each end narrow to a point.
    const edge = Math.min(a - a0, a1 - a) / 14;
    const cut = edge >= 1 ? 1 : 0.25 + 0.75 * edge * edge * (3 - 2 * edge);
    const w = (wMin + (wMax - wMin) * Math.cos(t) ** 2) * cut;
    outer.push(`${f(cx + (r + w / 2) * Math.cos(t))} ${f(cy + (r + w / 2) * Math.sin(t))}`);
    inner.push(`${f(cx + (r - w / 2) * Math.cos(t))} ${f(cy + (r - w / 2) * Math.sin(t))}`);
  }
  return `M${outer.join('L')}L${inner.reverse().join('L')}Z`;
}

let sigilCount = 0;

/**
 * A four-pointed spark with concave sides. Arms are the lengths of the
 * right, bottom, left and top rays; k is how far the waist sits from the
 * centre (small k = thin, sharp rays); rot turns the whole spark (degrees).
 */
export function sparkPath(cx: number, cy: number, arms: readonly number[], k: number, rot = 0): string {
  const at = (deg: number, r: number): string => {
    const t = ((deg + rot) * Math.PI) / 180;
    return `${f(cx + r * Math.cos(t))} ${f(cy + r * Math.sin(t))}`;
  };
  let d = `M${at(0, arms[0] ?? 0)}`;
  for (let i = 0; i < 4; i++) d += `Q${at(i * 90 + 45, k)} ${at((i + 1) * 90, arms[(i + 1) % 4] ?? 0)}`;
  return `${d}Z`;
}

/**
 * A calligraphic stroke along a cubic Bézier, drawn as a filled outline. Its
 * width goes from w0 at the start through wm in the middle to w1 at the end,
 * so strokes can taper to a hair or swell like a pen line.
 */
export function brush(p0: Point, p1: Point, p2: Point, p3: Point, w0: number, w1: number, wm = (w0 + w1) / 2, steps = 22): string {
  const left: string[] = [];
  const right: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
    const y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
    let dx = 3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]);
    let dy = 3 * u * u * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1]);
    if (Math.hypot(dx, dy) < 1e-6) {
      // Coincident control points: fall back to the chord.
      dx = p3[0] - p0[0];
      dy = p3[1] - p0[1];
    }
    const len = Math.hypot(dx, dy) || 1;
    const w = (u * u * w0 + 2 * u * t * wm + t * t * w1) / 2;
    const nx = (-dy / len) * w;
    const ny = (dx / len) * w;
    left.push(`${f(x + nx)} ${f(y + ny)}`);
    right.push(`${f(x - nx)} ${f(y - ny)}`);
  }
  return `M${left.join('L')}L${right.reverse().join('L')}Z`;
}

/** Mirrors a brush stroke across the horizontal line y = cy. */
const flipY =
  (cy: number) =>
  (p: Point): Point => [p[0], 2 * cy - p[1]];

type Stroke = { pts: [Point, Point, Point, Point]; w: [number, number, number] };

function strokes(list: Stroke[], map?: (p: Point) => Point, className = 'o-fill'): string {
  return list
    .map(({ pts, w }) => {
      const [a, b, c, d] = map ? (pts.map(map) as [Point, Point, Point, Point]) : pts;
      return `<path class="${className}" d="${brush(a, b, c, d, w[0], w[1], w[2])}"/>`;
    })
    .join('');
}

/** A spark with its hot core, as SVG markup. */
function sparkMarkup(cx: number, cy: number, rx: number, ry: number, core: number, diag = 0): string {
  const k = Math.min(rx, ry) * 0.13;
  const cross = diag
    ? `<path class="o-fill o-soft" d="${sparkPath(cx, cy, [diag, diag, diag, diag], diag * 0.2, 45)}"/>`
    : '';
  return (
    cross +
    `<path class="o-fill" d="${sparkPath(cx, cy, [rx, ry, rx, ry], k)}"/>` +
    `<circle class="o-core" cx="${f(cx)}" cy="${f(cy)}" r="${f(core)}"/>`
  );
}

/* Wing: the end of a button. Drawn for the left end; the button's vertex sits
   at the spark (4.5, 12). Two nested arcs open towards the inside of the
   button, a closing arc makes a crystal facet, and a ray of light fades in. */
const WING_CY = 12;
const WING: Stroke[] = [
  // Outer arc, from the vertex to the upper edge.
  { pts: [[5, 12], [10.5, 11.2], [15, 7], [21, 3.6]], w: [1.5, 0.2, 1.1] },
  // Closing arc: from the tip of the outer arc back to the axis.
  { pts: [[21, 3.6], [22.8, 6.4], [25.6, 9.8], [29.5, 12]], w: [0.2, 0.9, 0.7] },
  // Inner arc, nested inside the outer one.
  { pts: [[12, 12], [16.5, 11.4], [20, 8.6], [26.5, 6.4]], w: [1.1, 0.15, 0.8] },
];

export const ornaments = {
  /** Spark: the base sign, a point of light. 24 × 24. */
  spark: (): string => svg('0 0 24 24', sparkMarkup(12, 12, 11.5, 8, 1.4, 4.2), 'ornament--spark'),

  /** Small spark for separators and marks. 12 × 12. */
  dot: (): string => svg('0 0 12 12', sparkMarkup(6, 6, 5.8, 5.8, 0.9), 'ornament--dot'),

  /** Wing: the end of a button, its vertex at (4.5, 12). Mirrored in CSS for the right end. 52 × 24. */
  wing: (): string =>
    svg(
      '0 0 52 24',
      strokes(WING) +
        strokes(WING, flipY(WING_CY)) +
        // The ray of light that runs from the facet into the button.
        `<path class="o-fill o-soft" d="${brush([25, 12], [32, 12], [40, 12], [51, 12], 1.1, 0, 0.6)}"/>` +
        sparkMarkup(4.5, 12, 5.4, 3.6, 1.1),
      'ornament--wing',
    ),

  /** Node: the centre of long lines. Rules attach from outside. 64 × 16. */
  node: (): string =>
    svg(
      '0 0 64 16',
      sparkMarkup(32, 8, 10, 6, 1.3, 3.6) + sparkMarkup(19, 8, 2.6, 2.6, 0) + sparkMarkup(45, 8, 2.6, 2.6, 0),
      'ornament--node',
    ),

  /**
   * Endcap: the end of a link bar. Two concave arcs from the corners of the
   * bar converge on a point inside it; stretched to the bar's height, so it is
   * drawn with hairlines. 40 × 100.
   */
  endcap: (): string =>
    svg(
      '0 0 40 100',
      `<path class="o-line" d="M0 0C2 30 14 46 38 50C14 54 2 70 0 100"/>
       <path class="o-line o-soft" d="M0 14C6 36 16 47 30 50C16 53 6 64 0 86"/>`,
      'ornament--endcap',
      ' preserveAspectRatio="none"',
    ),

  /**
   * Sigil: the emblem and the O of the logo. The Sunfire Crown as a ring
   * broken in two places, drawn with the contrast of the letters around it,
   * pierced by the oath: a stroke that swells in the middle, crowned with a
   * spark. The ring is revealed through a mask (.sigil-draw), so the intro
   * can draw it on. 64 × 64.
   */
  sigil: (): string => {
    const id = `ob-sigil-${++sigilCount}`;
    return svg(
      '0 0 64 64',
      `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
         <path class="sigil-draw" pathLength="1" d="${arc(32, 32, 21, 42, 208)}${arc(32, 32, 21, 222, 388)}"/>
       </mask>
       <path class="sigil-ring" mask="url(#${id})" d="${penRing(32, 32, 21, 44, 206, 5.8, 1.5)}${penRing(32, 32, 21, 224, 386, 5.8, 1.5)}"/>
       <path class="sigil-oath" d="${brush([32, 8.5], [32, 22], [32, 42], [32, 57], 0.35, 0.2, 2.1)}"/>
       <path class="o-fill sigil-spark" d="${sparkPath(32, 5.2, [4.2, 3, 4.2, 4.6], 0.65)}"/>
       <circle class="o-core" cx="32" cy="5.2" r="0.7"/>
       <path class="o-fill o-soft" d="${sparkPath(32, 60, [2.2, 2.2, 2.2, 2.2], 0.45)}"/>`,
      'ornament--sigil',
    );
  },

  /** Play mark with rounded corners. 16 × 16. */
  play: (): string =>
    svg('0 0 16 16', `<path class="o-fill" d="M5.2 2.9Q4 2.2 4 3.6V12.4Q4 13.8 5.2 13.1L12.6 8.8Q13.8 8 12.6 7.2Z"/>`, 'ornament--play'),

  /** Chevron pointing left; mirrored for "next". 16 × 16. */
  chevron: (): string =>
    svg('0 0 16 16', `<path class="o-fill" d="${brush([10.4, 2.6], [8.4, 5.2], [6.4, 7], [4.8, 8], 0.4, 1.7, 1.2)}${brush([4.8, 8], [6.4, 9], [8.4, 10.8], [10.4, 13.4], 1.7, 0.4, 1.2)}"/>`, 'ornament--chevron'),

  /**
   * Sound: five bars shaped like a sound wave, with a strike through them
   * when sound is off. The bars play in CSS when it is on. 20 × 16.
   */
  soundBars: (): string =>
    svg(
      '0 0 20 16',
      [0.4, 0.7, 1, 0.65, 0.35]
        .map((h, i) => `<rect class="o-fill sound-bar" style="--i:${i};--h:${h}" x="${1 + i * 4}" y="2" width="2" height="12" rx="1"/>`)
        .join('') + `<path class="o-line sound-strike" pathLength="1" d="M1.5 15.5L18.5 0.5"/>`,
      'ornament--sound',
    ),
} as const;

type OrnamentName = keyof typeof ornaments;

/** Fills every [data-ornament="name"] placeholder inside root with its SVG. */
export function fillOrnaments(root: ParentNode = document): void {
  for (const host of root.querySelectorAll<HTMLElement>('[data-ornament]')) {
    const name = host.dataset.ornament as OrnamentName;
    const draw = ornaments[name];
    if (!draw || host.dataset.filled !== undefined) continue;
    host.innerHTML = draw();
    host.dataset.filled = '';
  }
}

/** Shared gradients for the logo. Injected once per document. */
export function injectDefs(): void {
  if (document.getElementById('ob-defs')) return;
  const holder = document.createElement('div');
  holder.innerHTML = `
    <svg id="ob-defs" width="0" height="0" aria-hidden="true" focusable="false"
         style="position:absolute;width:0;height:0;overflow:hidden">
      <defs>
        <linearGradient id="ob-logo" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style="stop-color:var(--text-50)"/>
          <stop offset="0.55" style="stop-color:var(--metal-100)"/>
          <stop offset="1" style="stop-color:var(--metal-300)"/>
        </linearGradient>
        <filter id="ob-soften" x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="2.2"/>
        </filter>
      </defs>
    </svg>`;
  const defs = holder.firstElementChild;
  if (defs) document.body.prepend(defs);
}
