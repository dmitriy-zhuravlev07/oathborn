/** What stands in front of the pictures of the trailer: cut-out figures, dust, snow and sparks. */
import { AdditiveBlending, BufferAttribute, BufferGeometry, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, OrthographicCamera, Points, Scene, ShaderMaterial, Vector2, Vector3, Vector4, type Texture, type WebGLRenderer } from 'three';
import { NOISE, Pass } from './picture.ts';

/** A cut-out figure, lit from behind; `uBack` also paints a hall of coloured light behind it. */
export const createFigure = (noise: Texture) =>
  new Pass(
    /* glsl */ `
    precision highp float;
    uniform sampler2D uMap;
    uniform vec4 uRect;   // centre x, top, width, height, in heights of the screen
    uniform vec3 uColor;
    uniform float uBack, uTime, uRim, uLit, uDark;
    varying vec2 vUv;
    ${NOISE}
    vec4 tex(vec2 uv) {
      vec2 inside = step(vec2(0.001), uv) * step(uv, vec2(0.999));
      return texture2D(uMap, vec2(uv.x, 1.0 - uv.y)) * inside.x * inside.y;
    }
    void main() {
      vec2 p = vec2(vUv.x * 16.0 / 9.0, 1.0 - vUv.y);
      vec3 col = vec3(0.0);
      float alpha = 0.0;
      if (uBack > 0.0) {
        vec2 q = p - vec2(0.889, 0.42);
        float smoke = fbm(p * 2.2 + vec2(uTime * 0.12, -uTime * 0.2));
        float fine = fbm(p * 5.0 + vec2(-uTime * 0.2, -uTime * 0.35) + 9.0);
        float light = exp(-dot(q, q) * 3.2);
        col = uColor * (light * (0.25 + 0.9 * smoke) + 0.16 * fine * fine) * 0.85 + vec3(0.012, 0.015, 0.024);
        // Shafts of light from above.
        float a = atan(q.x, q.y + 1.15);
        col += uColor * pow(noise(vec2(a * 14.0 + 40.0, uTime * 0.5)), 3.0) * 0.5 * smoothstep(0.75, -0.3, q.y);
        alpha = uBack;
        col *= uBack;
      }
      vec2 uv = vec2((p.x - uRect.x) / uRect.z + 0.5, (p.y - uRect.y) / uRect.w);
      vec4 t = tex(uv);
      if (t.a > 0.001) {
        // Light from behind and above wraps round the edges: a narrow hot line and a wide soft one.
        float rim = 0.0;
        for (int i = 0; i < 7; i++) {
          float a = -3.1416 * (float(i) + 0.5) / 7.0;
          vec2 e = vec2(cos(a) / uRect.z, sin(a) / uRect.w);
          rim += (1.0 - tex(uv + e * 0.003).a) * 0.09 + (1.0 - tex(uv + e * 0.014).a) * 0.075;
        }
        rim *= 0.35 + 0.9 * noise(p * 7.0 + 3.0);
        float lum = dot(t.rgb, vec3(0.3, 0.59, 0.11));
        vec3 body = t.rgb * uLit * mix(1.0, 0.16, uDark * smoothstep(0.25, 0.95, p.y));
        body += uColor * rim * uRim * (0.25 + lum * 1.8) * t.a;
        col = col * (1.0 - t.a) + body;
        alpha = alpha * (1.0 - t.a) + t.a;
      }
      gl_FragColor = vec4(col, alpha);
    }`,
    {
      uMap: { value: null as Texture | null },
      uNoise: { value: noise },
      uRect: { value: new Vector4(0.889, 0, 1, 1) },
      uColor: { value: new Vector3(1, 1, 1) },
      uBack: { value: 0 },
      uTime: { value: 0 },
      uRim: { value: 1 },
      uLit: { value: 1 },
      uDark: { value: 0 },
    },
    { transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, premultipliedAlpha: true },
  );

