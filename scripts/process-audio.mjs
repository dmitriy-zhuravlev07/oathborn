/**
 * Joins the two pieces of music into one seamless, even loop for the site.
 *
 *   assets-raw/audio/music/light-01.mp3 + void-01.mp3  ->  public/audio/music.webm, music.mp3
 *   and src/generated/audio.json: the length of the loop and its margin
 *
 *  1. Join. The pieces stand in a ring: each goes over into the next in a long
 *     crossfade, the last one into the first. They fade where both play the
 *     same notes, so it sounds like one composition that darkens and clears.
 *  2. Level. The swells are too wide for a background. A slow gain, round
 *     the loop, takes out part of them; it is far slower than a note, so
 *     nothing is heard to pump. Then the loop is set to LOUDNESS.
 *  3. Margin. Encoders add silence at the start of a file, each its own
 *     amount, which would leave a gap in the loop. So the file holds the loop
 *     with a second of itself repeated before and after it, and the player
 *     (src/audio/sound.ts) loops a stretch of exactly one loop length inside:
 *     wherever that stretch falls, its ends meet.
 *
 * Usage: npm run audio [-- --wav <dir>]
 *   --wav also writes the finished loop as WAV, to listen to or measure.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { FFMPEG } from './lib/tools.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'public/audio');
const RATE = 48000;

/**
 * In playing order. `from` and `to` are seconds of the track and include the
 * crossfades at both ends. They were found by comparing the notes of the two
 * tracks (the pitch classes over every 12 seconds): the end of Light and the
 * opening of Void agree almost fully (0.89 of 1), the way back is the best
 * there is (0.74), right before Void falls nearly silent for 20 seconds.
 */
const PARTS = [
  { src: 'assets-raw/audio/music/light-01.mp3', from: 5.7, to: 192.1 },
  { src: 'assets-raw/audio/music/void-01.mp3', from: 0.3, to: 119.2 },
];

/** Seconds of each crossfade. */
const FADE = 12;
/** Seconds of the loop repeated on each side of it in the file. */
const MARGIN = 1;
/** Integrated loudness of a finished loop, LUFS. */
const LOUDNESS = -18;
/** The slow gain: its window in seconds, the share of a swell it takes out, its limit in dB. */
const RIDE = { window: 6, share: 0.8, limit: 9 };

const db = (x) => 10 * Math.log10(x);
const gain = (d) => 10 ** (d / 20);

