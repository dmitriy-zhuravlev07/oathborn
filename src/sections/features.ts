/**
 * Chapter VII, Features: a pinned scene. On the left the six features in a
 * list, the chosen one lit, with its text under the list; on the right a
 * framed picture of it with its weather drawn over it in code.
 *
 * The page scrolls through the features: each takes an equal part of the
 * section. A click on a feature takes the page to it. When the feature
 * changes, the new picture opens over the old one in a circle of light that
 * starts at the edge of the frame next to the chosen feature and runs across
 * the picture; the old one dims and drifts back.
 *
 * The pictures sit in the sticky backdrop, behind the WebGL stage; the list
 * in the sticky stage.
 *
 * On a narrow screen nothing is pinned: the features are tabs under the
 * picture, changed by a tap or a swipe over it, not by the scroll.
 */
import { gsap, ScrollTrigger } from '../core/gsap.ts';
import { arrive } from '../core/arrive.ts';
import { env, onStackedChange } from '../core/env.ts';
import { jumpTo, scrollTo } from '../core/scroll.ts';
import { whenLoaded } from '../core/images.ts';
import { onScreenChange } from '../core/on-screen.ts';
import { pad } from '../core/pad.ts';
import { initChapterLabel } from '../ui/chapter-label.ts';
import { onSwipe } from '../ui/swipe.ts';
import { FEATURES } from './features-data.ts';
import { createWeather, type WeatherLayer } from './weather.ts';

/** The list and the pictures. Runs before the interface is enhanced. */
export function renderFeatures(root: HTMLElement): void {
  const list = root.querySelector('.features__list');
  if (list) {
    list.innerHTML = FEATURES.map(
      (f, i) => `<li role="presentation">
        <button class="feature${i === 0 ? ' is-active' : ''}" type="button" role="tab" id="feature-tab-${f.id}" aria-controls="feature-text"
          aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">
          <span class="feature__num">${pad(i + 1)}</span><span class="feature__name">${f.name}</span>
        </button>
      </li>`,
    ).join('');
  }
  const text = root.querySelector('.features__text');
  if (text) text.textContent = FEATURES[0]?.text ?? '';

  const arts = root.querySelector('.features__arts');
  if (arts) {
    arts.innerHTML = FEATURES.map(
      (f, i) => `<div class="feature-art${i === 0 ? ' is-current' : ''}">
        <div class="feature-art__img" data-image="${f.image}" data-sizes="(orientation: portrait) 92vw, (min-width: 1600px) 1100px, 60vw" data-alt=""></div>
        <canvas class="feature-art__weather"></canvas>
        <div class="feature-art__dim"></div>
      </div>`,
    ).join('') + '<span class="features__ring"></span>';
  }
  // Under the picture: one segment for each feature, filling as the page
  // scrolls through it.
  const media = root.querySelector('.features__media');
  if (media) {
    media.insertAdjacentHTML(
      'beforeend',
      `<div class="features__progress">${FEATURES.map(() => '<span class="features__seg"><i></i></span>').join('')}</div>`,
    );
  }
}

