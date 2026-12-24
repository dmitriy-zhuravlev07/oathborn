/**
 * Renders the trailer to video.
 *
 *   src/trailer/ + assets-raw/trailer/ + music  ->  public/video/trailer.mp4, trailer-720.mp4
 *
 * The page trailer.html draws every frame from its time alone. This script
 * serves it, opens it in a hidden Chrome with the graphics card on, takes the
 * frames as raw pixels and hands them to ffmpeg. The picture goes first into a
 * near-lossless master (assets-raw/trailer/master.mkv), so the sound or the
 * size can be changed without drawing it all again.
 *
 * The larger pictures and their depth maps are prepared beforehand.
 * The frames of the living Warden are taken here from the video of the hero.
 *
 * Usage: npm run trailer                      everything (a few minutes)
 *        npm run trailer -- --sound           only the sound and the final files
 *        npm run trailer -- --at 3,12.5 --out <dir>    single frames as PNG
 *        npm run trailer -- --from 9 --to 20 --out <dir>   a piece, without sound
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { createServer } from 'vite';
import { FFMPEG, findChrome } from './lib/tools.mjs';
import { SOUND_RATE, trailerSound } from './trailer-sound.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const MASTER = path.join(ROOT, 'assets-raw/trailer/master.mkv');
const [W, H, FPS] = [1920, 1080, 30];
/** Integrated loudness of the finished sound, LUFS. */
const LOUDNESS = -16;
/** The largest file Cloudflare accepts, bytes. */
const MAX_FILE = 25 * 1024 * 1024;

const args = process.argv.slice(2);
const option = (name) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : null);

/** The Warden of the hero breathes in the trailer too: his loop as single pictures. */
function wardenFrames() {
  const folder = path.join(ROOT, 'assets-raw/trailer/warden');
  if (fs.existsSync(path.join(folder, '001.webp'))) return;
  fs.mkdirSync(folder, { recursive: true });
  const run = spawnSync(FFMPEG, ['-v', 'error', '-c:v', 'libvpx-vp9', '-i', path.join(ROOT, 'public/video/v01-warden-loop.webm'), '-pix_fmt', 'bgra', '-c:v', 'libwebp', '-quality', '92', path.join(folder, '%03d.webp')], { stdio: 'inherit' });
  if (run.status) throw new Error('ffmpeg could not take the frames of the Warden');
}

