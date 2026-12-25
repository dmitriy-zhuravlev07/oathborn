/**
 * Chapter III, Classes: the selector.
 *
 * Left, a wheel, centred on the height of the screen: a ring of light with
 * the eight class emblems on it. The chosen emblem turns to the glowing arc
 * at 3 o'clock. Centre, the hero on the WebGL stage (src/gl/portrait.ts): the
 * leaving one burns away into light, the new one comes in as a silhouette lit
 * at the rim. Right, under the label of the chapter, the class: name, then
 * role, weapon and difficulty between lines of light, a few lines of text,
 * and the three skills as tabs: icon and name in a row over one line of
 * light, a lit segment slides under the chosen one, and its text shows
 * below in a box of fixed height. Pointing at a skill chooses it too. The
 * light behind the hero takes the colour of the class.
 *
 * On a narrow screen the wheel is a row of emblems and the text of the class
 * is a tab beside its skills, so that everything fits one screen.
 *
 * The emblems are a tab list (arrow keys, Home, End); the pager under the
 * panel steps through the classes too. The wheel draws itself as the chapter
 * arrives, out of the place where the mark of the oath burned.
 */
import { gsap, SplitText } from '../core/gsap.ts';
import { playSound } from '../audio/sound.ts';
import { env, onStackedChange } from '../core/env.ts';
import { getImage, pickWidth, pictureUrl } from '../core/images.ts';
import { onScreenChange } from '../core/on-screen.ts';
import { pad } from '../core/pad.ts';
import { prepare } from '../core/prepare.ts';
import { createPortrait, type Portrait } from '../gl/portrait.ts';
import type { GlStage } from '../gl/stage.ts';
import { initChapterLabel } from '../ui/chapter-label.ts';
import { onSwipe } from '../ui/swipe.ts';
import { CLASSES, DIFFICULTY, type ClassInfo } from './classes-data.ts';

// Absolute, since the URLs end up in custom properties used from the bundled CSS.
const ICONS = new URL(`${import.meta.env.BASE_URL}img/icons/`, document.baseURI).href;
/** Degrees between two emblems on the wheel. */
const STEP = 27;

/** A two-tone icon: both layers are masks, painted by CSS. */
function glyph(name: string, className = ''): string {
  return `<span class="glyph ${className}" aria-hidden="true" style="--glyph-a:url('${ICONS}${name}-a.webp');--glyph-b:url('${ICONS}${name}-b.webp')"></span>`;
}

/** Wheel, emblems, hero slots, panel and pager. Runs before the interface is enhanced. */
export function renderClasses(root: HTMLElement): void {
  const wheel = root.querySelector('.classes__wheel');
  const hero = root.querySelector('.classes__hero');
  const panel = root.querySelector('.classes__panel');
  if (!wheel || !hero || !panel) return;

  // The ring and its ticks; the arc at 3 o'clock, where the chosen emblem
  // sits, glows in the colour of the class.
  const at = (deg: number, r: number): string => {
    const a = (deg * Math.PI) / 180;
    return `${(500 + Math.cos(a) * r).toFixed(1)} ${(500 + Math.sin(a) * r).toFixed(1)}`;
  };
  const ticks = Array.from({ length: 36 }, (_, i) => `M${at(i * 10, i % 3 === 0 ? 448 : 458)}L${at(i * 10, 466)}`).join('');
  wheel.innerHTML = `
    <svg class="wheel__ring" viewBox="0 0 1000 1000" aria-hidden="true">
      <circle class="wheel__line" cx="500" cy="500" r="480" pathLength="1"/>
      <circle class="wheel__line wheel__line--soft" cx="500" cy="500" r="330" pathLength="1"/>
      <path class="wheel__ticks" d="${ticks}"/>
      <path class="wheel__slot" d="M${at(-15, 480)}A480 480 0 0 1 ${at(15, 480)}"/>
    </svg>
    <div class="wheel__emblems" role="tablist" aria-label="Classes" aria-orientation="vertical">
      ${CLASSES.map(
        (c, i) => `<button class="wheel__emblem" type="button" role="tab" id="class-tab-${c.id}" aria-controls="class-panel"
          aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-frame="lozenge" style="--class:${c.color}">
          <span class="wheel__fill" aria-hidden="true"></span>${glyph(`emblem-${c.id}`, 'wheel__glyph')}<span class="visually-hidden">${c.name}</span>
        </button>`,
      ).join('')}
    </div>`;

  hero.innerHTML = CLASSES.map(
    (c, i) => `<div class="classes__figure${i === 0 ? ' is-active' : ''}" data-image="${c.art}" data-sizes="(orientation: portrait) 90vw, 34vw" data-alt="${c.name}"></div>`,
  ).join('');

  panel.id = 'class-panel';
  panel.setAttribute('aria-labelledby', `class-tab-${CLASSES[0]?.id ?? ''}`);
  panel.innerHTML = `
    <p class="eyebrow label classes__label">
      <span class="oline eyebrow__lead" data-oline="lead"></span><span class="classes__label-text">III. Classes</span><span class="oline" data-oline="trail"></span>
    </p>
    <div class="cls">
      <h3 class="cls__name"></h3>
      <div class="cls__meta">
        <span class="oline cls__rule" data-oline="trail"></span>
        <dl class="cls__fields">
          <div class="cls__field"><dt class="label">Role</dt><dd class="cls__role"></dd></div>
          <div class="cls__field"><dt class="label">Weapon</dt><dd class="cls__weapon"></dd></div>
          <div class="cls__field"><dt class="label">Difficulty</dt><dd class="cls__difficulty"></dd></div>
        </dl>
        <span class="oline cls__rule" data-oline="trail"></span>
      </div>
      <p class="cls__text"></p>
      <div class="cls__skills">
        <div class="cls__skill-tabs" role="tablist" aria-label="Skills"></div>
        <p class="cls__skill-text" id="class-skill-text" role="tabpanel" aria-live="polite"></p>
      </div>
    </div>
    <div class="pager classes__pager">
      <button class="btn-icon" type="button" data-dir="prev" aria-label="Previous class"></button>
      <span class="pager__count"><b>01</b><i></i><span>${pad(CLASSES.length)}</span></span>
      <button class="btn-icon" type="button" data-dir="next" aria-label="Next class"></button>
    </div>`;
}

