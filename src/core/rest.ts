/**
 * Chapters far from the screen stand still.
 *
 * The browser keeps every endless CSS animation running, seen or not, and
 * works out the styles of all of them on each frame: ninety motes, runes and
 * rays took two thirds of the main thread of an idle page. A chapter that is
 * more than a quarter of a screen away gets `is-away`, and src/styles/rest.css
 * pauses its animations. They go on from the same moment when it comes near.
 */
const NEAR = '25% 0px';

export function restFarChapters(chapters: Iterable<HTMLElement>): void {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) entry.target.classList.toggle('is-away', !entry.isIntersecting);
    },
    { rootMargin: NEAR },
  );
  for (const el of chapters) observer.observe(el);
}
