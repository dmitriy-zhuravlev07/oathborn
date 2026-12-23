/**
 * Enhancers that turn plain, accessible markup into the fantasy interface.
 * HTML stays clean (<a class="btn btn--primary">Pre-register</a>); the
 * decorative parts are added here and are all aria-hidden.
 * An element that sets data-frame gets its contour at the end of initUi, all of
 * them together (src/ui/frame.ts).
 */
import { ornaments } from './ornaments.ts';

const deco = (className: string, html = ''): string =>
  `<span class="${className}" aria-hidden="true">${html}</span>`;

/** Primary, secondary and small buttons: glow, crystal fill, sheen, double contour, wings on both ends. */
export function enhanceButtons(root: ParentNode = document): void {
  for (const el of root.querySelectorAll<HTMLElement>('.btn:not([data-ui])')) {
    el.dataset.ui = '';
    el.dataset.frame ??= 'point';

    const label = document.createElement('span');
    label.className = 'btn__label';
    label.append(...el.childNodes);

    el.innerHTML = deco('btn__glow') + deco('btn__fill') + deco('btn__sheen');
    el.append(label);
    el.insertAdjacentHTML(
      'beforeend',
      deco('btn__wing btn__wing--l', ornaments.wing()) + deco('btn__wing btn__wing--r', ornaments.wing()),
    );
    addFlash(el);
  }
}

/** "Watch the reveal": a glass lozenge with a play mark; its outline ripples out. */
export function enhanceRevealButtons(root: ParentNode = document): void {
  for (const el of root.querySelectorAll<HTMLElement>('.btn-reveal:not([data-ui])')) {
    el.dataset.ui = '';
    const text = document.createElement('span');
    text.className = 'btn-reveal__text';
    text.append(...el.childNodes);
    el.innerHTML = `<span class="btn-reveal__gem" data-frame="lozenge" aria-hidden="true">${
      deco('btn-reveal__ripple') + deco('btn-reveal__fill') + deco('btn-reveal__crystal') + deco('btn-reveal__play', ornaments.play())
    }</span>`;
    el.append(text);
  }
}

/** Icon buttons in a soft lozenge (previous / next). */
export function enhanceIconButtons(root: ParentNode = document): void {
  for (const el of root.querySelectorAll<HTMLElement>('.btn-icon:not([data-ui])')) {
    el.dataset.ui = '';
    el.dataset.frame = 'lozenge';
    el.innerHTML = deco('btn-icon__fill') + deco('btn-icon__glyph', ornaments.chevron());
    addFlash(el);
  }
}

/** Short flash on press, for every framed control. */
function addFlash(el: HTMLElement): void {
  el.addEventListener('pointerdown', () => {
    el.classList.remove('is-flash');
    // Restart the animation on repeated presses.
    void el.offsetWidth;
    el.classList.add('is-flash');
  });
  el.addEventListener('animationend', (event) => {
    if (event.animationName === 'ui-flash') el.classList.remove('is-flash');
  });
}

/**
 * Line ornaments: <span class="oline" data-oline="node|lead|trail|plain">.
 *   node   rule, centre node, rule (section lines, under a motto)
 *   lead   rule fading in, then a small spark (before a title)
 *   trail  a small spark, then the rule fading out (after a title)
 *   plain  rule only, fading at both ends
 * The rules are plain 1px boxes centred on the node, so they always meet it.
 */
export function enhanceLines(root: ParentNode = document): void {
  for (const el of root.querySelectorAll<HTMLElement>('.oline:not([data-ui])')) {
    el.dataset.ui = '';
    el.setAttribute('aria-hidden', 'true');
    const kind = el.dataset.oline ?? 'node';
    const rule = (side: string): string => `<i class="oline__rule oline__rule--${side}"></i>`;
    const mark = (html: string, extra = ''): string => `<span class="oline__node ${extra}">${html}</span>`;
    if (kind === 'lead') el.innerHTML = rule('l') + mark(ornaments.dot(), 'oline__node--dot');
    else if (kind === 'trail') el.innerHTML = mark(ornaments.dot(), 'oline__node--dot') + rule('r');
    else if (kind === 'plain') el.innerHTML = rule('l') + rule('r');
    else el.innerHTML = rule('l') + mark(ornaments.node()) + rule('r');
  }
}

