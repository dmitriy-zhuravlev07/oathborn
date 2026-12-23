/**
 * Rune decode: a label first shows as runes, which then settle into Latin
 * letters from left to right. Used for chapter labels and small captions.
 *
 * While the runes change, each place keeps the width of its final letter, so the
 * line never jitters. Only then: kept for good, the widths would be wrong as soon
 * as the size of the type changes or a late font comes in, and the letters would
 * run into each other.
 */
import { gsap } from '../core/gsap.ts';
import { env } from '../core/env.ts';

export const RUNES = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
const SWAP_MS = 70;

const randomRune = (): string => RUNES[Math.floor(Math.random() * RUNES.length)] ?? 'ᚠ';

interface DecodeOptions {
  duration?: number;
  delay?: number;
}

/** Prepares the element: one span per character. */
function prepare(el: HTMLElement): { spans: HTMLSpanElement[]; text: string } {
  const text = el.dataset.runesText ?? el.textContent?.trim() ?? '';
  el.dataset.runesText = text;
  // The letters are only for the eye; a screen reader gets the text whole.
  const whole = document.createElement('span');
  whole.className = 'visually-hidden';
  whole.textContent = text;
  el.replaceChildren(whole);

  const spans = [...text].map((char) => {
    const span = document.createElement('span');
    span.className = 'rune-char';
    span.setAttribute('aria-hidden', 'true');
    span.textContent = char;
    el.append(span);
    return span;
  });
  return { spans, text };
}

/** Fixes the widths to the letters, in em: the type may change its size on the way. */
function lockWidths(el: HTMLElement, spans: HTMLSpanElement[]): void {
  const size = parseFloat(getComputedStyle(el).fontSize) || 16;
  const widths = spans.map((span) => parseFloat(getComputedStyle(span).width));
  spans.forEach((span, i) => {
    const width = widths[i];
    if (width && span.textContent?.trim()) span.style.width = `${(width / size).toFixed(4)}em`;
  });
}

/** Returns a tween, so it can be placed on any timeline. */
export function runeDecode(el: HTMLElement, { duration = 1.1, delay = 0 }: DecodeOptions = {}): gsap.core.Tween {
  const { spans, text } = prepare(el);
  const chars = [...text];
  const last = Math.max(1, spans.length - 1);
  const progress = { value: 0 };
  let lastSwap = 0;

  if (env.reducedMotion) {
    return gsap.to(progress, { value: 1, duration: 0.01, delay });
  }

  for (const span of spans) span.classList.add('is-hidden');

  return gsap.to(progress, {
    value: 1,
    duration,
    delay,
    ease: 'none',
    onStart: () => lockWidths(el, spans),
    onUpdate() {
      const now = performance.now();
      const swap = now - lastSwap > SWAP_MS;
      if (swap) lastSwap = now;

      spans.forEach((span, i) => {
        const char = chars[i] ?? '';
        if (!char.trim()) return;
        const appear = (i / last) * 0.5;
        const settle = appear + 0.32;
        if (progress.value < appear) return;
        if (progress.value >= settle) {
          if (span.classList.contains('is-rune') || span.classList.contains('is-hidden')) {
            span.classList.remove('is-rune', 'is-hidden');
            span.textContent = char;
          }
          return;
        }
        span.classList.remove('is-hidden');
        span.classList.add('is-rune');
        if (swap || span.textContent === char) span.textContent = randomRune();
      });
    },
    onComplete() {
      spans.forEach((span, i) => {
        span.classList.remove('is-rune', 'is-hidden');
        span.textContent = chars[i] ?? '';
        span.style.width = '';
      });
    },
  });
}
