/**
 * Chapter II, The Oathborn: the mark of the oath.
 *
 * A short pinned screen. While it holds, the sigil is drawn by a point of
 * light (the broken ring, then the line of the oath down through it) and
 * catches fire: the one warm light left in a page that has turned to the
 * Void. As it burns, small lights wake across the screen, spreading out from
 * the sigil: the people of Aurelis who woke with the mark. The copy reveals
 * beside it. Behind it all, a quiet picture of that night (E10).
 */
import { gsap, SplitText } from '../core/gsap.ts';
import { arrive, SEEN } from '../core/arrive.ts';
import { env, STACKED } from '../core/env.ts';
import { createPicture, getImage } from '../core/images.ts';
import { seeded } from '../core/random.ts';
import { arc, brush, penRing, sparkPath } from '../ui/ornaments.ts';
import { initChapterLabel } from '../ui/chapter-label.ts';

/** Rays of light around the sigil: tapered strokes of uneven length. 1000 × 1000. */
function raysMarkup(): string {
  const rand = seeded(53);
  const count = 28;
  let d = '';
  for (let i = 0; i < count; i++) {
    const a = ((i + (rand() - 0.5) * 0.35) / count) * Math.PI * 2 - Math.PI / 2;
    // Every seventh ray is long: four long rays on the quarters of the compass.
    const long = i % 7 === 0;
    const r0 = 372 + rand() * 14;
    const r1 = r0 + (long ? 120 + rand() * 30 : 36 + rand() * 60);
    const c = Math.cos(a);
    const s = Math.sin(a);
    const p = (r: number): [number, number] => [500 + c * r, 500 + s * r];
    const w = long ? 3.4 : 1.6 + rand() * 1.2;
    d += brush(p(r0), p(r0 + (r1 - r0) * 0.3), p(r0 + (r1 - r0) * 0.7), p(r1), w, 0, w * 0.7, 8);
  }
  return `<path class="oathborn__ray" d="${d}"/>`;
}

/**
 * The mark of the oath, as it would burn on skin: the sigil of the logo (a
 * ring broken in two places, pierced by the oath) drawn large with a fine
 * pen, with hairline echoes inside and around it. 1000 x 1000. The ring is
 * revealed through a mask (.oath-draw), so it can draw itself.
 */
function markMarkup(): string {
  const c = 500;
  const r = 300;
  const at = (deg: number, rr: number): [number, number] => {
    const t = (deg * Math.PI) / 180;
    return [c + rr * Math.cos(t), c + rr * Math.sin(t)];
  };
  const breakSpark = (deg: number): string => {
    const [x, y] = at(deg, r);
    return `<path class="oath-spark" d="${sparkPath(x, y, [15, 10, 15, 10], 2.2, deg + 90)}"/>`;
  };
  return `<defs><mask id="oath-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="1000" height="1000">
      <path class="oath-draw" pathLength="1" d="${arc(c, c, r, 220, 390)}${arc(c, c, r, 40, 210)}"/>
    </mask><mask id="oath-line-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="1000" height="1000">
      <rect class="oath-draw-line" x="440" y="${LINE[0]}" width="120" height="${LINE[1] - LINE[0]}" fill="#fff"/>
    </mask></defs>
    <circle class="oath-hair oath-hair--outer" pathLength="1" cx="${c}" cy="${c}" r="348"/>
    <path class="oath-hair" pathLength="1" d="${arc(c, c, 262, 62, 178)}${arc(c, c, 262, 242, 358)}"/>
    <path class="oath-ring" mask="url(#oath-mask)" d="${penRing(c, c, r, 44, 206, 26, 4)}${penRing(c, c, r, 224, 386, 26, 4)}"/>
    <path class="oath-line" mask="url(#oath-line-mask)" d="${brush([c, 150], [c, 380], [c, 620], [c, 872], 2.5, 1.5, 21, 40)}"/>
    ${breakSpark(215)}${breakSpark(35)}
    <path class="oath-spark" d="${sparkPath(c, 112, [36, 24, 36, 44], 5)}"/>
    <circle class="oath-core" cx="${c}" cy="112" r="6"/>
    <path class="oath-spark oath-spark--soft" d="${sparkPath(c, 906, [17, 17, 17, 17], 3)}"/>
    <g class="oath-pen"><circle class="oath-pen__glow" r="22"/><path class="oath-pen__spark" d="${sparkPath(0, 0, [24, 11, 24, 11], 2)}"/></g>`;
}

