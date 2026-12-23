/**
 * The script of the trailer: which shot, when, how the camera moves, which words.
 *
 * Everything is cut to the music. It is one unbroken stretch of void-01.mp3
 * (scripts/process-trailer.mjs) that strikes every 8.48 seconds, four bars of
 * six; `bar(n)` is the time of the n-th bar.
 */
import type { Life } from './picture.ts';
import type { Motes } from './layers.ts';

const BAR = 2.1207;
const BEAT = BAR / 3;
export const bar = (n: number): number => 1 + n * BAR;
export const LENGTH = 63;

type V2 = [number, number];
type V3 = [number, number, number];
type V4 = [number, number, number, number];

export interface Shot {
  id: string;
  from: number;
  to: number;
  /** Seconds the shot takes to come up over the one before it. */
  fade?: number;
  art?: string;
  /**
   * A living shot instead of the painting: a clip made from it, its
   * first and last frame, and the height in the painting at which it was cut
   * (none: it is the whole painting, 3:2). `still`: its camera does not move,
   * so the depth map of the painting still holds.
   */
  clip?: { id: string; first: number; last: number; top?: number; still?: boolean };
  /** Centre of the frame in the picture and its width there, at the start and the end. */
  cam?: [V3, V3];
  /** The camera aside, up and into the picture: this is what shows the depth. */
  move?: [V3, V3];
  pivot?: number;
  life?: Life;
  sky?: V3;
  sway?: V4;
  glow?: V2;
  fog?: V4;
  fogAt?: V2;
  dof?: number;
  focus?: number;
  rain?: number;
  /** Shards that fall: from, to, when they start and strike (seconds of the shot), depth they go down behind, size. */
  shards?: Array<{ path: V4; at: V2; behind?: number; size?: number }>;
  lamps?: Array<{ at: V3; power: (s: number) => number }>;
  lampColor?: V3;
  motes?: Motes[];
  exposure?: (s: number, long: number) => number;
  saturation?: number;
  /** Where rays of light come from, on the screen, and how strong they are. */
  rays?: V3;
  /** A hand holds the camera, 0..1. */
  shake?: number;
  /** Special scenes, drawn in main.ts. */
  scene?: 'crown' | 'rift' | 'warden' | 'hero' | 'logo';
  hero?: { map: string; color: string; eye: V2; side: number };
}

const GOLD: V3 = [1, 0.8, 0.55];
const VIOLET: V3 = [0.62, 0.42, 1];
const dust = (bright = 0.5): Motes => ({ color: GOLD, wind: [0.012, -0.008], count: 420, size: 5, bright, wander: 0.05 });
const ash: Motes = { color: [0.72, 0.62, 0.95], wind: [0.05, 0.035], count: 520, size: 5.5, bright: 0.4, wander: 0.06 };
const snow: Motes = { color: [0.85, 0.92, 1], wind: [-0.16, 0.2], count: 1300, size: 8, bright: 0.75, wander: 0.05 };
const sparks: Motes = { color: [1, 0.45, 0.14], wind: [0.09, -0.22], count: 700, size: 8, bright: 1.5, spark: 1, wander: 0.05 };

const hero = (map: string, color: string, eye: V2, side: number): Shot['hero'] => ({ map, color, eye, side });
/** Half a beat for each of the eight classes, from `n` on. */
const CLASSES: Array<NonNullable<Shot['hero']>> = [
  hero('C01', '#e9c47e', [0.47, 0.12], 1),
  hero('C02', '#e0694a', [0.48, 0.14], -1),
  hero('C03', '#9cc3d0', [0.38, 0.115], 1),
  hero('C04', '#94c98a', [0.34, 0.12], -1),
  hero('C05', '#8fb8f0', [0.56, 0.14], 1),
  hero('C06', '#eda45a', [0.51, 0.17], -1),
  hero('C07', '#f1e3b0', [0.48, 0.115], 1),
  hero('C08', '#e38aa0', [0.49, 0.14], -1),
].map((h) => h as NonNullable<Shot['hero']>);
const RUSH = bar(20.5);
const beat = (n: number): number => RUSH + n * BEAT;

