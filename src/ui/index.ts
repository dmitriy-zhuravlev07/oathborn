/**
 * Interface entry point: injects shared SVG defs and enhances every
 * interface element inside root. Safe to call again on new content.
 */
import { fillOrnaments, injectDefs } from './ornaments.ts';
import { attachFrames, refreshFrames } from './frame.ts';
import {
  enhanceButtons,
  enhanceChapterNav,
  enhanceGlowPlates,
  enhanceIconButtons,
  enhanceLinkbars,
  enhanceLines,
  enhanceRevealButtons,
  enhanceSeparators,
  enhanceSoundToggles,
} from './controls.ts';

export function initUi(root: ParentNode = document): void {
  injectDefs();
  fillOrnaments(root);
  enhanceButtons(root);
  enhanceRevealButtons(root);
  enhanceIconButtons(root);
  enhanceLines(root);
  enhanceSeparators(root);
  enhanceSoundToggles(root);
  enhanceChapterNav(root);
  enhanceLinkbars(root);
  enhanceGlowPlates(root);
  // Tags are glass plates with pointed ends unless they ask for another shape.
  for (const tag of root.querySelectorAll<HTMLElement>('.tag:not([data-frame])')) tag.dataset.frame = 'point';
  attachFrames(root);

  // Labels change size once the web fonts arrive; refit the frames then.
  void document.fonts.ready.then(() => refreshFrames(root));
}

export { runeDecode } from './rune-text.ts';
export { initCursor } from './cursor.ts';
export { initHeader } from './header.ts';