/** Fills the panel with a class (no animation). */
function fillPanel(panel: HTMLElement, c: ClassInfo, index: number): void {
  const set = (sel: string, html: string): void => {
    const el = panel.querySelector(sel);
    if (el) el.innerHTML = html;
  };
  set('.pager__count b', pad(index + 1));
  set('.cls__name', c.name);
  set('.cls__role', `${c.roles.map((r) => glyph(`role-${r}`, 'cls__role-icon')).join('')}<span>${c.roleLabel}</span>`);
  set('.cls__weapon', c.weapon);
  set(
    '.cls__difficulty',
    `<span class="cls__pips" aria-hidden="true">${[1, 2, 3]
      .map((n) => `<i class="cls__pip${n <= c.difficulty ? ' is-on' : ''}"></i>`)
      .join('')}</span><span>${DIFFICULTY[c.difficulty - 1]}</span>`,
  );
  set('.cls__text', c.text);
  set(
    '.cls__skill-tabs',
    // Shown on narrow screens only (classes.css), where all the texts share one place.
    `<button class="cls__skill cls__skill--about" type="button" role="tab" data-skill="-1" aria-controls="class-skill-text">
          ${glyph(`emblem-${c.id}`, 'cls__skill-icon')}<span class="cls__skill-name">About</span>
        </button>` +
    c.skills
      .map(
        (s, i) => `<button class="cls__skill${i === 0 ? ' is-active' : ''}" type="button" role="tab" data-skill="${i}"
          aria-selected="${i === 0}" aria-controls="class-skill-text" tabindex="${i === 0 ? 0 : -1}">
          ${glyph(`skill-${c.id}-${i + 1}`, 'cls__skill-icon')}<span class="cls__skill-name">${s.name}</span>
        </button>`,
      )
      .join('') + '<span class="cls__skill-bar" aria-hidden="true"></span>',
  );
  set('.cls__skill-text', c.skills[0]?.text ?? '');
}

/** Moves the lit segment under the chosen skill tab. */
function placeSkillBar(panel: HTMLElement, instant = false): void {
  const tabs = panel.querySelector<HTMLElement>('.cls__skill-tabs');
  const tab = tabs?.querySelector<HTMLElement>('.cls__skill.is-active');
  const bar = tabs?.querySelector<HTMLElement>('.cls__skill-bar');
  if (!tabs || !tab || !bar) return;
  if (instant) bar.style.transition = 'none';
  bar.style.setProperty('--x', `${tab.offsetLeft}px`);
  bar.style.setProperty('--w', `${tab.offsetWidth}px`);
  if (instant) {
    void bar.offsetWidth;
    bar.style.transition = '';
  }
}

/** Middle of the band between the ring's lines (r 330 and 480 of 500). */
const BAND_MID = (330 + 480) / 2 / 500;

/** Distance from the origin to the segment a–b. */
function segmentDistance(ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(ax + dx * t, ay + dy * t);
}

