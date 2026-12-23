/**
 * A shot inside a picture: the camera moves through a painting that knows how
 * far every pixel is, from a depth map.
 *
 * For every pixel of the screen the shader walks from near to far until it
 * meets the picture, so near things slide over far ones. On top of that the
 * painting comes alive: water, clouds and lava flow (two copies of the flow,
 * half a cycle apart, faded into each other), cloth sways, fires and crystals
 * pulse, mist drifts between near and far, falling shards burn in the sky and
 * go down behind the hills.
 *
 * A living shot (`clip` in script.ts) comes through here too: its frames take
 * the place of the painting, at the height they were cut from it, so shards
 * and lamps keep their places.
 */
import {
  CanvasTexture,
  CustomBlending,
  LinearFilter,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  OrthographicCamera,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  DataTexture,
  type Texture,
  type WebGLRenderer,
} from 'three';

const FULLSCREEN = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const NOISE = /* glsl */ `
  uniform sampler2D uNoise;
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return texture2D(uNoise, (i + f + 0.5) / 256.0).r;
  }
  float fbm(vec2 p) {
    float v = 0.5 * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p;
    v += 0.25 * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p;
    v += 0.125 * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p;
    v += 0.0625 * noise(p);
    return v / 0.9375;
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;
  uniform sampler2D uArt, uDepth, uFlow, uMask;
  uniform vec4 uView;      // centre and size of the frame, in the picture (y down)
  uniform vec3 uMove;      // the camera: aside, up, and into the picture
  uniform float uPivot;    // the depth that stays in place
  uniform float uTime;
  uniform vec3 uSky;       // drift of the sky, and how near it may reach
  uniform vec4 uSway;      // direction, speed, waves over the picture
  uniform vec2 uGlow;      // pulse of what is warm, of what is violet
  uniform vec4 uFog;       // colour, amount
  uniform vec2 uFogAt;     // height it starts from, softness
  uniform float uDof, uFocus;
  uniform float uRain;
  uniform vec4 uMeteor[6]; // from, to
  uniform vec3 uFall[6];   // progress (past 1: seconds since it struck), how near it may be hidden, size
  uniform vec4 uLamp[3];   // place, radius, strength
  uniform vec3 uLampColor;
  uniform float uExposure, uSaturation;
  uniform vec2 uBand;      // the part of the height that uArt covers: a clip is 16:9, the paintings 3:2
  uniform float uFront;    // above zero: only what is nearer than this, to lay over things that stand in the picture
  uniform vec4 uSpill;     // light from behind: its place on the screen, width, strength
  varying vec2 vUv;
  ${NOISE}

  float deep(vec2 uv) { return texture2D(uDepth, vec2(uv.x, 1.0 - uv.y)).r; }
  /** The far land has only a few steps of depth: without this the hills end in terraces. */
  float smoothDeep(vec2 uv) {
    float sum = 0.0;
    for (int i = 0; i < 13; i++) sum += deep(uv + vec2(mod(float(i) * 0.618, 1.0) * 0.012 - 0.006, (float(i) / 12.0 - 0.5) * 0.022));
    return sum / 13.0;
  }
  vec2 at(vec2 p, float d) {
    float k = d - uPivot;
    return uView.xy + (p - uView.xy - uMove.xy * k) / (1.0 + uMove.z * k);
  }
  vec3 art(vec2 uv, float blur) { return texture2D(uArt, vec2(uv.x, 1.0 - (uv.y - uBand.x) / uBand.y), blur).rgb; }

  float rain(vec2 p, float t) {
    float sum = 0.0;
    for (int i = 0; i < 3; i++) {
      float k = 1.0 + float(i) * 0.7;
      vec2 q = p * vec2(70.0, 5.0) * k + vec2(p.y * 9.0 * k, t * (17.0 + float(i) * 3.0));
      vec2 c = floor(q);
      float r = noise(c * 1.7 + float(i) * 31.0);
      vec2 f = fract(q) - 0.5;
      sum += step(0.74, r) * smoothstep(0.09, 0.0, abs(f.x)) * smoothstep(0.5, 0.0, abs(f.y)) / k;
    }
    return sum;
  }

  void main() {
    vec2 s = vec2(vUv.x, 1.0 - vUv.y);
    vec2 p = uView.xy + (s - 0.5) * uView.zw;

    // Walk from the nearest plane to the farthest, then close in on the surface.
    const float STEPS = 56.0;
    float d = 1.0;
    float before = 1.0;
    for (float i = 0.0; i < STEPS; i++) {
      d = 1.0 - i / STEPS;
      if (deep(at(p, d)) >= d) break;
      before = d;
      d = 0.0;
    }
    float low = d;
    for (int i = 0; i < 6; i++) {
      float m = 0.5 * (low + before);
      if (deep(at(p, m)) >= m) low = m; else before = m;
    }
    d = low;
    vec2 uv = at(p, d);
    vec4 mask = texture2D(uMask, vec2(uv.x, 1.0 - uv.y));

    // Cloth, wings, branches; and the shimmer of water.
    uv += uSway.xy * mask.r * (sin(uTime * uSway.z - uv.x * uSway.w - uv.y * uSway.w * 0.7) + 0.35 * sin(uTime * uSway.z * 1.9 + uv.y * uSway.w * 1.7));
    vec2 wave = vec2(sin(uv.y * 420.0 + uTime * 2.6) + sin(uv.y * 260.0 - uTime * 1.7 + uv.x * 60.0), sin(uv.x * 160.0 + uTime * 2.1) * 0.4);
    uv += mask.g * wave * 0.0011;

    float blur = uDof * smoothstep(0.03, 0.75, abs(d - uFocus)) - 0.4;
    vec3 col = art(uv, blur);

    // What flows by itself, along the painted direction.
    vec2 v = (texture2D(uFlow, vec2(uv.x, 1.0 - uv.y)).rg - 0.50196) * 0.4;
    if (dot(v, v) > 1e-5) {
      const float CYCLE = 1.7;
      float a = fract(uTime / CYCLE + noise(uv * 7.0) * 0.35);
      float b = fract(a + 0.5);
      vec3 ca = art(uv - v * (a - 0.5) * CYCLE, blur);
      vec3 cb = art(uv - v * (b - 0.5) * CYCLE, blur);
      col = mix(ca, cb, abs(a * 2.0 - 1.0));
    }
    // The sky drifts, but never takes the towers with it.
    float sky = smoothstep(uSky.z, uSky.z * 0.4, d);
    if (sky > 0.0 && dot(uSky.xy, uSky.xy) > 0.0) {
      const float CYCLE = 9.0;
      float a = fract(uTime / CYCLE);
      float b = fract(a + 0.5);
      vec2 ua = uv - uSky.xy * (a - 0.5) * CYCLE;
      vec2 ub = uv - uSky.xy * (b - 0.5) * CYCLE;
      float ka = smoothstep(uSky.z, uSky.z * 0.4, deep(ua));
      float kb = smoothstep(uSky.z, uSky.z * 0.4, deep(ub));
      vec3 moved = mix(mix(col, art(ua, blur), ka), mix(col, art(ub, blur), kb), abs(a * 2.0 - 1.0));
      col = mix(col, moved, sky);
    }

    col = mix(vec3(dot(col, vec3(0.3, 0.59, 0.11))), col, uSaturation);

    // Fires, windows, lava; crystals, veins, rifts.
    float warm = smoothstep(0.22, 0.6, col.r - col.b) * smoothstep(0.5, 0.95, col.r);
    float violet = smoothstep(0.12, 0.42, min(col.r, col.b) - col.g) * smoothstep(0.38, 0.85, col.b);
    float beat = 0.45 + 1.1 * noise(uv * 9.0 + vec2(uTime * 1.3, -uTime * 2.1));
    col *= 1.0 + (uGlow.x * warm + uGlow.y * violet) * beat;

    // Mist: thin near the camera, thick far away, moving with the depth it hangs at.
    if (uFog.a > 0.0) {
      vec2 q = vec2(uv.x * 1.5, uv.y);
      float m = fbm(q * vec2(3.2, 6.0) + vec2(-uTime * 0.05, uTime * 0.012) + d * 3.0);
      float n = fbm(q * vec2(6.5, 11.0) + vec2(-uTime * 0.11, 0.0) + 20.0 + d * 5.0);
      float height = smoothstep(uFogAt.x, uFogAt.x + uFogAt.y, uv.y);
      float k = uFog.a * height * smoothstep(0.32, 0.85, m * 0.65 + n * 0.45) * (1.0 - smoothstep(0.15, 0.95, d));
      col = mix(col, uFog.rgb, clamp(k, 0.0, 0.92));
    }

    vec2 wide = vec2(1.5, 1.0);
    // The shards of the Crown come down, and light the land where they strike.
    for (int i = 0; i < 6; i++) {
      vec3 f = uFall[i];
      if (f.x <= 0.0) continue;
      vec2 a = uMeteor[i].xy * wide;
      vec2 b = uMeteor[i].zw * wide;
      vec2 here = uv * wide;
      float k = min(f.x, 1.0);
      vec2 head = mix(a, b, k);
      vec2 dir = normalize(b - a);
      float after = max(f.x - 1.0, 0.0);
      vec2 r = here - head;
      float along = dot(r, -dir);
      float across = abs(dot(r, vec2(-dir.y, dir.x)));
      float tail = 0.5 * f.z * k;
      float t = clamp(along / max(tail, 1e-4), 0.0, 1.0);
      float width = (0.0042 * (1.0 - t) + 0.0006) * f.z;
      float streak = exp(-across / width) * (1.0 - t) * (1.0 - t) * step(0.0, along);
      float dist = length(r);
      float glow = exp(-dist / (0.0055 * f.z)) * 2.4 + exp(-dist / (0.04 * f.z)) * 0.16;
      float seen = 1.0 - smoothstep(f.y, f.y + 0.03, d);
      float flying = 1.0 - smoothstep(0.0, 0.12, after);
      col += (vec3(1.0, 0.72, 0.4) * streak * 1.9 + vec3(1.0, 0.86, 0.66) * glow) * seen * flying;
      if (after > 0.0) {
        vec2 e = here - b;
        float blast = exp(-after * 2.3) * smoothstep(0.0, 0.05, after);
        float near = exp(-length(e * vec2(1.0, 1.6)) / ((0.05 + after * 0.05) * f.z));
        float land = exp(-length(e) / (0.3 * f.z));
        col += vec3(1.0, 0.8, 0.55) * near * blast * 1.5 * seen;
        col *= 1.0 + vec3(1.5, 1.05, 0.7) * land * blast * 0.9;
        // What is left in the ground is not golden any more.
        float scar = smoothstep(0.35, 1.6, after) * exp(-length(e * vec2(1.0, 2.2)) / (0.045 * f.z));
        col += vec3(0.52, 0.32, 1.0) * scar * 0.9 * seen;
      }
    }

    // The lamps burn on when the rest goes dark.
    col *= uExposure;
    for (int i = 0; i < 3; i++) {
      vec4 l = uLamp[i];
      if (l.w <= 0.0) continue;
      float r = length((uv - l.xy) * wide) / l.z;
      col += uLampColor * l.w * (exp(-r * 6.0) * 1.3 + exp(-r * 1.8) * 0.4) + col * uLampColor * l.w * exp(-r * 1.1) * 0.8;
    }
    if (uRain > 0.0) col += vec3(0.6, 0.75, 0.85) * rain(s * vec2(1.78, 1.0) + uMove.xy, uTime) * uRain * (0.35 + col);

    // A light behind the land: it lies on the ground and burns along the ridges.
    if (uSpill.w > 0.0) {
      float across = exp(-pow((s.x - uSpill.x) / uSpill.z, 2.0));
      float ridge = clamp((smoothDeep(uv) - smoothDeep(uv - vec2(0.0, 0.007))) * 26.0, 0.0, 1.0);
      vec3 violet = vec3(0.62, 0.4, 1.0);
      float lum = dot(col, vec3(0.3, 0.59, 0.11));
      col = mix(col, vec3(lum) * vec3(0.9, 0.75, 1.35), 0.55 * across);
      col += (lum * 4.0 + 0.02) * violet * across * uSpill.w * smoothstep(1.0, 0.6, s.y);
      col += violet * ridge * across * uSpill.w * 0.4 * smoothstep(0.95, 0.75, s.y);
    }
    float a = uFront > 0.0 ? smoothstep(uFront * 0.4, uFront * 1.1, smoothDeep(uv)) : 1.0;
    gl_FragColor = vec4(col * a, a);
  }
`;

