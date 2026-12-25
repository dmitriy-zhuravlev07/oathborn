/**
 * Chapter VIII, Gallery: "screenshots from the game" on a strip that is
 * dragged and thrown sideways, with inertia, and runs round without an end:
 * each card is moved by the strip's offset and wrapped round to the other side
 * when it leaves. The cards bend as the strip moves (WebGL, src/gl/gallery.ts);
 * without WebGL the pictures stand in the DOM. The arrows of the pager move the
 * strip a card at a time; the line under it shows which card is at the start
 * of the view and is a slider: drag it, click it, or use the arrow keys.
 *
 * A click on a card (not a drag) opens the picture over the page: it grows
 * out of its card, with its caption, arrows to the next and previous and a
 * close button; Escape and the arrow keys work. The strip stays still while the
 * viewer is open and is not drawn; closing puts the picture's card in view
 * (behind the dark) and sends the picture back to it.
 */
import { gsap, Draggable, ScrollTrigger } from '../core/gsap.ts';
import { arrive, SEEN } from '../core/arrive.ts';
import { playSound } from '../audio/sound.ts';
import { env } from '../core/env.ts';
import { lockScroll } from '../core/scroll.ts';
import { getImage, imageUrl, pickWidth, pictureUrl } from '../core/images.ts';
import { onScreenChange } from '../core/on-screen.ts';
import { pad } from '../core/pad.ts';
import { prepare } from '../core/prepare.ts';
import { initChapterLabel } from '../ui/chapter-label.ts';
import { createGallery } from '../gl/gallery.ts';
import type { GlStage } from '../gl/stage.ts';

interface Shot {
  image: string;
  caption: string;
}

const SHOTS: Shot[] = [
  { image: 'S13', caption: 'The way into the Hollow' },
  { image: 'S09', caption: 'The empty throne in Sunspire' },
  { image: 'S11', caption: 'A camp by the river in Sylvaren' },
  { image: 'S10', caption: 'Lizard riders in the Ashen Wastes' },
  { image: 'S06', caption: 'Wolf riders in the Northmark pass' },
  { image: 'S12', caption: 'An evening in a Varg longhouse' },
  { image: 'S14', caption: 'A ferry through the Duskmoor marsh' },
  { image: 'S07', caption: 'Market day in Sunspire' },
];

const CROSS = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7 17 17M17 7 7 17" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`;

/** The strip and the viewer. Runs before the interface is enhanced. */
export function renderGallery(root: HTMLElement): void {
  const track = root.querySelector('.gallery__track');
  if (track) {
    track.innerHTML = SHOTS.map(
      (s, i) => `<li class="shot">
        <button class="shot__open" type="button" aria-label="Open screenshot: ${s.caption}">
          <span class="shot__img" data-image="${s.image}" data-sizes="(min-width: 1200px) 40vw, 70vw" data-alt=""></span>
        </button>
        <p class="shot__caption"><span class="shot__num">${pad(i + 1)}</span><span class="shot__text">${s.caption}</span></p>
      </li>`,
    ).join('');
  }
  const count = root.querySelector('.gallery__pager .pager__count span');
  if (count) count.textContent = pad(SHOTS.length);

  const box = document.createElement('div');
  box.className = 'lightbox';
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Screenshot');
  box.innerHTML = `<div class="lightbox__backdrop"></div>
    <figure class="lightbox__figure">
      <div class="lightbox__frame"><img class="lightbox__img" alt=""><img class="lightbox__img" alt=""></div>
      <figcaption class="lightbox__caption">
        <span class="label lightbox__num"></span><span class="lightbox__title"></span>
      </figcaption>
    </figure>
    <button class="btn-icon lightbox__prev" type="button" data-dir="prev" aria-label="Previous screenshot"></button>
    <button class="btn-icon lightbox__next" type="button" data-dir="next" aria-label="Next screenshot"></button>
    <button class="btn-icon btn-icon--quiet lightbox__close" type="button" aria-label="Close"></button>`;
  document.body.append(box);
}