export function initFeatures(root: HTMLElement): void {
  const $ = <T extends Element = HTMLElement>(s: string): T | null => root.querySelector<T>(s);
  const $$ = <T extends Element = HTMLElement>(s: string): T[] => [...root.querySelectorAll<T>(s)];
  const reduced = env.reducedMotion;
  const n = FEATURES.length;

  const tabs = $$<HTMLButtonElement>('.feature');
  const list = $('.features__list');
  const text = $('.features__text');
  const media = $('.features__arts');
  const arts = $$('.feature-art');
  const ring = $('.features__ring');
  if (!list || !text || !media || !arts.length) return;

  // ── The weather over each picture ─────────────────────────────────────
  const weather: (WeatherLayer | null)[] = arts.map((art, i) => {
    const canvas = art.querySelector('canvas');
    const kind = FEATURES[i]?.weather;
    if (!canvas || !kind || reduced) {
      canvas?.remove();
      return null;
    }
    return createWeather(canvas, kind);
  });
  let onScreen = false;
  let current = 0;
  onScreenChange(root, (visible) => {
    onScreen = visible;
    weather.forEach((w, i) => w?.setActive(onScreen && i === current));
  });
  let clock = 0;
  gsap.ticker.add((_, deltaMs) => {
    if (!onScreen) return;
    const dt = Math.min(deltaMs, 50) / 1000;
    clock += dt;
    weather[current]?.frame(clock, dt);
  });
  ScrollTrigger.addEventListener('refresh', () => weather.forEach((w) => w?.resize()));

  // ── The light behind the picture, in its colours ─────────────────────
  // Each picture's average colour, read once it has loaded; the light behind
  // the frame takes the colour of the one on show.
  const glow = $('.features__glow');
  const tints: (string | null)[] = arts.map(() => null);
  const setTint = (): void => {
    const t = tints[current];
    if (t) glow?.style.setProperty('--tint', t);
  };
  arts.forEach((art, i) => {
    const img = art.querySelector('img');
    if (!img) return;
    void whenLoaded(img).then(() => {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 12;
        const g = c.getContext('2d', { willReadFrequently: true });
        if (!g) return;
        g.drawImage(img, 0, 0, 12, 12);
        const d = g.getImageData(0, 0, 12, 12).data;
        let r = 0;
        let gr = 0;
        let b = 0;
        let w = 0;
        // Bright, coloured pixels count for more than grey ones.
        for (let k = 0; k < d.length; k += 4) {
          const R = d[k] ?? 0;
          const G = d[k + 1] ?? 0;
          const B = d[k + 2] ?? 0;
          const weight = 1 + (Math.max(R, G, B) - Math.min(R, G, B)) / 40;
          r += R * weight;
          gr += G * weight;
          b += B * weight;
          w += weight;
        }
        tints[i] = `rgb(${Math.round(r / w)} ${Math.round(gr / w)} ${Math.round(b / w)})`;
        if (i === current) setTint();
      } catch {
        /* A tainted canvas: keep the default light. */
      }
    });
  });

  // ── Progress under the picture ────────────────────────────────────────
  const fills = $$('.features__seg i');
  const pictureOf = (i: number): HTMLElement | null =>
    arts[i]?.querySelector<HTMLElement>('.feature-art__img picture, .feature-art__img img') ?? null;

  // ── The rail beside the list: a lit piece follows the chosen feature ──
  const placeRail = (instant = false): void => {
    const tab = tabs[current];
    if (!tab) return;
    list.classList.toggle('is-instant', instant);
    // Measured from the boxes: the items may be moving (arrival).
    const top = tab.getBoundingClientRect().top - list.getBoundingClientRect().top - ((tab.parentElement && gsap.getProperty(tab.parentElement, 'y')) as number || 0);
    list.style.setProperty('--y', `${top.toFixed(1)}px`);
    list.style.setProperty('--h', `${tab.offsetHeight}px`);
  };
  // The place under the list is as tall as the longest of the six texts at this
  // width: the column is centred, and would move with every change otherwise.
  const keepRoom = (): void => {
    const width = `${text.offsetWidth}px`;
    const copies = FEATURES.map((f) => {
      const copy = document.createElement('p');
      copy.className = 'features__text';
      copy.setAttribute('aria-hidden', 'true');
      Object.assign(copy.style, { position: 'absolute', visibility: 'hidden', width, minHeight: '0' });
      copy.textContent = f.text;
      return copy;
    });
    text.parentElement?.append(...copies);
    const room = Math.max(...copies.map((copy) => parseFloat(getComputedStyle(copy).height) || 0));
    for (const copy of copies) copy.remove();
    if (room) text.style.setProperty('--room', `${room.toFixed(1)}px`);
  };
  const fit = (): void => {
    keepRoom();
    placeRail(true);
  };
  fit();
  window.addEventListener('resize', fit);
  document.fonts?.ready.then(fit);

  // ── Changing the feature ──────────────────────────────────────────────
  let z = 1;
  let change: gsap.core.Timeline | null = null;
  const show = (i: number): void => {
    if (i === current || i < 0 || i >= n) return;
    // The change under way ends first: its end clears every picture but the
    // current one, which must still be the picture it was opening.
    change?.progress(1).kill();
    const from = current;
    current = i;

    tabs.forEach((t, k) => {
      const on = k === i;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    placeRail();
    setTint();
    weather.forEach((w, k) => w?.setActive(onScreen && k === i));
    text.setAttribute('aria-labelledby', tabs[i]?.id ?? '');

    // The text: out, swap, in.
    gsap.killTweensOf(text);
    gsap
      .timeline()
      .to(text, { opacity: 0, y: -8, duration: 0.2, ease: 'power1.in' })
      .add(() => {
        text.textContent = FEATURES[i]?.text ?? '';
      })
      .fromTo(text, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.5, ease: 'oath.out' });

    // The pictures.
    const next = arts[i];
    const prev = arts[from];
    if (!next) return;
    next.style.zIndex = String(++z);
    next.classList.add('is-current');
    const img = next.querySelector('.feature-art__img');
    const prevImg = prev?.querySelector('.feature-art__img');
    const prevDim = prev?.querySelector('.feature-art__dim');
    const done = (): void => {
      arts.forEach((a, k) => {
        if (k !== current) a.classList.remove('is-current');
      });
      if (prevImg) gsap.set(prevImg, { scale: 1 });
      if (prevDim) gsap.set(prevDim, { opacity: 0 });
    };

    if (reduced) {
      change = gsap.timeline({ onComplete: done }).fromTo(next, { opacity: 0 }, { opacity: 1, duration: 0.5 });
      return;
    }

    // Where the light comes in: the edge next to the chosen feature. That is the
    // left one, level with it, or the lower one, over it, where the tabs lie below.
    const box = media.getBoundingClientRect();
    const tab = tabs[i]?.getBoundingClientRect();
    const mx = env.stacked && tab ? tab.left + tab.width / 2 - box.left : 0;
    const my = env.stacked ? box.height : tab ? Math.min(Math.max(tab.top + tab.height / 2 - box.top, box.height * 0.1), box.height * 0.9) : box.height / 2;
    next.style.setProperty('--mx', `${mx.toFixed(1)}px`);
    next.style.setProperty('--my', `${my.toFixed(1)}px`);
    if (ring) {
      ring.style.left = `${mx.toFixed(1)}px`;
      ring.style.top = `${my.toFixed(1)}px`;
    }
    const reach = Math.hypot(box.width, box.height) * 1.08;
    const r = { v: 0 };
    const draw = (): void => {
      next.style.setProperty('--r', `${r.v.toFixed(1)}px`);
      if (ring) ring.style.setProperty('--r', `${r.v.toFixed(1)}px`);
    };
    draw();
    change = gsap
      .timeline({ onComplete: done })
      .to(r, { v: reach, duration: 1.25, ease: 'power2.inOut', onUpdate: draw }, 0)
      .fromTo(img, { scale: 1.12 }, { scale: 1, duration: 1.6, ease: 'power2.out' }, 0)
      .fromTo(ring, { opacity: 0 }, { opacity: 1, duration: 0.2 }, 0)
      .to(ring, { opacity: 0, duration: 0.45, ease: 'power1.in' }, 0.8)
      .fromTo(prevImg ?? {}, { scale: 1 }, { scale: 1.05, duration: 1.25, ease: 'power1.inOut' }, 0)
      .fromTo(prevDim ?? {}, { opacity: 0 }, { opacity: 0.7, duration: 1.25, ease: 'power1.in' }, 0)
      .add(() => next.style.setProperty('--r', '9999px'));
  };

  // ── The scroll runs through the features ──────────────────────────────
  const st = ScrollTrigger.create({
    trigger: root,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: (self) => {
      if (env.stacked) return;
      const at = self.progress * n;
      show(Math.min(n - 1, Math.floor(at)));
      fills.forEach((f, k) => f.style.setProperty('--f', Math.min(1, Math.max(0, at - k)).toFixed(3)));
      // The picture on show drifts slowly across its frame as the page scrolls.
      if (!reduced) {
        const local = Math.min(1, Math.max(0, at - current));
        const pic = pictureOf(current);
        if (pic) pic.style.transform = `scale(1.07) translate3d(${((0.5 - local) * 3).toFixed(2)}%, 0, 0)`;
      }
    },
  });
  const goTo = (i: number): void => {
    if (env.stacked) {
      show(i);
      return;
    }
    const place = st.start + ((i + 0.5) / n) * (st.end - st.start);
    const y = window.scrollY;
    // At once: the scene stands still, only the feature changes, and none is passed on the way.
    if (reduced || (y >= st.start - 1 && y <= st.end + 1)) {
      if (i !== current) jumpTo(place);
      return;
    }
    // Not pinned yet, or no longer: the page first glides to the near end of the scene.
    show(i);
    scrollTo(y < st.start ? Math.floor(st.start) : Math.ceil(st.end), 0.8, () => jumpTo(st.start + ((i + 0.5) / n) * (st.end - st.start)));
  };
  tabs.forEach((t, i) => t.addEventListener('click', () => goTo(i)));
  // The drift belongs to the scroll through the pinned scene.
  onStackedChange((stacked) => {
    if (stacked) for (const i of arts.keys()) pictureOf(i)?.style.removeProperty('transform');
  });
  onSwipe(
    $('.features__lead'),
    () => env.stacked,
    (direction) => show((current + direction + n) % n),
  );
  list.addEventListener('keydown', (event) => {
    const next = event.key === 'ArrowDown' || (env.stacked && event.key === 'ArrowRight');
    const previous = event.key === 'ArrowUp' || (env.stacked && event.key === 'ArrowLeft');
    const step = next ? 1 : previous ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const k = (current + step + n) % n;
    tabs[k]?.focus();
    goTo(k);
  });

  // ── Arrival ───────────────────────────────────────────────────────────
  if (!reduced) {
    arrive($$('.features__title, .features__list li, .features__text'), { stagger: 0.07 });
    gsap.fromTo(
      $('.features__media'),
      { opacity: 0, scale: 0.94 },
      {
        opacity: 1,
        scale: 1,
        ease: 'none',
        scrollTrigger: { trigger: root, start: 'top 95%', end: () => (env.stacked ? 'top 60%' : 'top 35%'), scrub: true },
      },
    );
  }
  initChapterLabel(root, 'features');
}