export interface Motes {
  color: [number, number, number];
  /** Heights of the screen a second, for a mote in the middle distance. */
  wind: [number, number];
  count: number;
  /** Pixels at the middle distance. */
  size: number;
  bright: number;
  /** 0: soft dust and snow, 1: sparks that flicker and die. */
  spark?: number;
  /** How far the motes wander. */
  wander?: number;
}

/** Up to 1400 motes in depth: the near ones are large, soft and quick. */
export class MoteField {
  private u = {
    uTime: { value: 0 },
    uWind: { value: new Vector2() },
    uCamera: { value: new Vector3() },
    uColor: { value: new Vector3() },
    uSize: { value: 4 },
    uBright: { value: 0 },
    uSpark: { value: 0 },
    uWander: { value: 0.03 },
  };
  private geometry = new BufferGeometry();
  private scene = new Scene();
  private camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  constructor() {
    const seeds = new Float32Array(1400 * 4);
    let s = 5551;
    for (let i = 0; i < seeds.length; i++) seeds[i] = (s = (s * 16807) % 2147483647) / 2147483647;
    this.geometry.setAttribute('position', new BufferAttribute(new Float32Array(1400 * 3), 3));
    this.geometry.setAttribute('aSeed', new BufferAttribute(seeds, 4));
    const material = new ShaderMaterial({
      uniforms: this.u,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        uniform float uTime, uSize, uSpark, uWander, uBright;
        uniform vec2 uWind;
        uniform vec3 uCamera;
        varying float vA, vSoft;
        void main() {
          float z = mix(0.35, 3.2, aSeed.z);           // distance
          vec2 span = vec2(2.4, 1.4);
          float speed = 0.7 + 0.6 * aSeed.w;
          vec2 p = aSeed.xy * span + uWind * uTime * speed / z - uCamera.xy * 1.6 / z;
          p += uWander * vec2(sin(uTime * (0.5 + aSeed.w) + aSeed.x * 40.0), cos(uTime * (0.4 + aSeed.x) + aSeed.y * 40.0)) / z;
          p = mod(p, span) - span * 0.5;
          p *= 1.0 + uCamera.z / z;
          gl_Position = vec4(p.x / 0.889, -p.y * 2.0, 0.0, 1.0);
          float life = fract(aSeed.w * 7.0 + uTime * (0.25 + aSeed.x * 0.3));
          float flicker = mix(1.0, smoothstep(0.0, 0.1, life) * (1.0 - life) * (0.6 + 0.4 * sin(uTime * 30.0 * aSeed.y + aSeed.x * 90.0)), uSpark);
          // Out of focus: larger and fainter.
          vSoft = smoothstep(0.9, 0.4, z);
          gl_PointSize = uSize * (0.5 + aSeed.w) / z * (1.0 + vSoft * 1.6);
          vA = uBright * flicker / (1.0 + vSoft * 5.0) * smoothstep(3.3, 1.6, z);
        }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform vec3 uColor;
        uniform float uSpark;
        varying float vA, vSoft;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float disc = mix(exp(-r * r * 5.0), smoothstep(1.0, 0.55, r), vSoft);
          vec3 c = mix(uColor, vec3(1.0, 0.95, 0.85), uSpark * exp(-r * r * 14.0));
          gl_FragColor = vec4(c * disc * vA * (1.0 - smoothstep(0.85, 1.0, r)), 0.0);
        }`,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
      premultipliedAlpha: true,
    });
    const points = new Points(this.geometry, material);
    points.frustumCulled = false;
    this.scene.add(points);
  }

  draw(renderer: WebGLRenderer, motes: Motes, time: number, move: [number, number, number], bright = 1): void {
    const u = this.u;
    u.uTime.value = time;
    u.uWind.value.set(...motes.wind);
    u.uCamera.value.set(...move);
    u.uColor.value.set(...motes.color);
    u.uSize.value = motes.size;
    u.uBright.value = motes.bright * bright;
    u.uSpark.value = motes.spark ?? 0;
    u.uWander.value = motes.wander ?? 0.03;
    this.geometry.setDrawRange(0, Math.min(1400, motes.count));
    renderer.render(this.scene, this.camera);
  }
}
