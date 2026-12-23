/**
 * Tells when an element comes on the screen and when it leaves. A scene that
 * is not seen does not count its frames.
 */
export function onScreenChange(el: Element, callback: (visible: boolean) => void, rootMargin = '0px'): void {
  new IntersectionObserver(
    // Several changes may come at once; only the last one still holds.
    (entries) => callback(entries[entries.length - 1]?.isIntersecting ?? false),
    { rootMargin },
  ).observe(el);
}
