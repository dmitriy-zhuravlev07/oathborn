/**
 * The Titan comes out of the tear. The picture is bent over its depth map, so
 * it is a relief and not a card: it leans,
 * turns, swings its arms, and what is nearer grows faster. It wades in from
 * behind the hills, step by step, and the ground takes each step.
 *
 * It belongs to the light it stands in: the tear is drawn first into a picture
 * of its own, and from that come the mask while the Titan is still inside, the
 * haze between it and the viewer, and the light round its edges.
 */
import { BufferAttribute, BufferGeometry, CanvasTexture, CustomBlending, LinearFilter, Mesh, OneFactor, OneMinusSrcAlphaFactor, OrthographicCamera, Scene, ShaderMaterial, Vector2, Vector3, type Texture, type WebGLRenderer } from 'three';
import { NOISE, Pass } from './picture.ts';

/** Seconds after the tear opens when a foot comes down. */
export const STEPS = [0.98, 1.92] as const;

const clamp = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number): number => {
  const k = clamp((v - a) / (b - a));
  return k * k * (3 - 2 * k);
};

/** Which part moves with what: red the head, green the arm in front, blue the arm behind. Outlines in the picture, 0..1, y down. */
function limbs(): Texture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [512, 768];
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, 512, 768);
  g.globalCompositeOperation = 'lighter';
  const part = (color: string, soft: number, at: Array<[number, number]>): void => {
    g.filter = `blur(${soft}px)`;
    g.fillStyle = color;
    g.beginPath();
    at.forEach(([x, y], i) => (i ? g.lineTo(x * 512, y * 768) : g.moveTo(x * 512, y * 768)));
    g.fill();
  };
  part('#f00', 9, [[0.1, -0.1], [0.75, -0.1], [0.75, 0.115], [0.56, 0.145], [0.5, 0.165], [0.4, 0.168], [0.34, 0.15], [0.1, 0.16]]);
  part('#0f0', 24, [[0.74, 0.24], [0.84, 0.17], [1.1, 0.15], [1.1, 0.68], [0.72, 0.65], [0.57, 0.53], [0.66, 0.4], [0.7, 0.31]]);
  part('#00f', 12, [[0.14, 0.28], [0.21, 0.31], [0.23, 0.42], [0.19, 0.47], [0.15, 0.72], [-0.1, 0.72], [-0.1, 0.36]]);
  const texture = new CanvasTexture(canvas);
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

export class Titan {
  readonly u = {
    uMap: { value: null as Texture | null },
    uDepth: { value: null as Texture | null },
    uRift: { value: null as Texture | null },
    uLimbs: { value: null as Texture | null },
    uNoise: { value: null as Texture | null },
    uJitter: { value: new Vector2() },
    /** Middle, feet and height, in heights of the screen. */
    uPlace: { value: new Vector3(0.889, 1, 1) },
    /** Radians: the whole turns, leans forward, rolls. */
    uPose: { value: new Vector3() },
    /** Radians: the head turns and nods. */
    uHead: { value: new Vector2() },
    /** Radians: the arms swing, the one in front first. */
    uArms: { value: new Vector2() },
    uTime: { value: 0 },
    /** 0: deep in the clouds, 1: here. */
    uHere: { value: 0 },
    /** 0: cut by the edges of the tear, 1: in front of them. */
    uOut: { value: 0 },
    /** Lightning from the left and from the right. */
    uBolt: { value: new Vector2() },
    uEyes: { value: 0 },
    uVeins: { value: 0 },
  };
  private scene = new Scene();
  private camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mist: ReturnType<typeof createMist>;