/**
 * The radius at which a lozenge of half-diagonal `half`, in the direction
 * (cx, cy), has its farthest and nearest points centred on the band.
 */
function centredRadius(cx: number, cy: number, half: number): number {
  let rho = BAND_MID;
  for (let k = 0; k < 5; k++) {
    const x = cx * rho;
    const y = cy * rho;
    const corners: [number, number][] = [
      [x + half, y],
      [x, y + half],
      [x - half, y],
      [x, y - half],
    ];
    const far = Math.max(...corners.map(([px, py]) => Math.hypot(px, py)));
    const near = Math.min(
      ...corners.map(([px, py], i) => {
        const [qx, qy] = corners[(i + 1) % 4] as [number, number];
        return segmentDistance(px, py, qx, qy);
      }),
    );
    rho += BAND_MID - (far + near) / 2;
  }
  return rho;
}

export function initClasses(root: HTMLElement, stage: GlStage | null): void {
  const $ = <T extends Element = HTMLElement>(s: string): T | null => root.querySelector<T>(s);
  const $$ = <T extends Element = HTMLElement>(s: string): T[] => [...root.querySelectorAll<T>(s)];
  const reduced = env.reducedMotion;
  const panel = $('.classes__panel');
  const heroSlot = $('.classes__hero');
  if (!panel || !heroSlot) return;

  const tabs = $$<HTMLButtonElement>('.wheel__emblem');
  const figures = $$('.classes__figure');
  let index = 0;

  // ── The hero on the WebGL stage ───────────────────────────────────────
  let onScreen = false;
  onScreenChange(root, (visible) => (onScreen = visible), '10% 0px');

  let portrait: Portrait | null = null;
  const artUrl = (c: ClassInfo): { url: string; size: [number, number] } | null => {
    const entry = getImage(c.art);
    if (!entry) return null;
    const width = pickWidth(entry, heroSlot.getBoundingClientRect().width || 600);
    return { url: pictureUrl(entry, width), size: [width, (width * entry.height) / entry.width] };
  };
  const first = CLASSES[0] ? artUrl(CLASSES[0]) : null;
  if (stage && first && !reduced) {
    portrait = createPortrait({ renderer: stage.renderer, slot: heroSlot, isActive: () => onScreen, size: first.size });
    stage.add(portrait);
  }
  // Until the chapter's turn no hero is fetched; the DOM picture stands in.
  let called = false;
  prepare(root, async () => {
    called = true;
    if (!portrait) return;
    await portrait.warm();
    // The class may have been changed in the meantime.
    const c = CLASSES[index];
    if (c) showHero(c, true);
    // The rest follow one by one, so a change of class never waits.
    for (const other of CLASSES) {
      const art = artUrl(other);
      if (art) await portrait.preload(art.url).catch(() => undefined);
    }
  });

  let change: gsap.core.Tween | null = null;
  const showHero = (c: ClassInfo, instant: boolean): void => {
    figures.forEach((f, i) => f.classList.toggle('is-active', CLASSES[i] === c));
    const art = artUrl(c);
    if (!portrait || !art || !called) return;
    const p = portrait;
    p.show(art.url, c.color).then(
      (shown) => {
        // Another class was chosen while this one was loading.
        if (!shown) return;
        // The DOM picture only held the place.
        heroSlot.classList.add('is-gl');
        change?.kill();
        if (instant) p.progress = 1;
        else change = gsap.to(p, { progress: 1, duration: 1.5, ease: 'power1.inOut' });
      },
      (error: unknown) => console.warn('[classes] The picture did not load.', error),
    );
  };

  // ── The wheel ─────────────────────────────────────────────────────────
  const wheel = { pos: 0 };
  const emblemsBox = $('.wheel__emblems');
  const ringRadius = (): number => (emblemsBox?.clientWidth ?? 0) / 2;
  const layoutWheel = (): void => {
    const n = CLASSES.length;
    if (env.stacked) {
      // A row (classes.css): only the light moves along it.
      tabs.forEach((tab, i) => {
        const d = Math.abs((((i - wheel.pos) % n) + n) % n);
        for (const name of ['left', 'top', 'opacity', 'visibility']) tab.style.removeProperty(name);
        tab.style.setProperty('--near', Math.max(0, 1 - Math.min(d, n - d)).toFixed(3));
      });
      return;
    }
    // Read before anything is written: in turns they make the browser lay the page out for every tab.
    const radius = Math.max(1, ringRadius());
    const widths = tabs.map((tab) => tab.offsetWidth);
    tabs.forEach((tab, i) => {
      // Shortest way round: -n/2 .. n/2.
      let d = (((i - wheel.pos) % n) + n) % n;
      if (d > n / 2) d -= n;
      const a = d * STEP;
      const rad = (a * Math.PI) / 180;
      const near = Math.max(0, 1 - Math.abs(d));
      // The emblems ride inside the ring, between its two lines. A lozenge
      // turned along the arc reaches further out than in, so each is set at
      // the radius where its outermost and innermost points sit equally far
      // from the two lines (in parts of the ring's radius).
      const half = ((widths[i] ?? 0) / 2) * (0.8 + near * 0.2) / radius;
      const rho = centredRadius(Math.cos(rad), Math.sin(rad), half);
      tab.style.left = `${50 + 50 * rho * Math.cos(rad)}%`;
      tab.style.top = `${50 + 50 * rho * Math.sin(rad)}%`;
      tab.style.setProperty('--near', near.toFixed(3));
      // Two steps either way are shown; the third fades out before it
      // reaches the lead of the chapter above the wheel.
      tab.style.opacity = String(Math.max(0, 1 - Math.max(0, Math.abs(a) - 2 * STEP - 2) / 16));
      // The one in focus (Home and End reach the far side) stays: hidden, it would lose the focus.
      tab.style.visibility = Math.abs(a) >= 2 * STEP + 18 && tab !== document.activeElement ? 'hidden' : 'visible';
    });
  };
  layoutWheel();

  const turnTo = (target: number, instant: boolean): void => {
    const n = CLASSES.length;
    let delta = target - (wheel.pos % n);
    if (delta > n / 2) delta -= n;
    if (delta < -n / 2) delta += n;
    gsap.to(wheel, {
      pos: wheel.pos + delta,
      duration: instant || reduced ? 0 : 0.9,
      ease: 'oath.inOut',
      onUpdate: layoutWheel,
      onComplete: () => {
        wheel.pos = ((Math.round(wheel.pos) % n) + n) % n;
        layoutWheel();
      },
    });
  };

  // ── The panel ─────────────────────────────────────────────────────────
  const nameEl = $('.cls__name');
  let nameSplit: SplitText | null = null;
  let entrance: gsap.core.Timeline | null = null;
  // fromTo, not from: a quick second change would otherwise take the
  // half-faded values of the first as the end of its tween.
  const animateIn = (): void => {
    entrance?.kill();
    if (reduced) {
      entrance = gsap.timeline().fromTo(panel.querySelectorAll('.cls'), { opacity: 0 }, { opacity: 1, duration: 0.4 });
      return;
    }
    nameSplit = nameEl ? new SplitText(nameEl, { type: 'chars', charsClass: 'char' }) : null;
    const tl = (entrance = gsap.timeline());
    if (nameSplit)
      tl.fromTo(
        nameSplit.chars,
        { yPercent: 70, opacity: 0, filter: 'blur(6px)' },
        // Cleared at the end: with a filter left on each of them, some phones do not paint all the letters.
        { yPercent: 0, opacity: 1, filter: 'blur(0px)', duration: 0.55, stagger: 0.035, ease: 'power3.out', clearProps: 'filter,transform,opacity' },
        0,
      );
    tl.fromTo(
      panel.querySelectorAll('.cls__field, .cls__text, .cls__skill, .cls__skill-text'),
      { opacity: 0, y: 12 },
      { opacity: 1, y: 0, duration: 0.5, stagger: 0.04, ease: 'power2.out' },
      0.1,
    );
  };

  /** Shows a skill, or the text of the class (-1) where that is a tab of its own. */
  const showSkill = (i: number, focus = false, instant = false): void => {
    const s = CLASSES[index]?.skills[Math.max(0, i)];
    if (!s) return;
    const tabs = [...panel.querySelectorAll<HTMLButtonElement>('.cls__skill')];
    panel.classList.toggle('is-skill', i >= 0);
    tabs.forEach((b) => {
      const on = Number(b.dataset.skill) === i;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    if (focus) tabs.find((b) => Number(b.dataset.skill) === i)?.focus();
    placeSkillBar(panel, instant);
    const text = panel.querySelector('.cls__skill-text');
    if (text) text.textContent = s.text;
    if (!reduced && !instant) gsap.fromTo(i < 0 ? panel.querySelector('.cls__text') : text, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out' });
  };

  const select = (next: number, options: { focus?: boolean; instant?: boolean } = {}): void => {
    const n = CLASSES.length;
    next = ((next % n) + n) % n;
    const c = CLASSES[next];
    if (!c) return;
    // The class on show is left alone, also halfway through its entrance.
    if (next === index && !options.instant) return;
    index = next;
    if (!options.instant) playSound('hero');
    tabs.forEach((tab, i) => {
      const on = i === next;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      tab.classList.toggle('is-active', on);
    });
    if (options.focus) {
      const tab = tabs[next];
      // A hidden emblem at the far side of the wheel takes no focus.
      if (tab?.style.visibility === 'hidden') tab.style.visibility = 'visible';
      tab?.focus();
    }
    panel.setAttribute('aria-labelledby', `class-tab-${c.id}`);
    root.style.setProperty('--class', c.color);
    turnTo(next, !!options.instant);
    showHero(c, !!options.instant);

    // The split name goes back to plain text before the new class goes in:
    // reverting a split later would put the old name back.
    const swap = (): void => {
      nameSplit?.revert();
      nameSplit = null;
      fillPanel(panel, c, next);
      showSkill(env.stacked ? -1 : 0, false, true);
      if (!options.instant) animateIn();
    };
    const body = panel.querySelector('.cls');
    gsap.killTweensOf(body);
    if (options.instant || reduced) swap();
    else
      gsap.to(body, {
        opacity: 0,
        y: -8,
        duration: 0.22,
        ease: 'power2.in',
        onComplete: () => {
          gsap.set(body, { opacity: 1, y: 0 });
          swap();
        },
      });
  };

  // ── Input ─────────────────────────────────────────────────────────────
  tabs.forEach((tab, i) => tab.addEventListener('click', () => select(i)));
  $('.wheel__emblems')?.addEventListener('keydown', (event) => {
    const keys: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
    if (event.key in keys) select(index + (keys[event.key] ?? 0), { focus: true });
    else if (event.key === 'Home') select(0, { focus: true });
    else if (event.key === 'End') select(CLASSES.length - 1, { focus: true });
    else return;
    event.preventDefault();
  });
  // A swipe over the hero or the wheel turns it.
  onSwipe(
    $('.classes__stage'),
    (event) => env.stacked && !(event.target as Element).closest('.classes__panel'),
    (direction) => select(index + direction),
  );
  panel.addEventListener('click', (event) => {
    const target = event.target as Element;
    const dir = target.closest<HTMLElement>('.btn-icon')?.dataset.dir;
    if (dir) select(index + (dir === 'next' ? 1 : -1));
    const skill = target.closest<HTMLElement>('.cls__skill');
    // The chosen one is left alone: its text stays put.
    if (skill && !skill.classList.contains('is-active')) showSkill(Number(skill.dataset.skill));
  });
  // Pointing at a skill chooses it; the arrow keys move along the tabs.
  panel.addEventListener('pointerover', (event) => {
    if (event.pointerType !== 'mouse') return;
    const skill = (event.target as Element).closest<HTMLElement>('.cls__skill');
    if (skill && !skill.classList.contains('is-active')) showSkill(Number(skill.dataset.skill));
  });
  panel.addEventListener('keydown', (event) => {
    const skill = (event.target as Element).closest<HTMLElement>('.cls__skill');
    if (!skill) return;
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    // With the text of the class as a tab they count from -1.
    const from = env.stacked ? -1 : 0;
    const count = 3 - from;
    showSkill(((Number(skill.dataset.skill) - from + step + count) % count) + from, true);
  });
  onStackedChange(() => showSkill(env.stacked ? -1 : 0, false, true));
  window.addEventListener('resize', () => {
    placeSkillBar(panel, true);
    layoutWheel();
  });

  select(0, { instant: true });

  // ── Arrival ───────────────────────────────────────────────────────────
  initChapterLabel(root, 'classes');

  const fx = { reveal: 0 };
  const arrive = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: root, start: 'top 95%', end: 'top 30%', scrub: true },
  });
  arrive
    .fromTo(fx, { reveal: 0 }, { reveal: 1, duration: 1, onUpdate: () => portrait && (portrait.reveal = fx.reveal) }, 0)
    .from($$('.wheel__line'), { strokeDashoffset: 1, duration: 0.9, stagger: 0.1, ease: 'power1.inOut' }, 0)
    .from($('.wheel__ticks'), { opacity: 0, duration: 0.5 }, 0.5)
    .from($('.wheel__slot'), { opacity: 0, duration: 0.4 }, 0.7)
    .from($('.wheel__emblems'), { opacity: 0, scale: 0.92, duration: 0.5 }, 0.4)
    .from($('.classes__aura'), { opacity: 0, scale: 0.7, duration: 1 }, 0.2)
    .from(panel, { opacity: 0, y: 30, duration: 0.5 }, 0.1);
  if (!portrait) arrive.from(heroSlot, { opacity: 0, duration: 0.8 }, 0);
}