/** The pen of light: where it is when `ring` of the ring and `line` of the oath are drawn. */
const RING_R = 300;
const LINE: [number, number] = [140, 884];
function penAt(ring: number, line: number): [number, number] {
  if (ring < 1) {
    // The ring is two arcs, 40..210 and 220..390 degrees, drawn one after the other.
    // The upper arc goes first: it is the first to come up the screen.
    const deg = ring < 0.5 ? 220 + (ring / 0.5) * 170 : 40 + ((ring - 0.5) / 0.5) * 170;
    const t = (deg * Math.PI) / 180;
    return [500 + RING_R * Math.cos(t), 500 + RING_R * Math.sin(t)];
  }
  return [500, LINE[0] + (LINE[1] - LINE[0]) * line];
}

/** Lights across the screen, ordered by distance from the sigil. */
function motesMarkup(markX: number, markY: number): string {
  const rand = seeded(1207);
  const motes = Array.from({ length: 64 }, () => {
    const x = 2 + rand() * 96;
    const y = 4 + rand() * 92;
    return { x, y, dist: Math.hypot((x - markX) * 1.7, y - markY) };
  })
    // Keep the copy clear and leave the sigil to itself.
    .filter((m) => !(m.x > 52 && m.x < 90 && m.y > 18 && m.y < 84) && m.dist > 22)
    .sort((a, b) => a.dist - b.dist);
  return motes
    .map((m, i) => {
      const s = 3 + rand() * 3.5;
      const spark = i % 6 === 0 ? ' oathborn__mote--spark' : '';
      return `<i class="oathborn__mote${spark}" style="--x:${m.x.toFixed(1)}%;--y:${m.y.toFixed(1)}%;--s:${(spark ? s * 2.4 : s).toFixed(1)}px;--d:${(-rand() * 5).toFixed(2)}s;--t:${(2.8 + rand() * 3).toFixed(2)}s"></i>`;
    })
    .join('');
}