  constructor(noise: Texture) {
    this.u.uNoise.value = noise;
    this.u.uLimbs.value = limbs();
    this.mist = createMist(noise);
    const [nx, ny] = [220, 330];
    const uv = new Float32Array((nx + 1) * (ny + 1) * 3);
    const index = new Uint32Array(nx * ny * 6);
    for (let y = 0, i = 0; y <= ny; y++) for (let x = 0; x <= nx; x++, i += 3) uv.set([x / nx, y / ny, 0], i);
    for (let y = 0, i = 0; y < ny; y++)
      for (let x = 0; x < nx; x++, i += 6) {
        const a = y * (nx + 1) + x;
        index.set([a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1], i);
      }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(uv, 3));
    geometry.setIndex(new BufferAttribute(index, 1));
    const material = new ShaderMaterial({
      uniforms: this.u,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      premultipliedAlpha: true,
      vertexShader: /* glsl */ `
        uniform sampler2D uDepth, uLimbs;
        uniform vec3 uPlace, uPose;
        uniform vec2 uHead, uArms, uJitter;
        uniform float uTime;
        varying vec2 vPic, vScreen;
        varying float vZ;
        vec3 rx(vec3 p, float a) { float s = sin(a), c = cos(a); return vec3(p.x, p.y * c + p.z * s, p.z * c - p.y * s); }
        vec3 ry(vec3 p, float a) { float s = sin(a), c = cos(a); return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); }
        vec3 rz(vec3 p, float a) { float s = sin(a), c = cos(a); return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); }
        void main() {
          vPic = position.xy;
          vec3 limb = texture2D(uLimbs, vPic).rgb;
          vec3 p = vec3((vPic.x - 0.5) * 0.6667, vPic.y, (texture2D(uDepth, vPic).r - 0.4) * 0.42);
          // The chest fills with breath.
          p.z += 0.012 * sin(uTime * 2.1) * smoothstep(0.55, 0.75, vPic.y) * (1.0 - limb.r);
          vec3 joint = vec3(-0.04, 0.845, -0.08);
          p = mix(p, joint + rx(ry(p - joint, uHead.x), -uHead.y), limb.r);
          joint = vec3(0.16, 0.81, 0.02);
          p = mix(p, joint + rz(rx(p - joint, uArms.x), uArms.x * 0.16), limb.g);
          joint = vec3(-0.21, 0.72, -0.1);
          p = mix(p, joint + rz(rx(p - joint, uArms.y), -uArms.y * 0.16), limb.b);
          // It bends in the hips.
          joint = vec3(0.0, 0.42, 0.0);
          p = joint + rx(p - joint, -uPose.y * smoothstep(0.36, 0.8, p.y));
          p = rz(ry(p, uPose.x), uPose.z);
          vZ = p.z;
          vec2 s = uPlace.xy + vec2(p.x, -p.y) * uPlace.z;
          vec2 middle = vec2(0.889, 0.6);
          s = middle + (s - middle) / (1.0 - p.z * 0.85);
          vScreen = vec2(s.x / 1.7778, 1.0 - s.y);
          s += uJitter / 1080.0;
          gl_Position = vec4(s.x / 0.8889 - 1.0, 1.0 - s.y * 2.0, 0.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform sampler2D uMap, uDepth, uRift;
        uniform float uTime, uHere, uOut, uEyes, uVeins;
        uniform vec2 uBolt;
        varying vec2 vPic, vScreen;
        varying float vZ;
        ${NOISE}
        float d(vec2 uv) { return texture2D(uDepth, uv).r; }
        void main() {
          vec4 t = texture2D(uMap, vPic);
          if (t.a < 0.004) discard;
          vec3 art = t.rgb / max(t.a, 0.05);
          float lum = dot(art, vec3(0.3, 0.59, 0.11));

          // The way the stone faces: the large forms from the depth, the chips from the picture.
          vec2 e = vec2(0.007, 0.0047);
          vec2 slope = vec2(d(vPic + vec2(e.x, 0.0)) - d(vPic - vec2(e.x, 0.0)), d(vPic + vec2(0.0, e.y)) - d(vPic - vec2(0.0, e.y)));
          vec2 f = vec2(0.0022, 0.0015);
          vec3 L = vec3(0.3, 0.59, 0.11);
          vec2 chip = vec2(dot(texture2D(uMap, vPic + vec2(f.x, 0.0)).rgb - texture2D(uMap, vPic - vec2(f.x, 0.0)).rgb, L), dot(texture2D(uMap, vPic + vec2(0.0, f.y)).rgb - texture2D(uMap, vPic - vec2(0.0, f.y)).rgb, L));
          vec3 n = normalize(vec3(-slope * 11.0 - chip * 1.6, 1.0));

          // The light of the tear, near this place and all round.
          vec3 here = texture2D(uRift, vScreen, 5.0).rgb;
          vec3 round = texture2D(uRift, vScreen, 7.0).rgb;
          vec3 stone = mix(art, vec3(lum) * vec3(0.82, 0.8, 1.25), 0.72);
          // In the middle of a vein the paint is nearly white.
          float vein = max(smoothstep(0.1, 0.42, min(art.r, art.b) - art.g), smoothstep(0.55, 0.72, lum) * smoothstep(0.03, 0.1, min(art.r, art.b) - art.g));
          stone *= 1.0 - 0.6 * vein;
          // In front it is nearly dark: what light there is comes from behind and above.
          vec3 col = stone * (vec3(0.10, 0.10, 0.17) + 0.16 * max(0.0, n.y) * vec3(0.6, 0.6, 1.0));
          float graze = pow(1.0 - n.z, 1.5);
          col += (stone * 1.3 + 0.03) * round * graze * (0.5 + 1.3 * max(0.0, n.y + 0.15)) * 3.2;

          // The edge of the figure against the light: narrow and hot, wide and soft.
          float thin = 0.0;
          float wide = 0.0;
          for (int i = 0; i < 9; i++) {
            float a = 3.1416 * (float(i) - 0.5) / 8.0;
            vec2 o = vec2(cos(a) * 1.5, sin(a));
            thin += 1.0 - texture2D(uMap, vPic + o * 0.0035).a;
            wide += 1.0 - texture2D(uMap, vPic + o * 0.013, 2.0).a;
          }
          float burn = 0.45 + 1.1 * noise(vPic * vec2(22.0, 33.0) + vec2(0.0, uTime * 0.6));
          // The face stays dark, or it is lost against the light.
          float face = exp(-dot((vPic - vec2(0.437, 0.885)) * vec2(9.0, 11.0), (vPic - vec2(0.437, 0.885)) * vec2(9.0, 11.0)));
          col += min(here, vec3(1.1)) * (thin / 9.0 * 2.1 + wide / 9.0 * 1.0 * (1.0 - face)) * burn * (0.4 + 1.6 * lum);

          // Lightning strikes beside it and shows its bulk for a moment.
          col += (stone * 2.6 + 0.02) * vec3(0.72, 0.66, 1.0) * uBolt.x * max(0.0, dot(n, normalize(vec3(-0.85, 0.35, 0.3))));
          col += (stone * 2.6 + 0.02) * vec3(0.8, 0.66, 1.0) * uBolt.y * max(0.0, dot(n, normalize(vec3(0.85, 0.3, 0.3))));

          // The veins fill with fire from the heart outwards, and it runs through them.
          float heart = length((vPic - vec2(0.42, 0.72)) * vec2(0.667, 1.0));
          float lit = smoothstep(heart - 0.05, heart + 0.12, uVeins * 0.95);
          float run = 0.55 + 0.9 * pow(0.5 + 0.5 * sin(heart * 26.0 - uTime * 7.0), 3.0);
          col += vein * mix(vec3(0.5, 0.16, 1.0), vec3(1.0, 0.72, 1.0), smoothstep(0.4, 0.85, lum)) * lit * run * 1.7;

          // Haze: more of it in front of what is far. Clouds drift through it and tear.
          float cloud = fbm(vScreen * vec2(5.2, 3.4) + vec2(uTime * 0.16, -uTime * 0.3));
          float curl = fbm(vScreen * vec2(10.0, 7.0) + cloud * 2.2 - vec2(uTime * 0.22, uTime * 0.4));
          float back = 1.0 - uHere - vZ * 0.9;
          float haze = clamp(back * 1.15 + (cloud * 0.7 + curl * 0.5 - 0.62) * (0.35 + 1.5 * clamp(back, 0.0, 1.0)), 0.0, 1.0);
          haze = smoothstep(0.0, 1.0, haze);
          vec3 air = min(texture2D(uRift, vScreen, 3.6).rgb, vec3(0.95, 0.8, 1.15));
          // Against the light even the haze keeps the dark shape.
          col = mix(col, air * mix(0.26, 0.66, haze), haze * 0.95);

          // The eyes burn through all of it.
          vec2 el = (vPic - vec2(0.4155, 0.8975)) * vec2(0.667, 1.0);
          vec2 er = (vPic - vec2(0.4575, 0.8985)) * vec2(0.667, 1.0);
          float r = min(dot(el, el), dot(er, er));
          col += vec3(0.95, 0.7, 1.0) * uEyes * (exp(-r * 90000.0) * 4.0 + exp(-r * 15000.0) * 0.6 + exp(-r * 1800.0) * 0.1);

          float inside = clamp(texture2D(uRift, vScreen, 1.0).a * 1.15, 0.0, 1.0);
          float a = t.a * mix(inside, 1.0, uOut);
          gl_FragColor = vec4(col * a, a);
        }`,
    });
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  /** Sets the figure as it is `s` seconds after the tear opens. */
  pose(s: number, time: number): void {
    const u = this.u;
    const [one, two] = STEPS;
    // It moves between the steps and stands for a moment when the foot is down.
    const way = 0.12 * smooth(-0.3, 0.5, s) + 0.4 * smooth(0.3, one + 0.06, s) + 0.42 * smooth(one + 0.16, two + 0.06, s) + 0.06 * smooth(two, two + 1.4, s);
    /** Up between two steps, down on each; the body goes on shaking a little. */
    const lift = Math.sin(Math.PI * clamp((s - 0.35) / (one - 0.35))) * 0.8 + Math.sin(Math.PI * clamp((s - one - 0.12) / (two - one - 0.12)));
    const land = STEPS.reduce((sum, at) => sum + (s > at ? Math.exp(-(s - at) * 5.5) * Math.sin((s - at) * 17) : 0), 0);
    // The weight goes over to one side and then to the other.
    const side = Math.sin(((s - 0.35) / (two - one)) * Math.PI) * smooth(0.1, 0.6, s) * (1 - 0.5 * smooth(two, two + 0.8, s));
    const lean = 0.05 + 0.2 * smooth(0.5, one, s) - 0.08 * smooth(one, one + 0.5, s) + 0.2 * smooth(two - 0.45, two + 0.35, s);
    const size = 0.66 + 0.74 * way ** 1.25;
    const top = 0.16 - 0.1 * way;
    u.uTime.value = time;
    u.uPlace.value.set(0.845 + 0.045 * way + side * 0.022, top + size - lift * 0.02 + land * 0.012, size);
    u.uPose.value.set(-0.16 + 0.2 * way + side * 0.1, lean + land * 0.03, -side * 0.035);
    u.uHead.value.set(0.12 - side * 0.12, -0.06 - 0.12 * smooth(two - 0.2, two + 0.5, s) + land * 0.05);
    u.uArms.value.set(-0.12 + side * 0.3 + 0.12 * smooth(two, two + 0.6, s) + land * 0.05, -side * 0.34 + land * 0.05);
    u.uHere.value = -0.12 + 1.22 * way;
    u.uOut.value = smooth(one + 0.1, two, s);
    const strike = (at: number): number => (s < at ? 0 : Math.exp(-(s - at) * 9) * (0.65 + 0.35 * Math.sin((s - at) * 90)));
    u.uBolt.value.set(strike(0.62) * 0.8 + strike(1.98) * 1.6, strike(1.3) * 1.3 + strike(2.2) * 0.8);
    u.uEyes.value = smooth(0.2, 0.45, s) * (0.8 + 0.5 * smooth(two, two + 0.35, s) + 0.1 * Math.sin(time * 23));
    u.uVeins.value = smooth(0.35, two, s);
  }