export function initGallery(root: HTMLElement, stage: GlStage | null): void {
  const $ = <T extends Element = HTMLElement>(s: string): T | null => root.querySelector<T>(s);
  const $$ = <T extends Element = HTMLElement>(s: string): T[] => [...root.querySelectorAll<T>(s)];
  const reduced = env.reducedMotion;
  const n = SHOTS.length;

  const viewport = $('.gallery__viewport');
  const track = $('.gallery__track');
  const shots = $$('.shot');
  const slots = $$('.shot__img');
  const current = $('.gallery__pager .pager__count b');
  const scrub = $('.gallery__scrub');
  if (!viewport || !track || !shots.length) return;

  // ── The strip: a loop ────────────────────────────────────────────────
  // The cards stay in their places in the row; the strip's offset moves each
  // of them, wrapped so that the row runs round: a card leaving on one side
  // comes in on the other. A hidden proxy is what Draggable moves.
  let stride = 1;
  let total = 1;
  const measure = (): void => {
    const a = shots[0];
    const b = shots[1];
    stride = a && b ? b.offsetLeft - a.offsetLeft : a?.offsetWidth || 1;
    total = stride * n;
  };
  measure();
  const proxy = document.createElement('div');
  let offset = 0;
  let shown = -1;
  const wrap = (v: number): number => ((v % total) + total) % total;
  /** Which card is at the start of the view, as a float (0..n). */
  const at = (): number => wrap(-offset) / stride;
  const layout = (): void => {
    shots.forEach((shot, i) => {
      // From one card before the start of the view to the end of the row.
      const x = wrap(i * stride + offset + stride) - stride - i * stride;
      gsap.set(shot, { x });
    });
    scrub?.style.setProperty('--p', (at() / n).toFixed(4));
    const i = Math.round(at()) % n;
    if (i === shown) return;
    shown = i;
    if (current) current.textContent = pad(i + 1);
    scrub?.setAttribute('aria-valuenow', String(i + 1));
    scrub?.setAttribute('aria-valuetext', `${i + 1} of ${n}: ${SHOTS[i]?.caption ?? ''}`);
  };
  const setOffset = (v: number): void => {
    offset = v;
    layout();
  };
  /** The offset that brings card i to the start of the view, by the shortest way. */
  const offsetOf = (i: number): number => {
    const base = -i * stride;
    const k = Math.round((offset - base) / total);
    return base + k * total;
  };

  let dragged = false;
  /** The offset at which the strip was grabbed. */
  let grabbed = 0;
  const [drag] = Draggable.create(proxy, {
    type: 'x',
    trigger: viewport,
    inertia: !reduced,
    dragClickables: true,
    minimumMovement: 6,
    zIndexBoost: false,
    cursor: 'grab',
    activeCursor: 'grabbing',
    // Ends on a card's edge. A short pull is enough to turn a card: rounded in
    // the direction of the drag, it never falls back to where it started.
    snap: reduced
      ? undefined
      : {
          x: (v: number) => {
            const pull = v - grabbed;
            if (Math.abs(pull) < 40) return Math.round(v / stride) * stride;
            return (pull < 0 ? Math.floor(v / stride + 0.08) : Math.ceil(v / stride - 0.08)) * stride;
          },
        },
    onPress() {
      dragged = false;
      grabbed = offset;
      gsap.killTweensOf(proxy);
      gsap.set(proxy, { x: offset });
      this.update();
    },
    onDragStart: () => {
      dragged = true;
    },
    onDrag() {
      setOffset(this.x);
    },
    onThrowUpdate() {
      setOffset(this.x);
    },
  });
  const relayout = (): void => {
    const k = at();
    measure();
    setOffset(-k * stride);
    gsap.set(proxy, { x: offset });
    drag?.update();
  };
  window.addEventListener('resize', relayout);
  ScrollTrigger.addEventListener('refresh', relayout);

  const glide = (to: number, duration = reduced ? 0 : 0.9): void => {
    gsap.killTweensOf(proxy);
    gsap.fromTo(
      proxy,
      { x: offset },
      {
        x: to,
        duration,
        ease: 'power3.out',
        onUpdate: () => setOffset(Number(gsap.getProperty(proxy, 'x'))),
        onComplete: () => drag?.update(),
      },
    );
  };
  const moveTo = (i: number): void => glide(offsetOf(((i % n) + n) % n));
  $$<HTMLButtonElement>('.gallery__pager .btn-icon').forEach((b) =>
    b.addEventListener('click', () => {
      const base = Math.round(offset / stride) * stride;
      glide(base + (b.dataset.dir === 'prev' ? stride : -stride));
    }),
  );
  // A card reached with Tab is brought into view. Only with the keyboard: a
  // press focuses the card too, and the strip would pull against the drag.
  shots.forEach((shot, i) =>
    shot.querySelector('.shot__open')?.addEventListener('focus', (event) => {
      if (!(event.target as HTMLElement).matches(':focus-visible')) return;
      const r = shot.getBoundingClientRect();
      if (r.left < 0 || r.right > viewport.clientWidth) moveTo(i);
    }),
  );
  layout();

  // ── The line under the strip: a slider ────────────────────────────────
  if (scrub) {
    let held = false;
    let turn = 0;
    let target = 0;
    /** The card (as a float) whose mark is under the pointer. */
    const pick = (event: PointerEvent): number => {
      const r = scrub.getBoundingClientRect();
      return Math.max(0, Math.min(n - 1, ((event.clientX - r.left) / r.width) * n - 0.5));
    };
    const follow = (event: PointerEvent): void => {
      target = pick(event);
      glide(turn * total - target * stride, reduced ? 0 : 0.5);
    };
    scrub.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      held = true;
      // Stay on the turn of the loop the strip is on, so it never runs round.
      turn = Math.round((offset + at() * stride) / total);
      scrub.setPointerCapture(event.pointerId);
      scrub.classList.add('is-held');
      follow(event);
    });
    scrub.addEventListener('pointermove', (event) => {
      if (held) follow(event);
    });
    const release = (): void => {
      if (!held) return;
      held = false;
      scrub.classList.remove('is-held');
      glide(turn * total - Math.round(target) * stride, reduced ? 0 : 0.6);
    };
    scrub.addEventListener('pointerup', release);
    scrub.addEventListener('pointercancel', release);
    scrub.addEventListener('keydown', (event) => {
      const i = Math.round(at()) % n;
      const base = Math.round(offset / stride) * stride;
      if (event.key === 'ArrowRight' || event.key === 'ArrowUp') glide(base - stride);
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') glide(base + stride);
      else if (event.key === 'Home') moveTo(0);
      else if (event.key === 'End' && i !== n - 1) moveTo(n - 1);
      else return;
      event.preventDefault();
    });
  }

  // ── The cards on the WebGL stage ──────────────────────────────────────
  let onScreen = false;
  /** The viewer covers the page: the strip is not drawn. */
  let covered = false;
  onScreenChange(root, (visible) => (onScreen = visible));
  const layer =
    stage && !reduced
      ? createGallery({
          slots,
          urls: () =>
            SHOTS.map((s, i) => {
              const entry = getImage(s.image);
              const w = slots[i]?.clientWidth || 600;
              return entry ? pictureUrl(entry, pickWidth(entry, w)) : '';
            }),
          isActive: () => onScreen && !covered,
          anchor: viewport,
        })
      : null;
  if (layer && stage) {
    stage.add(layer);
    prepare(root, () => layer.load(stage.renderer));
    root.classList.add('is-gl');
    shots.forEach((shot, i) => {
      shot.addEventListener('pointerenter', () => gsap.to(layer.hover, { [i]: 1, duration: 0.4, overwrite: 'auto' }));
      shot.addEventListener('pointerleave', () => gsap.to(layer.hover, { [i]: 0, duration: 0.5, overwrite: 'auto' }));
    });
  }

  // ── Arrival ───────────────────────────────────────────────────────────
  if (!reduced) {
    arrive($$('.gallery__title, .gallery__controls'));
    const drawn = { v: 0 };
    gsap.set($$('.shot__caption'), { opacity: 0, y: 14 });
    ScrollTrigger.create({
      trigger: viewport,
      start: SEEN,
      once: true,
      onEnter: () => {
        gsap.fromTo(proxy, { x: offset + 260 }, { x: offset, duration: 1.6, ease: 'power3.out', onUpdate: () => setOffset(Number(gsap.getProperty(proxy, 'x'))), onComplete: () => drag?.update() });
        gsap.to($$('.shot__caption'), { opacity: 1, y: 0, duration: 0.9, stagger: 0.08, delay: 0.3, ease: 'oath.out' });
        if (layer) {
          gsap.to(drawn, {
            v: n,
            duration: 1.4,
            ease: 'power1.out',
            onUpdate: () => {
              // From left to right as they stand on the screen: the last card looks in on the left.
              for (let i = 0; i < n; i++) layer.alpha[i] = Math.max(0, Math.min(1, drawn.v - ((i + 1) % n) * 0.6));
            },
          });
        }
      },
    });
  }
  initChapterLabel(root, 'gallery');

  // ── The viewer ────────────────────────────────────────────────────────
  const box = document.querySelector<HTMLElement>('.lightbox');
  if (!box) return;
  const backdrop = box.querySelector<HTMLElement>('.lightbox__backdrop');
  const frame = box.querySelector<HTMLElement>('.lightbox__frame');
  const layers = [...box.querySelectorAll<HTMLImageElement>('.lightbox__img')];
  const num = box.querySelector<HTMLElement>('.lightbox__num');
  const title = box.querySelector<HTMLElement>('.lightbox__title');
  const chrome = [...box.querySelectorAll<HTMLElement>('.lightbox__caption, .btn-icon')];
  const close = box.querySelector<HTMLElement>('.lightbox__close');
  const glyph = close?.querySelector('.btn-icon__glyph');
  if (glyph) glyph.innerHTML = CROSS;
  if (!frame || layers.length < 2) return;

  let open = -1;
  /** Which of the two layers holds the picture on show. */
  let front = 0;

  /** The picture's box on screen: as large as fits, 3:2. */
  const fit = (): { w: number; h: number } => {
    // The arrows stand under the picture on a narrow screen, not beside it.
    const maxW = window.innerWidth * (env.stacked ? 0.92 : 0.82);
    const maxH = window.innerHeight * 0.74;
    const w = Math.min(maxW, maxH * 1.5);
    return { w, h: w / 1.5 };
  };
  const place = (): void => {
    const { w, h } = fit();
    frame.style.width = `${w}px`;
    frame.style.height = `${h}px`;
    box.style.setProperty('--pic-w', `${w}px`);
    box.style.setProperty('--pic-h', `${h}px`);
  };
  const urlOf = (i: number): string => {
    const entry = getImage(SHOTS[i]?.image ?? '');
    return entry ? imageUrl(entry, entry.widths[entry.widths.length - 1] ?? entry.width, 'webp') : '';
  };
  // Pictures are loaded and decoded ahead, so a step never waits for one.
  const ready = new Map<number, Promise<void>>();
  const preload = (i: number): Promise<void> => {
    const k = ((i % n) + n) % n;
    let p = ready.get(k);
    if (!p) {
      const image = new Image();
      image.src = urlOf(k);
      p = image.decode().catch(() => undefined);
      ready.set(k, p);
    }
    return p;
  };
  const caption = (i: number): void => {
    if (num) num.textContent = `${pad(i + 1)} / ${pad(n)}`;
    if (title) title.textContent = SHOTS[i]?.caption ?? '';
  };
  const put = (img: HTMLImageElement, i: number): void => {
    img.src = urlOf(i);
    img.alt = SHOTS[i]?.caption ?? '';
  };
  /** The offset and scale that put the frame on card i. */
  const fromCard = (i: number): gsap.TweenVars | null => {
    const slot = slots[i];
    if (!slot) return null;
    const r = slot.getBoundingClientRect();
    const f = frame.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) return null;
    return {
      x: r.left + r.width / 2 - (f.left + f.width / 2),
      y: r.top + r.height / 2 - (f.top + f.height / 2),
      scale: r.width / f.width,
    };
  };

  let motion: gsap.core.Timeline | null = null;

  const show = (i: number): void => {
    if (open >= 0) return;
    open = i;
    playSound('open');
    const img = layers[front];
    const other = layers[1 - front];
    if (img) put(img, i);
    gsap.killTweensOf(layers);
    gsap.set(img ?? [], { opacity: 1, xPercent: 0, zIndex: 1 });
    gsap.set(other ?? [], { opacity: 0, zIndex: 0 });
    caption(i);
    place();
    box.hidden = false;
    lockScroll(true);
    motion?.kill();
    gsap.set(frame, { x: 0, y: 0, scale: 1, opacity: 1 });
    const start = fromCard(i);
    motion = gsap
      .timeline({
        onComplete: () => {
          covered = true;
          void preload(i + 1);
          void preload(i - 1);
        },
      })
      .fromTo(backdrop, { opacity: 0 }, { opacity: 1, duration: 0.5, ease: 'power1.out' }, 0)
      .fromTo(frame, start ?? { opacity: 0, scale: 0.92 }, { x: 0, y: 0, scale: 1, opacity: 1, duration: reduced ? 0 : 0.8, ease: 'oath.out' }, 0)
      .fromTo(chrome, { opacity: 0 }, { opacity: 1, duration: 0.4, stagger: 0.05 }, 0.45);
    close?.focus({ preventScroll: true });
  };

  const hide = (): void => {
    if (open < 0) return;
    const i = open;
    open = -1;
    playSound('close');
    // The picture goes back to its own card: bring it into view, unseen.
    const card = shots[i]?.getBoundingClientRect();
    if (card && (card.left < 0 || card.right > window.innerWidth)) {
      gsap.killTweensOf(proxy);
      setOffset(offsetOf(i));
      gsap.set(proxy, { x: offset });
      drag?.update();
    }
    covered = false;
    motion?.kill();
    const end = fromCard(i);
    motion = gsap
      .timeline({
        onComplete: () => {
          box.hidden = true;
          lockScroll(false);
          shots[i]?.querySelector<HTMLElement>('.shot__open')?.focus({ preventScroll: true });
        },
      })
      .to(chrome, { opacity: 0, duration: 0.2 }, 0)
      .to(frame, { ...(end ?? { opacity: 0, scale: 0.94 }), duration: reduced ? 0 : 0.65, ease: 'power3.inOut' }, 0)
      .to(backdrop, { opacity: 0, duration: 0.5, ease: 'power1.in' }, 0.1);
  };

  /** The next picture slides in over the current one; a quick second press cuts in. */
  const step = async (dir: number): Promise<void> => {
    if (open < 0) return;
    const i = (open + dir + n) % n;
    open = i;
    caption(i);
    void preload(i + dir);
    await preload(i);
    if (open !== i) return;
    const old = layers[front];
    front = 1 - front;
    const img = layers[front];
    if (!old || !img) return;
    gsap.killTweensOf(layers);
    put(img, i);
    gsap.set(old, { opacity: 1, xPercent: 0, zIndex: 0 });
    gsap.fromTo(
      img,
      { opacity: 0, xPercent: reduced ? 0 : dir * 5, zIndex: 1 },
      { opacity: 1, xPercent: 0, duration: reduced ? 0 : 0.5, ease: 'power3.out', onComplete: () => {
          gsap.set(old, { opacity: 0 });
          old.alt = '';
        } },
    );
  };

  shots.forEach((shot, i) => shot.addEventListener('pointerenter', () => void preload(i), { once: true }));
  shots.forEach((shot, i) =>
    shot.querySelector('.shot__open')?.addEventListener('click', (event) => {
      // The end of a drag is no click; a key (detail 0) always is one.
      if (dragged && (event as MouseEvent).detail !== 0) return;
      show(i);
    }),
  );
  backdrop?.addEventListener('click', hide);
  close?.addEventListener('click', hide);
  box.querySelector('.lightbox__prev')?.addEventListener('click', () => void step(-1));
  box.querySelector('.lightbox__next')?.addEventListener('click', () => void step(1));
  window.addEventListener('resize', () => {
    if (open >= 0) place();
  });
  // On the document: a click on the picture takes the focus out of the viewer.
  document.addEventListener('keydown', (event) => {
    if (open < 0) return;
    if (event.key === 'Escape') hide();
    else if (event.key === 'ArrowLeft') void step(-1);
    else if (event.key === 'ArrowRight') void step(1);
    else if (event.key === 'Tab') {
      // Keep the focus inside the viewer.
      const items = [...box.querySelectorAll<HTMLElement>('button')];
      const first = items[0];
      const last = items[items.length - 1];
      const outside = !box.contains(document.activeElement);
      if (event.shiftKey && (outside || document.activeElement === first)) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && (outside || document.activeElement === last)) {
        event.preventDefault();
        first?.focus();
      }
    }
  });
}