type Pt = [number, number];
/** Painted by hand over the picture, in its own coordinates (0..1, y down). */
export interface Life {
  /** What flows: an outline and a speed (parts of the picture a second). */
  flow?: Array<{ at: Pt[]; by: Pt }>;
  /** What sways, 0..1. */
  sway?: Array<{ at: Pt[]; by?: number }>;
  /** Still water that shimmers. */
  water?: Pt[][];
}

export function lifeMaps(life: Life = {}): { flow: Texture; mask: Texture } {
  const paint = (base: string, soft: number, draw: (g: CanvasRenderingContext2D, fill: (at: Pt[], style: string) => void) => void): Texture => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [768, 512];
    const g = canvas.getContext('2d')!;
    g.fillStyle = base;
    g.fillRect(0, 0, 768, 512);
    g.filter = `blur(${soft}px)`;
    g.globalCompositeOperation = 'source-over';
    draw(g, (at, style) => {
      g.fillStyle = style;
      g.beginPath();
      at.forEach(([x, y], i) => (i ? g.lineTo(x * 768, y * 512) : g.moveTo(x * 768, y * 512)));
      g.fill();
    });
    const texture = new CanvasTexture(canvas);
    texture.minFilter = texture.magFilter = LinearFilter;
    texture.generateMipmaps = false;
    return texture;
  };
  const byte = (v: number): number => Math.round(128 + (v / 0.4) * 255);
  return {
    flow: paint('rgb(128,128,0)', 5, (_g, fill) => life.flow?.forEach(({ at, by }) => fill(at, `rgb(${byte(by[0])},${byte(by[1])},0)`))),
    mask: paint('#000', 12, (g, fill) => {
      g.globalCompositeOperation = 'lighter';
      life.sway?.forEach(({ at, by = 1 }) => fill(at, `rgb(${Math.round(by * 255)},0,0)`));
      life.water?.forEach((at) => fill(at, 'rgb(0,255,0)'));
    }),
  };
}

