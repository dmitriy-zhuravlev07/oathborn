/**
 * Gallery: the screenshots of chapter VIII drawn on the WebGL stage over
 * their DOM slots, so they can bend as the strip moves.
 *
 * Each card is a divided plane placed over its slot every frame. The speed
 * of the slot on screen (the strip dragged or thrown, the page scrolled) bows
 * the card: its middle lags behind its edges, it draws in a little, and the
 * colours part a touch along the motion. The frame is drawn in the shader, so
 * it bends with the picture: like the site's cards, a hairline of light at
 * the rounded edge and a second one inside it with concave corners, brighter
 * at the corners, and a spark at the top. A card under the pointer is lit a
 * little (`hover`). A card that jumps (the strip wraps round) does not bow.
 */
import {
  Mesh,
  NormalBlending,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { slotBox } from './dock.ts';
import type { GlLayer } from './stage.ts';
import { createWatch } from './watch.ts';
import { loadTexture, warmShaders } from './texture.ts';

const vertexShader = /* glsl */ `
  uniform vec4 uRect;
  uniform vec2 uView;
  uniform vec2 uVel;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    // -1..1 over the card, y down as on the screen.
    vec2 c = vec2(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
    // Bow against the motion: the middle lags, the edges lead.
    vec2 bow = vec2((1.0 - c.y * c.y) * uVel.x, (1.0 - c.x * c.x) * uVel.y);
    float speed = length(uVel);
    float shrink = 1.0 - min(speed / 900.0, 0.05);
    vec2 hs = uRect.zw * 0.5;
    vec2 p = uRect.xy + hs + c * hs * shrink - bow;
    gl_Position = vec4(p.x / uView.x * 2.0 - 1.0, 1.0 - p.y / uView.y * 2.0, 0.0, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform vec4 uRect;
  uniform vec2 uVel;
  uniform float uHover;
  uniform float uAlpha;
  uniform float uLoaded;
  varying vec2 vUv;

  float roundBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  void main() {
    vec2 size = uRect.zw;
    vec2 p = (vUv - 0.5) * size;
    float d = roundBox(p, size * 0.5, 7.0);
    float inside = clamp(0.5 - d, 0.0, 1.0);
    if (inside <= 0.0) discard;

    // The colours part a little along the motion.
    vec2 shift = vec2(uVel.x, -uVel.y) / size * 0.06;
    vec2 uv = vUv;
    vec3 c;
    c.r = texture2D(uMap, uv + shift).r;
    c.g = texture2D(uMap, uv).g;
    c.b = texture2D(uMap, uv - shift).b;
    c = mix(vec3(0.035, 0.04, 0.06), c, uLoaded);

    // A soft dark edge, lifted on hover.
    float edge = smoothstep(0.0, 0.55, 1.0 - length((vUv - 0.5) * vec2(1.15, 1.3)));
    c *= mix(0.72, 1.0, edge) * (1.0 + uHover * 0.12);

    vec3 lum = vec3(0.93, 0.91, 1.0);
    // The hairline of light round the edge.
    float line = 1.0 - smoothstep(0.0, 1.3, abs(d + 1.2));
    c = mix(c, lum, line * (0.3 + uHover * 0.35));

    // The inner contour: 7px in, with concave corners, a little dark under it
    // so it reads on bright pictures; brighter near the corners.
    vec2 b = size * 0.5 - 7.0;
    vec2 q = abs(p);
    float rc = 13.0;
    float toCorner = length(q - b);
    float di = max(roundBox(p, b, 0.0), rc - toCorner);
    float inner = 1.0 - smoothstep(0.0, 1.1, abs(di));
    float shade = 1.0 - smoothstep(0.0, 3.0, abs(di + 1.5));
    float glint = 1.0 - smoothstep(rc + 2.0, rc + 46.0, toCorner);
    c *= 1.0 - shade * 0.25;
    c = mix(c, lum, inner * (0.22 + glint * 0.55 + uHover * 0.25));

    // A spark on the inner contour, at the top.
    vec2 s = p - vec2(0.0, -b.y);
    float spark = exp(-(s.x * s.x) / 1.2 - (s.y * s.y) / 60.0) + exp(-(s.y * s.y) / 1.2 - (s.x * s.x) / 60.0);
    spark = min(spark * 0.8 + exp(-dot(s, s) / 8.0), 1.0);
    c = mix(c, vec3(1.0), spark * (0.7 + uHover * 0.3));

    gl_FragColor = vec4(c * inside, inside) * uAlpha;
  }
`;

export interface Gallery extends GlLayer {
  /** Per card, 0..1: under the pointer. */
  hover: number[];
  /** Per card, 0..1: shown. */
  alpha: number[];
  /** Fetches the pictures and compiles the shader. */
  load(renderer: WebGLRenderer): Promise<void>;
}

interface GalleryOptions {
  slots: HTMLElement[];
  /** URL of each picture, sized for its card. */
  urls: () => string[];
  isActive: () => boolean;
  /** See GlLayer.anchor. */
  anchor?: Element;
}

export function createGallery(options: GalleryOptions): Gallery {
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const geometry = new PlaneGeometry(1, 1, 28, 18);
  const textures: Texture[] = [];
  const changed = createWatch();

  const cards = options.slots.map(() => {
    const material = new ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uMap: { value: null },
        uRect: { value: [0, 0, 1, 1] },
        uView: { value: [1, 1] },
        uVel: { value: [0, 0] },
        uHover: { value: 0 },
        uAlpha: { value: 0 },
        uLoaded: { value: 0 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: NormalBlending,
      premultipliedAlpha: true,
    });
    const card = { material, last: null as { left: number; top: number } | null, vel: [0, 0], loaded: 0, ready: false };
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return card;
  });

  const layer: Gallery = {
    order: 4,
    anchor: options.anchor,
    hover: options.slots.map(() => 0),
    alpha: options.slots.map(() => 0),
    async load(renderer) {
      await warmShaders(renderer, scene, camera);
      const load = async (card: (typeof cards)[number], url: string): Promise<void> => {
        const texture = await loadTexture(renderer, url, { mipmaps: false });
        textures.push(texture);
        card.material.uniforms.uMap!.value = texture;
        card.ready = true;
      };
      await Promise.allSettled(options.urls().map((url, i) => (url && cards[i] ? load(cards[i], url) : undefined)));
    },
    isActive: () => options.isActive(),
    resize(width, height) {
      for (const c of cards) c.material.uniforms.uView!.value = [width, height];
    },
    update(_time, delta) {
      const dt = Math.max(delta, 1 / 240);
      const values: number[] = [];
      cards.forEach((c, i) => {
        const slot = options.slots[i];
        if (!slot) return;
        const rect = slotBox(slot);
        const [left, top, width] = rect;
        // Speed on the canvas, in px per second, eased; the bow is a share of it.
        let tx = 0;
        let ty = 0;
        // A jump of more than a card's width is the strip wrapping round, not motion.
        const jumped = c.last ? Math.abs(left - c.last.left) > width : false;
        if (c.last && !jumped) {
          tx = (left - c.last.left) / dt;
          ty = (top - c.last.top) / dt;
        }
        if (jumped) {
          // Carry the bow of the cards around it, which moved with it.
          const other = cards[(i + 1) % cards.length];
          c.vel[0] = other?.vel[0] ?? 0;
          c.vel[1] = other?.vel[1] ?? 0;
        }
        c.last = { left, top };
        const k = jumped ? 0 : Math.min(1, delta * 9);
        c.vel[0] = (c.vel[0] ?? 0) + (tx - (c.vel[0] ?? 0)) * k;
        c.vel[1] = (c.vel[1] ?? 0) + (ty - (c.vel[1] ?? 0)) * k;
        // Come to rest: a last trace of speed too small to see would keep the strip redrawn.
        if (tx === 0 && Math.abs(c.vel[0] ?? 0) < 1) c.vel[0] = 0;
        if (ty === 0 && Math.abs(c.vel[1] ?? 0) < 1) c.vel[1] = 0;
        const clamp = (v: number, m: number): number => Math.max(-m, Math.min(m, v));
        if (c.ready) c.loaded = Math.min(1, c.loaded + delta * 2.5);
        const u = c.material.uniforms;
        u.uRect!.value = rect;
        u.uVel!.value = [clamp((c.vel[0] ?? 0) * 0.018, 70), clamp((c.vel[1] ?? 0) * 0.008, 30)];
        u.uHover!.value = layer.hover[i] ?? 0;
        u.uAlpha!.value = layer.alpha[i] ?? 0;
        u.uLoaded!.value = c.loaded;
        values.push(...rect, c.vel[0] ?? 0, c.vel[1] ?? 0, layer.hover[i] ?? 0, layer.alpha[i] ?? 0, c.loaded);
      });
      return changed(values);
    },
    render(renderer: WebGLRenderer) {
      renderer.render(scene, camera);
    },
    dispose() {
      geometry.dispose();
      for (const c of cards) c.material.dispose();
      for (const t of textures) t.dispose();
    },
  };
  return layer;
}
