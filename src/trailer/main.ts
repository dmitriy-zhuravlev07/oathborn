/**
 * The trailer, rendered from the art of the site. Not part of the site build:
 * `npm run trailer` opens this page in a hidden Chrome, takes it frame by
 * frame and makes the video (scripts/process-trailer.mjs). Opened by hand at
 * /trailer.html?t=12 it shows one moment.
 *
 * Every frame depends on its time alone. It is drawn several times over the
 * moment the shutter is open and averaged: that is the motion blur, and it
 * also smooths the edges. Then come the glow, the rays, the words, the grain.
 */
import '../styles/tokens.css';
import '@fontsource/marcellus';
import '@fontsource/marcellus-sc';
import '@fontsource-variable/eb-garamond';
import { AdditiveBlending, CanvasTexture, Color, CustomBlending, DataTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, LinearSRGBColorSpace, OneFactor, OneMinusSrcAlphaFactor, UnsignedByteType, Vector2, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget, type Texture } from 'three';
import { loadTexture } from '../gl/texture.ts';
import { createShatter } from '../gl/shatter.ts';
import { createRift } from '../gl/rift.ts';
import { createPicture, lifeMaps, noiseTexture, NOISE, Pass } from './picture.ts';
import { createFigure, MoteField } from './layers.ts';
import { BrokenCrown } from './crown.ts';
import { Sparks } from './sparks.ts';
import { Titan } from './titan.ts';
import { bar, HITS, LENGTH, SHOTS, type Shot } from './script.ts';
import { drawTitles } from './titles.ts';

const W = 1920;
const H = 1080;
const FPS = 30;
const query = new URLSearchParams(location.search);
/** Exposures of one frame, over a little more than half of its time. */
const SAMPLES = Number(query.get('samples') ?? 8);
const SHUTTER = 0.55 / FPS;

const clamp = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number): number => {
  const k = clamp((v - a) / (b - a));
  return k * k * (3 - 2 * k);
};
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;

const canvas = document.querySelector('canvas')!;
const renderer = new WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.outputColorSpace = LinearSRGBColorSpace;
renderer.autoClear = false;
renderer.setClearColor(0x000000, 0);

