/**
 * Custom cursor, drawn from the ornament set: a bright spark exactly at the
 * pointer, a lozenge frame that follows it with a slight lag, and a few motes
 * of light left behind on quick moves. Over links and buttons the frame opens
 * and turns; over things to drag (data-cursor="drag") it shows an arrow on each
 * side; it tightens on press. The spark has a dark rim so it reads on the
 * light wordmark as well as on the dark scene. Only for mouse-like pointers;
 * touch devices keep the system behaviour.
 */
import { gsap } from '../core/gsap.ts';
import { env } from '../core/env.ts';
import { lozengePath, sparkPath } from './ornaments.ts';

/** What answers to the pointer: here with the frame, in src/audio/sound.ts with a sound. */
export const INTERACTIVE = 'a, button, [role="button"], label, select, summary, [data-cursor="link"]';
const DRAG = '[data-cursor="drag"]';
const TEXT = 'input:not([type="checkbox"]):not([type="radio"]), textarea';

/** Distance the pointer travels between two motes, in pixels. */
const MOTE_STEP = 28;
const MOTE_POOL = 14;

const SPARK_SVG =
  `<svg viewBox="0 0 24 24" aria-hidden="true">` +
  `<defs><radialGradient id="cursor-spark-fill" cx="50%" cy="50%" r="50%">` +
  `<stop offset="0" stop-color="#fff"/><stop offset="0.45" style="stop-color: var(--lum)"/><stop offset="1" style="stop-color: var(--accent-200)"/>` +
  `</radialGradient></defs>` +
  `<path class="cursor__spark-rim" d="${sparkPath(12, 12, [11.5, 11.5, 11.5, 11.5], 2.1)}"/>` +
  `<path class="cursor__spark-body" d="${sparkPath(12, 12, [11, 11, 11, 11], 1.7)}"/>` +
  `</svg>`;

const FRAME_SVG =
  `<svg viewBox="0 0 48 48" aria-hidden="true">` +
  `<path class="cursor__frame-outer" d="${lozengePath(24, 24, 21, 3)}"/>` +
  `<path class="cursor__frame-inner" d="${lozengePath(24, 24, 16.5, 2.4)}"/>` +
  `</svg>`;

export function initCursor(): void {
  if (!env.finePointer || document.querySelector('.cursor')) return;

  const spark = document.createElement('div');
  spark.className = 'cursor';
  spark.setAttribute('aria-hidden', 'true');
  spark.innerHTML = SPARK_SVG;

  const frame = document.createElement('div');
  frame.className = 'cursor-frame';
  frame.setAttribute('aria-hidden', 'true');
  const arrow = (side: string): string =>
    `<svg class="cursor-frame__arrow cursor-frame__arrow--${side}" viewBox="0 0 12 12"><path d="M7.5 2 3.5 6l4 4"/></svg>`;
  frame.innerHTML = `<div class="cursor-frame__shape">${FRAME_SVG}</div>${arrow('l')}${arrow('r')}`;

  const motes = env.reducedMotion ? [] : Array.from({ length: MOTE_POOL }, () => {
    const mote = document.createElement('span');
    mote.className = 'cursor-mote';
    mote.setAttribute('aria-hidden', 'true');
    return mote;
  });

  document.body.append(frame, ...motes, spark);
  document.documentElement.classList.add('has-cursor');

  const lag = env.reducedMotion ? 0 : 0.32;
  const sparkX = gsap.quickSetter(spark, 'x', 'px');
  const sparkY = gsap.quickSetter(spark, 'y', 'px');
  const frameX = gsap.quickTo(frame, 'x', { duration: lag, ease: 'power3.out' });
  const frameY = gsap.quickTo(frame, 'y', { duration: lag, ease: 'power3.out' });

  let lastX = 0;
  let lastY = 0;
  let travelled = 0;
  let nextMote = 0;
  const show = (on: boolean): void => {
    spark.classList.toggle('is-visible', on);
    frame.classList.toggle('is-visible', on);
  };

  window.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerType !== 'mouse') return;
      const { clientX: x, clientY: y } = event;
      sparkX(x);
      sparkY(y);
      frameX(x);
      frameY(y);
      if (!spark.classList.contains('is-visible')) {
        gsap.set(frame, { x, y });
        show(true);
      }

      travelled += Math.hypot(x - lastX, y - lastY);
      lastX = x;
      lastY = y;
      const mote = motes[nextMote];
      if (mote && travelled > MOTE_STEP && !spark.classList.contains('is-text')) {
        travelled = 0;
        nextMote = (nextMote + 1) % motes.length;
        mote.style.translate = `${x}px ${y}px`;
        mote.classList.remove('is-live');
        void mote.offsetWidth; // restart the fade
        mote.classList.add('is-live');
      }
    },
    { passive: true },
  );

  document.addEventListener('pointerover', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const onText = !!target?.closest(TEXT);
    const onDrag = !onText && !!target?.closest(DRAG);
    const onLink = !onText && !onDrag && !!target?.closest(INTERACTIVE);
    for (const el of [spark, frame]) {
      el.classList.toggle('is-text', onText);
      el.classList.toggle('is-link', onLink);
      el.classList.toggle('is-drag', onDrag);
    }
  });

  document.addEventListener('pointerdown', () => frame.classList.add('is-down'));
  document.addEventListener('pointerup', () => frame.classList.remove('is-down'));
  document.documentElement.addEventListener('pointerleave', () => show(false));
}
