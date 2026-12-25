/**
 * Chapter V, The Hollow King: the darkest screen of the page.
 *
 * Arrival: the face of the king surfaces out of the dark, from between his
 * eyes outwards; once it is there, the eyes light up, violet.
 * A pinned scene in two beats.
 *   1. The camera pushes in slowly toward his eyes. Beside him, who he is.
 *   2. The picture cracks like dark glass from between his eyes, with light
 *      behind it; the pieces fall away and a rift stands open to the Hollow.
 *      A Titan comes out of the clouds in it, up to its edge and past it.
 *      Beside it, what the Titans are and how many players fight one.
 *
 * The king is in the sticky backdrop, behind the WebGL stage; the rift and
 * the Titan are a WebGL layer over it (src/gl/rift.ts); the copy is in the
 * sticky stage. One scrubbed timeline runs both beats. Without WebGL and with
 * reduced motion the Titan is a plain picture in the backdrop.
 */
import { gsap, ScrollTrigger } from '../core/gsap.ts';
import { arrive } from '../core/arrive.ts';
import { scrollCues } from '../audio/cues.ts';
import { env } from '../core/env.ts';
import { getImage, pictureUrl } from '../core/images.ts';
import { onScreenChange } from '../core/on-screen.ts';
import { prepare } from '../core/prepare.ts';
import { createEmbers } from '../gl/embers.ts';
import { createRift } from '../gl/rift.ts';
import type { GlStage } from '../gl/stage.ts';
import { countUp } from '../ui/count-up.ts';
import { initChapterLabel } from '../ui/chapter-label.ts';