/** Opens the page with `query`; `take(pixels, index)` gets every frame, upside down as WebGL gives it. */
async function render(query, take) {
  wardenFrames();
  const chromePath = findChrome();
  let finish;
  const done = new Promise((resolve, reject) => (finish = { resolve, reject }));
  let count = 0;
  const desk = {
    name: 'trailer-desk',
    configureServer(server) {
      server.middlewares.use('/__trailer', (request, response) => {
        const parts = [];
        request.on('data', (part) => parts.push(part));
        request.on('end', async () => {
          const body = Buffer.concat(parts);
          if (request.url === '/frame') await take(body, count++);
          response.end();
          if (request.url === '/done') finish.resolve(count);
          if (request.url === '/fail') finish.reject(new Error(body.toString()));
        });
      });
    },
  };
  const server = await createServer({ root: ROOT, logLevel: 'error', plugins: [desk], server: { port: 5310, strictPort: false, hmr: false, watch: null } });
  await server.listen();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'oathborn-trailer-'));
  const chrome = spawn(chromePath, ['--headless=new', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-first-run', '--disable-extensions', '--mute-audio', `--user-data-dir=${profile}`, `--window-size=${W},${H}`, `${server.resolvedUrls.local[0]}trailer.html?${query}`], { stdio: 'ignore' });
  chrome.on('exit', () => finish.reject(new Error('Chrome closed too early')));
  try {
    return await done;
  } finally {
    chrome.removeAllListeners('exit');
    const closed = new Promise((resolve) => chrome.once('exit', resolve));
    chrome.kill();
    await closed;
    await server.close();
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
  }
}

function ffmpeg(params, stdin = 'ignore') {
  const child = spawn(FFMPEG, ['-v', 'error', '-y', ...params], { stdio: [stdin, 'inherit', 'inherit'] });
  const ended = new Promise((resolve, reject) => child.on('exit', (code) => (code ? reject(new Error(`ffmpeg: ${code}`)) : resolve())));
  return { child, ended };
}

async function film(query, file) {
  const { child, ended } = ffmpeg(['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-', '-vf', 'vflip,scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', file], 'pipe');
  const count = await render(query, (pixels, i) => {
    if (i % 150 === 0) console.log(`${(i / FPS).toFixed(0)} s`);
    return child.stdin.write(pixels) ? undefined : new Promise((resolve) => child.stdin.once('drain', resolve));
  });
  child.stdin.end();
  await ended;
  return count;
}

const out = option('out');
if (option('at')) {
  const times = option('at').split(',');
  fs.mkdirSync(out, { recursive: true });
  await render(`at=${times.join(',')}`, (pixels, i) => sharp(pixels, { raw: { width: W, height: H, channels: 4 } }).flip().removeAlpha().png().toFile(path.join(out, `${times[i]}.png`)));
} else if (option('from')) {
  fs.mkdirSync(out, { recursive: true });
  await film(`from=${option('from')}&to=${option('to')}`, path.join(out, 'piece.mp4'));
} else {
  if (!args.includes('--sound')) await film('', MASTER);
  // The sound: mixed at will, then set to one loudness with its peaks held.
  const wav = path.join(ROOT, 'assets-raw/trailer/sound.wav');
  const mixed = trailerSound(FFMPEG, ROOT);
  const rawSound = ['-f', 'f32le', '-ar', String(SOUND_RATE), '-ac', '2', '-i', '-'];
  const measured = spawnSync(FFMPEG, ['-hide_banner', ...rawSound, '-af', 'ebur128', '-f', 'null', '-'], { input: mixed, maxBuffer: 1 << 28 }).stderr.toString();
  const loud = Number(/I:\s+(-?[\d.]+) LUFS\s+Threshold/.exec(measured.slice(measured.lastIndexOf('Summary')))?.[1]);
  const level = ffmpeg([...rawSound, '-af', `volume=${(LOUDNESS - loud).toFixed(2)}dB,alimiter=limit=0.76:attack=3:release=120:level=disabled`, '-c:a', 'pcm_s16le', '-ar', String(SOUND_RATE), wav], 'pipe');
  level.child.stdin.end(mixed);
  await level.ended;
  console.log(`sound: ${loud} -> ${LOUDNESS} LUFS`);

  const video = path.join(ROOT, 'public/video');
  const tags = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-map_metadata', '-1'];
  const sound = ['-c:a', 'aac', '-b:a', '160k'];
  const h264 = (rate, max) => ['-c:v', 'libx264', ...rate, '-maxrate', max, '-bufsize', '9M', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-g', '90', ...tags];
  // The start of the file holds its index, so it plays while it is loading.
  const finish = ['-shortest', ...sound, '-movflags', '+faststart'];
  // The large one has to fit MAX_FILE: two passes at a set rate give a size known beforehand.
  const large = async () => {
    const notes = fs.mkdtempSync(path.join(os.tmpdir(), 'oathborn-passes-'));
    const pass = (n) => [...h264(['-preset', 'veryslow', '-b:v', '2900k'], '5500k'), '-pass', String(n), '-passlogfile', path.join(notes, 'pass')];
    try {
      await ffmpeg(['-i', MASTER, ...pass(1), '-an', '-f', 'null', '-']).ended;
      await ffmpeg(['-i', MASTER, '-i', wav, ...pass(2), ...finish, path.join(video, 'trailer.mp4')]).ended;
    } finally {
      fs.rmSync(notes, { recursive: true, force: true });
    }
  };
  await Promise.all([
    large(),
    ffmpeg(['-i', MASTER, '-i', wav, '-vf', 'scale=1280:720:flags=lanczos', ...h264(['-preset', 'slow', '-crf', '22'], '2600k'), ...finish, path.join(video, 'trailer-720.mp4')]).ended,
  ]);
  for (const file of ['trailer.mp4', 'trailer-720.mp4']) {
    const { size } = fs.statSync(path.join(video, file));
    console.log(`${file} ${(size / 1024 / 1024).toFixed(1)} MB`);
    if (size > MAX_FILE) throw new Error(`${file} is over 25 MB: Cloudflare will not take it, lower its bitrate`);
  }
}
