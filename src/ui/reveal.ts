/**
 * The reveal: the trailer over the whole window (public/video/trailer.mp4,
 * made by `npm run trailer`). Any element with [data-reveal] opens it.
 *
 * Nothing is fetched before that. The video plays with sound at once: it was
 * asked for by a click. The music of the site keeps still meanwhile, and the
 * WebGL stage behind the window rests. Controls fade away while it plays and
 * nobody moves. Like the notice, it is a plain element and not a <dialog>, and
 * it is the page that goes full screen, so the site's own cursor stays on top.
 *
 * The film is wide, so on a phone held upright full screen also lays it on its
 * side: the browser turns the screen where it can, elsewhere (iPhone, some
 * Android browsers) the window itself is turned in CSS (.is-turned). The same
 * button, the cross and the system's own way back put it upright again.
 */
import { gsap } from '../core/gsap.ts';
import { hushSound, playSound } from '../audio/sound.ts';
import { env } from '../core/env.ts';
import { lockScroll } from '../core/scroll.ts';
import { restStage } from '../gl/stage.ts';
import { ornaments } from './ornaments.ts';

const BASE = `${import.meta.env.BASE_URL}video/`;
/** Seconds without a move before the controls fade. */
const IDLE = 2.4;

const icon = (d: string): string => `<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">${d}</svg>`;
const ICONS = {
  play: icon('<path fill="currentColor" d="M6.2 3.4Q5 2.7 5 4.1V15.9Q5 17.3 6.2 16.6L15.9 10.9Q17.3 10 15.9 9.1Z"/>'),
  pause: icon('<path fill="currentColor" d="M6 3.2Q7.6 2.6 7.6 4V16Q7.6 17.4 6 16.8Q5.2 10 6 3.2ZM14 3.2Q12.4 2.6 12.4 4V16Q12.4 17.4 14 16.8Q14.8 10 14 3.2Z"/>'),
  // Four corners, drawn with the pen of the frames: they open or close.
  grow: icon('<path fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" d="M3 7.5Q3.4 3.4 7.5 3M12.5 3Q16.6 3.4 17 7.5M17 12.5Q16.6 16.6 12.5 17M7.5 17Q3.4 16.6 3 12.5"/>'),
  shrink: icon('<path fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" d="M7.5 3Q7.1 7.1 3 7.5M17 7.5Q12.9 7.1 12.5 3M12.5 17Q12.9 12.9 17 12.5M3 12.5Q7.1 12.9 7.5 17"/>'),
};

