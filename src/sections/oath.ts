/**
 * Chapter IX, The Oath: pre-registration.
 *
 * The Field of Oaths at sunrise behind the stage (E12); as the chapter comes in, the light of the page turns from the
 * Void back to the gold of the sun.
 *
 * Under the title stand the rewards. The ones already unlocked float over a
 * line of light each; the next one has a card of its own with the number of
 * players signed up and how far it is to the goal. The number is a fact, so it
 * does not run with the scroll: the rewards arrive once, and the bar fills once.
 *
 * The form sends nothing and keeps nothing: it is checked here (an email and
 * at least one platform) and answers with a notice (src/ui/notice.ts).
 */
import { gsap, ScrollTrigger } from '../core/gsap.ts';
import { arrive, SEEN } from '../core/arrive.ts';
import { env } from '../core/env.ts';
import { setLight } from '../core/light.ts';
import { openNotice } from '../ui/notice.ts';
import { initChapterLabel } from '../ui/chapter-label.ts';

interface Reward {
  goal: number;
  label: string;
  name: string;
  text: string;
  /** Picture ID. */
  image: string;
}

const REWARDS: Reward[] = [
  { goal: 250_000, label: '250K', name: 'Shard of the Crown', text: 'An amulet set with a fragment of the Sunfire Crown.', image: 'R04' },
  { goal: 500_000, label: '500K', name: 'Mantle of the Last King', text: 'A replica of the royal mantle worn by the High King.', image: 'R02' },
  { goal: 1_000_000, label: '1M', name: 'Oathkeeper', text: 'A greatsword with a winged crossguard, for every class that can wield it.', image: 'R01' },
  { goal: 2_000_000, label: '2M', name: 'Sunmane', text: 'A white-and-gold griffin mount, available from your first day in Aurelis.', image: 'R03' },
];

/** Players signed up. */
const SIGNED = 1_284_511;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const format = (n: number): string => Math.round(n).toLocaleString('en-US');

const NEXT = REWARDS.find((r) => r.goal > SIGNED) ?? REWARDS[REWARDS.length - 1]!;

/** The rewards. Runs before the interface is enhanced. */
export function renderOath(root: HTMLElement): void {
  const rewards = root.querySelector('.oath__rewards');
  if (!rewards) return;
  const unlocked = REWARDS.filter((r) => r.goal <= SIGNED)
    .map(
      (r) => `<li class="reward">
        <div class="reward__art" data-image="${r.image}" data-sizes="13rem" data-alt=""></div>
        <span class="reward__base" aria-hidden="true"></span>
        <p class="label reward__state"><b>${r.label}</b>Unlocked</p>
        <h3 class="reward__name">${r.name}</h3>
        <p class="reward__text">${r.text}</p>
      </li>`,
    )
    .join('');
  rewards.innerHTML = `<ul class="oath__unlocked">${unlocked}</ul>
    <article class="panel next" data-frame="card">
      <div class="next__copy">
        <p class="label next__label">Next reward</p>
        <h3 class="next__name">${NEXT.name}</h3>
        <p class="reward__text">${NEXT.text}</p>
      </div>
      <div class="next__art" data-image="${NEXT.image}" data-sizes="20rem" data-alt=""></div>
      <div class="next__goal">
        <p class="next__count"><b class="next__num">${format(SIGNED)}</b><span class="label">Pre-registered</span></p>
        <p class="label next__target">${format(NEXT.goal)}</p>
        <div class="next__bar" aria-hidden="true" style="--fill: ${Math.min(1, SIGNED / NEXT.goal).toFixed(4)}"><i class="next__fill"></i></div>
      </div>
    </article>`;
}

export function initOath(root: HTMLElement): void {
  const $ = <T extends Element = HTMLElement>(s: string): T | null => root.querySelector<T>(s);
  const $$ = <T extends Element = HTMLElement>(s: string): T[] => [...root.querySelectorAll<T>(s)];
  const reduced = env.reducedMotion;

  // ── The light turns back to gold ─────────────────────────────────────
  ScrollTrigger.create({
    trigger: root,
    start: 'top bottom',
    end: 'top 25%',
    onUpdate: (self) => setLight(1 - self.progress),
  });

  // ── The picture drifts behind ───────────────────────────────────────────
  const img = $('.oath__img');
  if (img && !reduced) {
    gsap.fromTo(
      img,
      { yPercent: -5 },
      { yPercent: 5, ease: 'none', scrollTrigger: { trigger: root, start: 'top bottom', end: 'bottom top', scrub: true } },
    );
  }

  // ── The rewards arrive once ──────────────────────────────────────────
  const countEl = $('.next__num');
  if (!reduced) {
    arrive($$('.oath__title, .oath__intro'));
    const base = $$('.reward__base');
    const copy = $$('.reward__state, .reward__name, .oath__unlocked .reward__text');
    gsap
      .timeline({ defaults: { ease: 'oath.out' }, scrollTrigger: { trigger: '.oath__rewards', start: SEEN, once: true } })
      // Opacity only: a scaled glow is drawn anew at every step.
      .from(base, { opacity: 0, duration: 1.2, stagger: 0.14, ease: 'power1.out' }, 0)
      .from($$('.reward__art'), { opacity: 0, y: 36, duration: 1.1, stagger: 0.14 }, 0.1)
      .from(copy, { opacity: 0, y: 14, duration: 0.8, stagger: 0.04 }, 0.3)
      .from('.next', { opacity: 0, y: 30, duration: 1.1 }, 0.3)
      .from('.next__art', { opacity: 0, x: 40, duration: 1.3 }, 0.5)
      .from('.next__fill', { scaleX: 0, duration: 1.6, ease: 'power3.inOut' }, 0.7);
    arrive($$('.oath__form'), { y: 40, duration: 1.1 });
  }

  initChapterLabel(root, 'oath');

  // ── The form ──────────────────────────────────────────────────────────
  const form = $<HTMLFormElement>('.oath__form');
  const email = form?.querySelector<HTMLInputElement>('input[type="email"]') ?? null;
  const emailField = email?.closest('.field') ?? null;
  const emailError = $('#oath-email-error');
  const platformError = $('#oath-platform-error');
  const platforms = form ? [...form.querySelectorAll<HTMLInputElement>('input[name="platform"]')] : [];
  if (!form || !email) return;

  const setError = (el: HTMLElement | null, message: string): void => {
    if (el) el.textContent = message;
  };
  email.addEventListener('input', () => {
    emailField?.classList.remove('is-invalid');
    email.removeAttribute('aria-invalid');
    setError(emailError, '');
  });
  platforms.forEach((p) => p.addEventListener('change', () => setError(platformError, '')));

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const okEmail = EMAIL.test(email.value.trim());
    const okPlatform = platforms.some((p) => p.checked);
    emailField?.classList.toggle('is-invalid', !okEmail);
    if (okEmail) email.removeAttribute('aria-invalid');
    else email.setAttribute('aria-invalid', 'true');
    setError(emailError, okEmail ? '' : 'Please enter a valid email address.');
    setError(platformError, okPlatform ? '' : 'Please choose at least one platform.');
    if (!okEmail) {
      email.focus();
      return;
    }
    if (!okPlatform) {
      platforms[0]?.focus();
      return;
    }

    // Sworn: nothing is sent; the notice answers, and the form is clean again.
    if (countEl) countEl.textContent = format(SIGNED + 1);
    openNotice('oath', form.querySelector<HTMLElement>('.oath__submit'), email.value.trim());
    form.reset();
  });
}
