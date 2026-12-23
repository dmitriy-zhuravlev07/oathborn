#!/usr/bin/env node
/**
 * The site's face outside its own pages, all written into public/:
 *   og-cover.jpg      the picture of a shared link, 1200 × 630, taken from cover.html in a hidden Chrome
 *   favicon.ico       16, 32 and 48 px, from public/favicon.svg (the sigil drawn simpler, for small sizes)
 *   apple-touch-icon.png, icon-192.png, icon-512.png, icon-maskable-512.png
 *                     the full sigil from src/ui/ornaments.ts
 *
 * Usage: npm run brand
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { createServer } from 'vite';
import { findChrome } from './lib/tools.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUBLIC = path.join(ROOT, 'public');
const [W, H] = [1200, 630];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Waits until `check` gives something. */
async function until(check, what, ms = 20000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) {
    const found = await check();
    if (found) return found;
  }
  throw new Error(`Timed out: ${what}`);
}

/** Commands to the open page over the DevTools protocol. */
async function connect(profile) {
  const portFile = path.join(profile, 'DevToolsActivePort');
  const port = await until(() => fs.existsSync(portFile) && fs.readFileSync(portFile, 'utf8').split('\n')[0], 'Chrome did not start');
  const page = await until(async () => (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((target) => target.type === 'page'), 'no page in Chrome');
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  const waiting = new Map();
  socket.onmessage = ({ data }) => {
    const { id, result, error } = JSON.parse(data);
    waiting.get(id)?.(error ? Promise.reject(new Error(error.message)) : result);
    waiting.delete(id);
  };
  let last = 0;
  return (method, params = {}) =>
    new Promise((resolve) => {
      waiting.set(++last, resolve);
      socket.send(JSON.stringify({ id: last, method, params }));
    });
}

async function cover() {
  const chromePath = findChrome();
  const server = await createServer({ root: ROOT, logLevel: 'error', server: { port: 5311, strictPort: false, hmr: false, watch: null } });
  await server.listen();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'oathborn-cover-'));
  const chrome = spawn(chromePath, ['--headless=new', '--no-first-run', '--disable-extensions', '--hide-scrollbars', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  try {
    const send = await connect(profile);
    // Twice the size, then scaled down: finer edges than Chrome's own.
    await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: false });
    await send('Page.navigate', { url: `${server.resolvedUrls.local[0]}cover.html` });
    await until(async () => (await send('Runtime.evaluate', { expression: `'ready' in document.documentElement.dataset` })).result?.value, 'the cover is not ready');
    await sleep(800);
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    const file = path.join(PUBLIC, 'og-cover.jpg');
    // Under 300 kB: some messengers show no larger picture.
    await sharp(Buffer.from(data, 'base64')).resize(W, H).jpeg({ quality: 88, mozjpeg: true, chromaSubsampling: '4:4:4' }).toFile(file);
    console.log(`og-cover.jpg ${Math.round(fs.statSync(file).size / 1024)} kB`);
  } finally {
    const closed = new Promise((resolve) => chrome.once('exit', resolve));
    chrome.kill();
    await closed;
    await server.close();
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
  }
}

/** The full sigil on the night of the site; `scale` is its share of the icon, `round` the corner in 64ths. */
async function icon(name, size, scale, round) {
  const { ornaments } = await import('../src/ui/ornaments.ts');
  const sigil = ornaments.sigil().replace(/^<svg[^>]*>|<\/svg>$/g, '');
  const inset = 32 * (1 - scale);
  const picture = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
    <style>.sigil-ring{fill:url(#metal)}.sigil-draw{fill:none;stroke:#fff;stroke-width:9}.sigil-oath{fill:#ffdcbc}.o-fill{fill:#fff1e4}.o-core{fill:#fff}.o-soft{opacity:.5}</style>
    <defs>
      <linearGradient id="metal" gradientUnits="userSpaceOnUse" x1="0" y1="10" x2="0" y2="54"><stop offset="0" stop-color="#f6f7f9"/><stop offset=".55" stop-color="#e2e6ec"/><stop offset="1" stop-color="#a8b0bd"/></linearGradient>
      <radialGradient id="glow"><stop offset="0" stop-color="#f3ab78" stop-opacity=".42"/><stop offset=".5" stop-color="#e18c56" stop-opacity=".14"/><stop offset="1" stop-color="#e18c56" stop-opacity="0"/></radialGradient>
      <linearGradient id="night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a212d"/><stop offset="1" stop-color="#0a0d13"/></linearGradient>
    </defs>
    <rect width="64" height="64" rx="${round}" fill="url(#night)"/><circle cx="32" cy="32" r="30" fill="url(#glow)"/>
    <g transform="translate(${inset} ${inset}) scale(${scale})">${sigil}</g></svg>`;
  await sharp(Buffer.from(picture)).png().toFile(path.join(PUBLIC, name));
  console.log(name);
}

/** An .ico is a small table of contents with the PNGs after it. */
async function favicon(sizes) {
  const source = fs.readFileSync(path.join(PUBLIC, 'favicon.svg'));
  const pictures = await Promise.all(sizes.map((size) => sharp(source, { density: (72 * size) / 16 }).resize(size, size).png().toBuffer()));
  const head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(sizes.length, 4);
  let offset = head.length;
  pictures.forEach((picture, i) => {
    const at = 6 + 16 * i;
    head.writeUInt8(sizes[i], at);
    head.writeUInt8(sizes[i], at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(picture.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += picture.length;
  });
  fs.writeFileSync(path.join(PUBLIC, 'favicon.ico'), Buffer.concat([head, ...pictures]));
  console.log('favicon.ico');
}

await Promise.all([
  cover(),
  favicon([16, 32, 48]),
  // iOS rounds the corners itself.
  icon('apple-touch-icon.png', 180, 0.86, 0),
  icon('icon-192.png', 192, 0.9, 13),
  icon('icon-512.png', 512, 0.9, 13),
  // Android cuts it to any shape inside a circle of 80%.
  icon('icon-maskable-512.png', 512, 0.7, 0),
]);