/** Decodes to two channels of floats. */
function decode(file) {
  const raw = execFileSync(FFMPEG, ['-v', 'error', '-i', file, '-map', '0:a', '-ac', '2', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  const all = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
  return [0, 1].map((c) => Float32Array.from({ length: all.length / 2 }, (_, i) => all[i * 2 + c]));
}

/** Step 1. Returns the channels of the loop. */
function join(parts) {
  const fade = FADE * RATE;
  const pieces = parts.map(({ src, from, to }) => decode(path.join(ROOT, src)).map((x) => x.slice(Math.round(from * RATE), Math.round(to * RATE))));
  const total = pieces.reduce((sum, [x]) => sum + x.length - fade, 0);
  const loop = [0, 1].map(() => new Float32Array(total));
  let at = 0;
  for (const piece of pieces) {
    const n = piece[0].length;
    for (const c of [0, 1]) {
      for (let i = 0; i < n; i++) {
        // Equal power: different music does not add up like one wave.
        const part = Math.min(1, i / fade, (n - i) / fade);
        loop[c][(at + i) % total] += piece[c][i] * Math.sin((part * Math.PI) / 2);
      }
    }
    at += n - fade;
  }
  return loop;
}

/** The K-weighting of ITU-R BS.1770 at 48 kHz: loudness as the ear takes it. Runs round the loop. */
function weigh(x) {
  const stages = [
    [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585],
    [1, -2, 1, -1.99004745483398, 0.99007225036621],
  ];
  let y = x;
  for (const [b0, b1, b2, a1, a2] of stages) {
    const out = new Float32Array(y.length);
    let [x1, x2, y1, y2] = [0, 0, 0, 0];
    for (let i = -RATE; i < y.length; i++) {
      const v = y[i < 0 ? i + y.length : i];
      const w = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      [x2, x1, y2, y1] = [x1, v, y1, w];
      if (i >= 0) out[i] = w;
    }
    y = out;
  }
  return y;
}

/** Power of the weighted sound in steps of a tenth of a second. */
function powers(channels) {
  const step = RATE / 10;
  const count = Math.floor(channels[0].length / step);
  const sum = new Float64Array(count);
  for (const x of channels) {
    const w = weigh(x);
    for (let k = 0; k < count; k++) {
      let s = 0;
      for (let i = k * step; i < (k + 1) * step; i++) s += w[i] * w[i];
      sum[k] += s / step;
    }
  }
  return sum;
}

/** Integrated loudness over 400 ms blocks, with the two gates of BS.1770. */
function loudness(power) {
  const n = power.length;
  const blocks = Array.from(power, (_, k) => (power[k] + power[(k + 1) % n] + power[(k + 2) % n] + power[(k + 3) % n]) / 4);
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  const heard = blocks.filter((p) => db(p) - 0.691 > -70);
  const gate = mean(heard) / 10;
  return db(mean(heard.filter((p) => p > gate))) - 0.691;
}

/** Step 2, in place. */
function level(channels) {
  const power = powers(channels);
  const n = power.length;
  const whole = loudness(power);
  const half = Math.round((RIDE.window * 10) / 2);
  // A smooth window, so the gain has no corners of its own.
  const bell = Array.from({ length: 2 * half + 1 }, (_, i) => 0.5 + 0.5 * Math.cos((Math.PI * (i - half)) / (half + 1)));
  const total = bell.reduce((a, b) => a + b, 0);
  const ride = Array.from(power, (_, k) => {
    let p = 0;
    for (let i = -half; i <= half; i++) p += power[(k + i + n) % n] * bell[i + half];
    const off = whole - (db(p / total) - 0.691);
    return Math.min(RIDE.limit, Math.max(-RIDE.limit, off * RIDE.share));
  });
  const length = channels[0].length;
  const apply = (at) => {
    for (const x of channels) for (let i = 0; i < length; i++) x[i] *= at(i);
  };
  apply((i) => {
    const t = (i / length) * n;
    const k = Math.floor(t);
    return gain(ride[k % n] + (ride[(k + 1) % n] - ride[k % n]) * (t - k));
  });
  const set = gain(LOUDNESS - loudness(powers(channels)));
  apply(() => set);
  let peak = 0;
  for (const x of channels) for (const v of x) peak = Math.max(peak, Math.abs(v));
  return { before: whole, peak: 2 * db(peak), ride: [Math.min(...ride), Math.max(...ride)] };
}

/** Interleaved floats, with `margin` samples of the loop repeated on each side. */
function pack(channels, margin) {
  const n = channels[0].length;
  const out = new Float32Array((n + 2 * margin) * 2);
  for (let i = 0; i < n + 2 * margin; i++) for (const c of [0, 1]) out[i * 2 + c] = channels[c][(i - margin + n) % n];
  return Buffer.from(out.buffer);
}

function encode(samples, file, args) {
  execFileSync(FFMPEG, ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', '-', '-map_metadata', '-1', ...args, file], { input: samples, maxBuffer: 1 << 30 });
  return `${path.basename(file)} ${(fs.statSync(file).size / 1024 / 1024).toFixed(2)} MB`;
}

const wavAt = process.argv.indexOf('--wav');
const wavDir = wavAt > 0 ? process.argv[wavAt + 1] : null;

fs.mkdirSync(OUT, { recursive: true });
const loop = join(PARTS);
const { before, peak, ride } = level(loop);
const samples = pack(loop, MARGIN * RATE);
const files = [
  encode(samples, path.join(OUT, 'music.webm'), ['-c:a', 'libopus', '-b:a', '104k']),
  // For browsers that cannot read Opus in WebM.
  encode(samples, path.join(OUT, 'music.mp3'), ['-c:a', 'libmp3lame', '-q:a', '4']),
];
if (wavDir) files.push(encode(pack(loop, 0), path.join(wavDir, 'music-loop.wav'), ['-c:a', 'pcm_s16le']));
const length = loop[0].length / RATE;
fs.writeFileSync(path.join(ROOT, 'src/generated/audio.json'), `${JSON.stringify({ length, margin: MARGIN }, null, 2)}\n`);
console.log(
  `${length.toFixed(1)} s, ${before.toFixed(1)} -> ${LOUDNESS} LUFS, slow gain ${ride[0].toFixed(1)}..${ride[1].toFixed(1)} dB, peak ${peak.toFixed(1)} dBFS\n${files.join(', ')}`,
);