const clock = (seconds: number): string => {
  const s = Math.max(0, Math.floor(seconds || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Adds the window to the page. Call before initUi() and before the anchors are set up. */
export function initReveal(): void {
  const box = document.createElement('div');
  box.className = 'reveal is-awake';
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Oathborn reveal trailer');
  box.innerHTML = `<video class="reveal__video" playsinline tabindex="-1"></video>
    <span class="reveal__wait" aria-hidden="true"></span>
    <button class="reveal__big" type="button" tabindex="-1" aria-hidden="true">${ICONS.play}</button>
    <div class="reveal__end" hidden>
      <span class="reveal__sigil" data-ornament="sigil" aria-hidden="true"></span>
      <p class="reveal__line">Rise, Oathborn.</p>
      <div class="reveal__ways">
        <a class="btn btn--primary" href="#oath">Pre-register</a>
        <button class="btn btn--ghost reveal__again" type="button">Watch again</button>
      </div>
    </div>
    <p class="reveal__fail" role="alert" hidden>The trailer could not be loaded. Close this window and try again.</p>
    <button class="reveal__close" type="button" aria-label="Close the trailer"><i aria-hidden="true"></i><i aria-hidden="true"></i></button>
    <div class="reveal__bar">
      <button class="reveal__key reveal__play" type="button" aria-label="Pause">${ICONS.pause}</button>
      <span class="reveal__time" aria-hidden="true">0:00</span>
      <input class="reveal__line-in" type="range" min="0" max="1000" step="1" value="0" aria-label="Position in the trailer" />
      <span class="reveal__time reveal__time--all" aria-hidden="true">1:03</span>
      <button class="reveal__key reveal__sound" type="button" aria-label="Sound" aria-pressed="true">${ornaments.soundBars()}</button>
      <button class="reveal__key reveal__full" type="button" aria-label="Full screen">${ICONS.grow}</button>
    </div>`;
  document.body.append(box);

  const $ = <T extends HTMLElement = HTMLElement>(s: string): T => box.querySelector<T>(s)!;
  const video = $<HTMLVideoElement>('video');
  const line = $<HTMLInputElement>('.reveal__line-in');
  const play = $('.reveal__play');
  const sound = $('.reveal__sound');
  const full = $('.reveal__full');
  const end = $('.reveal__end');
  const fail = $('.reveal__fail');
  const close = $('.reveal__close');
  const [spent, all] = [...box.querySelectorAll<HTMLElement>('.reveal__time')];

  let shown = false;
  let back: HTMLElement | null = null;
  let motion: gsap.core.Tween | null = null;
  let idle: number | undefined;
  /** Videos of the page that were playing under the window. */
  let paused: HTMLVideoElement[] = [];
  /** Full screen is on, by any of the ways a browser has for it. */
  let wide = false;
  /** The controls were in sight when the finger came down. */
  let inSight = true;

  const awake = (): void => {
    box.classList.add('is-awake');
    window.clearTimeout(idle);
    if (!video.paused) idle = window.setTimeout(() => box.classList.remove('is-awake'), IDLE * 1000);
  };
  const place = (): void => {
    const long = video.duration || 0;
    const k = long ? video.currentTime / long : 0;
    line.value = String(Math.round(k * 1000));
    line.style.setProperty('--k', String(k));
    line.setAttribute('aria-valuetext', `${clock(video.currentTime)} of ${clock(long)}`);
    if (spent) spent.textContent = clock(video.currentTime);
    if (all && long) all.textContent = clock(long);
  };
  // The bar runs evenly, not in the steps of the timeupdate event.
  const follow = (): void => {
    if (!video.paused) place();
  };
  const state = (): void => {
    const still = video.paused;
    play.innerHTML = still ? ICONS.play : ICONS.pause;
    play.setAttribute('aria-label', still ? 'Play' : 'Pause');
    box.classList.toggle('is-paused', still && !video.ended);
    awake();
  };
  const start = (): void => {
    end.hidden = true;
    box.classList.remove('is-ended');
    video.play().catch(() => state());
  };
  const toggle = (): void => {
    if (video.paused) start();
    else video.pause();
  };
  const seek = (to: number): void => {
    if (!video.duration) return;
    end.hidden = true;
    box.classList.remove('is-ended');
    video.currentTime = Math.min(video.duration - 0.05, Math.max(0, to));
    place();
    awake();
  };
  const mute = (): void => {
    video.muted = !video.muted;
    sound.setAttribute('aria-pressed', String(!video.muted));
    awake();
  };
  const setWide = (on: boolean): void => {
    wide = on;
    full.innerHTML = on ? ICONS.shrink : ICONS.grow;
    full.setAttribute('aria-label', on ? 'Leave full screen' : 'Full screen');
  };
  const widen = async (): Promise<void> => {
    const root = document.documentElement;
    const upright = window.matchMedia('(orientation: portrait)').matches;
    if (!root.requestFullscreen && !upright) {
      // An iPhone on its side: its own player is the only full screen it has.
      (video as HTMLVideoElement & { webkitEnterFullscreen?: () => void }).webkitEnterFullscreen?.();
      return;
    }
    setWide(true);
    const entered = await root.requestFullscreen?.({ navigationUI: 'hide' }).then(
      () => true,
      () => false,
    );
    if (!wide) {
      // Closed before the screen had opened up.
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      return;
    }
    if (env.finePointer) {
      if (!entered) setWide(false);
      return;
    }
    const orientation = screen.orientation as (ScreenOrientation & { lock?: (to: string) => Promise<void> }) | undefined;
    try {
      if (!orientation?.lock) throw new Error('No way to turn the screen');
      await orientation.lock('landscape');
      // Closed while the screen was turning.
      if (!wide) orientation.unlock();
    } catch {
      if (wide) box.classList.add('is-turned');
    }
  };
  /** The turn in CSS is taken back by the caller: a window that is closing keeps it to the end. */
  const narrow = (): void => {
    if (!wide) return;
    setWide(false);
    try {
      screen.orientation?.unlock();
    } catch {
      // Nothing was locked.
    }
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  };
  const fullscreen = (): void => {
    if (wide) {
      narrow();
      box.classList.remove('is-turned');
    } else void widen();
    awake();
  };

  const show = (opener: HTMLElement): void => {
    if (shown) return;
    shown = true;
    back = opener;
    playSound('open');
    hushSound(true);
    restStage(true);
    lockScroll(true);
    paused = [...document.querySelectorAll('video')].filter((v) => v !== video && !v.paused);
    for (const v of paused) v.pause();
    // On a small screen, or when data is dear, the smaller file.
    const data = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    const pixels = Math.max(window.screen.width, window.screen.height) * Math.min(window.devicePixelRatio, 2);
    video.src = `${BASE}${data || pixels < 1700 ? 'trailer-720.mp4' : 'trailer.mp4'}`;
    fail.hidden = true;
    box.classList.remove('is-failed', 'is-turned');
    box.classList.add('is-waiting');
    line.value = '0';
    line.style.setProperty('--k', '0');
    if (spent) spent.textContent = clock(0);
    box.hidden = false;
    motion?.kill();
    motion = gsap.fromTo(box, { opacity: 0 }, { opacity: 1, duration: env.reducedMotion ? 0 : 0.5, ease: 'power1.out' });
    gsap.ticker.add(follow);
    start();
    close.focus({ preventScroll: true });
    awake();
  };

  const hide = (focus = true): void => {
    if (!shown) return;
    shown = false;
    window.clearTimeout(idle);
    gsap.ticker.remove(follow);
    narrow();
    video.pause();
    lockScroll(false);
    restStage(false);
    hushSound(false);
    playSound('close');
    for (const v of paused) void v.play().catch(() => undefined);
    motion?.kill();
    motion = gsap.to(box, {
      opacity: 0,
      duration: env.reducedMotion ? 0 : 0.35,
      ease: 'power1.in',
      onComplete: () => {
        box.hidden = true;
        end.hidden = true;
        box.classList.remove('is-ended', 'is-paused', 'is-waiting', 'is-turned');
        // Stops the download too.
        video.removeAttribute('src');
        video.load();
      },
    });
    if (focus) back?.focus({ preventScroll: true });
  };

  video.addEventListener('play', state);
  video.addEventListener('pause', state);
  for (const name of ['loadedmetadata', 'seeked']) video.addEventListener(name, place);
  for (const name of ['waiting', 'seeking']) video.addEventListener(name, () => box.classList.add('is-waiting'));
  for (const name of ['playing', 'canplay', 'seeked']) video.addEventListener(name, () => box.classList.remove('is-waiting'));
  video.addEventListener('error', () => {
    if (!shown || !video.hasAttribute('src')) return;
    fail.hidden = false;
    box.classList.add('is-failed');
    box.classList.remove('is-waiting');
  });
  video.addEventListener('ended', () => {
    place();
    box.classList.add('is-ended');
    end.hidden = false;
    if (!env.reducedMotion) gsap.fromTo(end.children, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.8, stagger: 0.09, ease: 'oath.out' });
    end.querySelector('a')?.focus({ preventScroll: true });
  });

  video.addEventListener('click', () => {
    // A finger first wakes the controls, then stops the video.
    if (env.finePointer || inSight) toggle();
    else awake();
  });
  box.addEventListener('pointerdown', () => (inSight = box.classList.contains('is-awake')), { capture: true });
  $('.reveal__big').addEventListener('click', start);
  play.addEventListener('click', toggle);
  sound.addEventListener('click', mute);
  full.addEventListener('click', fullscreen);
  line.addEventListener('input', () => seek((Number(line.value) / 1000) * (video.duration || 0)));
  $('.reveal__again').addEventListener('click', () => {
    seek(0);
    start();
    play.focus({ preventScroll: true });
  });
  close.addEventListener('click', () => hide());
  // The page is let go first, then the link takes it to the form.
  end.querySelector('a')?.addEventListener('click', () => hide(false));
  box.addEventListener('pointermove', awake);
  box.addEventListener('focusin', awake);
  document.addEventListener('fullscreenchange', () => {
    const on = !!document.fullscreenElement;
    // No scrollbar of the page beside a film on the full screen.
    document.documentElement.classList.toggle('is-cinema', on && shown);
    // Left by the system: the Back gesture of a phone, Escape on a keyboard.
    if (on || !wide) return;
    narrow();
    if (shown) box.classList.remove('is-turned');
  });

  document.addEventListener('keydown', (event) => {
    if (!shown || event.ctrlKey || event.metaKey || event.altKey) return;
    const on = document.activeElement as HTMLElement | null;
    const key = event.key.toLowerCase();
    if (key === 'escape') hide();
    else if (key === 'arrowleft') seek(video.currentTime - 5);
    else if (key === 'arrowright') seek(video.currentTime + 5);
    else if (key === 'm') mute();
    else if (key === 'f') fullscreen();
    else if (key === 'k' || (key === ' ' && !on?.closest('.reveal button, .reveal a'))) toggle();
    else if (key === 'tab') {
      // The focus goes round inside the window.
      const stops = [...box.querySelectorAll<HTMLElement>('button:not([tabindex="-1"]), a, input')].filter((el) => el.offsetParent);
      const at = stops.indexOf(on as HTMLElement);
      stops[(at + (event.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus();
    } else return;
    event.preventDefault();
  });
  document.addEventListener('click', (event) => {
    const opener = (event.target as Element | null)?.closest<HTMLElement>('[data-reveal]');
    if (opener) show(opener);
  });
}
