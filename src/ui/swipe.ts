/**
 * A swipe to the left (1) or to the right (-1) over an element. The page keeps
 * the vertical ones (touch-action in the styles): a scroll ends in pointercancel.
 */
export function onSwipe(el: HTMLElement | null, isFree: (event: PointerEvent) => boolean, callback: (direction: 1 | -1) => void): void {
  let from: { x: number; y: number } | null = null;
  el?.addEventListener('pointerdown', (event) => {
    from = event.pointerType !== 'mouse' && isFree(event) ? { x: event.clientX, y: event.clientY } : null;
  });
  el?.addEventListener('pointercancel', () => {
    from = null;
  });
  el?.addEventListener('pointerup', (event) => {
    if (!from) return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    from = null;
    if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.4) callback(dx < 0 ? 1 : -1);
  });
}