export const SHOTS: Shot[] = [
  {
    id: 'aurelis',
    art: 'E11',
    clip: { id: 'V02', first: 1, last: 121, top: 0.0586 },
    from: 0.3,
    to: 4.4,
    cam: [[0.5, 0.48, 0.97], [0.5, 0.48, 0.97]],
    motes: [dust(0.3)],
    rays: [0.16, -0.05, 0.12],
    exposure: (s) => Math.min(1, s / 1.8) ** 1.6,
  },
  {
    id: 'sunspire',
    art: 'E01',
    clip: { id: 'V03', first: 8, last: 121, top: 0.0781 },
    from: 3.6,
    to: 7.1,
    fade: 0.9,
    // The clip moves in very slowly: the rest of the way is ours.
    cam: [[0.51, 0.5, 0.96], [0.56, 0.48, 0.86]],
    motes: [dust(0.5)],
    rays: [0.68, 0.36, 0.1],
  },
  {
    id: 'throne',
    art: 'S09',
    clip: { id: 'V04', first: 4, last: 97, top: 0.1172 },
    from: 6.4,
    to: bar(4),
    fade: 0.8,
    cam: [[0.5, 0.539, 0.97], [0.5, 0.509, 0.8]],
    motes: [dust(0.9)],
    rays: [0.5, 0.1, 0.18],
    // The light goes out of the hall with the king.
    exposure: (s, long) => 1 - 0.92 * Math.max(0, (s - (long - 1.1)) / 1.1) ** 1.5,
    saturation: 0.92,
  },
  { id: 'crown', scene: 'crown', from: bar(4), to: bar(9.1), motes: [{ ...dust(0.7), count: 300 }] },
  {
    id: 'map',
    art: 'M01',
    from: bar(9),
    to: bar(10.2),
    fade: 0.5,
    cam: [[0.5, 0.52, 0.9], [0.49, 0.46, 0.78]],
    move: [[0, 0.05, 0], [0, -0.015, 0.16]],
    pivot: 0.3,
    sky: [0.004, 0.001, 0.05],
    glow: [0.05, 0.35],
    fog: [0.72, 0.8, 0.95, 0.3],
    exposure: () => 0.86,
    shards: [
      { path: [0.36, -0.1, 0.13, 0.42], at: [0.1, 1.1], size: 0.4 },
      { path: [0.7, -0.15, 0.55, 0.17], at: [0.3, 1.2], size: 0.34 },
      { path: [0.95, -0.12, 0.82, 0.36], at: [0.55, 1.5], size: 0.42 },
      { path: [0.45, -0.2, 0.26, 0.74], at: [0.6, 1.75], size: 0.42 },
      { path: [0.86, -0.2, 0.66, 0.66], at: [0.85, 1.95], size: 0.36 },
    ],
  },
  {
    id: 'northmark',
    art: 'E03',
    clip: { id: 'V05', first: 9, last: 73, top: 0.0391, still: true },
    from: bar(10),
    to: bar(11),
    fade: 0.3,
    cam: [[0.49, 0.467, 0.96], [0.5, 0.469, 0.9]],
    glow: [0.35, 0],
    motes: [snow],
    shards: [{ path: [0.62, -0.15, 0.2, 0.6], at: [0.02, 0.85], behind: 0.05, size: 1.25 }],
    shake: 0.4,
  },
  {
    id: 'wastes',
    art: 'E04',
    clip: { id: 'V06', first: 10, last: 73, top: 0.0176, still: true },
    from: bar(11),
    to: bar(12),
    cam: [[0.49, 0.445, 0.96], [0.5, 0.449, 0.89]],
    glow: [0.35, 0],
    motes: [sparks],
    shards: [{ path: [0.6, -0.2, 0.17, 0.58], at: [0.0, 0.8], behind: 0.05, size: 1.15 }],
    shake: 0.5,
  },
  {
    id: 'rift',
    scene: 'rift',
    art: 'E10',
    from: bar(12),
    to: bar(15.47),
    fade: 0.5,
    cam: [[0.5, 0.55, 0.9], [0.5, 0.5, 0.72]],
    move: [[0, 0.02, 0], [0, -0.01, 0.1]],
    pivot: 0.3,
    sky: [0.004, 0, 0.03],
    fog: [0.3, 0.26, 0.6, 0.4],
    fogAt: [0.6, 0.2],
    motes: [ash],
  },
  {
    id: 'blight',
    art: 'S03',
    clip: { id: 'V07', first: 22, last: 73, top: 0.0781 },
    from: bar(15.36),
    to: bar(16) - 0.12,
    fade: 0.25,
    cam: [[0.5, 0.5, 0.97], [0.5, 0.5, 0.93]],
    glow: [0, 0.4],
    motes: [ash],
  },
  {
    id: 'king',
    art: 'T02',
    from: bar(16) - 0.12,
    to: bar(17.67),
    cam: [[0.765, 0.36, 0.5], [0.775, 0.345, 0.4]],
    move: [[0.01, 0, 0], [-0.012, 0, 0.05]],
    pivot: 0.75,
    sway: [0.0016, 0.0008, 1.2, 24],
    glow: [0, 0.5],
    life: { sway: [{ at: [[0.5, 0.2], [0.6, 0.2], [0.62, 0.9], [0.5, 0.9]] }, { at: [[0.93, 0.1], [1, 0.1], [1, 0.6], [0.95, 0.6]] }] },
    motes: [{ ...ash, bright: 0.55 }],
    // First only the eyes.
    exposure: (s) => 0.03 + 0.97 * Math.min(1, Math.max(0, (s - 0.75) / 1.5)) ** 1.4,
    lamps: [
      { at: [0.684, 0.355, 0.055], power: (s) => 16 * Math.min(1, s / 0.15) * Math.exp(-s * 1.9) + 0.35 },
      { at: [0.868, 0.35, 0.055], power: (s) => 16 * Math.min(1, s / 0.15) * Math.exp(-s * 1.9) + 0.35 },
    ],
    lampColor: VIOLET,
  },
  {
    id: 'titan',
    art: 'S01',
    // Its hand comes down and the fire bursts on its chest: HITS and the sound follow.
    clip: { id: 'V13', first: 12, last: 97 },
    from: bar(17.67),
    to: bar(19),
    cam: [[0.5, 0.455, 0.96], [0.5, 0.475, 0.97]],
    glow: [0, 0.4],
    motes: [ash, { ...sparks, count: 200, bright: 0.8 }],
    shake: 0.7,
  },
  {
    id: 'warden',
    scene: 'warden',
    art: 'K62',
    from: bar(19),
    to: RUSH,
    // Behind him nothing moves: the drift of the sky took the thin spires of the castle with it.
    cam: [[0.61, 0.44, 0.69], [0.61, 0.44, 0.69]],
    shake: 0,
    dof: 1.6,
    focus: 1,
    motes: [{ ...sparks, count: 200, bright: 0.9, wind: [0.05, -0.12] }],
  },
  {
    id: 'griffin',
    art: 'S05',
    clip: { id: 'V08', first: 13, last: 73, top: 0.0781 },
    from: beat(0),
    to: beat(2),
    cam: [[0.49, 0.5, 0.96], [0.48, 0.5, 0.92]],
    motes: [{ ...dust(0.6), wind: [-0.25, 0.05] }],
    rays: [0.8, 0.2, 0.25],
    shake: 0.5,
  },
  {
    id: 'wolves',
    art: 'S06',
    clip: { id: 'V09', first: 26, last: 73, top: 0.0586 },
    from: beat(2),
    to: beat(4),
    cam: [[0.48, 0.48, 0.96], [0.47, 0.475, 0.9]],
    motes: [{ ...snow, wind: [-0.55, 0.16], bright: 0.95 }],
    rays: [0.1, 0.2, 0.2],
    shake: 0.8,
  },
  {
    id: 'siege',
    art: 'S02',
    clip: { id: 'V10', first: 8, last: 49, top: 0.0684 },
    from: beat(4),
    to: beat(5.5),
    cam: [[0.5, 0.49, 0.97], [0.5, 0.49, 0.95]],
    glow: [0.25, 0],
    motes: [{ ...sparks, count: 420 }],
    shards: [
      { path: [-0.1, 0.42, 0.36, 0.36], at: [0, 0.55], size: 0.42 },
      { path: [-0.1, 0.5, 0.52, 0.31], at: [0.12, 0.75], size: 0.45 },
      { path: [-0.05, 0.3, 0.72, 0.36], at: [0.2, 0.9], size: 0.42 },
    ],
    shake: 0.8,
  },
  {
    id: 'duel',
    art: 'S08',
    // The blades meet in its thirteenth frame, on the sound of it.
    clip: { id: 'V11', first: 10, last: 49, top: 0.0781 },
    from: beat(5.5),
    to: beat(7),
    cam: [[0.51, 0.5, 0.92], [0.53, 0.48, 0.82]],
    rain: 0.5,
    motes: [{ ...sparks, count: 160, bright: 0.8 }],
    shake: 0.8,
  },
  ...CLASSES.map((h, i): Shot => ({ id: `hero-${h.map}`, scene: 'hero', hero: h, from: beat(7 + i / 2), to: beat(7.5 + i / 2), motes: [{ ...sparks, count: 160, bright: 0.7 }] })),
  {
    id: 'crossing',
    art: 'S13',
    clip: { id: 'V12', first: 22, last: 49, top: 0.0781 },
    from: beat(11),
    to: beat(12.25),
    cam: [[0.5, 0.5, 0.97], [0.5, 0.5, 0.95]],
    glow: [0, 0.3],
    motes: [ash],
    shake: 0.8,
  },
  {
    id: 'logo',
    scene: 'logo',
    art: 'G05',
    from: 53.9,
    to: LENGTH,
    cam: [[0.5, 0.42, 0.95], [0.5, 0.4, 0.84]],
    move: [[0, 0.02, 0], [0, -0.01, 0.06]],
    pivot: 0.3,
    sky: [0.002, 0, 0.03],
    fog: [0.35, 0.42, 0.55, 0.4],
    fogAt: [0.35, 0.3],
    exposure: (s) => 0.75 * Math.min(1, s / 2.5),
    motes: [{ ...sparks, count: 240, bright: 0.9, wind: [0.03, -0.09] }],
  },
];

