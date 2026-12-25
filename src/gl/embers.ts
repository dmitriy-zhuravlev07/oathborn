/**
 * Embers: sparks and ash rising through the scene, pushed aside by the cursor.
 *
 * All motion happens in the vertex shader from a per-particle seed and time,
 * so the CPU only updates a few uniforms per frame. Colour comes from the
 * palette (sun and void ramps) and follows the light parameter.
 */
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  OrthographicCamera,
  Points,
  Scene,
  ShaderMaterial,
  Vector2,
  type WebGLRenderer,
} from 'three';
import { screenLead } from './dock.ts';
import type { GlLayer } from './stage.ts';
import { warmShaders } from './texture.ts';
import { getLight } from '../core/light.ts';
import { themeColor } from '../core/theme.ts';

const vertexShader = /* glsl */ `
  attribute vec4 aSeed;
  uniform float uTime;
  uniform float uAspect;
  uniform float uPixelRatio;
  uniform float uScale;
  uniform vec2 uMouse;
  uniform float uMouseForce;
  uniform float uLead;
  varying float vAlpha;
  varying float vHeat;

  void main() {
    float speed = 0.035 + aSeed.z * 0.07;
    float life = fract(uTime * speed + aSeed.x);

    // Rise from below the frame with a slow sideways sway.
    vec2 p;
    p.x = (aSeed.y * 2.0 - 1.0) * 1.15;
    p.y = -1.15 + life * 2.5;
    p.x += sin(life * 6.2831 * (0.6 + aSeed.w) + aSeed.x * 40.0) * 0.05 * (0.4 + aSeed.z);
    p.x += life * (aSeed.w - 0.35) * 0.25;

    // The cursor pushes nearby embers away.
    vec2 d = p - uMouse;
    d.x *= uAspect;
    float dist = length(d);
    float push = uMouseForce * exp(-dist * dist * 18.0) * 0.16;
    p += normalize(d + 1e-5) * push * vec2(1.0 / uAspect, 1.0);

    gl_Position = vec4(p.x, p.y + uLead, 0.0, 1.0);

    float fadeIn = smoothstep(0.0, 0.12, life);
    float fadeOut = 1.0 - smoothstep(0.55, 1.0, life);
    float flicker = 0.65 + 0.35 * sin(uTime * (6.0 + aSeed.w * 10.0) + aSeed.x * 100.0);
    vAlpha = fadeIn * fadeOut * flicker;
    vHeat = aSeed.w;

    // Most embers are small sparks; a few near ones are large and soft.
    float size = mix(4.0, 15.0, aSeed.z * aSeed.z * aSeed.z) * (1.0 - life * 0.45);
    gl_PointSize = size * uPixelRatio * uScale;
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;
  uniform float uLight;
  uniform float uIntensity;
  uniform vec3 uSunDeep;
  uniform vec3 uSunPale;
  uniform vec3 uVoidDeep;
  uniform vec3 uVoidPale;
  varying float vAlpha;
  varying float vHeat;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r = length(c) * 2.0;
    float core = smoothstep(0.42, 0.0, r);
    float halo = pow(smoothstep(1.0, 0.0, r), 2.0) * 0.6;

    vec3 sun = mix(uSunDeep, uSunPale, vHeat);
    vec3 voidC = mix(uVoidDeep, uVoidPale, vHeat);
    vec3 color = mix(sun, voidC, uLight);
    color = mix(color, vec3(1.0, 0.98, 0.95), core * 0.45);

    float a = clamp((core * 1.4 + halo) * vAlpha * uIntensity, 0.0, 1.0);
    gl_FragColor = vec4(color * a, a);
  }
`;

export interface Embers extends GlLayer {
  /** 0 to 1, fades the whole layer (intro, scroll-out). */
  intensity: number;
  /** Compiles the shader ahead of the first frame. */
  warm(renderer: WebGLRenderer): Promise<void>;
}

export function createEmbers(options: { count?: number; isActive: () => boolean; anchor?: Element }): Embers {
  const count = options.count ?? 260;
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();

  const geometry = new BufferGeometry();
  // Positions are computed in the shader; three.js still wants an attribute.
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('aSeed', new BufferAttribute(seeds, 4));

  const uniforms = {
    uTime: { value: 0 },
    uAspect: { value: 1 },
    uPixelRatio: { value: 1 },
    uScale: { value: 1 },
    uMouse: { value: new Vector2(10, 10) },
    uMouseForce: { value: 0 },
    uLead: { value: 0 },
    uLight: { value: 0 },
    uIntensity: { value: 0 },
    uSunDeep: { value: [1, 0.55, 0.3] },
    uSunPale: { value: [1, 0.88, 0.75] },
    uVoidDeep: { value: [0.5, 0.4, 0.9] },
    uVoidPale: { value: [0.85, 0.8, 1] },
  };
  const readPalette = (): void => {
    uniforms.uSunDeep.value = themeColor('--sun-400');
    uniforms.uSunPale.value = themeColor('--sun-100');
    uniforms.uVoidDeep.value = themeColor('--void-400');
    uniforms.uVoidPale.value = themeColor('--void-100');
  };
  readPalette();

  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: AdditiveBlending,
    premultipliedAlpha: true,
  });

  const points = new Points(geometry, material);
  points.frustumCulled = false;
  const scene = new Scene();
  scene.add(points);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  let viewHeight = 1;
  const mouseTarget = new Vector2(10, 10);
  let forceTarget = 0;
  const onMove = (event: PointerEvent): void => {
    mouseTarget.set((event.clientX / document.documentElement.clientWidth) * 2 - 1, 1 - (event.clientY / window.innerHeight) * 2);
    forceTarget = 1;
  };
  const onLeave = (): void => {
    forceTarget = 0;
  };
  window.addEventListener('pointermove', onMove, { passive: true });
  document.documentElement.addEventListener('pointerleave', onLeave);

  const layer: Embers = {
    order: 10,
    anchor: options.anchor,
    intensity: 0,
    warm: (renderer) => warmShaders(renderer, scene, camera),
    isActive: () => layer.intensity > 0.001 && options.isActive(),
    resize(width, height, pixelRatio) {
      viewHeight = height;
      uniforms.uAspect.value = width / height;
      uniforms.uPixelRatio.value = pixelRatio;
      // Slightly larger embers on big screens.
      uniforms.uScale.value = Math.min(1.6, Math.max(0.8, height / 900));
    },
    update(time, delta) {
      uniforms.uTime.value = time;
      uniforms.uLight.value = getLight();
      uniforms.uIntensity.value = layer.intensity;
      uniforms.uLead.value = (screenLead() / viewHeight) * 2;
      const k = 1 - Math.exp(-delta * 6);
      uniforms.uMouse.value.lerp(mouseTarget, k);
      uniforms.uMouseForce.value += (forceTarget - uniforms.uMouseForce.value) * k;
    },
    render(renderer: WebGLRenderer) {
      renderer.render(scene, camera);
    },
    dispose() {
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      geometry.dispose();
      material.dispose();
    },
  };
  return layer;
}
