/**
 * Getting the chapters ready, one after another.
 *
 * Only the first screen is loaded before the intro. Everything a later
 * chapter needs ahead of time (textures, shaders, icon masks) is registered
 * here as a job, and nothing of it starts until `startPreparing()`, when the
 * intro has landed or the reader is already scrolling. From then on:
 *   - the chapters are prepared in page order, in idle moments, one at a
 *     time (not with Save-Data);
 *   - a chapter that comes within a screen and a half is prepared at once,
 *     out of its turn, and its lazy pictures are fetched and decoded too, so
 *     no frame of the scroll waits for them;
 *   - `prepareNow()` does the same for the target of a menu link.
 * Work for the GPU takes turns (`gpuTurn`): one upload per idle moment.
 */

type Job = () => unknown;

interface Chapter {
  root: HTMLElement;
  jobs: Job[];
  done: Promise<void> | null;
  near: boolean;
}

const NEAR = '150% 0px';

const chapters = new Map<HTMLElement, Chapter>();
let started = false;

/** Resolves in an idle moment of the browser, or after `timeout` ms. */
function idle(timeout: number): Promise<void> {
  return new Promise((resolve) => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(() => resolve(), { timeout });
    else setTimeout(resolve, 30);
  });
}

let turn: Promise<void> = Promise.resolve();

/** Waits for a turn at the GPU, so two uploads never share a frame. */
export function gpuTurn(): Promise<void> {
  turn = turn.then(() => idle(250));
  return turn;
}

/** The chapter waits (its icon masks too: [data-wait] in CSS) until its turn. */
export function awaitTurn(root: HTMLElement): void {
  if (chapters.has(root)) return;
  chapters.set(root, { root, jobs: [], done: null, near: false });
  root.dataset.wait = '';
}

/** Registers work to be done before the chapter is reached. */
export function prepare(root: HTMLElement, job: Job): void {
  awaitTurn(root);
  chapters.get(root)?.jobs.push(job);
}

function run(chapter: Chapter): Promise<void> {
  chapter.done ??= (async () => {
    delete chapter.root.dataset.wait;
    await Promise.allSettled(chapter.jobs.map(async (job) => job()));
  })();
  return chapter.done;
}

async function loadPictures(root: HTMLElement): Promise<void> {
  for (const img of root.querySelectorAll<HTMLImageElement>('img[loading="lazy"]')) {
    img.loading = 'eager';
    // Drawn on the WebGL stage: the picture only holds the place.
    if (!img.closest('picture')?.parentElement?.closest('.is-gl')) await img.decode().catch(() => undefined);
  }
}

function approach(chapter: Chapter): void {
  if (chapter.near) return;
  chapter.near = true;
  void run(chapter);
  void loadPictures(chapter.root);
}

/** The chapter that holds `target` is about to be shown. Resolves when its jobs are done. */
export async function prepareNow(target: Element | null): Promise<void> {
  if (!started) return;
  for (const chapter of chapters.values()) {
    if (!target || !chapter.root.contains(target)) continue;
    approach(chapter);
    await chapter.done;
  }
}

export function startPreparing(): void {
  if (started) return;
  started = true;
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const chapter = chapters.get(entry.target as HTMLElement);
        if (!entry.isIntersecting || !chapter) continue;
        observer.unobserve(chapter.root);
        approach(chapter);
      }
    },
    { rootMargin: NEAR },
  );
  for (const chapter of chapters.values()) observer.observe(chapter.root);

  const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  if (saveData) return;
  void (async () => {
    for (const chapter of chapters.values()) {
      await idle(2000);
      await run(chapter);
    }
  })();
}
