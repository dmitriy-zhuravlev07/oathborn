/**
 * Portrait: the hero of the selected class, drawn on the WebGL stage over its
 * DOM slot so it can change by light.
 *
 * Two pictures at once, `from` and `to`, and one parameter `progress` (0..1):
 *   - the leaving hero burns away into light: a noisy front rises through
 *     the picture from the feet up, with a hot edge in the colour of its class;
 *   - the new hero comes in as a dark silhouette lit only at the rim, then
 *     fills with colour from the bottom up.
 * At rest the hero has a faint rim of the class colour, so it sits in the
 * light behind it. The bottom of the picture fades out (the art is cut at
 * the thigh).
 *
 * Textures: see texture.ts.
 */
import {
  Mesh,
  NormalBlending,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { loadTexture, warmShaders } from './texture.ts';
import { slotBox } from './dock.ts';
import type { GlLayer } from './stage.ts';
import { createWatch } from './watch.ts';

const vertexShader = /* glsl */ `
  uniform vec4 uRect;
  uniform vec2 uView;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    // position is -0.5..0.5; place it over the slot (CSS px, y down).
    vec2 p = uRect.xy + (position.xy * vec2(1.0, -1.0) + 0.5) * uRect.zw;
    gl_Position = vec4(p.x / uView.x * 2.0 - 1.0, 1.0 - p.y / uView.y * 2.0, 0.0, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;

  uniform sampler2D uFrom;
  uniform sampler2D uTo;
  uniform float uHasFrom;
  uniform float uProgress;
  uniform float uTime;
  uniform float uReveal;
  uniform vec3 uFromColor;
  uniform vec3 uToColor;
  uniform vec2 uTexel;

  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.03;
      a *= 0.5;
    }
    return v;
  }

  // Picture, premultiplied; uv runs up, as three.js uploads it (flipY).
  vec4 pic(sampler2D map, vec2 uv) {
    vec2 inside = step(vec2(0.0), uv) * step(uv, vec2(1.0));
    return texture2D(map, uv) * inside.x * inside.y;
  }

  // How much of a light rim the picture has here: alpha minus its
  // neighbourhood, so only the silhouette edge lights up.
  float rim(sampler2D map, vec2 uv, float a) {
    float r = 0.0;
    vec2 d = uTexel * 7.0;
    r += pic(map, uv + vec2(d.x, 0.0)).a;
    r += pic(map, uv - vec2(d.x, 0.0)).a;
    r += pic(map, uv + vec2(0.0, d.y)).a;
    r += pic(map, uv - vec2(0.0, d.y)).a;
    r += pic(map, uv + d).a;
    r += pic(map, uv - d).a;
    return clamp(a - r / 6.0, 0.0, 1.0);
  }

  void main() {
    vec2 uv = vUv;
    // At rest, nearly all of the time: the picture and its faint rim, without the noise.
    if (uProgress >= 1.0) {
      vec4 still = pic(uTo, uv);
      float foot = smoothstep(0.0, 0.3, uv.y);
      still.rgb += uToColor * rim(uTo, uv, still.a) * 0.35;
      gl_FragColor = still * foot * foot * uReveal;
      return;
    }
    float n = fbm(uv * vec2(7.0, 10.5) + vec2(0.0, uTime * 0.05));
    // The legs are cut by the frame: let them fade into the dark.
    float floorFade = smoothstep(0.0, 0.3, uv.y);
    floorFade *= floorFade;

    // Leaving: a burning front from the bottom up, broken by noise.
    float tOut = clamp(uProgress / 0.55, 0.0, 1.0);
    float front = tOut * 1.35 - 0.2;
    float field = uv.y * 0.55 + n * 0.75 - 0.15;
    vec4 a = pic(uFrom, uv) * uHasFrom;
    float keepA = smoothstep(front - 0.008, front + 0.008, field);
    float live = step(0.001, tOut) * (1.0 - step(0.999, tOut));
    // A thin burning edge just ahead of the front, and a soft glow behind it.
    float ahead = field - front;
    float edgeA = smoothstep(0.035, 0.0, ahead) * step(0.0, ahead) * live;
    float glowA = smoothstep(0.1, 0.0, abs(ahead)) * live;
    vec4 outA = a * keepA;
    outA.rgb += uFromColor * (edgeA * 1.6 + glowA * 0.35) * a.a;
    outA.rgb += vec3(1.0) * smoothstep(0.01, 0.0, ahead) * step(0.0, ahead) * a.a * live * 0.6;

    // Arriving: a silhouette lit at the rim, then colour fills it upward.
    float tIn = clamp((uProgress - 0.3) / 0.7, 0.0, 1.0);
    vec4 b = pic(uTo, uv);
    float shape = smoothstep(0.0, 0.35, tIn);
    float fill = smoothstep(field - 0.06, field + 0.06, tIn * 1.4 - 0.25);
    vec3 body = mix(uToColor * 0.05 * b.a, b.rgb, fill);
    float edgeB = rim(uTo, uv, b.a);
    vec4 outB = vec4(body, b.a) * shape;
    // The rim: strong while the hero comes in, faint at rest.
    float rimLight = mix(1.6, 0.35, smoothstep(0.5, 1.0, tIn));
    outB.rgb += uToColor * edgeB * rimLight * shape;
    float seam = smoothstep(0.07, 0.0, abs(tIn * 1.4 - 0.25 - field)) * (1.0 - step(0.999, tIn)) * step(0.001, tIn);
    outB.rgb += uToColor * seam * b.a * 1.4;

    vec4 color = outA + outB * (1.0 - outA.a);
    gl_FragColor = color * floorFade * uReveal;
  }
`;

export interface Portrait extends GlLayer {
  /** 0..1: the change from the last picture to the current one. */
  progress: number;
  /** 0..1: the whole layer fades with this (section arriving). */
  reveal: number;
  /** Starts a change to the given picture once it is on the GPU. False when a later call has taken its place. */
  show(url: string, color: string): Promise<boolean>;
  /** Starts loading a picture before it is needed. */
  preload(url: string): Promise<void>;
  /** Compiles the shader ahead of the first frame. */
  warm(): Promise<void>;
}

interface PortraitOptions {
  renderer: WebGLRenderer;
  slot: HTMLElement;
  isActive: () => boolean;
  /** Picture size in pixels, for the rim (texel size). */
  size: [number, number];
}

function hexColor(hex: string): Vector3 {
  const v = Number.parseInt(hex.replace('#', ''), 16);
  return new Vector3(((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255);
}

export function createPortrait(options: PortraitOptions): Portrait {
  const uniforms = {
    uFrom: { value: null as Texture | null },
    uTo: { value: null as Texture | null },
    uHasFrom: { value: 0 },
    uProgress: { value: 1 },
    uReveal: { value: 0 },
    uTime: { value: 0 },
    uFromColor: { value: new Vector3(1, 1, 1) },
    uToColor: { value: new Vector3(1, 1, 1) },
    uTexel: { value: new Vector2(1 / options.size[0], 1 / options.size[1]) },
    uRect: { value: [0, 0, 1, 1] },
    uView: { value: [1, 1] },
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

  const cache = new Map<string, Promise<Texture>>();
  const load = (url: string): Promise<Texture> => {
    let texture = cache.get(url);
    if (!texture) {
      texture = loadTexture(options.renderer, url);
      cache.set(url, texture);
      // One that failed is asked for again the next time.
      texture.catch(() => cache.delete(url));
    }
    return texture;
  };

  const changed = createWatch();
  let ready = false;
  /** Counts the calls of show(): pictures may arrive in another order than they were asked for. */
  let asked = 0;
  let current = { texture: null as Texture | null, color: new Vector3(1, 1, 1) };

  const layer: Portrait = {
    order: 4,
    anchor: options.slot,
    progress: 1,
    reveal: 0,
    async show(url, color) {
      const call = ++asked;
      const texture = await load(url);
      if (call !== asked) return false;
      uniforms.uFrom.value = current.texture;
      uniforms.uHasFrom.value = current.texture ? 1 : 0;
      uniforms.uFromColor.value = current.color;
      current = { texture, color: hexColor(color) };
      uniforms.uTo.value = texture;
      uniforms.uToColor.value = current.color;
      layer.progress = 0;
      ready = true;
      return true;
    },
    async preload(url) {
      await load(url);
    },
    warm: () => warmShaders(options.renderer, scene, camera),
    isActive: () => ready && layer.reveal > 0.001 && options.isActive(),
    resize(width, height) {
      uniforms.uView.value = [width, height];
    },
    update(time) {
      const rect = slotBox(options.slot);
      uniforms.uRect.value = rect;
      uniforms.uTime.value = time;
      uniforms.uProgress.value = layer.progress;
      uniforms.uReveal.value = layer.reveal;
      // Only the change from one hero to the next moves with time.
      const moved = changed([...rect, layer.reveal, asked, layer.progress]);
      return moved || layer.progress < 1;
    },
    render(renderer: WebGLRenderer) {
      renderer.render(scene, camera);
    },
    dispose() {
      material.dispose();
      mesh.geometry.dispose();
      void Promise.all(cache.values()).then((list) => list.forEach((t) => t.dispose()));
    },
  };
  return layer;
}