export function initThreat(root: HTMLElement, stage: GlStage | null): void {
  const $ = <T extends Element = HTMLElement>(s: string): T | null => root.querySelector<T>(s);
  const $$ = <T extends Element = HTMLElement>(s: string): T[] => [...root.querySelectorAll<T>(s)];
  const reduced = env.reducedMotion;

  const king = $('.threat__king');
  const eyes = $$('.threat__eye');
  const face = $('.threat__face');
  const backdrop = $('.threat__backdrop');
  const glow = $('.threat__rift');
  const titan = $('.threat__titan');
  const copyKing = $('.threat__copy--king');
  const copyTitans = $('.threat__copy--titans');
  const num = $('.threat__stat-num');
  if (!king || !backdrop || !copyKing || !copyTitans) return;

  if (reduced) {
    // Both beats side by side in time: the face, then the Titan, no motion.
    king.style.setProperty('--face', '160');
    gsap.set(eyes, { opacity: 1 });
    gsap.timeline({
      scrollTrigger: { trigger: root, start: 'top top', end: 'bottom bottom', scrub: true },
    })
      .to([king, copyKing], { opacity: 0, duration: 0.1 }, 0.45)
      .fromTo([titan, glow, copyTitans], { opacity: 0 }, { opacity: 1, duration: 0.1 }, 0.5)
      .set({}, {}, 1);
    return;
  }

  // ── Arrival: the eyes open in the dark, then the face surfaces ───────
  const reveal = { face: 0 };
  const showFace = (): void => king.style.setProperty('--face', reveal.face.toFixed(2));
  showFace();
  gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: root, start: 'top bottom', end: 'top top', scrub: true },
  })
    .fromTo(face, { opacity: 0, scale: 1.06 }, { opacity: 1, scale: 1, duration: 0.5, ease: 'power1.out' }, 0.32)
    .fromTo(reveal, { face: 30 }, { face: 170, duration: 0.62, ease: 'power1.inOut', onUpdate: showFace }, 0.32)
    .fromTo(eyes, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: 'power2.in' }, 0.8);

  // ── The rift ──────────────────────────────────────────────────────────
  const art = getImage('T01');
  let onScreen = false;
  onScreenChange(root, (visible) => (onScreen = visible));
  // The box the backdrop is held in: it stands still for longer than the section.
  const anchor = backdrop.parentElement ?? root;
  const rift =
    stage && art
      ? createRift({
          slot: backdrop,
          titanUrl: () => pictureUrl(art, art.width),
          // Between the king's eyes: --eye-x and --eye-y in threat.css.
          origin: (w, h) => {
            // On a narrow screen the face stands in the middle.
            if (env.stacked) return [w * 0.5, h * 0.5 - Math.max(window.innerWidth, h * 1.5) * 0.1];
            // The face's box is measured in vw, which count the scrollbar.
            const box = Math.max(window.innerWidth, h * 1.5);
            return [w * 0.5 + box * 0.27, h * 0.5 - box * 0.1];
          },
          stacked: () => env.stacked,
          isActive: () => onScreen,
          anchor,
          onReady: () => root.classList.add('is-gl'),
        })
      : null;
  const sparks = rift ? createEmbers({ count: 90, isActive: () => onScreen, anchor }) : null;
  if (stage && rift && sparks) {
    stage.add(rift);
    prepare(root, () => rift.load(stage.renderer));
    stage.add(sparks);
  }

  const ash = { on: 0, stay: 1 };
  const drawAsh = (): void => {
    if (sparks) sparks.intensity = ash.on * ash.stay;
  };

  // ── The two beats ─────────────────────────────────────────────────────
  gsap.set(copyTitans, { opacity: 0, visibility: 'hidden' });
  const tl = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: root, start: 'top top', end: 'bottom bottom', scrub: true },
  });
  tl.set({}, {}, 0)
    // 1. The slow push toward the eyes.
    .fromTo(king, { scale: 1 }, { scale: 1.2, duration: 0.32, ease: 'power1.inOut' }, 0)
    .to(copyKing, { opacity: 0, y: -40, duration: 0.07, ease: 'power1.in' }, 0.27)
    // 2. The eyes flare as the picture cracks; then it gives way.
    .to(king, { scale: 1.5, duration: 0.26, ease: 'power1.in' }, 0.32)
    .fromTo(eyes, { scale: 1 }, { scale: 1.9, duration: 0.16, ease: 'power2.in' }, 0.32)
    .to(king, { opacity: 0, duration: 0.12, ease: 'power1.in' }, 0.5);
  if (rift && sparks) {
    tl.fromTo(rift, { web: 0 }, { web: 1, duration: 0.17, ease: 'power1.in' }, 0.32)
      .fromTo(rift, { flash: 0 }, { flash: 1, duration: 0.14, ease: 'power2.in' }, 0.34)
      .to(rift, { flash: 0, duration: 0.17, ease: 'power2.out' }, 0.49)
      .fromTo(rift, { open: 0 }, { open: 1, duration: 0.25, ease: 'power2.inOut' }, 0.45)
      .fromTo(rift, { shift: 0 }, { shift: 1, duration: 0.22, ease: 'power1.inOut' }, 0.47)
      .fromTo(rift, { near: 0 }, { near: 1, duration: 0.29, ease: 'power1.inOut' }, 0.52)
      .fromTo(rift, { out: 0 }, { out: 1, duration: 0.09 }, 0.66)
      .fromTo(rift, { shade: 0 }, { shade: 1, duration: 0.14, ease: 'power1.inOut' }, 0.6)
      .fromTo(ash, { on: 0 }, { on: 0.5, duration: 0.2, onUpdate: drawAsh }, 0.46);
    // The sparks cover the screen, not the chapter: they go out as it leaves.
    gsap.fromTo(
      ash,
      { stay: 1 },
      { stay: 0, ease: 'none', onUpdate: drawAsh, immediateRender: false, scrollTrigger: { trigger: root, start: 'bottom bottom', end: 'bottom 55%', scrub: true } },
    );
  }
  // Without WebGL: the picture of the Titan rises out of the mist.
  tl.fromTo([glow, $('.threat__ground')], { opacity: 0 }, { opacity: 1, duration: 0.16 }, 0.5)
    .fromTo(titan, { yPercent: 30, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.26, ease: 'power2.out' }, 0.54)
    .fromTo(copyTitans, { opacity: 0, y: 40, visibility: 'visible' }, { opacity: 1, y: 0, duration: 0.08, ease: 'power1.out' }, 0.72)
    .set({}, {}, 1);

  // Heard as the first cracks run over the face, and as it gives way.
  scrollCues(root, [
    [0.35, 'strain'],
    [0.47, 'tear'],
  ]);

  // The number counts by itself, once, when its line comes in: not with the scroll.
  if (num) {
    const count = countUp(num);
    const range = tl.scrollTrigger;
    ScrollTrigger.create({
      start: () => (range ? range.start + (range.end - range.start) * 0.75 : 0),
      once: true,
      onEnter: () => count.play(),
    });
  }

  // The copy of the king arrives with the chapter.
  arrive([...copyKing.children], { y: 28, duration: 1, stagger: 0.12 });

  initChapterLabel(root, 'threat');
}
