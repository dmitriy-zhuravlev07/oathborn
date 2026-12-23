/**
 * Turns a raw animated hero clip into a looping WebM with alpha for the site.
 *
 *   assets-raw/video/V01-warden-loop.mp4  ->  public/video/v01-warden-loop.webm
 *
 * Video services cannot output transparency, and their background is not
 * reliable: given a transparent still as its first and last frame, the clip
 * filled the transparency with black at both ends and drifted to green in
 * between. A plain colour key cannot cut a dark-clad figure out of black, so
 * the matte is built from two sources:
 *
 *  - the still the clip was made from: its alpha, scaled to the clip, is the
 *    exact silhouette at rest;
 *  - a green key, used only on frames whose background is green: it follows
 *    what moves (hair, fur, the cloak's edge) inside the silhouette and a few
 *    pixels past it, so the outline stays the still's and watermarks and
 *    noise further out stay cut away.
 *
 * Frames are blended between the two by how green their background is. The
 * background colour is then unmixed from the edge pixels and green spill is
 * removed, so no fringe is left. The sound track is dropped.
 *
 * Usage: node scripts/process-video.mjs [--dump <dir>]
 *   --dump writes a few processed frames as PNG to check the matte.
 */
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { FFMPEG, FFPROBE } from './lib/tools.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');

const CLIPS = [
  {
    id: 'V01',
    src: 'assets-raw/video/V01-warden-loop.mp4',
    // The still the clip starts and ends on; the site shows it as fallback.
    still: 'assets-raw/images/K53-warden-hero-hd.png',
    out: 'public/video/v01-warden-loop.webm',
    // Matches the still, so the video can lie exactly over the picture.
    size: [1402, 1122],
    // The loop is cut from the green stretch only, where every frame can be
    // keyed: the black frames at both ends are matted by the still's
    // silhouette, which the moving head no longer fits, so hair there pops
    // in and out. The head only returns to the still's pose on those black
    // frames, so a crossfade would ghost; the loop runs forward and back
    // instead, turning at two frames where the motion all but stops. It opens
    // on `from`: he is at rest there and gathers pace by himself. On `to` his
    // topknot is out of sight; anywhere between he would start with a jerk.
    loop: { from: 5, to: 48 },
    // The first frame of the finished clip, for `npm run images`. The site
    // shows it until the clip plays, so the change-over cannot be seen: the
    // clip's hair and face are not quite those of the still it was made from.
    poster: 'assets-raw/images/K54-warden-still.png',
    // Service watermarks, as fractions of the frame: always cut away.
    watermarks: [
      [0, 0, 0.14, 0.13],
      [0.78, 0.92, 1, 1],
    ],
  },
];

/**
 * How far the green key may reach beyond the still's solid silhouette, in
 * clip pixels: room for breathing, not more. The clip's fur and hair tips
 * are softer than the still's and wrapped in a pale band; let further out,
 * that band reads as a grey halo the black frames do not have.
 */
const REACH = 6;
/*
 * The clip is softer than the still: on green, light fur tips and hair melt
 * into the background over a band of several pixels. Keyed loosely, that band
 * turns into a pale grey halo that the black frames (cut by the still) do not
 * have, so it flickers as the background changes. The key is therefore tight:
 * weak coverage is cut, the matte is eroded by a pixel, and edge colours are
 * barely brightened back.
 */
/** Coverage below CLEAR is cut, above SOLID it is opaque. */
const KEY_CLEAR = 0.4;
const KEY_SOLID = 0.95;
/** Matte erosion on keyed frames, in clip pixels. */
const KEY_ERODE = 1;
/** Edge colours are divided by their coverage, but never amplified more than this. */
const MAX_GAIN = 1.25;
/**
 * Frames over which the matte passes between the still's silhouette and the
 * key, at each end of a green stretch. Switching on a single frame makes the
 * outline jump, which flickers at the start and end of the loop; near the
 * ends the pose is the still's, so its silhouette fits there.
 */
const RAMP = 10;

