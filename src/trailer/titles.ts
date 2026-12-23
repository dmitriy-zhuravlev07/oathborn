/** The words of the trailer and its last card, drawn on a 2D canvas the size of the frame. */
import { ornaments } from '../ui/ornaments.ts';
import { TITLES, type Title } from './script.ts';

const W = 1920;
const H = 1080;
const clamp = (v: number): number => Math.min(1, Math.max(0, v));
const out = (v: number): number => 1 - (1 - clamp(v)) ** 3;

/** Letters come out of the light one after another and leave together. */
function line(g: CanvasRenderingContext2D, title: Title, t: number): number {
  const size = title.size ?? 66;
  const s = t - title.from;
  const left = title.to - t;
  if (s < 0 || left < 0) return 0;
  const gone = clamp(1 - left / 0.45);
  g.font = `400 ${size}px Marcellus`;
  g.textBaseline = 'alphabetic';
  const space = size * 0.028;
  const letters = [...title.text];
  const width = (n: number): number => g.measureText(title.text.slice(0, n)).width + n * space;
  const x = W / 2 - (width(letters.length) - space) / 2;
  letters.forEach((letter, i) => {
    if (letter === ' ') return;
    const k = out((s - i * 0.022) / 0.75);
    if (k <= 0) return;
    const soft = (1 - k) * 9 + gone * 7;
    g.globalAlpha = k * (1 - gone) ** 1.5;
    g.filter = soft > 0.3 ? `blur(${soft.toFixed(2)}px)` : 'none';
    g.fillStyle = '#f8f5f0';
    // The breath of the camera: the line opens a little all the time.
    const spread = 1 + s * 0.0045;
    g.fillText(letter, W / 2 + (x + width(i) - W / 2) * spread, title.y * H + (1 - k) * 10);
  });
  g.filter = 'none';
  g.globalAlpha = 1;
  return out(s / 0.8) * (1 - gone);
}

function parts(): { ring: Path2D; oath: Path2D; spark: Path2D; core: Path2D } {
  const doc = new DOMParser().parseFromString(`<div>${ornaments.sigil()}</div>`, 'text/html');
  const d = (s: string): Path2D => new Path2D(doc.querySelector(s)?.getAttribute('d') ?? '');
  const core = new Path2D();
  core.arc(32, 5.2, 0.7, 0, 7);
  return { ring: d('.sigil-ring'), oath: d('.sigil-oath'), spark: d('.sigil-spark'), core };
}
let sigil: ReturnType<typeof parts> | null = null;

/** The wordmark as on the first screen of the site: the ring closes, the oath goes through it, the name comes out. */
function logo(g: CanvasRenderingContext2D, s: number): void {
  sigil ??= parts();
  const size = 196;
  const y = 560;
  g.font = `400 ${size}px Marcellus`;
  const space = size * 0.1;
  const name = [...'ATHBORN'];
  const widths = name.map((c) => g.measureText(c).width + space);
  const o = size * 1;
  const gap = space - size * 0.1;
  const total = o + gap + widths.reduce((a, b) => a + b, 0) - space - size * 0.1;
  const grow = 1 + 0.012 * s;
  g.save();
  g.translate(W / 2, y);
  g.scale(grow, grow);
  g.translate(-total / 2 - size * 0.02, 0);

  const metal = g.createLinearGradient(0, -size * 0.72, 0, size * 0.04);
  metal.addColorStop(0.1, '#f6f7f9');
  metal.addColorStop(0.55, '#e2e6ec');
  metal.addColorStop(1, '#a8b0bd');

  g.save();
  g.translate(-size * 0.06, -size * 0.84);
  g.scale(o / 64, o / 64);
  const drawn = out(s / 1.5);
  g.save();
  // Both halves of the ring grow from their upper ends.
  g.beginPath();
  for (const start of [42, 222]) {
    const a = ((start - 4) * Math.PI) / 180;
    g.moveTo(32, 32);
    g.arc(32, 32, 40, a, a + drawn * Math.PI * 0.98);
    g.closePath();
  }
  g.clip();
  g.fillStyle = '#f6f7f9';
  g.shadowColor = 'rgba(252,202,160,0.75)';
  g.shadowBlur = 26;
  g.fill(sigil.ring);
  g.restore();
  const oath = out((s - 0.55) / 0.9);
  g.shadowColor = 'rgba(252,202,160,0.9)';
  g.shadowBlur = 22;
  g.save();
  g.beginPath();
  g.rect(0, 0, 64, 8 + 56 * oath);
  g.clip();
  g.fillStyle = '#fff5ec';
  if (oath > 0) g.fill(sigil.oath);
  g.restore();
  g.globalAlpha = clamp((s - 0.45) / 0.4);
  g.fillStyle = '#fff5ec';
  g.fill(sigil.spark);
  g.fill(sigil.core);
  g.restore();

  let x = o + gap + size * 0.01;
  name.forEach((letter, i) => {
    const k = out((s - 0.7 - i * 0.09) / 1.1);
    if (k > 0) {
      g.globalAlpha = k;
      g.filter = k < 0.97 ? `blur(${((1 - k) * 14).toFixed(2)}px)` : 'none';
      g.shadowColor = 'rgba(252,202,160,0.35)';
      g.shadowBlur = 34;
      g.fillStyle = metal;
      g.fillText(letter, x - (1 - k) * 26, 0);
    }
    x += widths[i] ?? 0;
  });
  g.restore();
  g.filter = 'none';
  g.shadowBlur = 0;

  const small = (text: string, font: string, py: number, at: number, color: string, tracking: number): void => {
    const k = out((s - at) / 1);
    if (k <= 0) return;
    g.font = font;
    const all = [...text];
    const w = all.map((c) => g.measureText(c).width + tracking);
    let px = W / 2 - (w.reduce((a, b) => a + b, 0) - tracking) / 2;
    g.globalAlpha = k;
    g.fillStyle = color;
    all.forEach((c, i) => {
      g.fillText(c, px, py + (1 - k) * 10);
      px += w[i] ?? 0;
    });
    g.globalAlpha = 1;
  };
  // A thin line that opens from the middle, as under the titles of the site.
  const rule = out((s - 2) / 1.2) * 300;
  if (rule > 0) {
    const fade = g.createLinearGradient(W / 2 - rule, 0, W / 2 + rule, 0);
    fade.addColorStop(0, 'rgba(252,202,160,0)');
    fade.addColorStop(0.5, 'rgba(252,202,160,0.8)');
    fade.addColorStop(1, 'rgba(252,202,160,0)');
    g.fillStyle = fade;
    g.fillRect(W / 2 - rule, 640, rule * 2, 1.5);
  }
  small('Pre-registration is open', '400 40px "Marcellus SC"', 706, 2.3, '#ffe4cc', 4);
  small('A concept project. Oathborn is not a real game.', '400 27px "EB Garamond Variable"', 1010, 3.4, '#b7bec9', 0.4);
}

/** Draws the words of moment `t`; returns how much the picture under them should darken, and where. */
export function drawTitles(g: CanvasRenderingContext2D, t: number, card: number): { shade: number; y: number } {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, W, H);
  g.shadowColor = 'rgba(0,0,0,0)';
  let shade = 0;
  let y = 0.8;
  for (const title of TITLES) {
    const k = line(g, title, t);
    if (k > shade) [shade, y] = [k, title.y];
  }
  if (card >= 0) logo(g, card);
  return { shade, y };
}
