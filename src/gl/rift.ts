/**
 * Rift: the Veil tears and a Titan walks out of the Hollow (chapter V).
 * Drawn over the DOM backdrop of the chapter, in one full-screen pass, from a
 * few parameters the scroll drives:
 *   - `web`: cracks run over the king's face from between his eyes, with
 *     light behind them, and a hairline tear splits it;
 *   - `open`: the tear widens to a tall ragged opening. Behind it are the
 *     clouds of the Hollow, lit from inside; they smoke out over its edge;
 *   - `near`: the Titan comes from a dim figure deep in the clouds to its
 *     full height; `out` lets it stand in front of the edges.
 *
 * The cracks are the borders of a Voronoi pattern bent by noise, with some
 * of them left out, so they branch and end like cracks in stone; they are
 * only computed near the edge. Smooth noise comes from one small random
 * texture, one lookup an octave.
 */
import {
  DataTexture,
  LinearFilter,
  Mesh,
  NormalBlending,
  OrthographicCamera,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { slotBox } from './dock.ts';
import type { GlLayer } from './stage.ts';
import { loadTexture, warmShaders } from './texture.ts';

const vertexShader = /* glsl */ `
  uniform vec4 uRect;
  uniform vec2 uView;
  varying vec2 vPos;

  void main() {
    // Screen heights from the top left corner of the backdrop.
    vPos = (position.xy * vec2(1.0, -1.0) + 0.5) * uRect.zw / uRect.w;
    vec2 p = uRect.xy + (position.xy * vec2(1.0, -1.0) + 0.5) * uRect.zw;
    gl_Position = vec4(p.x / uView.x * 2.0 - 1.0, 1.0 - p.y / uView.y * 2.0, 0.0, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;

  uniform sampler2D uTitan;
  uniform sampler2D uNoise;
  uniform vec2 uCentre;
  uniform float uHalf;
  uniform float uWeb;
  uniform float uOpen;
  uniform float uNear;
  uniform float uOut;
  uniform float uFlash;
  uniform float uFade;
  uniform float uTime;
  uniform float uPixel;
  uniform float uTitanX;
  uniform float uTitanSize;
  uniform float uTitanFeet;
  uniform float uShade;

  varying vec2 vPos;

  const vec3 NIGHT = vec3(0.022, 0.012, 0.042);
  const vec3 DEEP = vec3(0.105, 0.05, 0.215);
  const vec3 MID = vec3(0.35, 0.215, 0.63);
  const vec3 PALE = vec3(0.8, 0.68, 1.0);

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return texture2D(uNoise, (i + f + 0.5) / 256.0).r;
  }

  vec3 rnd(vec2 cell) {
    return texture2D(uNoise, (cell + 0.5) / 256.0).gba;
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

  // A line of random points joined by straight pieces.
  float jag(float x, float row) {
    float i = floor(x);
    float a = texture2D(uNoise, (vec2(i, row) + 0.5) / 256.0).b;
    float b = texture2D(uNoise, (vec2(i + 1.0, row) + 0.5) / 256.0).b;
    return mix(a, b, x - i);
  }

  // How far a point is outside the tear (below zero: inside). A tall almond,
  // leaning a little and bent, like a pupil, with a ragged edge.
  float outside(vec2 q) {
    float reach = 0.02 + uWeb * 0.72;
    float x = q.x + q.y * uOpen * 0.16 + (noise(vec2(q.y * 5.0, 3.0)) - 0.5) * 0.05 + (noise(vec2(q.y * 21.0, 9.0)) - 0.5) * 0.014;
    float y = q.y / reach;
    float w = (0.0035 * uWeb + uOpen * uHalf) * max(0.0, 1.0 - y * y * 0.92);
    float d = abs(x) - w + max(0.0, abs(q.y) - reach);
    // Each side is torn on its own, in straight splinters, so no islands of
    // the picture are left hanging in the opening.
    float ragged = min(1.0, uOpen * 2.0);
    float side = x < 0.0 ? 5.0 : 90.0;
    float t = q.y + x * 0.25 * ragged;
    d += (jag(t * 5.0, side) - 0.5) * 0.15 * ragged;
    d += (jag(t * 13.0, side + 9.0) - 0.5) * 0.07 * ragged;
    d += (jag(t * 37.0, side + 21.0) - 0.5) * 0.024 * ragged;
    d += (noise(q * vec2(60.0, 40.0)) - 0.5) * 0.008 * ragged;
    return d;
  }

  const vec2 CELLS = vec2(9.0, 6.0);

  // The nearest crack: x, how far it is; y, its own strength (0: left out).
  vec2 crack(vec2 q) {
    q += (vec2(noise(q * 13.0), noise(q * 13.0 + 31.0)) - 0.5) * 0.05;
    q += (vec2(noise(q * 47.0), noise(q * 47.0 + 57.0)) - 0.5) * 0.016;
    vec2 p = q * CELLS + 40.0;
    vec2 n = floor(p);
    vec2 f = fract(p);
    vec2 best = vec2(0.0);
    vec2 bestR = vec2(0.0);
    float dist = 8.0;
    for (int j = -1; j <= 1; j++)
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 r = g + rnd(n + g).xy - f;
        float d = dot(r, r);
        if (d < dist) { dist = d; best = g; bestR = r; }
      }
    vec2 found = vec2(8.0, 0.0);
    for (int j = -2; j <= 2; j++)
      for (int i = -2; i <= 2; i++) {
        vec2 g = best + vec2(float(i), float(j));
        vec2 r = g + rnd(n + g).xy - f;
        vec2 to = r - bestR;
        if (dot(to, to) > 1e-4) {
          float b = dot(0.5 * (bestR + r), normalize(to));
          // Both sides of a border agree on its strength.
          if (b < found.x) found = vec2(b, rnd(mod(n * 2.0 + g + best, 256.0)).z);
        }
      }
    return vec2(found.x / 7.5, smoothstep(0.3, 0.6, found.y));
  }

  // The clouds of the Hollow, with a light deep inside.
  vec3 hollow(vec2 q, out float light) {
    vec2 p = q * vec2(3.4, 2.7);
    float t = uTime * 0.035;
    vec2 warp = vec2(fbm(p + vec2(t, -t * 1.4)), fbm(p + vec2(5.2 - t, 1.3)));
    float n = fbm(p * 1.25 + warp * 2.3 + vec2(0.0, t * 2.0));
    float ridge = 1.0 - abs(fbm(p * 2.1 + warp * 3.1 - vec2(t, 0.0)) * 2.0 - 1.0);
    vec2 c = (q - vec2(0.0, -0.13)) * vec2(1.25, 0.95);
    light = exp(-dot(c, c) * 7.0);
    // Now and then something flashes far away in the clouds.
    float beat = floor(uTime * 0.45);
    vec3 r = rnd(vec2(mod(beat, 251.0), 7.0));
    float age = fract(uTime * 0.45);
    float bolt = step(0.35, r.z) * exp(-age * 7.0) * (0.6 + 0.4 * sin(age * 70.0));
    vec2 where = q - (r.xy - 0.5) * vec2(0.8, 0.7);
    float flash = bolt * exp(-dot(where, where) * 16.0);

    float body = smoothstep(0.28, 0.78, n);
    vec3 col = mix(DEEP * 0.5, DEEP * 1.25, body);
    col += MID * ridge * ridge * body * 0.3;
    col += MID * light * (0.3 + 1.0 * body * ridge);
    col += PALE * light * light * pow(ridge, 3.0) * body * 0.75;
    col += mix(MID, PALE, ridge) * flash * (0.25 + body) * 1.2;
    // Darker away from the light, so it has depth.
    col *= 0.5 + 0.6 * smoothstep(0.02, 0.6, light + flash);
    return col;
  }

  vec4 titanAt(vec2 uv) {
    vec2 inside = step(vec2(0.002), uv) * step(uv, vec2(0.998));
    return texture2D(uTitan, uv) * inside.x * inside.y;
  }

  // Where on the picture of the Titan this point is.
  vec2 titanUv() {
    float size = mix(uTitanSize * 0.434, uTitanSize, uNear);
    float feet = mix(uTitanFeet * 0.708, uTitanFeet, uNear);
    float centre = mix(uCentre.x, uTitanX, uNear);
    vec2 uv = vec2((vPos.x - centre) / (size * 2.0 / 3.0) + 0.5, (feet - vPos.y) / size);
    // It breathes: the chest rises, the feet stay.
    uv.y -= sin(uTime * 0.9) * 0.0022 * smoothstep(0.2, 0.9, uv.y);
    return uv;
  }

  void main() {
    vec2 q = vPos - uCentre;
    float far = outside(q);

    // ── The tear, and the light in the cracks around it ───────────────
    float hole = smoothstep(1.2 * uPixel, -1.2 * uPixel, far);
    float hot = 0.0;
    // How bright the edge is changes along it.
    float vary = noise(q * vec2(5.0, 4.0) + vec2(0.0, uTime * 0.22));
    // White-hot while it tears; once open, it only burns here and there.
    vary = mix(0.3 + 1.1 * vary, 0.1 + 1.0 * smoothstep(0.45, 0.95, vary), uOpen * uOpen);
    hot += exp(-abs(far) * 300.0) * vary;
    hot += exp(-abs(far) * 42.0) * vary * 0.28;
    float reach = mix(0.03 + 0.34 * uWeb, 0.12, uOpen);
    if (far > 0.0 && far < reach && uWeb > 0.0) {
      vec2 c = crack(q);
      float fade = 1.0 - far / reach;
      fade *= fade;
      float width = 0.0022 * fade;
      hot += (smoothstep(width + 1.5 * uPixel, width * 0.4, c.x) * 0.95 + exp(-c.x * 130.0) * 0.22) * c.y * fade * mix(1.0, 0.4, uOpen);
    }

    float light = 0.0;
    vec3 col = vec3(0.0);
    float alpha = hole;
    // Outside the opening its light only falls on the dark in front of it.
    float spill = exp(-max(far, 0.0) * 6.5) * (0.3 * uWeb + 0.7 * uOpen);
    // The clouds are the dearest part: not counted where the Titan stands in front of them.
    bool covered = false;
    if (uNear > 0.16 && hole > 0.999) covered = titanAt(titanUv()).a > 0.998;
    if (hole > 0.001 && !covered) {
      col = hollow(q, light);
      // The first light through the cracks is much stronger.
      col += mix(MID, PALE, 0.5 + 0.5 * uFlash) * uFlash;
      // The edge of the Veil is thick: the light catches it just inside.
      col += MID * exp(min(far, 0.0) * 30.0) * 0.28 * uOpen;
      col *= hole;
    }
    // The clouds smoke out over the edge.
    float smoke = 0.0;
    if (uOpen > 0.0 && hole < 1.0 && far < 0.55)
      smoke = (1.0 - hole) * exp(-max(far, 0.0) * 13.0) * smoothstep(0.35, 0.8, fbm(q * vec2(6.0, 5.0) - vec2(uTime * 0.03, uTime * 0.05))) * uOpen;

    // ── The Titan ─────────────────────────────────────────────────────
    if (uNear > 0.001) {
      vec2 uv = titanUv();
      if (uv.x > -0.1 && uv.x < 1.1 && uv.y > 0.0 && uv.y < 1.05) {
        vec4 t = titanAt(uv);
        vec3 stone = t.rgb;
        float lum = dot(stone, vec3(0.3, 0.59, 0.11));
        float vein = smoothstep(0.1, 0.42, min(stone.r, stone.b) - stone.g);
        // The art was lit in a warm studio: grade it to the light of the rift.
        stone = mix(stone, lum * vec3(0.86, 0.8, 1.32), 0.62);
        stone *= 0.5 + 0.55 * smoothstep(0.2, 0.95, uv.y);
        // Rim: the light behind it catches the edges.
        vec2 e = vec2(0.0085, 0.0057);
        float right = titanAt(uv + vec2(e.x, 0.0)).a;
        float left = titanAt(uv - vec2(e.x, 0.0)).a;
        float up = titanAt(uv + vec2(0.0, e.y)).a;
        float down = titanAt(uv - vec2(0.0, e.y)).a;
        float side = clamp(t.a - min(left, right), 0.0, 1.0) * 0.45;
        float top = clamp(down - up, 0.0, 1.0);
        float rim = (side + top) * t.a * (0.25 + 0.75 * noise(uv * vec2(16.0, 24.0))) * smoothstep(0.1, 0.7, uv.y);
        vec3 body = stone + mix(MID, PALE, 0.55) * rim * (0.6 + lum * 2.4);
        // The veins burn, and the glow runs slowly up the body.
        float pulse = 0.75 + 0.45 * sin(uTime * 1.5 - uv.y * 9.0);
        body += vein * t.rgb * vec3(0.5, 0.7, 0.95) * pulse;
        // Deep in the clouds only the shape and the veins are seen.
        float haze = (1.0 - uNear) * 0.85;
        body = mix(body, (DEEP * 0.4 + vein * vec3(0.5, 0.2, 0.75)) * t.a, haze);
        float shown = mix(hole, 1.0, uOut) * smoothstep(0.0, 0.16, uNear);
        body *= shown;
        float a = t.a * shown;
        col = col * (1.0 - a) + body;
        alpha = alpha * (1.0 - a) + a;
        hot *= 1.0 - a * uOut;
        smoke *= 1.0 - a;
        spill *= 1.0 - a;
        // The eyes, seen before the rest of it.
        vec2 el = (uv - vec2(0.4155, 0.8975)) * vec2(0.667, 1.0);
        vec2 er = (uv - vec2(0.4575, 0.8985)) * vec2(0.667, 1.0);
        float eyes = exp(-dot(el, el) * 26000.0) + exp(-dot(er, er) * 26000.0) + 0.3 * (exp(-dot(el, el) * 2600.0) + exp(-dot(er, er) * 2600.0));
        col += vec3(0.85, 0.6, 1.0) * eyes * shown * (0.85 + 0.15 * sin(uTime * 3.1));
      }
    }

    col += vec3(0.93, 0.86, 1.0) * hot * (0.55 + 0.6 * uFlash);
    col += MID * hot * 0.7;
    col += MID * smoke * 0.62;
    alpha = max(alpha, smoke * 0.5);
    col += MID * spill * (0.13 + 0.25 * uFlash);

    // ── Mist over the ground, in front of it all ──────────────────────
    float low = smoothstep(0.66, 1.0, vPos.y);
    if (low > 0.0 && uOpen > 0.0) {
      float m = fbm(vec2(vPos.x * 2.2 - uTime * 0.03, vPos.y * 5.0 + uTime * 0.02));
      float across = exp(-pow((vPos.x - uCentre.x) / (uHalf * 1.7), 2.0));
      float mist = clamp(low * (0.35 + 1.5 * m) * across, 0.0, 1.0) * smoothstep(0.1, 0.8, uOpen);
      vec3 lit = mix(NIGHT, DEEP * 1.1 + MID * 0.22 * m, across);
      col = mix(col, lit, mist * 0.92);
      alpha = mix(alpha, 1.0, mist * 0.92);
    }

    // The dark the copy stands on, where it lies over the Titan.
    float shade = uShade * smoothstep(0.34, 0.66, vPos.y) * 0.93;
    col = col * (1.0 - shade) + NIGHT * 0.5 * shade;
    alpha = max(alpha, shade);

    // The backdrop of the chapter melts into the page above and below.
    float ends = clamp(vPos.y / 0.14, 0.0, 1.0) * smoothstep(0.0, mix(0.16, 0.6, 1.0 - uFade), 1.0 - vPos.y);
    // A grain of noise keeps the dark gradients from banding.
    col += (rnd(floor(mod(vPos / uPixel, 256.0))).x - 0.5) / 160.0 * alpha;
    gl_FragColor = vec4(max(col, 0.0), alpha) * ends * uFade;
  }
`;

export interface Rift extends GlLayer {
  web: number;
  open: number;
  near: number;
  out: number;
  flash: number;
  /** 0..1: the dark under the copy, on narrow screens. */
  shade: number;
  /** 0..1: the opening moves from between the king's eyes to its own place. */
  shift: number;
  /** Fetches the picture and compiles the shader; the layer draws nothing before that. */
  load(renderer: WebGLRenderer): Promise<void>;
}

interface RiftOptions {
  /** The chapter's backdrop: the layer is drawn over it. */
  slot: HTMLElement;
  /** The one-column layout: the opening and the Titan in the middle, above the copy. */
  stacked: () => boolean;
  titanUrl: () => string;
  /** Where the cracks start, in CSS px of the backdrop. */
  origin: (width: number, height: number) => [number, number];
  isActive: () => boolean;
  /** See GlLayer.anchor. */
  anchor?: Element;
  onReady?: () => void;
}

function noiseTexture(): DataTexture {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  let s = 90210;
  for (let i = 0; i < data.length; i++) {
    s = (s * 16807) % 2147483647;
    data[i] = (s >> 8) & 255;
  }
  const texture = new DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createRift(options: RiftOptions): Rift {
  const uniforms = {
    uTitan: { value: null as Texture | null },
    uNoise: { value: null as Texture | null },
    uRect: { value: [0, 0, 1, 1] },
    uView: { value: [1, 1] },
    uCentre: { value: [0.5, 0.5] },
    uTitanX: { value: 0.5 },
    uTitanSize: { value: 1.06 },
    uTitanFeet: { value: 1.13 },
    uShade: { value: 0 },
    uHalf: { value: 0.4 },
    uWeb: { value: 0 },
    uOpen: { value: 0 },
    uNear: { value: 0 },
    uOut: { value: 0 },
    uFlash: { value: 0 },
    uFade: { value: 1 },
    uTime: { value: 0 },
    uPixel: { value: 0.001 },
  };
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: NormalBlending,
    premultipliedAlpha: true,
  });
  const mesh = new Mesh(new PlaneGeometry(1, 1), material);
  mesh.frustumCulled = false;
  const scene = new Scene();
  scene.add(mesh);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  let ready = false;
  let pixelRatio = 1;
  // The backdrop fades as the chapter leaves (ground.ts): so does this.
  const fade = (): number => Number.parseFloat(options.slot.style.opacity || '1');
  const layer: Rift = {
    order: 5,
    anchor: options.anchor,
    web: 0,
    open: 0,
    near: 0,
    out: 0,
    flash: 0,
    shift: 0,
    shade: 0,
    async load(renderer) {
      const noise = noiseTexture();
      const [titan] = await Promise.all([loadTexture(renderer, options.titanUrl()), warmShaders(renderer, scene, camera)]);
      renderer.initTexture(noise);
      uniforms.uTitan.value = titan;
      uniforms.uNoise.value = noise;
      ready = true;
      options.onReady?.();
    },
    isActive: () => ready && layer.web > 0.001 && fade() > 0 && options.isActive(),
    resize(width, height, ratio) {
      uniforms.uView.value = [width, height];
      pixelRatio = ratio;
    },
    update(time) {
      const rect = slotBox(options.slot);
      const [, , width, height] = rect;
      const aspect = width / height;
      const [ox, oy] = options.origin(width, height);
      const k = layer.shift;
      uniforms.uRect.value = rect;
      const stacked = options.stacked();
      // Where the opening ends up, in screen heights from the top left.
      const [toX, toY] = stacked ? [aspect * 0.5, 0.38] : [aspect * 0.7, 0.47];
      uniforms.uCentre.value = [(ox / height) * (1 - k) + toX * k, (oy / height) * (1 - k) + toY * k];
      uniforms.uTitanX.value = stacked ? aspect * 0.5 : aspect * 0.69;
      const size = stacked ? Math.min(0.9, aspect * 1.6) : 1.06;
      uniforms.uTitanSize.value = size;
      uniforms.uTitanFeet.value = stacked ? 0.09 + size * 0.95 : 1.13;
      // Wide enough to frame the Titan, but clear of the copy.
      uniforms.uHalf.value = stacked ? Math.min(0.36, aspect * 0.44) : Math.min(0.52, aspect * 0.252);
      uniforms.uWeb.value = layer.web;
      uniforms.uOpen.value = layer.open;
      uniforms.uNear.value = layer.near;
      uniforms.uOut.value = layer.out;
      uniforms.uFlash.value = layer.flash;
      uniforms.uShade.value = stacked ? layer.shade : 0;
      uniforms.uFade.value = fade();
      uniforms.uTime.value = time;
      uniforms.uPixel.value = 1 / (height * pixelRatio);
    },
    render(target: WebGLRenderer) {
      target.render(scene, camera);
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
      uniforms.uTitan.value?.dispose();
      uniforms.uNoise.value?.dispose();
    },
  };
  return layer;
}
