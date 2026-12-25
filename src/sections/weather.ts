/**
 * The weather of a region, drawn on a 2D canvas over its picture: dust in the
 * light of Sunspire, fireflies in Sylvaren, snow in Northmark, ash and embers
 * in the Wastes, rain over Duskmoor, violet sparks in the Hollow.
 *
 * Each canvas runs only while its region is on screen (`setActive`); time is
 * passed in by the caller, one clock for all of them.
 */
import type { Weather } from './world-data.ts';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  life: number;
  hot: boolean;
}

interface Style {
  count: number;
  spawn: (p: Particle, initial: boolean) => void;
  step: (p: Particle, dt: number, t: number) => void;
  draw: (ctx: CanvasRenderingContext2D, p: Particle, t: number) => void;
}

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

const GLOW = 64;
const glows = new Map<string, HTMLCanvasElement>();

/** The glow of a colour, drawn once: a gradient made anew for every spark on every frame is slow on a phone. */
function glowOf(rgb: string): HTMLCanvasElement {
  let sprite = glows.get(rgb);
  if (sprite) return sprite;
  sprite = document.createElement('canvas');
  sprite.width = sprite.height = GLOW;
  const ctx = sprite.getContext('2d');
  if (ctx) {
    const half = GLOW / 2;
    const g = ctx.createRadialGradient(half, half, 0, half, half, half);
    g.addColorStop(0, `rgba(${rgb},1)`);
    g.addColorStop(0.35, `rgba(${rgb},0.45)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, GLOW, GLOW);
  }
  glows.set(rgb, sprite);
  return sprite;
}

/** A round glow: a bright core fading out. */
function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, a: number): void {
  if (a <= 0.004) return;
  ctx.globalAlpha = Math.min(1, a);
  ctx.drawImage(glowOf(rgb), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}

// Positions are in units of the canvas height (0..1 down, 0..aspect across),
// so the weather looks the same on any screen.
const STYLES: Record<Weather, (aspect: number) => Style> = {
  motes: (aspect) => ({
    count: 70,
    spawn: (p, initial) => {
      p.x = rnd(0, aspect);
      p.y = initial ? rnd(0, 1) : 1.05;
      p.vx = rnd(-0.004, 0.012);
      p.vy = -rnd(0.008, 0.025);
      p.size = rnd(0.0015, 0.004);
      p.phase = rnd(0, 6.28);
    },
    step: (p, dt, t) => {
      p.x += (p.vx + Math.sin(t * 0.4 + p.phase) * 0.004) * dt;
      p.y += p.vy * dt;
    },
    draw: (ctx, p, t) => {
      const a = 0.35 + 0.35 * Math.sin(t * 1.3 + p.phase);
      glow(ctx, p.x, p.y, p.size * 3, '255,214,150', a);
    },
  }),
  fireflies: (aspect) => ({
    count: 46,
    spawn: (p) => {
      p.x = rnd(0, aspect);
      p.y = rnd(0.35, 1);
      p.vx = 0;
      p.vy = 0;
      p.size = rnd(0.003, 0.006);
      p.phase = rnd(0, 6.28);
    },
    step: (p, dt, t) => {
      p.x += Math.sin(t * 0.37 + p.phase * 3) * 0.02 * dt;
      p.y += Math.cos(t * 0.29 + p.phase * 2) * 0.014 * dt;
    },
    draw: (ctx, p, t) => {
      // Fireflies blink: long dark, short bright.
      const blink = Math.max(0, Math.sin(t * 0.9 + p.phase)) ** 3;
      glow(ctx, p.x, p.y, p.size * 5, '206,255,160', 0.15 + blink * 0.8);
    },
  }),
  snow: (aspect) => ({
    count: 220,
    spawn: (p, initial) => {
      p.x = rnd(-0.1, aspect);
      p.y = initial ? rnd(0, 1) : -0.03;
      p.size = rnd(0.0012, 0.0045);
      // Near flakes, bigger and faster.
      p.vy = 0.05 + p.size * 18;
      p.vx = rnd(0.01, 0.03);
      p.phase = rnd(0, 6.28);
    },
    step: (p, dt, t) => {
      p.x += (p.vx + Math.sin(t * 0.8 + p.phase) * 0.012) * dt;
      p.y += p.vy * dt;
    },
    draw: (ctx, p) => {
      ctx.globalAlpha = 0.35 + p.size * 120;
      ctx.fillStyle = '#eef4ff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    },
  }),
  ash: (aspect) => ({
    count: 150,
    spawn: (p, initial) => {
      p.hot = Math.random() < 0.22;
      p.x = rnd(0, aspect);
      p.y = initial ? rnd(0, 1) : p.hot ? 1.03 : rnd(-0.05, 1);
      p.size = p.hot ? rnd(0.0015, 0.003) : rnd(0.0015, 0.004);
      p.vx = rnd(0.01, 0.04);
      p.vy = p.hot ? -rnd(0.05, 0.12) : rnd(-0.01, 0.03);
      p.phase = rnd(0, 6.28);
      p.life = 0;
    },
    step: (p, dt, t) => {
      p.x += (p.vx + Math.sin(t * 0.6 + p.phase) * 0.01) * dt;
      p.y += p.vy * dt;
      p.life += dt;
    },
    draw: (ctx, p, t) => {
      if (p.hot) {
        const a = 0.55 + 0.4 * Math.sin(t * 7 + p.phase);
        glow(ctx, p.x, p.y, p.size * 4, '255,140,60', a);
        return;
      }
      ctx.globalAlpha = Math.min(1, p.life * 0.5) * 0.45;
      ctx.fillStyle = '#b9b2ad';
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(t * 0.8 + p.phase);
      ctx.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size);
      ctx.restore();
      ctx.globalAlpha = 1;
    },
  }),
  rain: (aspect) => ({
    count: 260,
    spawn: (p, initial) => {
      p.x = rnd(-0.2, aspect);
      p.y = initial ? rnd(-0.1, 1) : rnd(-0.25, -0.05);
      p.size = rnd(0.025, 0.055);
      p.vy = rnd(1.4, 2.1);
      p.vx = p.vy * 0.18;
      p.phase = rnd(0.12, 0.32);
    },
    step: (p, dt) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    },
    draw: (ctx, p) => {
      ctx.strokeStyle = `rgba(200,215,235,${p.phase})`;
      ctx.lineWidth = 0.0011;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.size * 0.18, p.y - p.size);
      ctx.stroke();
    },
  }),
  sparks: (aspect) => ({
    count: 90,
    spawn: (p, initial) => {
      p.x = rnd(0, aspect);
      p.y = initial ? rnd(0, 1) : 1.04;
      p.size = rnd(0.0015, 0.0045);
      p.vx = rnd(-0.01, 0.02);
      p.vy = -rnd(0.03, 0.09);
      p.phase = rnd(0, 6.28);
    },
    step: (p, dt, t) => {
      p.x += (p.vx + Math.sin(t * 1.1 + p.phase) * 0.012) * dt;
      p.y += p.vy * dt;
    },
    draw: (ctx, p, t) => {
      const flicker = 0.45 + 0.5 * Math.abs(Math.sin(t * 3 + p.phase));
      glow(ctx, p.x, p.y, p.size * 4, '200,120,255', flicker);
    },
  }),
};

export interface WeatherLayer {
  setActive(active: boolean): void;
  resize(): void;
  frame(t: number, dt: number): void;
}

export function createWeather(canvas: HTMLCanvasElement, kind: Weather): WeatherLayer {
  const ctx = canvas.getContext('2d');
  let style: Style | null = null;
  let particles: Particle[] = [];
  let active = false;
  let aspect = 1;
  let scale = 1;

  const resize = (): void => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    aspect = w / h;
    scale = canvas.height;
    style = STYLES[kind](aspect);
    particles = Array.from({ length: style.count }, () => {
      const p: Particle = { x: 0, y: 0, vx: 0, vy: 0, size: 0, phase: 0, life: 0, hot: false };
      style?.spawn(p, true);
      return p;
    });
  };

  return {
    setActive(next) {
      if (next === active) return;
      active = next;
      if (!active && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    },
    resize,
    frame(t, dt) {
      if (!active || !ctx) return;
      if (!style) resize();
      if (!style) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      for (const p of particles) {
        style.step(p, dt, t);
        if (p.y > 1.1 || p.y < -0.3 || p.x > aspect + 0.15 || p.x < -0.3) style.spawn(p, false);
        style.draw(ctx, p, t);
      }
    },
  };
}
