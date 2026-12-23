/**
 * Chapter navigation: marks the chapter on screen in the dots on the right
 * and in the menus of the header, and draws the dots' line down to where the reader is.
 * A chapter counts as current from the moment its top passes the middle of the
 * screen until the next one's does.
 *
 * The dots stand at equal steps while the chapters are of very different
 * lengths, so the line does not follow the page as a whole: it runs from dot
 * to dot. It reaches a chapter's dot as the chapter becomes current, waits
 * there until the chapter has filled the screen, and then moves on to the next
 * dot as the chapter is read.
 */
import { ScrollTrigger } from '../core/gsap.ts';

export function initChapterNav(nav: HTMLElement | null): void {
  const list = nav?.querySelector<HTMLElement>('ol');
  if (!nav || !list) return;
  const headerLinks = [...document.querySelectorAll<HTMLAnchorElement>('.site-header__nav .nav-link, .menu__link')];
  const chapters = [...nav.querySelectorAll<HTMLAnchorElement>('.chapter-nav__item')].flatMap((item) => {
    const hash = item.getAttribute('href') ?? '';
    const section = hash.length > 1 ? document.querySelector<HTMLElement>(hash) : null;
    return section ? [{ hash, item, section }] : [];
  });

  /** Scroll positions and the share of the line drawn at each of them, both rising. */
  let stops: Array<[scroll: number, line: number]> = [];
  /** Where each chapter becomes current. */
  let starts: number[] = [];

  const measure = (): void => {
    const half = window.innerHeight / 2;
    const max = ScrollTrigger.maxScroll(window);
    // The line is longer than the list by the same piece at both ends (ui.css).
    const spare = -parseFloat(getComputedStyle(list, '::after').top) || 0;
    // Hidden on narrow screens; the menu still needs the current chapter.
    const length = list.offsetHeight + spare * 2 || 1;
    const from = list.getBoundingClientRect().top;
    starts = [];
    stops = [[0, 0]];
    for (const { item, section } of chapters) {
      const box = item.getBoundingClientRect();
      const dot = (box.top + box.height / 2 - from + spare) / length;
      const top = section.getBoundingClientRect().top + window.scrollY;
      starts.push(top - half);
      stops.push([top - half, dot], [top, dot]);
    }
    stops.push([max, 1]);
  };

  const lineAt = (scroll: number): number => {
    const next = stops.findIndex(([at]) => at > scroll);
    if (next < 0) return 1;
    const [toScroll, toLine] = stops[next] ?? [0, 0];
    const [fromScroll, fromLine] = stops[next - 1] ?? [0, 0];
    return fromLine + ((toLine - fromLine) * (scroll - fromScroll)) / Math.max(1, toScroll - fromScroll);
  };

  let current: string | undefined;
  const update = (scroll: number): void => {
    list.style.setProperty('--progress', lineAt(scroll).toFixed(4));
    const hash = chapters[starts.filter((start) => start <= scroll).length - 1]?.hash;
    if (hash === current) return;
    current = hash;
    for (const link of [...chapters.map(({ item }) => item), ...headerLinks]) {
      const active = link.getAttribute('href') === hash;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
  };

  const refresh = (): void => {
    measure();
    update(window.scrollY);
  };
  ScrollTrigger.create({ start: 0, end: 'max', onUpdate: (self) => update(self.scroll()) });
  ScrollTrigger.addEventListener('refresh', refresh);
  refresh();
}
