/** Environment flags shared by every module. */

const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
/** The one-column layout; the same query stands in the styles (tokens.css, "Screens"). */
export const STACKED = '(orientation: portrait), (max-width: 1023px) and (min-height: 540px)';
const stackedQuery = window.matchMedia(STACKED);
const finePointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)');

export const env = {
  /** User asked the OS for less motion: no particles, simple reveals. */
  get reducedMotion(): boolean {
    return reducedMotionQuery.matches;
  },
  /** Mouse-like pointer: enables the custom cursor. */
  get finePointer(): boolean {
    return finePointerQuery.matches;
  },
  /** One column: tablets held upright, phones, narrow windows. May change when a device is turned. */
  get stacked(): boolean {
    return stackedQuery.matches;
  },
  /**
   * Can play WebM VP9 with its alpha channel. Safari decodes the WebM but
   * drops the alpha and shows black instead, and so does every browser on
   * an iPhone or iPad: they are all WebKit, whose vendor is Apple.
   */
  get alphaVideo(): boolean {
    return !navigator.vendor.startsWith('Apple') && document.createElement('video').canPlayType('video/webm; codecs="vp9"') !== '';
  },
  /** Device pixel ratio capped for WebGL so 4K and phones stay at 60 fps. */
  get glPixelRatio(): number {
    return Math.min(window.devicePixelRatio || 1, 2);
  },
};

export function onStackedChange(callback: (stacked: boolean) => void): void {
  stackedQuery.addEventListener('change', (event) => callback(event.matches));
}
