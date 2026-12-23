/**
 * The Crown after the blow. The shards are those of the page (src/gl/shatter.ts),
 * so they part exactly along the cracks seen before, but here each is a piece of
 * metal: the picture is drawn in many layers one behind another, which gives
 * every shard its thickness, also along the outline of the Crown. They turn in
 * space and catch the light; the fresh breaks glow and cool.
 *
 * Time runs unevenly: out in a burst, then almost still, then all of it falls.
 */
import { DoubleSide, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, Mesh, NoBlending, OrthographicCamera, Scene, ShaderMaterial, Vector2, Vector4, WebGLRenderTarget, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, type Texture, type WebGLRenderer } from 'three';
import { buildGeometry } from '../gl/shatter.ts';
import { Pass } from './picture.ts';

const LAYERS = 14;

export class BrokenCrown {
  readonly u = {
    uMap: { value: null as Texture | null },
    uRect: { value: new Vector4() },
    uView: { value: new Vector2(1920, 1080) },
    uJitter: { value: new Vector2() },
    uImpact: { value: new Vector2(0.5, 0.62) },
    /** Seconds since the blow, and when they start to fall. */
    uAge: { value: 0 },
    uPlunge: { value: 1.3 },
  };
  private scene = new Scene();
  private camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private target = new WebGLRenderTarget(1920, 1080, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: true });
  private lay = new Pass(
    `uniform sampler2D uMap; varying vec2 vUv; void main() { gl_FragColor = texture2D(uMap, vUv); }`,
    { uMap: { value: this.target.texture } },
    { transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, premultipliedAlpha: true },
  );

  constructor() {
    const flat = buildGeometry([0.5, 0.62]);
    const geometry = new InstancedBufferGeometry();
    for (const name of ['position', 'aCenter', 'aRand', 'aBary', 'aEdge']) geometry.setAttribute(name, flat.getAttribute(name));
    geometry.setAttribute('aLayer', new InstancedBufferAttribute(Float32Array.from({ length: LAYERS }, (_, i) => i / (LAYERS - 1)), 1));
    geometry.instanceCount = LAYERS;
    const material = new ShaderMaterial({
      uniforms: this.u,
      side: DoubleSide,
      blending: NoBlending,
      vertexShader: /* glsl */ `
        attribute vec2 aCenter;
        attribute vec4 aRand;
        attribute vec3 aBary, aEdge;
        attribute float aLayer;
        uniform vec4 uRect;
        uniform vec2 uView, uImpact, uJitter;
        uniform float uAge, uPlunge;
        varying vec2 vPic;
        varying vec3 vBary, vEdge, vNormal2, vPlace;
        varying float vLayer, vAge, vNear;

        mat3 rotation(vec3 k, float a) {
          float s = sin(a), c = cos(a), o = 1.0 - c;
          return mat3(o * k.x * k.x + c, o * k.x * k.y + k.z * s, o * k.z * k.x - k.y * s,
                      o * k.x * k.y - k.z * s, o * k.y * k.y + c, o * k.y * k.z + k.x * s,
                      o * k.z * k.x + k.y * s, o * k.y * k.z - k.x * s, o * k.z * k.z + c);
        }
        void main() {
          vPic = position.xy;
          vBary = aBary;
          vEdge = aEdge;
          vLayer = aLayer;
          float size = uRect.z;
          vec2 away = aCenter - uImpact;
          float dist = length(away);
          // The blow runs outwards through the metal.
          float t = max(0.0, uAge - dist * 0.16 - aRand.x * 0.03);
          vAge = t;

          float rush = 1.0 - exp(-t * 6.5);
          float turn = (aRand.y - 0.5) * 0.7;
          vec2 dir = normalize(away + vec2(1e-4, -1e-4));
          dir = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * dir;
          float reach = mix(0.1, 1.2, aRand.z) * (0.5 + dist);
          vec2 flight = dir * reach * (rush * 0.86 + t * 0.15);
          flight.y += -0.05 * rush + 0.02 * t * t;
          float late = max(0.0, uAge - uPlunge - aRand.x * 0.3);
          flight.y += late * late * 3.1;
          flight.x += dir.x * late * late * 0.5;
          // A third comes at the viewer, the rest goes into the dark.
          float deep = mix(-1.5, 1.15, pow(aRand.w, 1.35)) * (rush * 0.85 + t * 0.12);

          vec3 axis = normalize(vec3(aRand.z - 0.5, aRand.w - 0.5, (aRand.x - 0.5) * 0.7) + 1e-3);
          float angle = (aRand.y * 2.0 - 1.0) * (rush * 3.6 + t * 1.25 + late * 3.0);
          mat3 r = rotation(axis, angle);
          // Each shard shrinks a hair, so a gap of light opens before it flies.
          vec3 local = r * vec3((position.xy - aCenter) * mix(1.0, 0.965, rush), (aLayer - 0.5) * 0.016);
          vNormal2 = r * vec3(0.0, 0.0, 1.0);
          vec3 p = vec3(aCenter + flight, deep) + local;
          vPlace = vec3(p.xy - uImpact, p.z);
          float k = 1.7 / max(1.7 - p.z, 0.45);
          vNear = k;
          vec2 s = uRect.xy + (vec2(0.5) + (p.xy - 0.5) * k) * size + uJitter;
          gl_Position = vec4(s.x / uView.x * 2.0 - 1.0, 1.0 - s.y / uView.y * 2.0, clamp(-p.z * 0.25, -0.98, 0.98), 1.0);
        }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform sampler2D uMap;
        uniform float uAge;
        varying vec2 vPic;
        varying vec3 vBary, vEdge, vNormal2, vPlace;
        varying float vLayer, vAge, vNear;
        float edgeOf(vec3 b, vec3 w, float width) {
          vec3 s = smoothstep(vec3(0.0), w * width, b);
          return 1.0 - min(min(s.x, s.y), s.z);
        }
        void main() {
          vec4 tex = texture2D(uMap, vec2(vPic.x, 1.0 - vPic.y));
          if (tex.a < 0.5 || min(vPic.x, vPic.y) < 0.0 || max(vPic.x, vPic.y) > 1.0) discard;
          vec3 art = tex.rgb / tex.a;
          float face = step(0.99, vLayer) + step(vLayer, 0.01);
          vec3 n = normalize(vNormal2);
          if (n.z < 0.0) n = -n;
          // The rims of a face are bevelled.
          vec3 b = vBary + vEdge;
          vec3 w = fwidth(vBary);
          float seam = edgeOf(b, w, 2.2);
          float halo = edgeOf(b, w, 12.0);

          // Two lights: what the blow left burning in the middle, and a cold one from above.
          vec3 toCore = normalize(vec3(-vPlace.xy, 0.35 - vPlace.z));
          float core = max(0.0, dot(n, toCore)) / (0.35 + dot(vPlace, vPlace) * 1.6);
          float fire = 0.3 + 1.5 * exp(-uAge * 1.3);
          vec3 look = reflect(vec3(0.0, 0.0, -1.0), n);
          // Polished metal mirrors a room of a few bright windows.
          float mirror = pow(max(0.0, dot(look, normalize(vec3(-0.35, -0.75, 0.55)))), 26.0) * 3.4
                       + pow(max(0.0, dot(look, normalize(vec3(0.8, -0.2, 0.55)))), 40.0) * 2.2
                       + smoothstep(0.1, 0.0, abs(look.y + 0.25)) * 0.35;
          vec3 warm = vec3(1.0, 0.76, 0.42);
          float early = exp(-vAge * 3.0);
          vec3 col = art * mix(0.42 + 0.75 * max(0.0, dot(n, normalize(vec3(-0.3, -0.7, 0.65)))), 0.8, early);
          col += art * warm * core * fire * 0.95;
          col += (art * vec3(1.0, 0.86, 0.6) * 1.1 + 0.12) * mirror * (1.0 - early);
          col += warm * seam * (0.3 + 0.7 * mirror) * 0.5;

          // Inside, where it broke: raw gold, still hot.
          float heat = exp(-vAge * 1.7);
          // The break is rough: ridges run through it from face to face.
          float ridge = 0.72 + 0.28 * sin(vPic.x * 330.0 + vLayer * 7.0 + sin(vPic.y * 210.0 - vLayer * 5.0) * 2.0) * sin(vPic.y * 290.0 - vLayer * 9.0 + sin(vPic.x * 170.0 + vLayer * 4.0) * 2.0);
          vec3 inner = vec3(1.0, 0.77, 0.4) * (0.26 + 0.5 * vLayer) * (0.8 + 0.28 * ridge) * (0.55 + core * fire + mirror);
          inner += mix(vec3(0.85, 0.36, 0.08), vec3(1.3, 0.9, 0.46), heat) * heat * (0.8 + 0.25 * ridge);
          col = mix(inner, col, face);
          col += vec3(1.5, 0.95, 0.5) * (seam * 1.1 + halo * 0.18) * heat * face;
          // Into the dark, and out of the light close to the lens.
          col *= mix(0.3, 1.0, smoothstep(-1.3, -0.1, vPlace.z)) * mix(1.0, 0.45, smoothstep(1.5, 2.6, vNear));
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  draw(renderer: WebGLRenderer): void {
    const into = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(into);
    this.lay.draw(renderer);
  }
}
