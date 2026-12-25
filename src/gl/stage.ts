/**
 * The shared WebGL stage: one fixed full-screen canvas and one renderer for the whole page.
 *
 * Every WebGL effect (particles, crown shatter, class dissolve, banners, gallery
 * distortion) is a layer registered here. Layers that are off screen report
 * isActive() === false and are neither updated nor drawn. Rendering runs on
 * gsap.ticker, the same clock as Lenis and ScrollTrigger. On touch screens the
 * canvas lies in the page instead of being fixed (dock.ts), so a layer takes the
 * place of its slot from slotBox(), never from getBoundingClientRect().
 */
import { WebGLRenderer, SRGBColorSpace } from 'three';
import { gsap } from '../core/gsap.ts';
import { env } from '../core/env.ts';
import { createDock } from './dock.ts';
import { restoreTextures } from './texture.ts';

export interface GlLayer {
  /** Draw order: lower values are drawn first. */
  readonly order: number;
  /** What it moves with on a touch screen: its pinned section, or its slots. Without one it belongs to the screen. */
  readonly anchor?: Element;
  /** False when the layer has nothing on screen; it is then skipped entirely. */
  isActive(): boolean;
  /** Viewport size in CSS pixels. Called once on add and on every resize. */
  resize?(width: number, height: number, pixelRatio: number): void;
  /** Time and delta in seconds. */
  update?(time: number, delta: number): void;
  render(renderer: WebGLRenderer): void;
  dispose?(): void;
}

export interface GlStage {
  readonly renderer: WebGLRenderer;
  readonly width: number;
  readonly height: number;
  add(layer: GlLayer): () => void;
}

let stage: GlStage | null = null;
let resting = false;

/** Something covers the whole window: nothing is drawn under it. */
export function restStage(value: boolean): void {
  resting = value;
}

export function initGlStage(canvas: HTMLCanvasElement): GlStage | null {
  if (stage) return stage;

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({
      canvas,
      alpha: true,
      antialias: false,
      powerPreference: 'high-performance',
      premultipliedAlpha: true,
    });
  } catch (error) {
    // No WebGL: the page still works, effects simply do not appear.
    console.warn('[gl] WebGL is not available, effects are disabled.', error);
    canvas.remove();
    return null;
  }

  renderer.outputColorSpace = SRGBColorSpace;
  renderer.autoClear = false;
  renderer.setClearColor(0x000000, 0);
  // Reading the compile logs back makes the page wait for the GPU.
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  // Asking for an extension waits for the GPU too, but only the first time:
  // better now, behind the loader, than in the middle of the intro.
  for (const name of ['EXT_texture_filter_anisotropic', 'KHR_parallel_shader_compile']) renderer.extensions.has(name);
  canvas.addEventListener('webglcontextrestored', restoreTextures);
  const dock = env.finePointer ? null : createDock(canvas);

  const layers: GlLayer[] = [];
  let width = 0;
  let height = 0;
  let pixelRatio = 1;
  let drewLastFrame = false;
  let stale = false;

  // The size of the canvas itself, not of the window: innerWidth counts the
  // scrollbar, and everything drawn would sit a few pixels left of its slot.
  const resize = (): void => {
    stale = false;
    width = canvas.clientWidth || window.innerWidth;
    height = canvas.clientHeight || window.innerHeight;
    pixelRatio = env.glPixelRatio;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    for (const layer of layers) layer.resize?.(width, height, pixelRatio);
  };

  const tick = (time: number, deltaMs: number): void => {
    if (resting) {
      // The page may be laid out anew meanwhile (a phone is turned): the canvas is not to stand in its way.
      dock?.rest();
      return;
    }
    const delta = Math.min(deltaMs / 1000, 0.1);
    // Right before drawing: a new size empties the canvas.
    if (stale) resize();
    const active = layers.filter((layer) => layer.isActive());

    if (active.length === 0) {
      // Clear once when the last layer goes off screen, then stay idle.
      if (drewLastFrame) {
        renderer.clear();
        drewLastFrame = false;
        dock?.rest();
      }
      return;
    }

    dock?.place(new Set(active.map((layer) => layer.anchor)), height);
    renderer.clear();
    for (const layer of active) {
      layer.update?.(time, delta);
      layer.render(renderer);
    }
    drewLastFrame = true;
  };

  resize();
  // Also when the scrollbar comes or goes, which the window does not report.
  const markStale = (): void => {
    stale = true;
  };
  new ResizeObserver(markStale).observe(canvas);
  window.addEventListener('resize', markStale);
  gsap.ticker.add(tick);

  stage = {
    renderer,
    get width() {
      return width;
    },
    get height() {
      return height;
    },
    add(layer: GlLayer) {
      layers.push(layer);
      layers.sort((a, b) => a.order - b.order);
      layer.resize?.(width, height, pixelRatio);
      return () => {
        const index = layers.indexOf(layer);
        if (index !== -1) layers.splice(index, 1);
        layer.dispose?.();
      };
    },
  };

  return stage;
}