const target = (w = W, h = H): WebGLRenderTarget => new WebGLRenderTarget(w, h, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
const [now, under, sum] = [target(), target(), target()];
const glow = [2, 4, 8, 16, 32].map((k) => [target(W / k, H / k), target(W / k, H / k)] as const);

const noise = noiseTexture();
const picture = createPicture(noise);
const figure = createFigure(noise);
const motes = new MoteField();
const broken = new BrokenCrown();
const sparks = new Sparks();
const titan = new Titan(noise);
/** The tear by itself: the Titan takes its mask and its light from it. */
const tear = target();
tear.texture.generateMipmaps = true;
tear.texture.minFilter = LinearMipmapLinearFilter;
const words = document.createElement('canvas');
[words.width, words.height] = [W, H];
const pen = words.getContext('2d')!;
const wordsTexture = new CanvasTexture(words);
wordsTexture.premultiplyAlpha = true;
wordsTexture.generateMipmaps = false;
wordsTexture.minFilter = LinearFilter;

const copy = new Pass(
  `uniform sampler2D uMap; uniform float uK; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(uMap, vUv).rgb * uK, uK); }`,
  { uMap: { value: null as Texture | null }, uK: { value: 1 } },
  { transparent: true, blending: AdditiveBlending, premultipliedAlpha: true },
);
const over = new Pass(
  `uniform sampler2D uMap; varying vec2 vUv; void main() { gl_FragColor = texture2D(uMap, vUv); }`,
  { uMap: { value: tear.texture as Texture | null } },
  { transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, premultipliedAlpha: true },
);
/** The light that is left where the Crown was: a burning heart, then its ring, then dust. */
const heart = new Pass(
  `precision highp float; varying vec2 vUv; uniform float uAge, uTime; uniform vec2 uAt; ${NOISE}
  void main() {
    vec2 p = vec2(vUv.x * 1.7778, 1.0 - vUv.y) - uAt;
    float r = length(p);
    vec2 way = p / max(r, 1e-3);
    float ragged = fbm(way * 2.4 + vec2(20.0, 20.0 + uAge * 0.7)) - 0.5;
    float core = exp(-r * (9.0 + uAge * 14.0)) * exp(-uAge * 2.4) * 1.5;
    // The ring of the blow, thin and torn, soon gone.
    float R = 1.15 * (1.0 - exp(-uAge * 3.2)) + ragged * 0.07;
    float off = (r - R) / (0.004 + uAge * 0.05) + (r < R ? 0.0 : (r - R) * 60.0);
    float ring = exp(-off * off) * exp(-uAge * 4.5) * smoothstep(0.35, 0.8, noise(way * 5.0 + 40.33)) * 0.5;
    float rays = pow(noise(way * 7.0 + vec2(50.37, 50.41 + uTime * 0.2)) * 0.6 + noise(way * 19.0 + 90.43) * 0.4, 3.0) * exp(-r * 1.7) * exp(-uAge * 1.9) * 1.5;
    float smoke = fbm(p * 3.4 * (1.0 / (0.6 + uAge * 0.6)) + vec2(0.0, uTime * 0.1));
    float dust = smoothstep(0.42, 0.9, smoke + 0.32 * exp(-r * 2.0)) * exp(-r * 2.2) * smoothstep(0.0, 0.3, uAge) * exp(-uAge * 1.1);
    vec3 c = vec3(1.0, 0.8, 0.52) * (core + rays) + vec3(1.0, 0.72, 0.42) * ring + mix(vec3(0.3, 0.17, 0.42), vec3(0.95, 0.5, 0.2), exp(-uAge * 1.6)) * dust * 0.55;
    gl_FragColor = vec4(c, 0.0);
  }`,
  { uAge: { value: 0 }, uTime: { value: 0 }, uAt: { value: new Vector2(0.889, 0.42) }, uNoise: { value: noise } },
  { transparent: true, blending: AdditiveBlending, premultipliedAlpha: true },
);
const dissolve = new Pass(
  `uniform sampler2D uA, uB; uniform float uK; varying vec2 vUv; void main() { gl_FragColor = vec4(mix(texture2D(uA, vUv).rgb, texture2D(uB, vUv).rgb, uK), 1.0); }`,
  { uA: { value: null as Texture | null }, uB: { value: null as Texture | null }, uK: { value: 1 } },
);
/** Behind the Crown: a dark hall and the light of the Crown in its dust. */
const hall = new Pass(
  `precision highp float; varying vec2 vUv; uniform float uTime, uLight, uBreak; ${NOISE}
  void main() {
    vec2 p = vec2((vUv.x - 0.5) * 1.778, 0.56 - vUv.y);
    float r = length(p);
    vec2 way = p / max(r, 1e-3);
    float smoke = fbm(p * 2.6 + vec2(uTime * 0.06, uTime * 0.03));
    float shafts = pow(noise(way * 4.0 + vec2(30.0, 30.0 + uTime * 0.12)) * 0.6 + noise(way * 11.0 + vec2(70.0 + uTime * 0.2, 70.0)) * 0.4, 2.0);
    vec3 warm = vec3(1.0, 0.68, 0.38);
    vec3 cold = vec3(0.4, 0.3, 0.85);
    vec3 c = vec3(0.012, 0.014, 0.022);
    c += warm * uLight * (exp(-r * 4.2) * 0.34 + exp(-r * 1.9) * (0.05 + 0.22 * smoke * shafts * 2.0));
    c += cold * uBreak * (exp(-r * 3.0) * 0.22 * (0.5 + smoke) + 0.05 * smoke);
    gl_FragColor = vec4(c, 1.0);
  }`,
  { uTime: { value: 0 }, uLight: { value: 0 }, uBreak: { value: 0 }, uNoise: { value: noise } },
);
const bright = new Pass(
  `uniform sampler2D uMap; varying vec2 vUv; void main() { vec3 c = texture2D(uMap, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(min(c, vec3(6.0)) * smoothstep(0.62, 1.25, l), 1.0); }`,
  { uMap: { value: null as Texture | null } },
);
const blur = new Pass(
  `uniform sampler2D uMap; uniform vec2 uStep; varying vec2 vUv;
  void main() { vec3 c = texture2D(uMap, vUv).rgb * 0.227;
    c += (texture2D(uMap, vUv + uStep * 1.385).rgb + texture2D(uMap, vUv - uStep * 1.385).rgb) * 0.3162;
    c += (texture2D(uMap, vUv + uStep * 3.231).rgb + texture2D(uMap, vUv - uStep * 3.231).rgb) * 0.0703;
    gl_FragColor = vec4(c, 1.0); }`,
  { uMap: { value: null as Texture | null }, uStep: { value: new Vector2() } },
);
const finish = new Pass(
  /* glsl */ `
  precision highp float;
  uniform sampler2D uMap, uG0, uG1, uG2, uG3, uG4, uWords;
  uniform vec3 uRays, uFlashColor;
  uniform vec4 uWave;      // a blow through the air: its middle, how far it got, how strong
  uniform vec2 uJolt;
  uniform float uFlash, uKick, uShade, uShadeY, uFade, uFrame, uGlowK;
  varying vec2 vUv;
  ${NOISE}
  vec3 scene(vec2 uv) {
    return texture2D(uMap, uv).rgb;
  }
  void main() {
    vec2 c = vUv - 0.5;
    vec2 at = vUv + uJolt;
    if (uWave.w > 0.0) {
      vec2 r = (vUv - vec2(uWave.x, 1.0 - uWave.y)) * vec2(1.7778, 1.0);
      float l = max(length(r), 1e-3);
      float k = (l - uWave.z) / 0.09;
      at -= r / l * vec2(0.5625, 1.0) * k * exp(-k * k) * uWave.w;
    }
    // The lens: colours part a little towards the corners, more on a blow.
    float part = (0.0009 + 0.006 * uKick) * dot(c, c) * 4.0;
    vec3 col = vec3(scene(at + c * part).r, scene(at).g, scene(at - c * part).b);
    vec3 g = texture2D(uG0, vUv).rgb * 0.3 + texture2D(uG1, vUv).rgb * 0.35 + texture2D(uG2, vUv).rgb * 0.4 + texture2D(uG3, vUv).rgb * 0.4 + texture2D(uG4, vUv).rgb * 0.35;
    col += g * (0.34 + uGlowK);
    if (uRays.z > 0.0) {
      vec2 sun = vec2(uRays.x, 1.0 - uRays.y);
      vec2 stepTo = (sun - vUv) / 40.0;
      vec2 p = vUv + stepTo * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
      vec3 r = vec3(0.0);
      float w = 1.0;
      for (int i = 0; i < 40; i++) {
        r += texture2D(uG1, p).rgb * w;
        p += stepTo;
        w *= 0.955;
      }
      col += r / 20.0 * uRays.z;
    }
    // Where the words stand it is darker.
    float dy = (1.0 - vUv.y - uShadeY) / 0.17;
    float dx = c.x / 0.5;
    col *= 1.0 - uShade * (0.18 + 0.5 * exp(-dy * dy) * (1.0 - 0.45 * dx * dx));
    // A soft shoulder, so that light burns out gently.
    vec3 over = max(col - 0.72, 0.0);
    col = min(col, 0.72) + 0.28 * (1.0 - exp(-over / 0.34));
    // Cool shadows, warm lights, a little more contrast.
    float l = dot(col, vec3(0.3, 0.59, 0.11));
    col = mix(col, col * col * (3.0 - 2.0 * col), 0.22);
    col += vec3(-0.006, 0.0, 0.012) * (1.0 - smoothstep(0.0, 0.45, l));
    col *= mix(vec3(1.0), vec3(1.025, 1.0, 0.965), smoothstep(0.4, 1.0, l));
    col *= 1.0 - 0.62 * smoothstep(0.25, 1.05, dot(c * vec2(1.05, 1.0), c * vec2(1.05, 1.0)) * 2.4);

    vec4 w = texture2D(uWords, vUv);
    col = col * (1.0 - w.a) + w.rgb;
    // A flash is light: it adds to the picture and never greys it.
    float f = clamp(uFlash, 0.0, 1.0);
    col = 1.0 - (1.0 - clamp(col * (1.0 + f), 0.0, 1.0)) * (1.0 - min(uFlashColor * f * 1.15, 1.0));
    col *= uFade;
    float grain = texture2D(uNoise, (gl_FragCoord.xy + vec2(mod(uFrame * 37.0, 256.0), mod(uFrame * 91.0, 256.0))) / 256.0).r - 0.5;
    col += grain * 0.028 * (1.0 - 0.6 * l) * uFade;
    gl_FragColor = vec4(col, 1.0);
  }`,
  {
    uMap: { value: sum.texture },
    uG0: { value: glow[0]![0].texture },
    uG1: { value: glow[1]![0].texture },
    uG2: { value: glow[2]![0].texture },
    uG3: { value: glow[3]![0].texture },
    uG4: { value: glow[4]![0].texture },
    uWords: { value: wordsTexture },
    uNoise: { value: noise },
    uRays: { value: new Vector3() },
    uWave: { value: new Vector4() },
    uJolt: { value: new Vector2() },
    uFlashColor: { value: new Vector3(1, 1, 1) },
    uFlash: { value: 0 },
    uKick: { value: 0 },
    uShade: { value: 0 },
    uShadeY: { value: 0.8 },
    uFade: { value: 1 },
    uFrame: { value: 0 },
    uGlowK: { value: 0 },
  },
);

// ── What the shots are made of ───────────────────────────────────────────

const arts = new Map<string, { art: Texture; depth: Texture }>();
const lives = new Map<string, ReturnType<typeof lifeMaps>>();
const cuts = new Map<string, Texture>();
const warden: Texture[] = [];
/** Where a clip moves its own camera the depth map of the painting is no longer true: all of it is far. */
const flat = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
flat.needsUpdate = true;

/**
 * The living shots. A clip has 24 frames a second and the trailer 30, and every
 * frame of the trailer takes the next one of the clip: a quarter faster than
 * it was made, with nothing doubled and nothing drawn in between.
 */
const reel = new Map<string, Promise<Texture>>();
const ready = new Map<string, Texture>();
function clipFrame(shot: Shot, t: number): string | null {
  if (!shot.clip) return null;
  const n = Math.floor(t * FPS + 1e-3) - Math.ceil(shot.from * FPS - 1e-3);
  const frame = Math.min(shot.clip.last, shot.clip.first + Math.max(0, n));
  return `/assets-raw/trailer/clips/${shot.clip.id}/${String(frame).padStart(3, '0')}.jpg`;
}
/** Has the frames of the moment ready and the next ones on their way; they are too many to hold them all. */
async function wind(t: number): Promise<void> {
  const wanted = new Set<string>();
  for (let i = 0; i < 6; i++) {
    const at = t + i / FPS;
    for (const shot of SHOTS) {
      const url = at < shot.from || at >= shot.to ? null : clipFrame(shot, at);
      if (url) wanted.add(url);
    }
  }
  for (const url of wanted) if (!reel.has(url)) reel.set(url, loadTexture(renderer, url).then((map) => (ready.set(url, map), map)));
  for (const [url, map] of reel) {
    if (wanted.has(url)) continue;
    reel.delete(url);
    ready.delete(url);
    void map.then((texture) => texture.dispose());
  }
  // The shutter may stay open into the next frame.
  for (const at of [t, t + SHUTTER]) await Promise.all(SHOTS.filter((shot) => at >= shot.from && at < shot.to).map((shot) => reel.get(clipFrame(shot, at) ?? '')));
}

const crownBox = { size: 760, x: W / 2, y: 455 };
const crownSlot = { getBoundingClientRect: () => new DOMRect(crownBox.x - crownBox.size / 2, crownBox.y - crownBox.size / 2, crownBox.size, crownBox.size) } as unknown as HTMLElement;
const shatter = createShatter({ slot: crownSlot, url: () => '/assets-raw/images/O01-crown.png', impact: [0.5, 0.62], isActive: () => true });
const riftBox = { size: 1.2, y: 0.4 };
const riftSlot = { style: { opacity: '1' }, getBoundingClientRect: () => new DOMRect((W - W * riftBox.size) / 2, H * (riftBox.y - 0.4 * riftBox.size), W * riftBox.size, H * riftBox.size) } as unknown as HTMLElement;
const rift = createRift({ slot: riftSlot, stacked: () => true, titanUrl: () => '/assets-raw/images/T01-titan.png', origin: (w, h) => [w * 0.5, h * 0.4], isActive: () => true });

const RAW = import.meta.glob('/assets-raw/images/*.png', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const raw = (id: string): string => Object.entries(RAW).find(([path]) => path.includes(`/${id}-`))![1];

async function load(wanted: Shot[]): Promise<void> {
  await Promise.all([document.fonts.load('66px Marcellus'), document.fonts.load('40px "Marcellus SC"'), document.fonts.load('27px "EB Garamond Variable"')]);
  const jobs: Array<Promise<unknown>> = [];
  for (const shot of wanted) {
    lives.set(shot.id, lifeMaps(shot.life));
    const { art, hero } = shot;
    // A clip needs the painting only for its depth, and only where the camera stands still.
    if (art && shot.clip && !shot.clip.still) arts.set(art, { art: flat, depth: flat });
    if (art && !arts.has(art)) {
      arts.set(art, null as never);
      jobs.push(
        Promise.all([loadTexture(renderer, `/assets-raw/trailer/art/${art}.webp`), loadTexture(renderer, `/assets-raw/trailer/depth/${art}.png`, { mipmaps: false })]).then(([a, depth]) => {
          a.anisotropy = 8;
          arts.set(art, { art: a, depth });
        }),
      );
    }
    if (hero) jobs.push(loadTexture(renderer, raw(hero.map)).then((t) => cuts.set(hero.map, t)));
    if (shot.scene === 'crown') jobs.push(
        shatter.load(renderer).then(() => shatter.resize?.(W, H, 1)),
        loadTexture(renderer, '/assets-raw/images/O01-crown.png').then((t) => void (broken.u.uMap.value = t)),
      );
    if (shot.scene === 'rift') jobs.push(
        rift.load(renderer).then(() => rift.resize?.(W, H, 1)),
        loadTexture(renderer, '/assets-raw/images/T01-titan.png').then((t) => void (titan.u.uMap.value = t)),
        loadTexture(renderer, '/assets-raw/trailer/depth/T01.png').then((t) => void (titan.u.uDepth.value = t)),
      );
    if (shot.scene === 'warden')
      jobs.push(
        ...Array.from({ length: 86 }, (_, i) =>
          loadTexture(renderer, `/assets-raw/trailer/warden/${String(i + 1).padStart(3, '0')}.webp`).then((t) => {
            warden[i] = t;
          }),
        ),
      );
  }
  await Promise.all(jobs);
}

// ── One moment ───────────────────────────────────────────────────────────

const wobble = (t: number, seed: number): number => Math.sin(t * 1.7 + seed) * 0.5 + Math.sin(t * 2.9 + seed * 2.3) * 0.3 + Math.sin(t * 5.3 + seed * 4.1) * 0.2;

/** What is left of the blows at `t`, and the jolt they give the camera. */
function blows(t: number): { kick: number; flash: number; color: [number, number, number] } {
  let kick = 0;
  let flash = 0;
  let color: [number, number, number] = [1, 1, 1];
  for (const hit of HITS) {
    const s = t - hit.at;
    const long = hit.long ?? 0.4;
    if (s < 0 || s > long * 4) continue;
    const k = Math.exp((-s / long) * 3);
    kick = Math.max(kick, (hit.kick ?? 0) * k);
    if ((hit.flash ?? 0) * k > flash) [flash, color] = [(hit.flash ?? 0) * k, hit.color ?? color];
  }
  return { kick, flash, color };
}

function drawPicture(shot: Shot, t: number, kick: number): void {
  const layer = arts.get(shot.art ?? '');
  const life = lives.get(shot.id);
  if (!layer || !life) return;
  const s = t - shot.from;
  const long = shot.to - shot.from;
  // Even motion: a shot starts and ends on the move.
  const k = s / long;
  const u = picture.u;
  const [a, b] = shot.cam ?? [[0.5, 0.5, 0.9], [0.5, 0.5, 0.9]];
  const [m, n] = shot.move ?? [[0, 0, 0], [0, 0, 0]];
  const hand = (shot.shake ?? 0.25) * 0.0016;
  const jolt = kick * 0.0045;
  const width = mix(a[2], b[2], k);
  u.uArt.value = ready.get(clipFrame(shot, t) ?? '') ?? layer.art;
  u.uBand.value.set(shot.clip?.top ?? 0, shot.clip?.top === undefined ? 1 : 0.84375);
  u.uDepth.value = layer.depth;
  u.uFlow.value = life.flow;
  u.uMask.value = life.mask;
  u.uView.value.set(mix(a[0], b[0], k) + wobble(t, 1) * hand + Math.sin(t * 61) * jolt, mix(a[1], b[1], k) + wobble(t, 5) * hand * 1.5 + Math.sin(t * 73 + 2) * jolt * 1.5, width, (width * 1.5 * 9) / 16);
  u.uMove.value.set(mix(m[0], n[0], k) + wobble(t, 9) * hand * 0.8, mix(m[1], n[1], k), mix(m[2], n[2], k));
  u.uPivot.value = shot.pivot ?? 0.3;
  u.uTime.value = t;
  u.uSky.value.set(...(shot.sky ?? [0, 0, 0.02]));
  u.uSway.value.set(...(shot.sway ?? [0, 0, 1, 10]));
  u.uGlow.value.set(...(shot.glow ?? [0, 0]));
  u.uFog.value.set(...(shot.fog ?? [0, 0, 0, 0]));
  u.uFogAt.value.set(...(shot.fogAt ?? [0, 1]));
  u.uDof.value = shot.dof ?? 0;
  u.uFocus.value = shot.focus ?? 0.3;
  u.uRain.value = shot.rain ?? 0;
  u.uExposure.value = shot.exposure?.(s, long) ?? 1;
  u.uSaturation.value = shot.saturation ?? 1;
  for (let i = 0; i < 6; i++) {
    const shard = shot.shards?.[i];
    if (!shard) {
      u.uFall.value[i]!.set(0, 0, 0);
      continue;
    }
    const [start, strike] = shard.at;
    const fell = (s - start) / (strike - start);
    u.uMeteor.value[i]!.set(...shard.path);
    u.uFall.value[i]!.set(fell < 1 ? Math.max(0, fell) ** 1.35 : 1 + s - strike, shard.behind ?? 1, shard.size ?? 1);
  }
  for (let i = 0; i < 3; i++) {
    const lamp = shot.lamps?.[i];
    u.uLamp.value[i]!.set(...(lamp?.at ?? [0, 0, 1]), lamp?.power(s) ?? 0);
  }
  u.uLampColor.value.set(...(shot.lampColor ?? [1, 1, 1]));
  picture.draw(renderer);
}

function drawShot(shot: Shot, t: number, into: WebGLRenderTarget, kick: number): void {
  renderer.setRenderTarget(into);
  renderer.setClearColor(0x000000, 1);
  renderer.clear();
  const s = t - shot.from;
  const long = shot.to - shot.from;
  const k = s / long;
  if (shot.art) drawPicture(shot, t, kick);

  if (shot.scene === 'crown') {
    const blow = bar(8);
    const age = t - blow;
    const crack = smooth(bar(6) + 0.1, blow - 0.05, t);
    // It draws in before it breaks, like a breath.
    const breath = smooth(-0.42, -0.04, age) * (age < 0 ? 1 : 0);
    hall.u.uTime.value = t;
    hall.u.uLight.value = smooth(0, 1.4, s) * (1 + crack * 1.1 + 0.12 * wobble(t * 2.4, 3)) * (1 - 0.45 * breath) * (1 - 0.88 * smooth(0.1, 1.5, age));
    hall.u.uBreak.value = smooth(0.1, 1.3, age);
    hall.draw(renderer);
    crownBox.size = 700 * (1 + 0.13 * k) * (1 - 0.055 * breath) + 10 * kick;
    crownBox.x = W / 2 + (age < 0 ? (crack + 2.2 * breath) * wobble(t * 11, 2) * 3 : 0);
    shatter.reveal = smooth(0.1, 1.5, s);
    shatter.crack = crack;
    shatter.burst = 0;
    if (age < 0) {
      shatter.update?.(t, 0);
      shatter.render(renderer);
    } else {
      const heartAt: [number, number] = [crownBox.x, crownBox.y + crownBox.size * 0.12];
      heart.u.uAge.value = age;
      heart.u.uTime.value = t;
      heart.u.uAt.value.set(heartAt[0] / H, heartAt[1] / H);
      heart.draw(renderer);
      const spread: [number, number] = [crownBox.size * 0.6, crownBox.size * 0.3];
      const gold = { age, at: heartAt, spread, plunge: 1.3 };
      sparks.draw(renderer, { ...gold, count: 420, speed: 1900, drag: 3.6, gravity: 60, life: 1.9, size: 2.4, hot: [3.2, 2.2, 1.2], cool: [1.4, 0.42, 0.08], seed: 0.13 });
      broken.u.uAge.value = age;
      broken.u.uJitter.value.set(...jitter);
      broken.u.uRect.value.set(crownBox.x - crownBox.size / 2, crownBox.y - crownBox.size / 2, crownBox.size, crownBox.size);
      broken.draw(renderer);
      // Splinters between the shards, and a few sparks in front of it all.
      sparks.draw(renderer, { ...gold, count: 620, speed: 1500, drag: 3.2, gravity: 50, life: 2.6, size: 4.6, hot: [1.5, 1.05, 0.6], cool: [0.9, 0.55, 0.24], glint: 1, seed: 0.37 });
      sparks.draw(renderer, { ...gold, count: 110, speed: 3400, drag: 4.2, gravity: 40, life: 1.1, size: 3.4, hot: [3.4, 2.6, 1.7], cool: [1.6, 0.6, 0.16], seed: 0.62 });
    }
  }
  if (shot.scene === 'rift') {
    const open = bar(14);
    rift.web = smooth(bar(13) - 0.5, open, t) * 0.9 + 0.1 * smooth(open, open + 0.4, t);
    rift.open = 1 - (1 - clamp((t - open) / 1.7)) ** 3;
    rift.flash = Math.exp(-Math.max(0, t - open) * 2.6) * smooth(bar(13), open, t);
    rift.near = 0;
    rift.out = 0;
    const age = t - open;
    // The camera goes in: the tear grows with the land.
    riftBox.size = 1.12 + 0.2 * k;
    rift.update?.(t, 0);
    renderer.setRenderTarget(tear);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    rift.render(renderer);
    renderer.setRenderTarget(into);
    over.draw(renderer);
    // Splinters of the Veil fly out of it.
    const veil = { age, at: [W / 2, H * 0.4] as [number, number], hot: [2.4, 1.9, 3.2] as [number, number, number], cool: [0.6, 0.25, 1.5] as [number, number, number] };
    sparks.draw(renderer, { ...veil, spread: [60, H * 0.9], count: 380, speed: 1700, drag: 2.9, gravity: 70, life: 1.8, size: 2.2, seed: 0.21 });
    if (age > 0) {
      titan.pose(age, t);
      titan.u.uRift.value = tear.texture;
      titan.u.uJitter.value.set(...jitter);
      titan.draw(renderer);
      const [a, b] = shot.cam!;
      const width = mix(a[2], b[2], k);
      const horizon = (0.645 - mix(a[1], b[1], k)) / ((width * 1.5 * 9) / 16) + 0.5;
      titan.drawMist(renderer, age, t, horizon);
      // The hills stand in front of it, with its light on them.
      picture.u.uFront.value = 0.05;
      picture.u.uSpill.value.set(0.5, 0, 0.3, 0.5 * smooth(0, 0.4, age) * (1 + rift.flash * 1.5 + titan.u.uBolt.value.x + titan.u.uBolt.value.y));
      drawPicture(shot, t, kick);
      picture.u.uFront.value = 0;
      picture.u.uSpill.value.w = 0;
      sparks.draw(renderer, { ...veil, spread: [240, H * 0.7], count: 160, speed: 1300, drag: 1.7, gravity: 40, life: 2.4, size: 3, seed: 0.77 });
    }
  }
  if (shot.scene === 'warden' || shot.scene === 'hero') {
    const u = figure.u;
    u.uTime.value = t;
    if (shot.hero) {
      const { map, color, eye, side } = shot.hero;
      const c = new Color().setStyle(color, LinearSRGBColorSpace);
      // Each comes in from one side, quick at first.
      const slide = side * (0.16 * Math.exp(-s * 9) - 0.035 * k);
      const height = 1.86 * (1 + 0.05 * k);
      const width = (height * 2) / 3;
      u.uMap.value = cuts.get(map) ?? null;
      u.uRect.value.set(0.889 + slide - (eye[0] - 0.5) * width, 0.34 - eye[1] * height, width, height);
      u.uColor.value.set(c.r, c.g, c.b);
      u.uBack.value = 1;
      u.uRim.value = 1.25;
      u.uLit.value = 1.04;
      u.uDark.value = 0.8;
    } else {
      // The living Warden of the first screen: forward and back, so the loop has no seam.
      const frames = warden.length;
      const f = Math.floor(s * 24) % frames;
      const height = 1.2 * (1 + 0.07 * k);
      const width = (height * 1402) / 1122;
      u.uMap.value = warden[f] ?? null;
      u.uRect.value.set(0.889 - 0.02 * k, 1.13 - height + 0.07 * k, width, height);
      u.uColor.value.set(0.75, 0.85, 1);
      u.uBack.value = 0;
      u.uRim.value = 0.55;
      u.uLit.value = 0.98;
      u.uDark.value = 0.75;
    }
    figure.draw(renderer);
  }
  const [m, n] = shot.move ?? [[0, 0, 0], [0, 0, 0]];
  const seen = shot.id === 'aurelis' || shot.id === 'logo' ? smooth(0, 1.5, s) : 1;
  for (const field of shot.motes ?? []) motes.draw(renderer, field, t, [mix(m[0], n[0], k), mix(m[1], n[1], k), mix(m[2], n[2], k)], seen);
}

/** A part of a pixel, another one for every exposure: it smooths the edges of what is cut out. */
const jitter: [number, number] = [0, 0];
const mixed = target();
const single = target();
function moment(t: number, kick: number): Texture {
  const shots = SHOTS.filter((shot) => t >= shot.from && t < shot.to);
  const top = shots.at(-1);
  if (!top) {
    renderer.setRenderTarget(single);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    return single.texture;
  }
  const below = shots.at(-2);
  const come = top.fade ? smooth(0, top.fade, t - top.from) : 1;
  drawShot(top, t, now, kick);
  if (!below || come >= 1) return now.texture;
  drawShot(below, t, under, kick);
  dissolve.u.uA.value = under.texture;
  dissolve.u.uB.value = now.texture;
  dissolve.u.uK.value = come;
  renderer.setRenderTarget(mixed);
  dissolve.draw(renderer);
  return mixed.texture;
}

/** The blow of the Crown and the opening of the Veil go through the air. */
function wave(t: number): [number, number, number, number] {
  for (const [at, y, power] of [[bar(8), 0.5, 0.034], [bar(14), 0.4, 0.022]] as const) {
    const age = t - at;
    if (age >= 0 && age < 1.2) return [0.5, y, 1.35 * (1 - Math.exp(-age * 2.8)), power * Math.exp(-age * 3)];
  }
  return [0.5, 0.5, 0, 0];
}

/** Where things fly fast the shutter needs more exposures, or they fall apart into copies. */
const exposures = (t: number): number => ((t > bar(8) - 0.05 && t < bar(9) + 0.3) || (t > bar(14) - 0.05 && t < bar(14) + 1) ? SAMPLES * 3 : SAMPLES);

function drawFrame(t: number, into: WebGLRenderTarget | null): void {
  const count = exposures(t);
  const { kick, flash, color } = blows(t);
  renderer.setRenderTarget(sum);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  for (let i = 0; i < count; i++) {
    jitter[0] = ((i * 0.7549) % 1) - 0.5;
    jitter[1] = ((i * 0.5698) % 1) - 0.5;
    // Within a shot only: the shutter closes before a cut.
    const cut = SHOTS.find((shot) => shot.to > t && shot.to <= t + SHUTTER)?.to ?? Infinity;
    copy.u.uMap.value = moment(Math.min(t + (i / count) * SHUTTER, cut - 1e-4), kick);
    copy.u.uK.value = 1 / count;
    renderer.setRenderTarget(sum);
    copy.draw(renderer);
  }
  let from: Texture = sum.texture;
  glow.forEach(([a, b], i) => {
    renderer.setRenderTarget(a);
    if (i === 0) {
      bright.u.uMap.value = from;
      bright.draw(renderer);
    } else {
      blur.u.uMap.value = from;
      blur.u.uStep.value.set(0.5 / a.width, 0.5 / a.height);
      blur.draw(renderer);
    }
    for (let pass = 0; pass < 2; pass++) {
      blur.u.uMap.value = a.texture;
      blur.u.uStep.value.set((1 + pass) / a.width, 0);
      renderer.setRenderTarget(b);
      blur.draw(renderer);
      blur.u.uMap.value = b.texture;
      blur.u.uStep.value.set(0, (1 + pass) / a.height);
      renderer.setRenderTarget(a);
      blur.draw(renderer);
    }
    from = a.texture;
  });

  const top = SHOTS.filter((shot) => t >= shot.from && t < shot.to).at(-1);
  const card = SHOTS.find((shot) => shot.scene === 'logo')!;
  const { shade, y } = drawTitles(pen, t, t - card.from);
  wordsTexture.needsUpdate = true;
  const u = finish.u;
  const rays = top?.rays ?? [0, 0, 0];
  const come = top?.fade ? smooth(0, top.fade, t - top.from) : 1;
  u.uRays.value.set(rays[0], rays[1], rays[2] * come * (top?.exposure?.(t - top.from, top.to - top.from) ?? 1));
  if (top?.scene === 'rift') {
    // Light breaks past the Titan.
    const age = t - bar(14);
    u.uRays.value.set(0.5, 0.27, 0.85 * smooth(0, 0.35, age) * (1 - 0.35 * smooth(1, 2.2, age)) * come);
  }
  u.uWave.value.set(...wave(t));
  const jolt = top?.scene === 'rift' || top?.scene === 'crown' ? kick * 0.007 : 0;
  u.uJolt.value.set(Math.sin(t * 67) * jolt, Math.sin(t * 81 + 1) * jolt * 1.6);
  u.uFlash.value = flash;
  u.uFlashColor.value.set(...color);
  u.uKick.value = kick;
  u.uShade.value = shade;
  u.uShadeY.value = y - 0.02;
  u.uFade.value = smooth(0, 0.5, t) * (1 - smooth(LENGTH - 1.3, LENGTH - 0.15, t));
  u.uFrame.value = Math.round(t * FPS);
  renderer.setRenderTarget(into);
  finish.draw(renderer);
}

// ── Out to the script, or on the screen ──────────────────────────────────

const report = (path: string, body?: BodyInit): Promise<Response> => fetch(path, { method: 'POST', ...(body && { body }) });

async function start(): Promise<void> {
  const only = query.get('at');
  const times = only ? only.split(',').map(Number) : [];
  const first = Number(query.get('from') ?? 0);
  const last = Number(query.get('to') ?? LENGTH);
  const needed = only ? SHOTS.filter((s) => times.some((t) => t >= s.from && t < s.to)) : query.has('t') ? SHOTS.filter((s) => Number(query.get('t')) >= s.from && Number(query.get('t')) < s.to) : SHOTS.filter((s) => s.to > first && s.from < last);
  await load(needed);
  if (query.has('t')) {
    await wind(Number(query.get('t')));
    drawFrame(Number(query.get('t')), null);
    return;
  }
  const frame = new WebGLRenderTarget(W, H, { type: UnsignedByteType, depthBuffer: false });
  const pixels = new Uint8Array(W * H * 4);
  const list = only ? times : Array.from({ length: Math.round((last - first) * FPS) }, (_, i) => first + i / FPS);
  let sent: Promise<unknown> = Promise.resolve();
  for (const t of list) {
    await wind(t);
    drawFrame(t, frame);
    renderer.readRenderTargetPixels(frame, 0, 0, W, H, pixels);
    await sent;
    sent = report('/__trailer/frame', pixels.slice());
  }
  await sent;
  await report('/__trailer/done');
}

const fail = (error: unknown): void => void report('/__trailer/fail', String((error as Error)?.stack ?? error)).catch(() => undefined);
window.addEventListener('error', (event) => fail(event.error ?? event.message));
const say = console.error;
console.error = (...args: unknown[]) => {
  say(...args);
  fail(args.map(String).join(' '));
};
start().catch(fail);
