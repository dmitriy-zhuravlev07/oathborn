/**
 * Banners: the four banners of the Houses, drawn on the WebGL stage over their
 * DOM slots as cloth that hangs from its rod and moves in the wind.
 *
 * Each banner is a finely divided plane. The top edge is held by the rod;
 * below it, two travelling waves push the cloth sideways, more and more
 * toward the free end, and the folds they make are shaded light and dark.
 * The pointer blows on the cloth: its sideways speed is a gust that the
 * banners lean into. The chosen banner (`hover`) moves a little more and is
 * lit; the others dim (`dim`).
 *
 * The stage has no antialiasing, and the cloth ends where the plane does, so
 * the shader softens the sides and the top itself, over one pixel.
 *
 * The pictures are canvases drawn by the section (src/sections/houses.ts);
 * the same canvases stand in the DOM when there is no WebGL.
 */
import {
  CanvasTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NoColorSpace,
  NormalBlending,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  type WebGLRenderer,
} from 'three';
import { gpuTurn } from '../core/prepare.ts';
import { slotBox } from './dock.ts';
import type { GlLayer } from './stage.ts';
import { warmShaders } from './texture.ts';

const vertexShader = /* glsl */ `
  uniform vec4 uRect;
  uniform vec2 uView;
  uniform float uTime;
  uniform float uPhase;
  uniform float uHover;
  uniform float uGust;
  varying vec2 vUv;
  varying float vShade;

  void main() {
    vUv = uv;
    // 0 at the rod, 1 at the free end.
    float t = 1.0 - uv.y;
    float hold = pow(t, 1.25);
    float amp = 1.0 + uHover * 0.7;
    float k1 = uv.x * 2.6 + t * 5.0 - uTime * 1.5 + uPhase;
    float k2 = t * 8.5 - uTime * 2.2 + uPhase * 1.7 + uv.x * 1.3;
    float wave = sin(k1) * 0.6 + sin(k2) * 0.28;
    float dx = (wave * 0.05 * amp + uGust * t * t * 0.16) * hold * uRect.z;
    float dy = -abs(wave) * hold * uRect.w * 0.012;
    // Folds facing the light are brighter, the far sides darker.
    vShade = (cos(k1) * 0.6 + cos(k2) * 0.45) * hold * amp;
    vec2 p = uRect.xy + vec2(uv.x * uRect.z + dx, t * uRect.w + dy);
    gl_Position = vec4(p.x / uView.x * 2.0 - 1.0, 1.0 - p.y / uView.y * 2.0, 0.0, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform float uHover;
  uniform float uDim;
  uniform float uReveal;
  varying vec2 vUv;
  varying float vShade;

  void main() {
    vec4 c = texture2D(uMap, vUv);
    float light = 1.0 + vShade * 0.22;
    light *= mix(1.0, 0.55, uDim) * (1.0 + uHover * 0.18);
    // Distance to the sides and the top, in pixels.
    vec3 edge = vec3(vUv.x, 1.0 - vUv.x, 1.0 - vUv.y) / max(fwidth(vUv.xxy), vec3(1e-5));
    float cover = clamp(min(edge.x, min(edge.y, edge.z)), 0.0, 1.0);
    gl_FragColor = vec4(c.rgb * light, c.a) * uReveal * cover;
  }
`;

export interface Banners extends GlLayer {
  /** Per banner, 0..1: chosen. */
  hover: number[];
  /** Per banner, 0..1: dimmed while another is chosen. */
  dim: number[];
  /** 0..1: the whole layer fades with this. */
  reveal: number;
  /** Uploads the cloths and compiles the shader ahead of the first frame. */
  load(renderer: WebGLRenderer): Promise<void>;
}

interface BannersOptions {
  slots: HTMLElement[];
  pictures: HTMLCanvasElement[];
  isActive: () => boolean;
  /** See GlLayer.anchor. */
  anchor?: Element;
}

export function createBanners(options: BannersOptions): Banners {
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const geometry = new PlaneGeometry(1, 1, 18, 48);
  // uv runs 0..1 over the plane; positions are not used, the shader places it.
  const meshes = options.pictures.map((picture, i) => {
    const texture = new CanvasTexture(picture);
    texture.colorSpace = NoColorSpace;
    texture.premultiplyAlpha = true;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.magFilter = LinearFilter;
    texture.anisotropy = 4;
    const material = new ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uMap: { value: texture },
        uRect: { value: [0, 0, 1, 1] },
        uView: { value: [1, 1] },
        uTime: { value: 0 },
        uPhase: { value: i * 1.9 + 0.4 },
        uHover: { value: 0 },
        uDim: { value: 0 },
        uGust: { value: 0 },
        uReveal: { value: 0 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: NormalBlending,
      premultipliedAlpha: true,
    });
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { mesh, material, texture };
  });

  // The pointer's sideways speed, eased: the gust.
  let gust = 0;
  let lastX = 0;
  let lastT = 0;
  let push = 0;
  window.addEventListener(
    'pointermove',
    (event) => {
      const now = performance.now();
      const dt = Math.max(16, now - lastT);
      if (lastT) push = Math.max(-1, Math.min(1, push + ((event.clientX - lastX) / dt) * 0.12));
      lastX = event.clientX;
      lastT = now;
    },
    { passive: true },
  );

  const layer: Banners = {
    order: 4,
    anchor: options.anchor,
    hover: options.pictures.map(() => 0),
    dim: options.pictures.map(() => 0),
    reveal: 0,
    async load(renderer) {
      await warmShaders(renderer, scene, camera);
      for (const m of meshes) {
        await gpuTurn();
        renderer.initTexture(m.texture);
      }
    },
    isActive: () => layer.reveal > 0.001 && options.isActive(),
    resize(width, height) {
      for (const m of meshes) m.material.uniforms.uView!.value = [width, height];
    },
    update(time, delta) {
      push *= Math.exp(-delta * 2.5);
      gust += (push - gust) * Math.min(1, delta * 3);
      meshes.forEach((m, i) => {
        const slot = options.slots[i];
        if (!slot) return;
        const u = m.material.uniforms;
        u.uRect!.value = slotBox(slot);
        u.uTime!.value = time;
        u.uGust!.value = gust;
        u.uHover!.value = layer.hover[i] ?? 0;
        u.uDim!.value = layer.dim[i] ?? 0;
        u.uReveal!.value = layer.reveal;
      });
    },
    render(renderer: WebGLRenderer) {
      renderer.render(scene, camera);
    },
    dispose() {
      geometry.dispose();
      for (const m of meshes) {
        m.material.dispose();
        m.texture.dispose();
      }
    },
  };
  return layer;
}
