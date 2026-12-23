#!/usr/bin/env node
/**
 * Turns raw generations from assets-raw/images into web images in public/img
 * and writes src/generated/images.json, which the site reads to build srcsets.
 *
 * Usage:
 *   npm run images                    process new or changed images
 *   npm run images -- --force         reprocess everything
 *   npm run images -- --only C01,E01  only these IDs
 *   npm run images -- --src <dir> --out <dir> --manifest <file>   (for testing)
 *
 * Source files are named by their ID: C01-knight.png, E01-sunspire.png ...
 * Variants with a one-letter suffix (C01-knight-b.png) are ignored.
 * Icon sheets (I..) are skipped here: they need slicing and a two-tone split,
 * which is a separate step.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Bump when the processing settings change, so every image is rebuilt. */
const PIPELINE_VERSION = 3;

const SOURCE_EXTENSIONS = new Set(['.png', '.webp', '.jpg', '.jpeg']);
const NAME_PATTERN = /^([A-Z]\d{2})-([a-z0-9]+(?:-[a-z0-9]+)*)$/;
const VARIANT_PATTERN = /-[a-z]$/;

/** Sketches of the hero and pictures no scene shows: kept as sources, not made into files of the site. */
const NOT_ON_SITE = new Set(['C09', 'E07', 'E08', 'K11', 'K12', 'K13', 'K21', 'K22', 'K23', 'K31', 'K32', 'K33', 'K41', 'K42', 'K43', 'K44', 'K51', 'K52', 'K53']);

/**
 * Output profiles. Quality is set so faces and hair keep their texture: at
 * the earlier AVIF 55-62 fine strands and skin went soft. Widths above the source width are dropped (no upscaling);
 * if the source is narrower than every width, its own width is used.
 */
const PROFILES = {
  // Heroes, golem, Titan: 2:3 on transparent background.
  character: { widths: [480, 768, 1024, 1536], alpha: true, avif: 82, webp: 90 },
  // Full-screen regions, scenes, map, Hollow King face: 3:2 opaque.
  scene: { widths: [640, 1024, 1536, 2048, 2560], alpha: false, avif: 76, webp: 88 },
  // Quiet backgrounds of the chapters: shown dim, so they can be lighter files.
  ground: { widths: [1024, 1536, 2048, 2560], alpha: false, avif: 66, webp: 80 },
  // Transparent full-width layers (foreground rocks, hero key art cut-outs).
  overlay: { widths: [640, 1024, 1536, 2048, 2560], alpha: true, avif: 82, webp: 90 },
  // Crown, crests, rewards: 1:1 on transparent background.
  object: { widths: [256, 512, 1024], alpha: true, avif: 82, webp: 90 },
};

function profileFor(id) {
  if (id === 'T02') return 'scene';
  switch (id[0]) {
    case 'C':
    case 'T':
      return 'character';
    case 'E':
    case 'S':
    case 'M':
      return 'scene';
    case 'G':
      return 'ground';
    case 'O':
    case 'H':
    case 'R':
      return 'object';
    // Hero key art: K<variant><layer>, layer 1 scene, 2 background, 3 and 4 hero cut-outs.
    case 'K':
      return id[2] >= '3' ? 'overlay' : 'scene';
    default:
      return null;
  }
}

function parseArgs(argv) {
  const args = { force: false, only: null, src: null, out: null, manifest: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--force') args.force = true;
    else if (arg === '--only') args.only = new Set(argv[++i].split(',').map((s) => s.trim().toUpperCase()));
    else if (arg === '--src') args.src = argv[++i];
    else if (arg === '--out') args.out = argv[++i];
    else if (arg === '--manifest') args.manifest = argv[++i];
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return args;
}

async function readManifest(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return {};
  }
}

