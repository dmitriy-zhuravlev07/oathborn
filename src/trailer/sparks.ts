/**
 * What a blow throws out: hundreds of sparks and splinters, each on its own
 * path. They leave fast, are held by the air, hang, and fall. A spark is a
 * streak along its way; a splinter tumbles and flashes when it faces the light.
 * Everything follows from the age of the blow, so any moment can be drawn.
 */
import { AdditiveBlending, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, DoubleSide, Mesh, OrthographicCamera, Scene, ShaderMaterial, Vector2, Vector3, type WebGLRenderer } from 'three';

export interface Blow {
  /** Seconds since it struck. */
  age: number;
  /** Where, in pixels of the frame, and how far around it they start. */
  at: [number, number];
  spread: [number, number];
  count: number;
  /** Pixels a second at the start; `drag` is how soon the air stops them. */
  speed: number;
  drag: number;
  gravity: number;
  /** After this age all of it is pulled down hard. */
  plunge?: number;
  life: number;
  size: number;
  hot: [number, number, number];
  cool: [number, number, number];
  /** 0: sparks, 1: splinters that flash as they tumble. */
  glint?: number;
  seed?: number;
}

const MAX = 900;

export class Sparks {
  private u = {
    uView: { value: new Vector2(1920, 1080) },
    uAge: { value: 0 },
    uAt: { value: new Vector2() },
    uSpread: { value: new Vector2() },
    uSpeed: { value: 0 },
    uDrag: { value: 1 },
    uGravity: { value: 0 },
    uPlunge: { value: 99 },
    uLife: { value: 1 },
    uSize: { value: 1 },
    uHot: { value: new Vector3() },
    uCool: { value: new Vector3() },
    uGlint: { value: 0 },
    uSeed: { value: 0 },
  };
  private geometry = new InstancedBufferGeometry();
  private scene = new Scene();
  private camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  constructor() {
    this.geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    let s = 8123;
    const seeds = (): InstancedBufferAttribute => new InstancedBufferAttribute(Float32Array.from({ length: MAX * 4 }, () => (s = (s * 16807) % 2147483647) / 2147483647), 4);
    this.geometry.setAttribute('aA', seeds());
    this.geometry.setAttribute('aB', seeds());
    const material = new ShaderMaterial({
      uniforms: this.u,
      vertexShader: /* glsl */ `
        attribute vec4 aA, aB;
        uniform vec2 uView, uAt, uSpread;
        uniform float uAge, uSpeed, uDrag, uGravity, uPlunge, uLife, uSize, uGlint, uSeed;
        varying vec2 vP;
        varying float vHeat, vA;
        vec4 a, b;
        vec3 place(float t) {
          float turn = a.x * 6.2832;
          // Most are slow; a few race ahead. Some come at the viewer.
          float speed = uSpeed * (0.18 + 1.1 * a.y * a.y);
          float drag = uDrag * (0.7 + 0.7 * a.z);
          float way = speed * (1.0 - exp(-drag * t)) / drag + speed * 0.018 * t;
          vec2 p = vec2(cos(turn), sin(turn) * 0.86 - 0.1) * way;
          p.y += uGravity * t * t * (0.5 + b.x);
          float late = max(0.0, t - uPlunge - b.y * 0.25);
          p.y += late * late * 1900.0;
          return vec3(p, way * (b.z - 0.45) * 0.0011);
        }
        void main() {
          a = fract(aA + uSeed);
          b = fract(aB + uSeed * 1.7);
          float life = uLife * (0.35 + 0.65 * b.w);
          float k = clamp(uAge / life, 0.0, 1.0);
          vec3 now = place(uAge);
          vec3 was = place(max(0.0, uAge - 0.022));
          vec2 start = uAt + (vec2(a.w, b.y) - 0.5) * uSpread;
          float near = 1.0 / max(0.35, 1.0 - now.z);
          vec2 way = (now.xy - was.xy) * near;
          float size = uSize * (0.4 + 1.1 * b.x * b.x) * near * mix(1.0 - 0.6 * k, 1.0, uGlint);
          float len = length(way);
          vec2 dir = len > 0.01 ? way / len : vec2(1.0, 0.0);
          float spin = uAge * (4.0 + 12.0 * a.z) + a.w * 40.0;
          vec2 q = position.xy;
          vec2 offset;
          if (uGlint > 0.5) {
            // A thin plate that turns.
            q.x *= 0.35 + 0.65 * abs(cos(spin * 0.7));
            float r = spin * 0.35;
            offset = mat2(cos(r), sin(r), -sin(r), cos(r)) * q * size;
          } else {
            offset = dir * q.x * (size + len * 0.5) - dir * len * 0.5 + vec2(-dir.y, dir.x) * q.y * size;
          }
          vec2 p = start + now.xy * near + offset;
          gl_Position = vec4(p.x / uView.x * 2.0 - 1.0, 1.0 - p.y / uView.y * 2.0, 0.0, 1.0);
          vP = position.xy;
          vHeat = 1.0 - k;
          float flash = pow(abs(sin(spin)), 14.0);
          vA = uAge < 0.0 ? 0.0 : mix((1.0 - k * k) * (0.7 + 0.3 * sin(uAge * 50.0 * a.z + a.x * 90.0)), (1.0 - k * k) * (0.16 + 2.6 * flash), uGlint);
          // Close to the lens it is wide and faint.
          vA *= smoothstep(2.7, 1.7, near);
        }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform vec3 uHot, uCool;
        uniform float uGlint;
        varying vec2 vP;
        varying float vHeat, vA;
        void main() {
          float line = exp(-vP.y * vP.y * 5.0) * (1.0 - vP.x * vP.x);
          float plate = step(abs(vP.x) + abs(vP.y), 1.0);
          vec3 c = mix(uCool, uHot, vHeat);
          gl_FragColor = vec4(c * mix(line, plate, uGlint) * vA, 0.0);
        }`,
      transparent: true,
      side: DoubleSide,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
      premultipliedAlpha: true,
    });
    const mesh = new Mesh(this.geometry, material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  draw(renderer: WebGLRenderer, blow: Blow): void {
    if (blow.age <= 0 || blow.age > blow.life) return;
    const u = this.u;
    u.uAge.value = blow.age;
    u.uAt.value.set(...blow.at);
    u.uSpread.value.set(...blow.spread);
    u.uSpeed.value = blow.speed;
    u.uDrag.value = blow.drag;
    u.uGravity.value = blow.gravity;
    u.uPlunge.value = blow.plunge ?? 99;
    u.uLife.value = blow.life;
    u.uSize.value = blow.size;
    u.uHot.value.set(...blow.hot);
    u.uCool.value.set(...blow.cool);
    u.uGlint.value = blow.glint ?? 0;
    u.uSeed.value = blow.seed ?? 0;
    this.geometry.instanceCount = Math.min(MAX, blow.count);
    renderer.render(this.scene, this.camera);
  }
}