  draw(renderer: WebGLRenderer): void {
    renderer.render(this.scene, this.camera);
  }

  /** The bank of mist it wades in, thrown up by the steps. */
  drawMist(renderer: WebGLRenderer, s: number, time: number, horizon: number): void {
    const u = this.mist.u;
    u.uTime.value = time;
    u.uHorizon.value = horizon;
    u.uLight.value = smooth(0, 0.5, s) * (1 + 1.2 * this.u.uBolt.value.x + 1.2 * this.u.uBolt.value.y);
    u.uStep.value.set(s - STEPS[0], s - STEPS[1]);
    this.mist.draw(renderer);
  }
}

const createMist = (noise: Texture) =>
  new Pass(
    /* glsl */ `
    precision highp float;
    uniform float uTime, uHorizon, uLight;
    uniform vec2 uStep;
    varying vec2 vUv;
    ${NOISE}
    float puff(vec2 p, float x, float age) {
      if (age < 0.0) return 0.0;
      float grow = 0.05 + 0.34 * (1.0 - exp(-age * 2.6));
      vec2 q = (p - vec2(x, uHorizon - grow * 0.22)) / vec2(grow * 1.5, grow * 0.6);
      float ragged = fbm(p * 9.0 + vec2(x * 7.0, -age * 0.9)) - 0.45;
      return smoothstep(1.0, 0.1, length(q) - ragged * 1.3) * exp(-age * 1.1) * smoothstep(0.0, 0.07, age);
    }
    void main() {
      vec2 p = vec2(vUv.x * 1.7778, 1.0 - vUv.y);
      float bank = smoothstep(uHorizon - 0.2, uHorizon - 0.02, p.y + (fbm(vec2(p.x * 2.6 - uTime * 0.1, p.y * 5.0 + uTime * 0.06)) - 0.5) * 0.24);
      float n = fbm(vec2(p.x * 4.6 + uTime * 0.13, p.y * 9.0 - uTime * 0.05));
      float up = max(puff(p, 0.72, uStep.x), puff(p, 1.1, uStep.y));
      float across = exp(-pow((p.x - 0.93) / 0.62, 2.0));
      float a = clamp(bank * (0.5 + 0.85 * n) * (0.25 + 0.75 * across) + up * 0.75, 0.0, 0.94) * min(1.0, uLight * 1.3);
      vec3 c = mix(vec3(0.03, 0.02, 0.075), vec3(0.4, 0.24, 0.8), across * (0.25 + 0.75 * n)) * (0.3 + 0.62 * uLight);
      c += vec3(0.42, 0.3, 0.7) * up * n * uLight * 0.7;
      gl_FragColor = vec4(c * a, a);
    }`,
    {
      uNoise: { value: noise },
      uTime: { value: 0 },
      uHorizon: { value: 0.68 },
      uLight: { value: 0 },
      uStep: { value: new Vector2(-1, -1) },
    },
    { transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, premultipliedAlpha: true },
  );