export interface Title {
  text: string;
  from: number;
  to: number;
  /** Height on the screen, 0..1. */
  y: number;
  size?: number;
}

export const TITLES: Title[] = [
  { text: 'For a thousand years,', from: 1.7, to: 3.9, y: 0.8 },
  { text: 'Aurelis was ruled by one crown.', from: 4.2, to: 7.5, y: 0.8 },
  { text: 'The High King died without an heir,', from: bar(4) + 0.8, to: bar(6) - 0.05, y: 0.875 },
  { text: 'and the Crown broke with him.', from: bar(6) + 0.2, to: bar(8) + 0.15, y: 0.875 },
  { text: 'Its shards fell across the continent,', from: bar(9) - 0.5, to: bar(10) + 0.05, y: 0.8 },
  { text: 'from Northmark', from: bar(10) + 0.15, to: bar(11) - 0.02, y: 0.8 },
  { text: 'to the Ashen Wastes.', from: bar(11) + 0.08, to: bar(12) + 0.1, y: 0.8 },
  { text: 'Where they fell, the Veil began to tear.', from: bar(12) + 0.6, to: bar(14) + 0.3, y: 0.8 },
  { text: 'Only the Oathborn can carry them.', from: bar(19) + 0.25, to: RUSH + 0.05, y: 0.85 },
];