/** Collects valid sources by ID, warning about everything that is skipped. */
async function collectSources(srcDir) {
  const sources = new Map();
  const skipped = [];
  if (!existsSync(srcDir)) return { sources, skipped };

  const files = (await readdir(srcDir)).sort();
  for (const file of files) {
    const ext = path.extname(file).toLowerCase();
    if (!SOURCE_EXTENSIONS.has(ext)) continue;

    const stem = path.basename(file, path.extname(file));
    const match = NAME_PATTERN.exec(stem);
    if (!match) {
      skipped.push(`${file}: name does not follow "ID-name"`);
      continue;
    }
    const [, id] = match;
    // Checked before variants: sheet names like I01-emblems-a end in a letter too.
    if (id.startsWith('I')) {
      skipped.push(`${file}: icon sheet, processed by the icon step`);
      continue;
    }
    if (NOT_ON_SITE.has(id)) continue;
    if (VARIANT_PATTERN.test(stem)) continue; // C01-knight-b.png: an unpicked variant

    const profile = profileFor(id);
    if (!profile) {
      skipped.push(`${file}: unknown asset group "${id[0]}"`);
      continue;
    }
    if (sources.has(id)) {
      skipped.push(`${file}: duplicate of ${sources.get(id).file}, ignored`);
      continue;
    }
    sources.set(id, { id, file, stem: stem.toLowerCase(), profile, path: path.join(srcDir, file) });
  }
  return { sources, skipped };
}

function pickWidths(profileWidths, sourceWidth) {
  const widths = profileWidths.filter((w) => w <= sourceWidth);
  if (widths.length === 0 || widths[widths.length - 1] < sourceWidth * 0.9) {
    // Keep the full source resolution as the largest size.
    widths.push(sourceWidth);
  }
  return [...new Set(widths)].sort((a, b) => a - b);
}

/** Removes outputs of one asset from the output folder (all sizes and formats). */
async function removeOutputs(outDir, stem, keep = new Set()) {
  if (!existsSync(outDir)) return;
  const pattern = new RegExp(`^${stem}-\\d+\\.(avif|webp)$`);
  for (const file of await readdir(outDir)) {
    if (pattern.test(file) && !keep.has(file)) await unlink(path.join(outDir, file));
  }
}

/**
 * The sources have "solid" pixels with alpha 252–254 and the background with
 * alpha 0–3, so heroes come out about 1% see-through and leave faint dirt on the
 * background. Alpha at or above ALPHA_SOLID becomes 255, at or below ALPHA_CLEAR
 * becomes 0, and soft edges in between are stretched linearly to stay smooth.
 */
const ALPHA_CLEAR = 3;
const ALPHA_SOLID = 248;

async function cleanAlpha(input) {
  const { data, info } = await sharp(input)
    .rotate()
    .toColorspace('srgb')
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  let maxAlpha = 0;
  const range = ALPHA_SOLID - ALPHA_CLEAR;
  for (let i = 3; i < data.length; i += 4) {
    const a = data[i];
    if (a > maxAlpha) maxAlpha = a;
    data[i] = a >= ALPHA_SOLID ? 255 : a <= ALPHA_CLEAR ? 0 : Math.round(((a - ALPHA_CLEAR) * 255) / range);
  }

  const buffer = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .png({ compressionLevel: 1 })
    .toBuffer();
  return { buffer, maxAlpha };
}

function hashSource(input, profile) {
  return createHash('sha1').update(input).update(`v${PIPELINE_VERSION}:${profile}`).digest('hex');
}