const args = process.argv.slice(2);
const dumpDir = args.includes('--dump') ? args[args.indexOf('--dump') + 1] : null;
const DUMP_FRAMES = new Set([0, 1, 24, 44, 52, 60, 79, 80, 84, 90]);

for (const clip of CLIPS) await processClip(clip);

async function processClip(clip) {
  const src = path.join(ROOT, clip.src);
  if (!fs.existsSync(src)) {
    console.log(`  ?  ${clip.id}: ${clip.src} not found, skipped`);
    return;
  }
  const info = JSON.parse(
    execFileSync(FFPROBE, [
      '-v', 'error', '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height,r_frame_rate', '-of', 'json', src,
    ]).toString(),
  ).streams[0];
  const W = info.width;
  const H = info.height;
  const fps = info.r_frame_rate;
  const t0 = Date.now();

  const masks = await buildMasks(path.join(ROOT, clip.still), W, H);
  const range = clip.loop ? [clip.loop.from, clip.loop.to] : null;
  const [outW, outH] = clip.size;
  const keyWeights = await planKeyWeights(src, W, H, range);
  const marks = clip.watermarks.map(([x0, y0, x1, y1]) => [x0 * W, y0 * H, x1 * W, y1 * H]);

  const out = path.join(ROOT, clip.out);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  if (dumpDir) fs.mkdirSync(dumpDir, { recursive: true });

  const encoder = spawn(FFMPEG, [
    '-y', '-v', 'error',
    '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', clip.loop ? `${outW}x${outH}` : `${W}x${H}`, '-r', fps, '-i', '-',
    '-vf', `scale=${outW}:${outH}:flags=lanczos`,
    '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p',
    '-b:v', '0', '-crf', '30', '-deadline', 'good', '-cpu-used', '1', '-row-mt', '1',
    '-auto-alt-ref', '0', '-an',
    out,
  ], { stdio: ['pipe', 'inherit', 'inherit'] });
  const encoded = new Promise((resolve, reject) =>
    encoder.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`encoder exited with ${code}`)))),
  );
  const write = (buf) =>
    new Promise((resolve) => (encoder.stdin.write(buf) ? resolve() : encoder.stdin.once('drain', resolve)));

  let written = 0;
  let note = '';
  if (clip.loop) {
    // Frames from..to, then back down to from + 1: the turns repeat no frame.
    // Frames are kept at output size for the way back.
    const { from, to } = clip.loop;
    const kept = [];
    let n = 0;
    for await (const frame of readFrames(src, W, H)) {
      const i = n++;
      if (i < from || i > to) continue;
      const rgba = keyFrame(frame, masks, marks, W, H, keyWeights[i] ?? 0);
      if (dumpDir && DUMP_FRAMES.has(i)) await dump(rgba, W, H, path.join(dumpDir, `${clip.id}-${i}.png`));
      kept.push(await sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).resize(outW, outH, { kernel: 'lanczos3' }).raw().toBuffer());
    }
    const order = [...kept, ...kept.slice(1, -1).reverse()];
    for (const f of order) await write(f);
    written = order.length;
    note = ` (frames ${from}-${to} forward and back)`;
  } else {
    // Each frame is held back by one: the last frame is dropped if it repeats
    // the first, or the loop would stutter on it.
    let first = null;
    let last = null;
    let held = null;
    for await (const frame of readFrames(src, W, H)) {
      const rgba = keyFrame(frame, masks, marks, W, H, keyWeights[written] ?? 0);
      if (dumpDir && DUMP_FRAMES.has(written)) await dump(rgba, W, H, path.join(dumpDir, `${clip.id}-${written}.png`));
      if (written === 0) first = frame;
      last = frame;
      if (held) await write(held);
      held = rgba;
      written++;
    }
    if (first && last && meanDiff(first, last, masks.alpha) < 4) {
      written--;
      note = ' (last repeated the first, dropped)';
    } else if (held) await write(held);
  }
  encoder.stdin.end();
  await encoded;
  if (clip.poster) {
    // From the encoded file, so it has the clip's own softness. FFmpeg's
    // native VP9 decoder ignores the alpha: libvpx has to read it.
    execFileSync(FFMPEG, ['-y', '-v', 'error', '-c:v', 'libvpx-vp9', '-i', out, '-frames:v', '1', '-pix_fmt', 'rgba', path.join(ROOT, clip.poster)]);
  }

  const kb = Math.round(fs.statSync(out).size / 1024);
  console.log(
    `  +  ${clip.id}  ${path.basename(clip.src)}  ${W}x${H}, ${written} frames${note}` +
      `  -> ${clip.out}  ${clip.size.join('x')}, ${kb} KB  (${((Date.now() - t0) / 1000).toFixed(1)}s)`,
  );
}

