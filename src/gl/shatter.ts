/**
 * Shatter: the Sunfire Crown drawn on the WebGL stage over its DOM slot, so
 * it can crack and break apart.
 *
 * The picture is cut into shards around an impact point (the gem): rings of
 * jittered vertices around it, each cell between two rings a shard, some cells
 * split again into two triangles. Every shard moves as one piece in the vertex
 * shader from its centre and a seed, so the CPU sets only a few uniforms:
 *   crack   0..1  light leaks through the seams before the break
 *   burst   0..1  the shards fly apart, from the impact outwards
 *   reveal  0..1  the crown fades up out of the dark
 *   drift   0..1  the shards that stay behind (keepers) turn and drift on
 *   fall    0..1  the keepers fly out to the land, where the Veil tears
 * A few large shards from the band of the Crown are keepers: they fly only a
 * little way and hang inside the ring, glowing at the seams, until they fall.
 * Positions are CSS pixels, read from the slot every frame, so the crown
 * follows the page (and its sticky stage) exactly.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Mesh,
  NormalBlending,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { seeded } from '../core/random.ts';
import { slotBox } from './dock.ts';
import type { GlLayer } from './stage.ts';
import { loadTexture, warmShaders } from './texture.ts';
import { getLight } from '../core/light.ts';
import { themeColor } from '../core/theme.ts';

const vertexShader = /* glsl */ `
  attribute vec2 aCenter;
  attribute vec4 aRand;
  attribute vec3 aBary;
  attribute vec3 aEdge;
  attribute float aKeep;

  uniform vec4 uRect;      // left, top, width, height of the slot (CSS px)
  uniform vec2 uView;      // viewport size (CSS px)
  uniform vec2 uImpact;    // impact point in picture space (0..1, y down)
  uniform float uBurst;
  uniform float uReveal;
  uniform float uTime;
  uniform float uDrift;
  uniform float uFall;

  varying vec2 vUv;
  varying vec3 vBary;
  varying vec3 vEdge;
  varying float vFly;
  varying float vFade;
  varying float vDist;
  varying float vKeep;

  mat3 rotation(vec3 axis, float angle) {
    float s = sin(angle);
    float c = cos(angle);
    float oc = 1.0 - c;
    return mat3(
      oc * axis.x * axis.x + c, oc * axis.x * axis.y + axis.z * s, oc * axis.z * axis.x - axis.y * s,
      oc * axis.x * axis.y - axis.z * s, oc * axis.y * axis.y + c, oc * axis.y * axis.z + axis.x * s,
      oc * axis.z * axis.x + axis.y * s, oc * axis.y * axis.z - axis.x * s, oc * axis.z * axis.z + c
    );
  }

  void main() {
    vUv = position.xy;
    vBary = aBary;
    vEdge = aEdge;

    float size = uRect.z;
    vec2 away = aCenter - uImpact;
    float dist = length(away);
    vDist = length(position.xy - uImpact);

    // Shards near the impact let go first.
    float delay = min(dist * 0.5, 0.36) + aRand.x * 0.09;
    float t = clamp((uBurst - delay) / 0.55, 0.0, 1.0);
    float e = 1.0 - pow(1.0 - t, 2.4);
    vFly = t;

    // Out from the impact, a little scattered, then falling.
    float spread = (aRand.y - 0.5) * 0.9;
    vec2 dir = normalize(away + vec2(1e-4, -1e-4));
    dir = vec2(dir.x * cos(spread) - dir.y * sin(spread), dir.x * sin(spread) + dir.y * cos(spread));
    float reach = mix(mix(0.45, 1.9, aRand.z), mix(0.03, 0.2, aRand.z), aKeep);
    vec2 flight = dir * e * reach * size;
    flight.y += (t * t * size * 0.42 - e * size * 0.08) * (1.0 - aKeep);
    // Most sink into the distance; a few come at the viewer.
    float depth = mix(mix(-1500.0, 640.0, aRand.w * aRand.w), mix(-160.0, 260.0, aRand.w), aKeep) * e;

    // Keepers drift on with the scroll and sway with the clock...
    flight += dir * aKeep * uDrift * 0.06 * size;
    flight.y += aKeep * e * sin(uTime * 0.55 + aRand.x * 20.0) * size * 0.012;
    // ...then fly out to the land.
    float fall = clamp((uFall - aRand.y * 0.3) / 0.7, 0.0, 1.0);
    fall = fall * fall;
    flight += dir * aKeep * fall * size * 1.5;
    vKeep = aKeep;

    vec3 axis = normalize(vec3(aRand.z - 0.5, aRand.w - 0.5, aRand.x - 0.45) + 1e-4);
    float angle = e * (aRand.y * 2.0 - 1.0) * mix(7.0, 1.6, aKeep);
    angle += aKeep * e * ((aRand.y - 0.5) * uTime * 0.22 + (aRand.z - 0.5) * uDrift * 2.4 + fall * 3.0);
    vec3 local = rotation(axis, angle) * vec3((position.xy - aCenter) * size, 0.0);

    // Before the break the crown hangs in the air and breathes a little.
    float bob = sin(uTime * 0.7) * size * 0.006 * (1.0 - e);
    vec2 p = aCenter * size + flight + local.xy + vec2(0.0, bob);
    float z = depth + local.z;

    // Perspective around the centre of the slot.
    float focal = 1500.0;
    vec2 origin = vec2(0.5) * size;
    float k = focal / max(focal - z, 120.0);
    float grow = mix(0.94, 1.0, uReveal);
    p = origin + (p - origin) * k * grow;

    vec2 screen = uRect.xy + p;
    gl_Position = vec4(screen.x / uView.x * 2.0 - 1.0, 1.0 - screen.y / uView.y * 2.0, 0.0, 1.0);

    // Fade as they fly off, and before they reach the lens.
    float gone = mix(smoothstep(0.4, 1.0, t), smoothstep(0.45, 1.0, fall), aKeep);
    vFade = (1.0 - gone) * (1.0 - smoothstep(focal * 0.45, focal * 0.7, z));
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;

  uniform sampler2D uMap;
  uniform float uCrack;
  uniform float uReveal;
  uniform float uLight;
  uniform float uTime;
  uniform vec3 uHotSun;
  uniform vec3 uHotVoid;

  varying vec2 vUv;
  varying vec3 vBary;
  varying vec3 vEdge;
  varying float vFly;
  varying float vFade;
  varying float vDist;
  varying float vKeep;

  float edgeOf(vec3 b, vec3 w, float width) {
    vec3 s = smoothstep(vec3(0.0), w * width, b);
    return 1.0 - min(min(s.x, s.y), s.z);
  }

  void main() {
    // The picture is uploaded with its alpha premultiplied (no fringes) and
    // flipped (three.js default), so v runs up.
    vec4 tex = texture2D(uMap, vec2(vUv.x, 1.0 - vUv.y));
    vec2 inside = step(vec2(0.0), vUv) * step(vUv, vec2(1.0));
    tex *= inside.x * inside.y;
    if (tex.a < 0.003) discard;

    // Distance to the seams of the shard; masked edges are inner seams.
    vec3 b = vBary + vEdge;
    vec3 w = fwidth(vBary);
    float seam = edgeOf(b, w, 1.4);
    float halo = edgeOf(b, w, 9.0);

    vec3 hot = mix(uHotSun, uHotVoid, uLight);
    float metal = smoothstep(0.2, 0.7, tex.a);

    // A slow band of light sweeps across the metal while it is whole.
    float band = fract((vUv.x * 0.8 - vUv.y * 0.45) * 0.5 - uTime * 0.045);
    float sheen = smoothstep(0.06, 0.0, abs(band - 0.5)) * (1.0 - uCrack);

    // The cracks spread out from the impact; the light is hottest there.
    float spread = smoothstep(vDist * 1.25, vDist * 1.25 + 0.18, uCrack * 1.45);
    float heat = mix(1.0, 0.45, smoothstep(0.0, 0.6, vDist));
    vec3 color = tex.rgb * (1.0 + sheen * 0.55);
    color *= mix(1.0, 0.8, uCrack * metal);
    float light = spread * metal * heat * (seam * 2.0 + halo * 0.4) * (1.0 - vFly * 0.5);
    color += hot * light * tex.a;
    // Keepers keep glowing at the seams while they hang in the ring.
    float keep = vKeep * vFly * metal * (seam * 1.5 + halo * 0.45);
    color += hot * keep * 0.8 * tex.a;

    gl_FragColor = vec4(color, tex.a) * vFade * uReveal;
  }
`;