export function noiseTexture(): DataTexture {
  const data = new Uint8Array(256 * 256 * 4);
  let s = 77003;
  for (let i = 0; i < data.length; i++) {
    s = (s * 16807) % 2147483647;
    data[i] = (s >> 8) & 255;
  }
  const texture = new DataTexture(data, 256, 256);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** One full-screen pass. */
export class Pass<U extends Record<string, { value: unknown }>> {
  readonly material: ShaderMaterial;
  private scene = new Scene();
  private camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  constructor(
    fragment: string,
    readonly u: U,
    extra: Partial<ShaderMaterial> = {},
  ) {
    this.material = new ShaderMaterial({ vertexShader: FULLSCREEN, fragmentShader: fragment, uniforms: u, depthTest: false, depthWrite: false, ...(extra as object) });
    const mesh = new Mesh(new PlaneGeometry(2, 2), this.material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }
  draw(renderer: WebGLRenderer): void {
    renderer.render(this.scene, this.camera);
  }
}

export const createPicture = (noise: Texture) =>
  new Pass(fragmentShader, {
    uArt: { value: null as Texture | null },
    uDepth: { value: null as Texture | null },
    uFlow: { value: null as Texture | null },
    uMask: { value: null as Texture | null },
    uNoise: { value: noise },
    uView: { value: new Vector4() },
    uMove: { value: new Vector3() },
    uPivot: { value: 0.3 },
    uTime: { value: 0 },
    uSky: { value: new Vector3() },
    uSway: { value: new Vector4() },
    uGlow: { value: new Vector2() },
    uFog: { value: new Vector4() },
    uFogAt: { value: new Vector2(0, 1) },
    uDof: { value: 0 },
    uFocus: { value: 0.3 },
    uRain: { value: 0 },
    uMeteor: { value: Array.from({ length: 6 }, () => new Vector4()) },
    uFall: { value: Array.from({ length: 6 }, () => new Vector3()) },
    uLamp: { value: Array.from({ length: 3 }, () => new Vector4()) },
    uLampColor: { value: new Vector3(1, 1, 1) },
    uExposure: { value: 1 },
    uBand: { value: new Vector2(0, 1) },
    uSaturation: { value: 1 },
    uFront: { value: 0 },
    uSpill: { value: new Vector4() },
  }, { transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, premultipliedAlpha: true });
