/**
 * Where the WebGL canvas lies on a touch screen.
 *
 * With a mouse the page is scrolled by our own code (Lenis), in the same frame
 * as the canvas is drawn, so a canvas fixed to the screen always meets its
 * slots. A finger is different: the browser moves the page by itself, a frame
 * or more ahead of any script, and everything drawn on a fixed canvas trails
 * behind the page and slides over its neighbours.
 *
 * So on touch the canvas lies in the page, in a box (the dock) as tall as the
 * scene it draws, and sticks to the top of the screen inside it. The browser
 * then carries it exactly as it carries the scene: along with a strip of cards,
 * still while a pinned scene holds, away when that lets go. A late frame no
 * longer moves anything.
 *
 * A layer names what it moves with (`anchor` in stage.ts). While layers of two
 * places are on screen, the canvas is laid over the screen anew on every frame,
 * a little low: what comes up from below is then drawn before it shows, and a
 * late frame does not cut it off.
 */

/** How low the canvas is laid then, at most: a share of its height. */
const LEAD = 0.2;

/** Where the top of the canvas is on the screen; 0 while it is fixed. */
let originTop = 0;
/** The same, but only while the canvas is laid anew on every frame. */
let leadTop = 0;

/** The box of a slot on the canvas: left, top, width, height in CSS pixels. */
export function slotBox(slot: Element): [left: number, top: number, width: number, height: number] {
  const r = slot.getBoundingClientRect();
  return [r.left, r.top - originTop, r.width, r.height];
}

/** How far down the screen the canvas starts, for a layer that covers the screen and has no slot. */
export const screenLead = (): number => leadTop;

export interface Dock {
  /** Lays the canvas for the layers about to be drawn; `undefined` stands for the screen itself. */
  place(anchors: Set<Element | undefined>, height: number): void;
  /** Back to the screen, when there is nothing to draw. */
  rest(): void;
}

/** Puts the canvas in a dock, in the same place of the page. */
export function createDock(canvas: HTMLCanvasElement): Dock {
  const box = document.createElement('div');
  box.className = 'gl-dock';
  canvas.replaceWith(box);
  box.append(canvas);

  /** The dock as last written; null while it is fixed to the screen. */
  let laid: { top: number; height: number } | null = null;
  let last: { anchor: Element; top: number; scroll: number } | null = null;
  /** The anchor stands still on the screen while the page moves under it. */
  let held = false;

  const fix = (): void => {
    originTop = 0;
    leadTop = 0;
    if (!laid) return;
    laid = null;
    box.classList.remove('is-laid');
    box.removeAttribute('style');
  };

  const lay = (top: number, height: number): void => {
    if (!laid || Math.abs(laid.top - top) > 0.5 || Math.abs(laid.height - height) > 0.5) {
      if (!laid) box.classList.add('is-laid');
      laid = { top, height };
      box.style.top = `${top}px`;
      box.style.height = `${height}px`;
    }
    originTop = canvas.getBoundingClientRect().top;
    leadTop = 0;
  };

  return {
    rest: fix,
    place(anchors, height) {
      const [anchor] = anchors;
      if (anchors.size === 1 && !anchor) {
        fix();
        return;
      }
      const scroll = window.scrollY;
      // The dock must not reach past the end of the page, or it would make it longer.
      const end = document.body.getBoundingClientRect().bottom + scroll - height;
      const within = (top: number): number => Math.max(0, Math.min(end, top));
      if (anchors.size > 1 || !anchor) {
        last = null;
        // The scene coming up, from the top of the screen: no lead as it starts to show, none when it has arrived.
        const next = Math.max(...[...anchors].map((el) => el?.getBoundingClientRect().top ?? 0));
        lay(within(scroll + Math.max(0, Math.min(height * LEAD, next, height - next))), height);
        leadTop = originTop;
        return;
      }

      const r = anchor.getBoundingClientRect();
      if (last?.anchor !== anchor) held = false;
      else if (Math.abs(scroll - last.scroll) > 1) held = Math.abs(r.top - last.top) < 0.5;
      last = { anchor, top: r.top, scroll };
      if (held) fix();
      else if (r.height >= height) lay(r.top + scroll, r.height);
      else lay(within(r.top + scroll - (height - r.height) / 2), height);
    },
  };
}
