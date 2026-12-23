/**
 * Icon sheets: assets-raw/images/I??-*.png → public/img/icons/<name>-a.webp, -b.webp
 * and src/generated/icons.json.
 *
 * Each sheet holds a few flat two-tone glyphs (group I): off-white
 * main shapes and mid-grey secondary shapes, on transparency or black. The
 * sheet is cut into icons along the empty gaps between them (recursive cuts
 * by rows and columns), and each icon is split into two masks: -a for the
 * main shapes, -b for the secondary ones. Both are white with the shape in
 * the alpha, so the site paints them with any colour (CSS mask).
 *
 *   node scripts/process-icons.mjs            new and changed sheets
 *   node scripts/process-icons.mjs --force    all sheets
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const RAW = 'assets-raw/images';
const OUT = 'public/img/icons';
const MANIFEST = 'src/generated/icons.json';
const SIZE = 256;

/** Icon names on each sheet, in reading order (rows top to bottom, left to right). */
const SHEETS = {
  'I01-emblems-a': ['emblem-knight', 'emblem-berserker', 'emblem-assassin', 'emblem-ranger'],
  'I02-emblems-b': ['emblem-arcanist', 'emblem-summoner', 'emblem-oracle', 'emblem-bard'],
  'I03-roles': ['role-tank', 'role-melee', 'role-ranged', 'role-magic', 'role-healer', 'role-support', 'role-pets'],
  'I11-skills-knight': ['skill-knight-1', 'skill-knight-2', 'skill-knight-3'],
  'I12-skills-berserker': ['skill-berserker-1', 'skill-berserker-2', 'skill-berserker-3'],
  'I13-skills-assassin': ['skill-assassin-1', 'skill-assassin-2', 'skill-assassin-3'],
  'I14-skills-ranger': ['skill-ranger-1', 'skill-ranger-2', 'skill-ranger-3'],
  'I15-skills-arcanist': ['skill-arcanist-1', 'skill-arcanist-2', 'skill-arcanist-3'],
  'I16-skills-summoner': ['skill-summoner-1', 'skill-summoner-2', 'skill-summoner-3'],
  'I17-skills-oracle': ['skill-oracle-1', 'skill-oracle-2', 'skill-oracle-3'],
  'I18-skills-bard': ['skill-bard-1', 'skill-bard-2', 'skill-bard-3'],
};

const force = process.argv.includes('--force');
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Brightness of each pixel as it would look on black (0..255). */
function brightness(data, width, height) {
  const v = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const r = data[i * 4] ?? 0;
    const g = data[i * 4 + 1] ?? 0;
    const b = data[i * 4 + 2] ?? 0;
    const a = (data[i * 4 + 3] ?? 255) / 255;
    v[i] = (0.2126 * r + 0.7152 * g + 0.0722 * b) * a;
  }
  return v;
}

/** Splits a box along empty runs of rows or columns, recursively. */
function cut(ink, width, box, minGap, depth = 0) {
  const tryAxis = (rows) => {
    const [x0, y0, x1, y1] = box;
    const n = rows ? y1 - y0 : x1 - x0;
    const filled = new Uint8Array(n);
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        if (ink[y * width + x]) filled[rows ? y - y0 : x - x0] = 1;
      }
    }
    const runs = [];
    let start = -1;
    let gap = 0;
    for (let i = 0; i < n; i++) {
      if (filled[i]) {
        if (start < 0) start = i;
        else if (gap > 0 && gap < minGap) {
          /* a narrow gap inside a shape: keep going */
        } else if (gap >= minGap) {
          runs.push([start, i - gap]);
          start = i;
        }
        gap = 0;
      } else if (start >= 0) {
        gap++;
      }
    }
    if (start >= 0) runs.push([start, n - gap]);
    return runs.map(([a, b]) => (rows ? [x0, y0 + a, x1, y0 + b] : [x0 + a, y0, x0 + b, y1]));
  };
  for (const rows of depth % 2 === 0 ? [true, false] : [false, true]) {
    const parts = tryAxis(rows);
    if (parts.length > 1) return parts.flatMap((p) => cut(ink, width, p, minGap, depth + 1));
  }
  // No gap on either axis: trim to the ink and stop.
  const r = tryAxis(true)[0];
  const c = tryAxis(false)[0];
  return r && c ? [[c[0], r[1], c[2], r[3]]] : [box];
}

