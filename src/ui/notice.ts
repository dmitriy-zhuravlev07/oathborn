/**
 * The notice: a small window that answers where a real site would act. The
 * game is fictional, so its community links and the form lead
 * nowhere; the notice says what would have happened.
 *
 * Any element with data-notice="<id>" opens one; code calls openNotice().
 * One window serves them all. It is a plain element, not <dialog>: the top
 * layer would cover the custom cursor.
 */
import { gsap } from '../core/gsap.ts';
import { playSound } from '../audio/sound.ts';
import { env } from '../core/env.ts';
import { lockScroll } from '../core/scroll.ts';
import { runeDecode } from './rune-text.ts';

interface Notice {
  label: string;
  title: string;
  /** {email} is replaced with the address from the form. */
  text: string;
}

const community = (name: string, place: string): Notice => ({
  label: 'Community',
  title: `Oathborn on ${name}`,
  text: `If this were a real game, this link would take you to ${place}.`,
});

const NOTICES = {
  discord: community('Discord', 'its Discord server'),
  youtube: community('YouTube', 'its YouTube channel'),
  x: community('X', 'its page on X'),
  twitch: community('Twitch', 'its Twitch channel'),
  oath: {
    label: 'The Oath',
    title: 'Your oath is sworn',
    text: 'You are signed up. If this were a real game, an invitation to the closed beta would be sent to {email}.',
  },
} satisfies Record<string, Notice>;

export type NoticeId = keyof typeof NOTICES;

const isNotice = (id: string | undefined): id is NoticeId => !!id && id in NOTICES;

let open: (id: NoticeId, opener: HTMLElement | null, email?: string) => void = () => {};

/** Shows a notice; the focus goes back to `opener` when it closes. */
export function openNotice(id: NoticeId, opener: HTMLElement | null, email?: string): void {
  open(id, opener, email);
}

/** Adds the window to the page. Call before initUi(), which draws its frame and button. */
export function initNotice(): void {
  const box = document.createElement('div');
  box.className = 'notice';
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-labelledby', 'notice-title');
  box.setAttribute('aria-describedby', 'notice-text');
  box.innerHTML = `<div class="notice__backdrop"></div>
    <div class="panel notice__card" data-frame="card">
      <span class="notice__sigil" data-ornament="sigil" aria-hidden="true"></span>
      <p class="label notice__label"></p>
      <h2 class="notice__title" id="notice-title"></h2>
      <p class="notice__text" id="notice-text"></p>
      <button class="btn btn--ghost btn--sm notice__close" type="button">Back to the site</button>
    </div>`;
  document.body.append(box);

  const $ = (s: string): HTMLElement => box.querySelector<HTMLElement>(s)!;
  const backdrop = $('.notice__backdrop');
  const card = $('.notice__card');
  const label = $('.notice__label');
  const title = $('.notice__title');
  const text = $('.notice__text');
  const close = $('.notice__close');

  let shown = false;
  let back: HTMLElement | null = null;
  let motion: gsap.core.Timeline | null = null;

  const fill = (notice: Notice, email = ''): void => {
    delete label.dataset.runesText;
    label.textContent = notice.label;
    title.textContent = notice.title;
    const [before = '', after] = notice.text.split('{email}');
    text.textContent = before;
    if (after !== undefined) {
      const mail = document.createElement('span');
      mail.className = 'notice__mail';
      mail.textContent = email;
      text.append(mail, after);
    }
  };

  open = (id, opener, email) => {
    if (shown) return;
    shown = true;
    playSound(id === 'oath' ? 'oath' : 'open');
    back = opener;
    motion?.kill();
    gsap.set(card, { clearProps: 'transform,opacity' });
    fill(NOTICES[id], email);
    box.hidden = false;
    lockScroll(true);
    // The letters are measured before the card is moved.
    const decode = runeDecode(label, { duration: 0.9 });
    motion = gsap
      .timeline({ defaults: { ease: 'oath.out' } })
      .fromTo(backdrop, { opacity: 0 }, { opacity: 1, duration: 0.45, ease: 'power1.out' }, 0)
      .fromTo(card, { opacity: 0, y: 26, scale: 0.975 }, { opacity: 1, y: 0, scale: 1, duration: 0.75 }, 0.05)
      // The sigil is sworn again: the ring closes, the oath goes through it.
      .fromTo(
        box.querySelector('.sigil-draw'),
        { strokeDasharray: 1, strokeDashoffset: 1 },
        { strokeDashoffset: 0, duration: 1.1, ease: 'power2.inOut' },
        0.15,
      )
      .fromTo(box.querySelector('.sigil-oath'), { scaleY: 0 }, { scaleY: 1, transformOrigin: '50% 0%', duration: 0.8 }, 0.6)
      .add(decode, 0.3)
      .fromTo([title, text, close], { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.7, stagger: 0.07 }, 0.3);
    if (env.reducedMotion) motion.progress(1);
    close.focus({ preventScroll: true });
  };

  const hide = (): void => {
    if (!shown) return;
    shown = false;
    playSound('close');
    motion?.kill();
    motion = gsap
      .timeline({
        onComplete: () => {
          box.hidden = true;
          lockScroll(false);
          back?.focus({ preventScroll: true });
        },
      })
      .to(card, { opacity: 0, y: 12, duration: 0.28, ease: 'power2.in' }, 0)
      .to(backdrop, { opacity: 0, duration: 0.35, ease: 'power1.in' }, 0.08);
    if (env.reducedMotion) motion.progress(1);
  };

  close.addEventListener('click', hide);
  backdrop.addEventListener('click', hide);
  // The window has one control, so Tab has nowhere to go.
  document.addEventListener('keydown', (event) => {
    if (!shown) return;
    if (event.key === 'Escape') hide();
    else if (event.key === 'Tab') {
      event.preventDefault();
      close.focus();
    }
  });
  document.addEventListener('click', (event) => {
    const opener = (event.target as Element | null)?.closest<HTMLElement>('[data-notice]');
    const id = opener?.dataset.notice;
    if (opener && isNotice(id)) openNotice(id, opener);
  });
}