/**
 * Glow plate: light gathered behind a short line of text, as behind a name
 * in a game UI. Adds a soft haze and motes that twinkle and drift up. Positions are seeded, so a
 * plate looks the same on every load.
 */
export function enhanceGlowPlates(root: ParentNode = document): void {
  for (const el of root.querySelectorAll<HTMLElement>('.glow-plate:not([data-ui])')) {
    el.dataset.ui = '';
    const count = Number(el.dataset.motes ?? 26);
    let seed = 7;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const motes = Array.from({ length: count }, (_, i) => {
      // Denser towards the middle, where the light is.
      const x = 50 + (rand() - 0.5) * 100 * (0.35 + 0.65 * rand());
      const y = 20 + rand() * 70;
      const size = 2 + rand() * 2.5;
      const spark = i % 5 === 0 ? ' glow-plate__mote--spark' : '';
      return `<i class="glow-plate__mote${spark}" style="--x:${x.toFixed(1)}%;--y:${y.toFixed(1)}%;--s:${(spark ? size * 2.6 : size).toFixed(1)}px;--d:${(-rand() * 6).toFixed(2)}s;--t:${(3.5 + rand() * 3).toFixed(2)}s"></i>`;
    }).join('');
    el.insertAdjacentHTML(
      'afterbegin',
      deco('glow-plate__haze') + deco('glow-plate__motes', motes),
    );
  }
}

/** Separators inside labels: <i class="sep"></i> becomes a small spark. */
export function enhanceSeparators(root: ParentNode = document): void {
  for (const el of root.querySelectorAll<HTMLElement>('i.sep:not([data-ui])')) {
    el.dataset.ui = '';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = ornaments.dot();
  }
}

const labelSound = (el: HTMLButtonElement, on: boolean): void => {
  el.setAttribute('aria-pressed', String(on));
  el.title = on ? 'Sound on' : 'Sound off';
};

/**
 * Sound toggle: one icon in a glass lozenge, the state in aria-pressed.
 * Clicks and the state belong to the music (src/audio/sound.ts).
 */
export function enhanceSoundToggles(root: ParentNode = document): void {
  for (const el of root.querySelectorAll<HTMLButtonElement>('.sound-toggle:not([data-ui])')) {
    el.dataset.ui = '';
    el.dataset.frame = 'lozenge';
    el.innerHTML = deco('sound-toggle__fill') + deco('sound-toggle__bars', ornaments.soundBars());
    el.setAttribute('aria-label', 'Sound');
    labelSound(el, el.getAttribute('aria-pressed') === 'true');
  }
}

/** Shows on every sound toggle whether sound is on. */
export function showSound(on: boolean): void {
  for (const el of document.querySelectorAll<HTMLButtonElement>('.sound-toggle')) labelSound(el, on);
}

/**
 * Link bar: a glass strip of links (footer, socials). Its ends get arcs that
 * converge on a point, with a spark on the edge; separators are sparks.
 */
export function enhanceLinkbars(root: ParentNode = document): void {
  for (const el of root.querySelectorAll<HTMLElement>('.linkbar:not([data-ui])')) {
    el.dataset.ui = '';
    el.dataset.frame ??= 'rect';
    el.insertAdjacentHTML(
      'afterbegin',
      deco('linkbar__fill') +
        ['l', 'r']
          .map((side) => deco(`linkbar__end linkbar__end--${side}`, ornaments.endcap() + deco('linkbar__spark', ornaments.spark())))
          .join(''),
    );
  }
}

/** Chapter navigation marks: a spark, held in a ring when active. */
export function enhanceChapterNav(root: ParentNode = document): void {
  for (const el of root.querySelectorAll<HTMLElement>('.chapter-nav__item:not([data-ui])')) {
    el.dataset.ui = '';
    el.insertAdjacentHTML(
      'beforeend',
      deco('chapter-nav__mark', deco('chapter-nav__ring') + deco('chapter-nav__dot', ornaments.dot())),
    );
  }
}