export interface Shatter extends GlLayer {
  crack: number;
  burst: number;
  reveal: number;
  drift: number;
  fall: number;
  /** True once the picture is on the GPU; the DOM picture can then hide. */
  /** Fetches the picture and compiles the shader; the layer draws nothing before that. */
  load(renderer: WebGLRenderer): Promise<void>;
}

interface ShatterOptions {
  /** The DOM slot the crown is drawn over (square). */
  slot: HTMLElement;
  /** Picture URL; should have alpha. */
  url: () => string;
  /** Impact point in picture space (0..1, y down). */
  impact: [number, number];
  isActive: () => boolean;
  /** See GlLayer.anchor. */
  anchor?: Element;
  onReady?: () => void;
}

/** Seeded random, so the crown breaks the same way on every visit. */
type V2 = [number, number];

/** The shards. The trailer breaks the same ones, but thick (src/trailer/crown.ts). */
export function buildGeometry(impact: V2): BufferGeometry {
  const rand = seeded(4021);
  // Rings get wider apart outwards, so shards grow with distance.
  const radii = [0, 0.05, 0.11, 0.18, 0.27, 0.38, 0.51, 0.66, 0.84, 1.05];
  const segments = 15;
  const grid: V2[][] = radii.map((r, k) => {
    const turn = rand() * 0.6;
    return Array.from({ length: segments }, (_, j) => {
      if (k === 0) return impact;
      const gap = r - (radii[k - 1] ?? 0);
      const a = ((j + turn + (rand() - 0.5) * 0.55) / segments) * Math.PI * 2;
      const rr = r + (rand() - 0.5) * gap * 0.55;
      return [impact[0] + Math.cos(a) * rr, impact[1] + Math.sin(a) * rr * 0.92] as V2;
    });
  });

  const pos: number[] = [];
  const center: number[] = [];
  const seed: number[] = [];
  const bary: number[] = [];
  const edge: number[] = [];
  const keep: number[] = [];
  const B: V2[] = [
    [1, 0],
    [0, 1],
    [0, 0],
  ];

  // Keepers: large shards from the band of the Crown, where it is solid.
  let keepers = 0;
  const chooseKeep = (mid: V2, area: number): number => {
    const onBand = mid[0] > 0.1 && mid[0] < 0.9 && mid[1] > 0.3 && mid[1] < 0.88;
    if (!onBand || area < 0.0025 || keepers >= 24 || rand() > 0.7) return 0;
    keepers++;
    return 1;
  };
  const areaOf = (...pts: V2[]): number => {
    let sum = 0;
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length] as V2;
      sum += p[0] * q[1] - q[0] * p[1];
    });
    return Math.abs(sum) / 2;
  };

  const tri = (a: V2, b: V2, c: V2, mid: V2, r: number[], inner: [number, number, number], kept = 0): void => {
    [a, b, c].forEach((p, i) => {
      keep.push(kept);
      pos.push(p[0], p[1], 0);
      center.push(mid[0], mid[1]);
      seed.push(...r);
      const bb = B[i] ?? [0, 0];
      bary.push(bb[0], bb[1], 1 - bb[0] - bb[1]);
      edge.push(...inner);
    });
  };
  const centroid = (...pts: V2[]): V2 => [
    pts.reduce((s, p) => s + p[0], 0) / pts.length,
    pts.reduce((s, p) => s + p[1], 0) / pts.length,
  ];
  const visible = (...pts: V2[]): boolean => {
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    return Math.max(...xs) > 0.02 && Math.min(...xs) < 0.98 && Math.max(...ys) > 0.03 && Math.min(...ys) < 0.95;
  };
  const shardSeed = (): number[] => [rand(), rand(), rand(), rand()];

  for (let k = 0; k < radii.length - 1; k++) {
    const ring = grid[k] ?? [];
    const next = grid[k + 1] ?? [];
    for (let j = 0; j < segments; j++) {
      const a = ring[j] as V2;
      const b = ring[(j + 1) % segments] as V2;
      const c = next[(j + 1) % segments] as V2;
      const d = next[j] as V2;
      // The gem holds together longest: its pieces stay, barely apart, in
      // the middle of the ring.
      const gem = (): number[] => {
        const r = shardSeed();
        r[2] = (r[2] ?? 0) * 0.15;
        return r;
      };
      if (k === 0) {
        // Around the impact: one triangle per segment.
        if (visible(a, c, d)) tri(a, c, d, centroid(a, c, d), gem(), [0, 0, 0], 1);
        continue;
      }
      if (!visible(a, b, c, d)) continue;
      if (k === 1) {
        const mid = centroid(a, b, c, d);
        const r = gem();
        tri(a, b, c, mid, r, [0, 1, 0], 1);
        tri(a, c, d, mid, r, [0, 0, 1], 1);
        continue;
      }
      if (rand() < 0.28) {
        // Two shards, split along the diagonal.
        tri(a, b, c, centroid(a, b, c), shardSeed(), [0, 0, 0]);
        tri(a, c, d, centroid(a, c, d), shardSeed(), [0, 0, 0]);
      } else {
        // One shard of two triangles; the diagonal between them is no seam.
        const mid = centroid(a, b, c, d);
        const r = shardSeed();
        const kept = chooseKeep(mid, areaOf(a, b, c, d));
        tri(a, b, c, mid, r, [0, 1, 0], kept);
        tri(a, c, d, mid, r, [0, 0, 1], kept);
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geometry.setAttribute('aCenter', new BufferAttribute(new Float32Array(center), 2));
  geometry.setAttribute('aRand', new BufferAttribute(new Float32Array(seed), 4));
  geometry.setAttribute('aBary', new BufferAttribute(new Float32Array(bary), 3));
  geometry.setAttribute('aEdge', new BufferAttribute(new Float32Array(edge), 3));
  geometry.setAttribute('aKeep', new BufferAttribute(new Float32Array(keep), 1));
  return geometry;
}

export function createShatter(options: ShatterOptions): Shatter {
  const geometry = buildGeometry(options.impact);
  const uniforms = {
    uMap: { value: null as Texture | null },
    uRect: { value: [0, 0, 1, 1] },
    uView: { value: [1, 1] },
    uImpact: { value: options.impact },
    uCrack: { value: 0 },
    uBurst: { value: 0 },
    uDrift: { value: 0 },
    uFall: { value: 0 },
    uReveal: { value: 0 },
    uTime: { value: 0 },
    uLight: { value: 0 },
    uHotSun: { value: themeColor('--sun-200') },
    uHotVoid: { value: themeColor('--void-200') },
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
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  const scene = new Scene();
  scene.add(mesh);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  let ready = false;
  const layer: Shatter = {
    order: 5,
    anchor: options.anchor,
    crack: 0,
    burst: 0,
    reveal: 0,
    drift: 0,
    fall: 0,
    async load(renderer) {
      const [texture] = await Promise.all([loadTexture(renderer, options.url()), warmShaders(renderer, scene, camera)]);
      uniforms.uMap.value = texture;
      ready = true;
      options.onReady?.();
    },
    // Done once the keepers have fallen too; nothing to draw before the picture.
    isActive: () => ready && layer.fall < 0.999 && layer.reveal > 0.001 && options.isActive(),
    resize(width, height) {
      uniforms.uView.value = [width, height];
    },
    update(time) {
      uniforms.uRect.value = slotBox(options.slot);
      uniforms.uTime.value = time;
      uniforms.uCrack.value = layer.crack;
      uniforms.uBurst.value = layer.burst;
      uniforms.uDrift.value = layer.drift;
      uniforms.uFall.value = layer.fall;
      uniforms.uReveal.value = layer.reveal;
      uniforms.uLight.value = getLight();
    },
    render(renderer: WebGLRenderer) {
      renderer.render(scene, camera);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      uniforms.uMap.value?.dispose();
    },
  };
  return layer;
}