/** The still's alpha and colour at clip size, and the zone the key may reach around it. */
async function buildMasks(stillPath, W, H) {
  const raw = () => ({ raw: { width: W, height: H, channels: 1 } });
  const rgba = await sharp(stillPath).ensureAlpha().resize(W, H, { fit: 'fill' }).raw().toBuffer();
  const alpha = Buffer.alloc(W * H);
  for (let p = 0; p < W * H; p++) alpha[p] = rgba[p * 4 + 3];
  const binary = Buffer.from(alpha.map((a) => (a > 128 ? 255 : 0)));

  const threshold = (buf, t) => Buffer.from(buf.map((v) => (v > t ? 255 : 0)));
  // sharp hands single-channel input back as RGB unless told otherwise.
  const blur = (buf, sigma) => sharp(buf, raw()).blur(sigma).extractChannel(0).raw().toBuffer();

  // Dilate by blurring the silhouette and keeping anything it touches, then feather.
  const reach = await blur(threshold(await blur(binary, REACH / 2), 6), 2);
  return { alpha, rgba, reach };
}

/** Streams decoded RGB frames. */
async function* readFrames(src, W, H) {
  const size = W * H * 3;
  const decoder = spawn(FFMPEG, ['-v', 'error', '-i', src, '-an', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], {
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  let pending = Buffer.alloc(0);
  for await (const chunk of decoder.stdout) {
    pending = pending.length ? Buffer.concat([pending, chunk]) : chunk;
    while (pending.length >= size) {
      yield pending.subarray(0, size);
      pending = pending.subarray(size);
    }
  }
}

/** Mean colour of two strips at the sides, clear of the figure and the watermarks. */
function sampleBackground(frame, W, H) {
  const sum = [0, 0, 0];
  let n = 0;
  for (const x0 of [Math.round(W * 0.02), Math.round(W * 0.93)]) {
    for (let y = Math.round(H * 0.35); y < Math.round(H * 0.55); y += 2) {
      for (let x = x0; x < x0 + Math.round(W * 0.05); x += 2) {
        const i = (y * W + x) * 3;
        sum[0] += frame[i];
        sum[1] += frame[i + 1];
        sum[2] += frame[i + 2];
        n++;
      }
    }
  }
  return sum.map((v) => v / n);
}

/** How far a background is green: none on black, fully on a clean green screen. */
function greenTrust(bg) {
  return Math.min(1, Math.max(0, (bg[1] - Math.max(bg[0], bg[2]) - 30) / 60));
}

/**
 * First pass over the clip: how much each frame's matte comes from the key.
 * It follows the background's greenness, but ramps in and out over RAMP
 * frames from the nearest frame that cannot be keyed (the loop wraps).
 */
async function planKeyWeights(src, W, H, range) {
  const trust = [];
  for await (const frame of readFrames(src, W, H)) trust.push(greenTrust(sampleBackground(frame, W, H)));
  const n = trust.length;
  const [lo, hi] = range ?? [0, n - 1];
  const blocked = trust.map((t, i) => (t === 0 && i >= lo && i <= hi ? i : -1)).filter((i) => i >= 0);
  return trust.map((t, i) => {
    if (!blocked.length) return t;
    const dist = Math.min(...blocked.map((b) => Math.min(Math.abs(i - b), n - Math.abs(i - b))));
    return t * Math.min(1, dist / RAMP);
  });
}

function keyFrame(frame, masks, marks, W, H, weight) {
  const bg = sampleBackground(frame, W, H);
  const green = bg[1] - Math.max(bg[0], bg[2]);
  const trust = greenTrust(bg);

  // Pass 1: the keyed matte, eroded so the soft band around the figure goes.
  let keyedAlpha = null;
  if (trust > 0) {
    keyedAlpha = new Float32Array(W * H);
    for (let p = 0; p < W * H; p++) {
      const i = p * 3;
      const k = frame[i + 1] - Math.max(frame[i], frame[i + 2]);
      const keyed = 1 - Math.min(1, Math.max(0, k / green));
      const shaped = Math.min(1, Math.max(0, (keyed - KEY_CLEAR) / (KEY_SOLID - KEY_CLEAR)));
      keyedAlpha[p] = shaped * (masks.reach[p] / 255);
    }
    for (let n = 0; n < KEY_ERODE; n++) keyedAlpha = erode(keyedAlpha, W, H);
  }

  const out = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = y * W + x;
      const i = p * 3;
      const r = frame[i];
      const g = frame[i + 1];
      const b = frame[i + 2];
      const still = masks.alpha[p] / 255;

      // Coverage: how much of the pixel is figure. On green it is read from
      // how much green is left (a dark figure has none), on black from the still.
      let cover = still;
      let a = still;
      if (keyedAlpha) {
        const keyed = 1 - Math.min(1, Math.max(0, (g - Math.max(r, b)) / green));
        cover = trust * keyed + (1 - trust) * still;
        a = weight * keyedAlpha[p] + (1 - weight) * still;
      }
      for (const [x0, y0, x1, y1] of marks) {
        if (x >= x0 && x < x1 && y >= y0 && y < y1) a = Math.min(a, still);
      }

      // Take the background back out of the edge pixels.
      const keep = 1 - cover;
      const gain = 1 / Math.max(cover, 1 / MAX_GAIN);
      let fr = (r - keep * bg[0]) * gain;
      let fg = (g - keep * bg[1]) * gain;
      let fb = (b - keep * bg[2]) * gain;
      // Green spill: green may not rise above the stronger of red and blue.
      const limit = Math.max(fr, fb);
      if (fg > limit) fg = limit;

      // Where the outline is the still's, so are the edge colours: the clip's
      // own edges differ on black and on green and would flicker at the seams.
      const fromStill = (1 - weight) * Math.min(1, (1 - a) * 4);
      if (fromStill > 0) {
        const q = p * 4;
        fr += (masks.rgba[q] - fr) * fromStill;
        fg += (masks.rgba[q + 1] - fg) * fromStill;
        fb += (masks.rgba[q + 2] - fb) * fromStill;
      }

      const o = p * 4;
      out[o] = clamp(fr);
      out[o + 1] = clamp(fg);
      out[o + 2] = clamp(fb);
      out[o + 3] = clamp(a * 255);
    }
  }
  return out;
}

/** 3x3 minimum: shrinks the matte by one pixel. */
function erode(src, W, H) {
  const dst = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let m = 1;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = Math.min(H - 1, Math.max(0, y + dy));
        for (let dx = -1; dx <= 1; dx++) {
          const v = src[yy * W + Math.min(W - 1, Math.max(0, x + dx))];
          if (v < m) m = v;
        }
      }
      dst[y * W + x] = m;
    }
  }
  return dst;
}

function clamp(v) {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/** Mean per-channel difference between two RGB frames, inside the figure. */
function meanDiff(a, b, alpha) {
  let sum = 0;
  let n = 0;
  for (let p = 0; p < alpha.length; p += 7) {
    if (alpha[p] < 250) continue;
    for (let c = 0; c < 3; c++) sum += Math.abs(a[p * 3 + c] - b[p * 3 + c]);
    n += 3;
  }
  return n ? sum / n : Infinity;
}

function dump(rgba, W, H, file) {
  return sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).png().toFile(file);
}