async function processImage(source, input, hash, outDir) {
  const settings = PROFILES[source.profile];
  const meta = await sharp(input, { failOn: 'error' }).metadata();
  const sourceWidth = meta.width;
  const sourceHeight = meta.height;
  const hasAlpha = Boolean(meta.hasAlpha);
  const warnings = [];

  if (settings.alpha && !hasAlpha) {
    warnings.push('expected a transparent background, but the image has no alpha channel');
  }

  // Transparent images get their alpha snapped first (see cleanAlpha); the result is
  // kept as a lossless PNG buffer and every size is cut from it.
  let base = input;
  if (settings.alpha && hasAlpha) {
    const cleaned = await cleanAlpha(input);
    base = cleaned.buffer;
    if (cleaned.maxAlpha < 255) {
      warnings.push(`alpha never reached 255 (max ${cleaned.maxAlpha}), solid areas were made fully opaque`);
    }
  }

  const prepare = () => {
    let img = sharp(base).rotate().toColorspace('srgb');
    if (!settings.alpha && hasAlpha) img = img.flatten({ background: '#000000' });
    return img;
  };

  const widths = pickWidths(settings.widths, sourceWidth);
  const written = new Set();

  for (const width of widths) {
    const resized = () => prepare().resize({ width, kernel: 'lanczos3', withoutEnlargement: true });
    const avifName = `${source.stem}-${width}.avif`;
    const webpName = `${source.stem}-${width}.webp`;
    await Promise.all([
      resized()
        .avif({ quality: settings.avif, effort: 5, chromaSubsampling: '4:4:4' })
        .toFile(path.join(outDir, avifName)),
      resized()
        .webp({ quality: settings.webp, alphaQuality: 90, effort: 5, smartSubsample: true })
        .toFile(path.join(outDir, webpName)),
    ]);
    written.add(avifName).add(webpName);
  }
  await removeOutputs(outDir, source.stem, written);

  // Tiny blurred preview, shown while the real image loads.
  const lqipBuffer = await prepare().resize({ width: 24 }).webp({ quality: 45, alphaQuality: 60 }).toBuffer();

  return {
    entry: {
      file: source.stem,
      source: source.file,
      profile: source.profile,
      width: sourceWidth,
      height: sourceHeight,
      alpha: settings.alpha && hasAlpha,
      widths,
      formats: ['avif', 'webp'],
      lqip: `data:image/webp;base64,${lqipBuffer.toString('base64')}`,
      hash,
    },
    warnings,
  };
}

function isUpToDate(entry, hash, outDir) {
  if (!entry || entry.hash !== hash) return false;
  return entry.widths.every((w) =>
    entry.formats.every((format) => existsSync(path.join(outDir, `${entry.file}-${w}.${format}`))),
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const srcDir = path.resolve(ROOT, args.src ?? 'assets-raw/images');
  const outDir = path.resolve(ROOT, args.out ?? 'public/img');
  const manifestFile = path.resolve(ROOT, args.manifest ?? 'src/generated/images.json');

  await mkdir(outDir, { recursive: true });
  await mkdir(path.dirname(manifestFile), { recursive: true });

  const previous = await readManifest(manifestFile);
  const { sources, skipped } = await collectSources(srcDir);
  // Without its sources the site would lose every picture below.
  if (sources.size === 0) throw new Error(`No source images in ${srcDir}: nothing was changed.`);
  const manifest = {};
  const report = [];

  for (const [id, source] of sources) {
    const old = previous[id];
    const selected = !args.only || args.only.has(id);

    if (!selected) {
      if (old) manifest[id] = old;
      continue;
    }

    const input = await readFile(source.path);
    const hash = hashSource(input, source.profile);
    if (!args.force && isUpToDate(old, hash, outDir)) {
      manifest[id] = old;
      report.push(`  =  ${id}  ${source.file}  (unchanged)`);
      continue;
    }

    const started = performance.now();
    const { entry, warnings } = await processImage(source, input, hash, outDir);
    manifest[id] = entry;
    const seconds = ((performance.now() - started) / 1000).toFixed(1);
    report.push(`  +  ${id}  ${source.file}  ${entry.width}x${entry.height}  -> ${entry.widths.join(', ')}  (${seconds}s)`);
    for (const warning of warnings) report.push(`     ! ${id}: ${warning}`);
  }

  // Sources that disappeared: drop their outputs and manifest entries.
  for (const [id, old] of Object.entries(previous)) {
    if (!sources.has(id)) {
      await removeOutputs(outDir, old.file);
      report.push(`  -  ${id}  ${old.source}  (no longer a source, outputs deleted)`);
    }
  }

  const sorted = Object.fromEntries(Object.keys(manifest).sort().map((id) => [id, manifest[id]]));
  await writeFile(manifestFile, `${JSON.stringify(sorted, null, 2)}\n`);

  console.log(`Images: ${path.relative(ROOT, srcDir)} -> ${path.relative(ROOT, outDir)}`);
  for (const line of report) console.log(line);
  for (const line of skipped) console.log(`  ?  ${line}`);
  console.log(`Manifest: ${path.relative(ROOT, manifestFile)} (${Object.keys(sorted).length} images)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