export function initOathborn(root: HTMLElement): void {
  const $ = <T extends Element = HTMLElement>(s: string): T | null => root.querySelector<T>(s);
  const $$ = <T extends Element = HTMLElement>(s: string): T[] => [...root.querySelectorAll<T>(s)];
  const reduced = env.reducedMotion;

  const rays = $<SVGSVGElement>('.oathborn__rays svg');
  if (rays) {
    rays.setAttribute('viewBox', '0 0 1000 1000');
    rays.innerHTML = raysMarkup();
  }
  const sigil = $<SVGSVGElement>('.oathborn__sigil');
  if (sigil) {
    sigil.setAttribute('viewBox', '0 0 1000 1000');
    sigil.innerHTML = markMarkup();
  }
  const motesHost = $('.oathborn__motes');
  if (motesHost) motesHost.innerHTML = motesMarkup(30, 50);

  initChapterLabel(root, 'oathborn');
  initBackdrop(root);

  const ring = $('.oathborn__sigil .oath-draw');
  const lineMask = $('.oathborn__sigil .oath-draw-line');
  const pen = $('.oathborn__sigil .oath-pen');
  const hairs = $$('.oathborn__sigil .oath-hair');
  const sparks = $$('.oathborn__sigil .oath-spark, .oathborn__sigil .oath-core');
  const motes = $$('.oathborn__mote');
  const paragraphs = $$('.oathborn__text p');
  const title = $('.oathborn__title');

  // Two layouts, two timelines. Beside the copy, the mark is drawn over the
  // whole of the pinned scroll; on a narrow screen it is drawn on its way up the
  // screen, and the copy that follows down the page comes in on its own.
  const play = (stacked: boolean): void => {
    // Title in masked lines, so each line rises from its own baseline.
    const split = title ? new SplitText(title, { type: 'lines', mask: 'lines', linesClass: 'line' }) : null;
    const lines = split?.lines ?? [];
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: stacked
        ? { trigger: $('.oathborn__mark'), start: 'top 98%', end: 'top 22%', scrub: true }
        : { trigger: root, start: 'top 85%', end: 'bottom bottom', scrub: true },
    });

    // A point of light draws the ring, then runs down the line of the oath.
    const draw = { ring: 0, line: 0 };
    const drawn = (): void => {
      ring?.style.setProperty('stroke-dashoffset', (1 - draw.ring).toFixed(4));
      lineMask?.setAttribute('height', ((LINE[1] - LINE[0]) * draw.line).toFixed(1));
      const [x, y] = penAt(draw.ring, draw.line);
      pen?.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    };
    if (ring) ring.style.strokeDasharray = '1 1';
    drawn();
    tl.to(draw, { ring: 1, duration: 3, ease: 'power1.inOut', onUpdate: drawn }, 0.5)
      .to(draw, { line: 1, duration: 1.3, ease: 'power2.inOut', onUpdate: drawn }, 3.6)
      .fromTo(pen, { opacity: 0 }, { opacity: 1, duration: 0.3 }, 0.3)
      .to(pen, { opacity: 0, duration: 0.4 }, 4.8);
    tl.from(hairs, { strokeDashoffset: 1, duration: 3, stagger: 0.4, ease: 'power1.inOut' }, 0.8);
    tl.from(sparks, { opacity: 0, scale: reduced ? 1 : 0, transformOrigin: '50% 50%', duration: 0.6, stagger: 0.12, ease: 'back.out(2)' }, 4.6);

    // It catches fire.
    tl.fromTo($('.oathborn__glow'), { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 1.6, ease: 'power2.out' }, 4.8)
      .fromTo(
        $('.oathborn__rays'),
        { opacity: 0, scale: reduced ? 1 : 0.82 },
        { opacity: 1, scale: 1, duration: 1.8, ease: 'power2.out' },
        4.9,
      )
      .fromTo($('.oathborn__sigil'), { '--burn': 0 }, { '--burn': 1, duration: 1.2 }, 4.8);

    // Lights wake across the land, nearest first.
    tl.fromTo(
      motes,
      { opacity: 0, scale: reduced ? 1 : 0.2 },
      { opacity: 1, scale: 1, duration: 0.5, stagger: { each: 3.2 / Math.max(1, motes.length) }, ease: 'power2.out' },
      5.3,
    );
    // The picture behind comes up as the light spreads.
    const picture = $('.oathborn__backdrop picture');
    if (picture) tl.fromTo(picture, { opacity: 0, scale: reduced ? 1 : 1.08 }, { opacity: 1, scale: 1, duration: 6, ease: 'power1.out' }, 3);

    tl.set({}, {}, 10);

    // The copy does not wait for the mark: it comes in as it is seen.
    gsap.from(lines, {
      yPercent: reduced ? 0 : 105,
      opacity: reduced ? 0 : 1,
      duration: 1,
      stagger: 0.09,
      ease: 'oath.out',
      // Whole again, so it can wrap anew when the screen changes.
      onComplete: () => split?.revert(),
      scrollTrigger: { trigger: title, start: SEEN, once: true },
    });
    arrive(paragraphs, { y: 18, duration: 1 });
  };
  // Made anew when the device is turned; what the old one set is taken back.
  gsap.matchMedia().add({ stacked: STACKED, any: 'all' }, (context) => play(!!context.conditions?.stacked));
}

/** The picture of the night the mark woke, behind the WebGL stage. */
function initBackdrop(root: HTMLElement): void {
  const host = root.querySelector('.oathborn__backdrop');
  const art = getImage('E10');
  if (!host || !art) return;
  host.append(createPicture(art, { sizes: '100vw', alt: '' }));
}
