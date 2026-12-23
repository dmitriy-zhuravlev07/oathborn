/**
 * The light parameter: 0 is the gold of Sunspire, 1 is the violet of the Void.
 *
 * One number drives the CSS palette (--light) and every shader that asks for
 * it, so the page recolours as one piece when the story turns.
 *
 * --light is inherited and nearly every colour is mixed from it, so changing it
 * on <html> restyles every element of the page on each frame (30 to 55 ms). The
 * page therefore never changes it there: its big parts are scopes, each with
 * its own --light, and only the scopes near the screen follow the light live.
 * The others catch up when they come near. Without scopes (the kit page) the
 * light is set on <html>.
 */

type Listener = (value: number) => void;

let current = 0;
/** The value written to CSS: rounded, so tiny scroll steps cost nothing. */
let written = '0';
const listeners = new Set<Listener>();
const near = new Set<HTMLElement>();
let scoped = false;

const write = (el: HTMLElement): void => {
  if (el.style.getPropertyValue('--light') !== written) el.style.setProperty('--light', written);
};

/** Gives parts of the page their own copy of the light. Call once, after their markup is built. */
export function initLightScopes(scopes: Iterable<HTMLElement>): void {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const el = entry.target as HTMLElement;
        if (entry.isIntersecting) {
          near.add(el);
          write(el);
        } else near.delete(el);
      }
    },
    { rootMargin: '25% 0px' },
  );
  scoped = true;
  for (const el of scopes) {
    el.classList.add('light-scope');
    write(el);
    observer.observe(el);
  }
}

export function getLight(): number {
  return current;
}

export function setLight(value: number): void {
  const next = Math.min(1, Math.max(0, value));
  if (next === current) return;
  current = next;
  const css = String(Math.round(next * 50) / 50);
  if (css !== written) {
    written = css;
    if (scoped) for (const el of near) write(el);
    else write(document.documentElement);
  }
  for (const listener of listeners) listener(next);
}

export function onLightChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
