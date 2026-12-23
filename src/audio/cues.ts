/**
 * Sounds at places of a pinned scene: the Crown breaks, a rift opens.
 *
 * The scenes follow the scroll and can stand still or run back; a sound cannot.
 * So a cue is heard once as the reader passes its place going down, and again
 * only after they have gone well back up. A jump over it (a link, the
 * scrollbar, a reload further down) passes in silence.
 */
import { ScrollTrigger } from '../core/gsap.ts';
import { isTravelling } from '../ui/travel.ts';
import type { EffectName } from './effects.ts';
import { playSound } from './sound.ts';

/** Shares of the scene: how far past its place a cue still sounds, and how far back it is set again. */
const LATE = 0.1;
const BACK = 0.06;

/** `at` is the share of the pinned scroll of `root`, as in its timeline. */
export function scrollCues(root: HTMLElement, cues: Array<[at: number, name: EffectName]>): void {
  const state = cues.map(([at, name]) => ({ at, name, passed: false }));
  ScrollTrigger.create({
    trigger: root,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: ({ progress }) => {
      for (const cue of state) {
        if (cue.passed) {
          if (progress < cue.at - BACK) cue.passed = false;
        } else if (progress >= cue.at) {
          cue.passed = true;
          if (progress < cue.at + LATE && !isTravelling()) playSound(cue.name);
        }
      }
    },
  });
}