/** White over the cut, and the kick of the camera: when, how strong, how long. */
export const HITS: Array<{ at: number; flash?: number; kick?: number; long?: number; color?: V3 }> = [
  { at: bar(8), flash: 1, kick: 1, long: 0.55, color: GOLD },
  { at: bar(10) + 0.85, flash: 0.16, kick: 0.8, long: 0.6, color: GOLD },
  { at: bar(11) + 0.8, flash: 0.16, kick: 0.9, long: 0.6, color: GOLD },
  { at: bar(14), flash: 0.4, kick: 1, long: 0.7, color: VIOLET },
  // The steps of the Titan (STEPS in titan.ts).
  { at: bar(14) + 0.98, kick: 0.6, long: 0.4 },
  { at: bar(14) + 1.92, kick: 1, long: 0.55 },
  { at: bar(17.67), flash: 0.12, kick: 1.2, long: 0.6, color: VIOLET },
  // Its hand on the ground, the fire on its chest.
  { at: bar(17.67) + 1.03, kick: 1.1, long: 0.55 },
  { at: bar(17.67) + 1.67, flash: 0.14, kick: 0.45, long: 0.4, color: GOLD },
  { at: beat(0), flash: 0.5, kick: 0.3, long: 0.35, color: [1, 0.95, 0.88] },
  { at: beat(2), flash: 0.3, long: 0.25, color: [0.95, 0.97, 1] },
  { at: beat(4), flash: 0.25, long: 0.25, color: GOLD },
  { at: beat(5.5) + 0.1, flash: 0.35, kick: 0.9, long: 0.3, color: [1, 0.92, 0.8] },
  ...CLASSES.map((_, i) => ({ at: beat(7 + i / 2), flash: 0.2, long: 0.14, color: [1, 1, 1] as V3 })),
  { at: beat(11), flash: 0.35, kick: 0.8, long: 0.3, color: VIOLET },
  { at: beat(12.25) - 0.28, flash: 1, kick: 0.6, long: 0.5, color: [0.86, 0.78, 1] },
];
