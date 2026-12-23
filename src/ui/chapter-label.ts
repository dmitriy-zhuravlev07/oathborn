/** The label over a chapter: its runes settle into letters while its line draws out. */
import { gsap, ScrollTrigger } from '../core/gsap.ts';
import { SEEN } from '../core/arrive.ts';
import { env } from '../core/env.ts';
import { runeDecode } from './rune-text.ts';

interface LabelOptions {
  /** What starts it, and where; by default the label itself, as soon as it is seen. */
  trigger?: Element;
  start?: string;
  duration?: number;
}

/** `chapter` is the first word of its class names: "crown" for .crown__label. */
export function initChapterLabel(root: HTMLElement, chapter: string, options: LabelOptions = {}): void {
  const text = root.querySelector<HTMLElement>(`.${chapter}__label-text`);
  if (!text) return;
  const decode = runeDecode(text, { duration: options.duration ?? 1.1 }).pause();
  const lines = root.querySelectorAll(`.${chapter}__label .oline__rule`);
  if (!env.reducedMotion) gsap.set(lines, { scaleX: 0 });
  ScrollTrigger.create({
    trigger: options.trigger ?? text,
    start: options.start ?? SEEN,
    once: true,
    onEnter: () => {
      decode.play();
      gsap.to(lines, { scaleX: 1, duration: 1.4, ease: 'oath.out' });
    },
  });
}
