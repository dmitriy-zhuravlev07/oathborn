/**
 * Web fonts, bundled locally through Fontsource (no third-party requests):
 * Marcellus for the logo and titles, Marcellus SC for labels, buttons and
 * navigation, EB Garamond (with italics) for text. Noto Sans Runic is loaded
 * only for the Runic block (rune decode effect).
 */
import '@fontsource/marcellus/latin-400.css';
import '@fontsource/marcellus-sc/latin-400.css';
import '@fontsource-variable/eb-garamond';
import '@fontsource-variable/eb-garamond/wght-italic.css';
import '@fontsource/noto-sans-runic/runic-400.css';

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/**
 * Resolves when the faces used above the fold are ready,
 * or after a timeout, so a slow network never holds the intro back for long.
 */
export function loadFonts(timeoutMs = 2500): Promise<void> {
  const display = cssVar('--font-display');
  const label = cssVar('--font-label');
  const text = cssVar('--font-text');
  const faces = [
    `${cssVar('--fw-display') || 400} 1em ${display}`,
    `${cssVar('--fw-label') || 400} 1em ${label}`,
    `400 1em ${text}`,
    `italic 400 1em ${text}`,
  ];
  const loads = faces.map((face) => document.fonts.load(face));
  loads.push(document.fonts.load('400 1em "Noto Sans Runic"', 'ᚠᚢᚦ'));
  const timeout = new Promise<void>((resolve) => window.setTimeout(resolve, timeoutMs));
  return Promise.race([Promise.allSettled(loads).then(() => undefined), timeout]);
}
