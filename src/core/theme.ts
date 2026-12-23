/**
 * Palette colours for shaders. The palette (Pewter & Dawn) and the type
 * (Marcellus) are fixed in tokens.css; shaders read colours through
 * themeColor().
 */

let probe: HTMLElement | null = null;

/** Reads a palette colour (a CSS custom property) as 0..1 sRGB components. */
export function themeColor(name: string): [number, number, number] {
  if (!probe) {
    probe = document.createElement('i');
    probe.style.cssText = 'position:absolute;width:0;height:0;visibility:hidden';
    document.body.append(probe);
  }
  probe.style.color = `var(${name})`;
  const match = getComputedStyle(probe).color.match(/[\d.]+/g);
  if (!match || match.length < 3) return [1, 1, 1];
  return [Number(match[0]) / 255, Number(match[1]) / 255, Number(match[2]) / 255];
}