async function processSheet(file, names) {
  const { data, info } = await sharp(join(RAW, `${file}.png`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const v = brightness(data, width, height);
  const ink = new Uint8Array(width * height);
  for (let i = 0; i < v.length; i++) ink[i] = (v[i] ?? 0) > 78 ? 1 : 0;

  const minGap = Math.round(Math.min(width, height) * 0.025);
  const minArea = width * height * 0.002;
  const boxes = cut(ink, width, [0, 0, width, height], minGap)
    .filter(([x0, y0, x1, y1]) => (x1 - x0) * (y1 - y0) > minArea)
    // Reading order: rows by the centre line, then left to right.
    .map((b) => ({ b, cy: (b[1] + b[3]) / 2, cx: (b[0] + b[2]) / 2, h: b[3] - b[1] }))
    .sort((p, q) => (Math.abs(p.cy - q.cy) < Math.max(p.h, q.h) * 0.5 ? p.cx - q.cx : p.cy - q.cy))
    .map((p) => p.b);

  if (boxes.length !== names.length) {
    console.warn(`  ${file}: found ${boxes.length} icons, expected ${names.length}; skipped`);
    return [];
  }

  const out = [];
  for (let k = 0; k < boxes.length; k++) {
    const [x0, y0, x1, y1] = boxes[k];
    const w = x1 - x0;
    const h = y1 - y0;
    const side = Math.ceil(Math.max(w, h) * 1.08);
    const ox = Math.round(x0 - (side - w) / 2);
    const oy = Math.round(y0 - (side - h) / 2);
    const a = Buffer.alloc(side * side * 4);
    const b = Buffer.alloc(side * side * 4);
    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) {
        const sx = ox + x;
        const sy = oy + y;
        const o = (y * side + x) * 4;
        a.fill(255, o, o + 3);
        b.fill(255, o, o + 3);
        // Only ink inside this icon's box: neighbours' haze stays out.
        if (sx < x0 || sy < y0 || sx >= x1 || sy >= y1) continue;
        const val = v[sy * width + sx] ?? 0;
        const main = smooth(165, 210, val);
        const second = smooth(78, 108, val) * (1 - main);
        a[o + 3] = Math.round(main * 255);
        b[o + 3] = Math.round(second * 255);
      }
    }
    const name = names[k];
    for (const [layer, buf] of [
      ['a', a],
      ['b', b],
    ]) {
      await sharp(buf, { raw: { width: side, height: side, channels: 4 } })
        .resize(SIZE, SIZE, { kernel: 'lanczos3' })
        .webp({ lossless: true, alphaQuality: 100 })
        .toFile(join(OUT, `${name}-${layer}.webp`));
    }
    out.push(name);
  }
  return out;
}

mkdirSync(OUT, { recursive: true });
const manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : { sheets: {}, icons: [] };
const icons = new Set(manifest.icons ?? []);
for (const [file, names] of Object.entries(SHEETS)) {
  const path = join(RAW, `${file}.png`);
  if (!existsSync(path)) continue;
  const hash = createHash('sha1').update(readFileSync(path)).digest('hex').slice(0, 12);
  if (!force && manifest.sheets?.[file] === hash && names.every((n) => icons.has(n))) continue;
  const done = await processSheet(file, names);
  if (done.length) {
    manifest.sheets[file] = hash;
    done.forEach((n) => icons.add(n));
    console.log(`  ${file}: ${done.length} icons`);
  }
}
manifest.icons = [...icons].sort();
writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`icons: ${manifest.icons.length}`);
