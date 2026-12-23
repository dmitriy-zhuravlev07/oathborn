/**
 * The sound of the trailer: a narrator, one stretch of void-01.mp3 and the blows, falls
 * and tears of the picture, made here from sines and noise, all in one hall.
 * Times are those of src/trailer/script.ts: move a shot there, move its sound
 * here. Used by scripts/process-trailer.mjs.
 */
import { execFileSync } from 'node:child_process';

const RATE = 48000;
const BAR = 2.1207;
const BEAT = BAR / 3;
const bar = (n) => 1 + n * BAR;
const rush = (n) => bar(20.5) + n * BEAT;
const LENGTH = 63;
/** Second of the track at which the trailer starts, and the last chord under the logo. */
const MUSIC = 121.2;
const CUT = rush(12.25);
const CHORD = { from: 215.95, at: 53.95 };

/**
 * The narrator: one take, cut into its phrases. `cut` is where a phrase lies in
 * the file, `at` when it is spoken, a breath after its title appears (TITLES in
 * src/trailer/script.ts), `room` how far the rest steps back for it (0..1), `loud` lifts
 * it where the scene is loud too. Another take needs its own cuts.
 */
const VOICE = 'assets-raw/audio/voice/narrator-01.mp3';
const VOICE_LEVEL = 1.35;
const PHRASES = [
  { cut: [0.09, 1.79], at: 1.95, room: 0.4 }, // For a thousand years,
  { cut: [2.33, 4.81], at: 4.4, room: 0.3 }, // Aurelis was ruled by one crown.
  { cut: [6.11, 8.29], at: bar(4) + 1.0, room: 0.6 }, // The High King died without an heir,
  { cut: [9.26, 10.91], at: bar(6) + 0.45, room: 0.7 }, // and the Crown broke with him.
  { cut: [12.01, 14.27], at: bar(9) - 0.25 }, // Its shards fell across the continent,
  { cut: [14.75, 15.66], at: bar(10) + 0.3, loud: 1.2 }, // from Northmark
  { cut: [16.05, 17.38], at: bar(11) + 0.25 }, // to the Ashen Wastes.
  { cut: [18.28, 19.24], at: bar(12) + 0.8, loud: 1.2 }, // Where they fell,
  { cut: [19.79, 21.41], at: bar(12) + 2.2, loud: 1.3 }, // the Veil began to tear.
  { cut: [22.3, 24.27], at: bar(19) + 0.45 }, // Only the Oathborn can carry them.
  { cut: [25.24, 27.08], at: 55.7, room: 0.3 }, // Rise, Oathborn.
];

let seed = 4711;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const clamp = (v) => Math.min(1, Math.max(0, v));

/** Mixes the whole track; returns interleaved floats. */
export function trailerSound(ffmpeg, root, parts = {}) {
  const n = LENGTH * RATE;
  const dry = [new Float32Array(n), new Float32Array(n)];
  const send = [new Float32Array(n), new Float32Array(n)];

  /** Adds `at(s)` for `long` seconds; `wide` is its place, or two places it moves between; `hall` its share in the room. */
  const add = (start, long, at, { level = 1, wide = 0, hall = 0.35 } = {}) => {
    const [a, b] = Array.isArray(wide) ? wide : [wide, wide];
    const from = Math.round(start * RATE);
    const count = Math.round(long * RATE);
    for (let i = Math.max(0, -from); i < count && from + i < n; i++) {
      const s = i / RATE;
      const v = at(s, i) * level;
      const pan = ((a + (b - a) * (s / long) + 1) * Math.PI) / 4;
      const [l, r] = [v * Math.cos(pan) * 1.2, v * Math.sin(pan) * 1.2];
      dry[0][from + i] += l;
      dry[1][from + i] += r;
      send[0][from + i] += l * hall;
      send[1][from + i] += r * hall;
    }
  };
  /** Noise through a band whose pitch follows `pitch(s)` (a state-variable filter). */
  const noise = (pitch, q) => {
    let [low, band] = [0, 0];
    return (s) => {
      const f = 2 * Math.sin((Math.PI * Math.min(9000, pitch(s))) / RATE);
      const high = random() * 2 - 1 - low - band / q;
      band += f * high;
      low += f * band;
      return band / Math.sqrt(q);
    };
  };

  /** A blow you feel: a low tone that falls, a thud on top. */
  const boom = (at, level = 1, long = 2.4, deep = 38) => {
    let phase = 0;
    add(at, long, (s) => {
      phase += (2 * Math.PI * (deep + 95 * Math.exp(-s * 22))) / RATE;
      return Math.tanh(Math.sin(phase) * 1.7) * Math.exp((-s / long) * 4.6) * clamp(s / 0.004);
    }, { level: level * 0.5, hall: 0.25 });
    const thud = noise((s) => 900 * Math.exp(-s * 14) + 110, 0.8);
    add(at, 0.7, (s) => thud(s) * Math.exp(-s * 9), { level: level * 0.55, hall: 0.6 });
  };
  /** Air that rushes by, loudest at `peak` of its length. */
  const whoosh = (at, long, level, [low, high], wide = [-0.6, 0.6], peak = 0.55) => {
    const air = noise((s) => { const k = s / long; return low + (high - low) * (k < peak ? (k / peak) ** 2 : 1 - (k - peak) / (1 - peak)); }, 1.3);
    add(at, long, (s) => { const k = s / long; return air(s) * (k < peak ? (k / peak) ** 2.2 : ((1 - k) / (1 - peak)) ** 1.6); }, { level, wide });
  };
  /** What pulls towards a cut: noise and tones that climb and stop dead. */
  const riser = (to, long, level, tone = 146.83) => {
    const air = noise((s) => 300 + 5200 * (s / long) ** 2.4, 1.6);
    add(to - long, long, (s) => air(s) * (s / long) ** 2.6, { level: level * 0.55, hall: 0.3 });
    for (const [ratio, wide] of [[1, -0.5], [1.5, 0.5], [2.01, 0]]) {
      let phase = 0;
      add(to - long, long, (s) => { phase += (2 * Math.PI * tone * ratio * (1 + 0.5 * (s / long) ** 3)) / RATE; return Math.sin(phase) * (s / long) ** 3; }, { level: level * 0.13, wide, hall: 0.5 });
    }
  };
  const glass = (at, note, level, long, wide = 0) => {
    for (const [ratio, share, life] of [[1, 0.7, 1], [2.76, 0.25, 0.5], [5.4, 0.1, 0.25]]) add(at, long * life, (s) => Math.sin(2 * Math.PI * note * ratio * s) * Math.exp((-s / (long * life)) * 6) * clamp(s / 0.002), { level: level * share, wide, hall: 0.7 });
  };
  const crackle = (at, long, count, level, [low, high], grow = false) => {
    for (let i = 0; i < count; i++) {
      const k = grow ? 1 - (i / count) ** 1.8 : (i / count) ** 1.7;
      const grain = noise(() => low * (high / low) ** (random() * 0.02 + ((i * 0.618) % 1)), 3);
      add(at + k * long + random() * 0.03, 0.05, (s) => grain(s) * Math.exp(-s * 90), { level: level * (0.4 + random()) * (grow ? 0.3 + k : 1), wide: random() * 1.6 - 0.8, hall: 0.5 });
    }
  };
  /** Steel on steel. */
  const clang = (at, level) => {
    [1, 1.483, 1.932, 2.546, 3.18, 4.27, 5.77].forEach((ratio, i) => add(at, 1.6, (s) => Math.sin(2 * Math.PI * 620 * ratio * s + i) * Math.exp(-s * (3 + i * 1.7)) * clamp(s / 0.001), { level: (level * 0.24) / (1 + i * 0.35), wide: (i % 2 ? 0.3 : -0.3), hall: 0.6 }));
    const spit = noise(() => 5200, 0.8);
    add(at, 0.12, (s) => spit(s) * Math.exp(-s * 40), { level: level * 0.6 });
  };
  /** Something huge breathes. */
  const growl = (at, long, level) => {
    const grit = noise((s) => 150 + 130 * Math.sin((Math.PI * s) / long), 1.6);
    let phase = 0;
    add(at, long, (s) => {
      phase += (2 * Math.PI * (47 - 9 * (s / long))) / RATE;
      const flutter = 0.55 + 0.45 * Math.sin(phase * 0.5 + Math.sin(s * 9));
      return Math.tanh((Math.sin(phase) + 0.6 * Math.sin(phase * 2.02) + grit(s) * 1.6) * flutter * 1.6) * Math.sin((Math.PI * s) / long) ** 0.8;
    }, { level, hall: 0.5 });
  };
  const wind = (at, long, level, pitch) => {
    for (const wide of [-0.7, 0.7]) {
      const air = noise((s) => pitch * (1 + 0.45 * Math.sin(s * 0.9 + wide * 2) + 0.2 * Math.sin(s * 2.3)), 2.2);
      add(at, long, (s) => air(s) * Math.min(1, s / 0.6, (long - s) / 0.6) * (0.7 + 0.3 * Math.sin(s * 1.3 + wide)), { level, wide, hall: 0.2 });
    }
  };

  // I. The land under one crown.
  wind(0.1, 9, 0.1, 420);
  boom(1, 0.5, 3);
  // II. The Crown: seams of light, and the break.
  glass(bar(4) + 0.4, 587.33, 0.05, 3, -0.3);
  glass(bar(4) + 0.7, 880, 0.04, 3, 0.3);
  crackle(bar(6) + 0.1, 4, 46, 0.2, [1600, 5400], true);
  riser(bar(8), 1.9, 0.5);
  boom(bar(8), 1.25, 3.4, 33);
  crackle(bar(8), 0.7, 40, 0.42, [1300, 6500]);
  whoosh(bar(8) - 0.02, 1.8, 0.55, [500, 4200], [-0.8, 0.8], 0.06);
  for (let i = 0; i < 34; i++) glass(bar(8) + 0.02 + (i / 34) ** 1.6 * 2.2 + random() * 0.05, [1174.66, 1396.91, 1760, 2349.32, 2793.83, 3520][Math.floor(random() * 6)], 0.07 * (1 - i / 46), 0.6 + random(), random() * 1.8 - 0.9);
  // They hang and turn, then they are drawn down.
  crackle(bar(8) + 0.35, 1, 26, 0.12, [2600, 7000]);
  whoosh(bar(8) + 0.95, 1.05, 0.5, [2400, 260], [0.3, -0.2], 0.6);
  // III. The shards come down.
  const map = bar(9);
  for (const [start, strike, wide] of [[0.1, 1.1, -0.7], [0.3, 1.2, 0.1], [0.55, 1.5, 0.7], [0.6, 1.75, -0.4], [0.85, 1.95, 0.4]]) {
    whoosh(map + start, strike - start + 0.15, 0.16, [2600, 700], [0, wide], 0.85);
    boom(map + strike, 0.16, 0.9, 52);
  }
  wind(bar(10) - 0.2, 2.4, 0.16, 640);
  whoosh(bar(10) - 0.1, 1.05, 0.75, [2600, 420], [0.5, -0.6], 0.9);
  boom(bar(10) + 0.85, 1, 2.2, 40);
  whoosh(bar(11) - 0.05, 0.95, 0.75, [2400, 360], [0.5, -0.6], 0.9);
  boom(bar(11) + 0.8, 1.1, 2.4, 36);
  crackle(bar(11), 2.1, 40, 0.09, [500, 2600]);
  // IV. The Veil tears.
  for (const [note, wide] of [[73.42, 0], [110, -0.4], [77.78, 0.4]]) add(bar(12) + 0.4, bar(14) - bar(12) - 0.4, (s) => Math.sin(2 * Math.PI * note * s) * (s / 3.8) ** 1.6 * (0.75 + 0.25 * Math.sin(s * 7)), { level: 0.09, wide, hall: 0.5 });
  crackle(bar(13) - 0.4, bar(14) - bar(13) + 0.4, 34, 0.24, [700, 4200], true);
  riser(bar(14), 1.4, 0.55, 110);
  boom(bar(14), 1.2, 3.6, 31);
  crackle(bar(14), 1.1, 60, 0.5, [500, 3800]);
  whoosh(bar(14) - 0.02, 2, 0.8, [160, 1500], [-0.3, 0.3], 0.08);
  // The Titan wades out: two steps (STEPS in src/trailer/titan.ts), then it leans over the land.
  for (const [step, level] of [[0.98, 0.8], [1.92, 1.15]]) {
    boom(bar(14) + step, level, 2.2, 34);
    crackle(bar(14) + step + 0.02, 0.6, 22, 0.2 * level, [260, 1500]);
    whoosh(bar(14) + step - 0.4, 0.75, 0.26, [120, 520], [0.2, -0.2], 0.6);
  }
  growl(bar(14) + 0.35, 1.5, 0.12);
  growl(bar(14) + 1.75, 1.7, 0.24);
  wind(bar(15.36), 1.35, 0.16, 300);
  // V. The king, the Titan.
  boom(bar(16) - 0.12, 0.9, 2.6, 34);
  boom(bar(16) + 0.85, 0.5, 0.8, 44);
  boom(bar(16) + 1.12, 0.34, 0.8, 42);
  boom(bar(16) + 2.05, 0.55, 0.8, 44);
  boom(bar(16) + 2.32, 0.38, 0.8, 42);
  boom(bar(17.67), 1.25, 2.4, 32);
  growl(bar(17.67) + 0.1, 2.6, 0.34);
  // Its hand strikes the ground, and the fire of a staff bursts on its chest.
  const fight = bar(17.67);
  whoosh(fight + 0.55, 0.6, 0.34, [140, 700], [0.2, 0.7], 0.75);
  boom(fight + 1.03, 1.05, 2, 35);
  crackle(fight + 1.05, 0.9, 34, 0.24, [240, 1700]);
  whoosh(fight + 1.33, 0.5, 0.34, [600, 3400], [-0.2, 0.1], 0.68);
  boom(fight + 1.67, 0.5, 0.9, 58);
  crackle(fight + 1.67, 0.6, 26, 0.16, [1400, 6000]);
  boom(bar(19), 0.7, 2.6, 36);
  // VI. The rush: every cut has its breath.
  riser(rush(0), 1.2, 0.35, 146.83);
  boom(rush(0), 0.8, 1.4);
  // The wings of the griffin come down twice.
  for (const [at, level] of [[0, 0.46], [1.22, 0.34]]) whoosh(rush(at), 0.75, level, [180, 900], [-0.6, 0.4], 0.45);
  whoosh(rush(2) - 0.25, 0.6, 0.55, [500, 3200]);
  wind(rush(2), 1.4, 0.24, 760);
  boom(rush(2), 0.55, 0.9);
  whoosh(rush(4) - 0.25, 0.6, 0.55, [500, 3000], [0.6, -0.6]);
  boom(rush(4), 0.7, 1);
  for (const at of [0, 0.12, 0.2]) whoosh(rush(4) + at, 0.6, 0.2, [1200, 4200], [-0.9, 0.7], 0.5);
  whoosh(rush(5.5) - 0.2, 0.42, 0.55, [700, 4200]);
  clang(rush(5.5) + 0.1, 0.62);
  boom(rush(5.5) + 0.1, 0.6, 0.8);
  for (let i = 0; i < 8; i++) {
    whoosh(rush(7 + i / 2) - 0.12, 0.26, 0.34, [900, 4600], i % 2 ? [0.7, -0.3] : [-0.7, 0.3], 0.5);
    boom(rush(7 + i / 2), 0.4 + i * 0.05, 0.5, 46 + i * 2);
  }
  boom(rush(11), 0.9, 1.6, 36);
  riser(CUT, 1.35, 0.8, 146.83);
  // VII. The name.
  boom(CHORD.at + 0.1, 1.1, 4.5, 30);
  glass(CHORD.at + 0.1, 587.33, 0.09, 5, -0.2);
  glass(CHORD.at + 0.55, 880, 0.08, 5, 0.2);
  glass(CHORD.at + 1.1, 1174.66, 0.06, 5, 0);
  for (let i = 0; i < 7; i++) glass(CHORD.at + 0.8 + i * 0.09, 1760 * [1, 1.335, 1.5, 2, 1.335, 1.5, 2][i], 0.016, 1.6, -0.6 + i * 0.2);

  // The narrator, close and dry; each phrase nearly as loud as the next.
  const take = execFileSync(ffmpeg, ['-v', 'error', '-i', `${root}/${VOICE}`, '-af', 'highpass=f=70,equalizer=f=260:t=q:w=1.1:g=-2.5,equalizer=f=3400:t=q:w=0.9:g=3,acompressor=threshold=-26dB:ratio=3:attack=8:release=140:makeup=2', '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  const spoken = new Float32Array(take.buffer.slice(take.byteOffset, take.byteOffset + take.byteLength));
  const voice = new Float32Array(n);
  /** 1 while the narrator speaks: the rest steps back a little before and returns slowly. */
  const speaks = new Float32Array(n);
  for (const { cut: [a, b], at, room = 1, loud = 1 } of PHRASES) {
    // The end of a word rings on into the pause.
    const [from, to] = [Math.round((a - 0.05) * RATE), Math.min(spoken.length, Math.round((b + 0.16) * RATE))];
    let power = 0;
    for (let i = Math.max(0, from); i < to; i++) power += spoken[i] ** 2;
    const level = (0.1 / Math.sqrt(power / (to - from))) ** 0.8 * VOICE_LEVEL * loud;
    const start = Math.round((at - 0.05) * RATE);
    for (let i = Math.max(0, -from); i < to - from; i++) voice[start + i] += spoken[from + i] * level * clamp(i / 0.03 / RATE) * clamp((to - from - i) / 0.1 / RATE);
    for (let i = start - RATE; i < start + to - from + 2 * RATE && i < n; i++) {
      if (i < 0) continue;
      const s = (i - start) / RATE;
      const over = s - (to - from) / RATE;
      const k = clamp((s + 0.3) / 0.35) * (over > 0 ? Math.exp(-over * 2.6) : 1);
      speaks[i] = Math.max(speaks[i], k * k * (3 - 2 * k) * room);
    }
  }
  for (let i = 0; i < n; i++) for (const c of [0, 1]) send[c][i] += voice[i] * 0.2;

  // The hall: eight delays that feed each other through a turning matrix.
  const lines = [1557, 1949, 2473, 2963, 3559, 4159, 4793, 5413].map((size) => ({ x: new Float32Array(size), at: 0, low: 0 }));
  const wet = [new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) {
    let total = 0;
    const heard = lines.map((line) => {
      const v = line.x[line.at];
      line.low += 0.32 * (v - line.low);
      total += line.low;
      return line.low;
    });
    lines.forEach((line, k) => {
      line.x[line.at] = (heard[k] - total / 4) * 0.915 + send[k % 2][i] * 0.5;
      line.at = (line.at + 1) % line.x.length;
      wet[k % 2][i] += heard[k] * 0.5;
    });
  }

  // The music, and the room it leaves for the heaviest blows.
  const raw = execFileSync(ffmpeg, ['-v', 'error', '-i', `${root}/assets-raw/audio/music/void-01.mp3`, '-ac', '2', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  const track = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
  const heavy = [bar(8), bar(10) + 0.85, bar(11) + 0.8, bar(14), bar(14) + 1.92, bar(17.67), bar(17.67) + 1.03];
  const mix = new Float32Array(n * 2);
  /** Under a phrase the rest gives up the band of speech; its depth and its air stay. */
  const [low, high] = [[0, 0], [0, 0]];
  const yieldBand = (v, c, k) => {
    low[c] += 0.034 * (v - low[c]);
    high[c] += 0.48 * (v - high[c]);
    return v - (high[c] - low[c]) * 0.66 * k;
  };
  for (let i = 0; i < n; i++) {
    const s = i / RATE;
    // It begins quietly and is nearly even in itself later on.
    let level = clamp(s / 1) ** 2 * (s < bar(16) ? 0.95 : 0.85) * (1 - clamp((s - CUT) / 0.09));
    for (const blow of heavy) if (s >= blow) level *= 1 - 0.45 * Math.exp(-(s - blow) * 2.2);
    level *= 1 - 0.38 * speaks[i];
    const chord = s < CHORD.at ? 0 : clamp((s - CHORD.at) / 0.05) * (1 - clamp((s - 60.6) / 2.2)) * 0.95 * (1 - 0.35 * speaks[i]);
    const [a, b] = [Math.round((MUSIC + s) * RATE), Math.round((CHORD.from + s - CHORD.at) * RATE)];
    // The effects die away with the picture.
    const end = 1 - clamp((s - 61) / 1.9);
    for (const c of [0, 1]) mix[i * 2 + c] = yieldBand((track[a * 2 + c] ?? 0) * level + (track[b * 2 + c] ?? 0) * chord + (dry[c][i] * 0.72 * (1 - 0.3 * speaks[i]) + wet[c][i] * 0.55) * end, c, speaks[i]) + voice[i];
  }
  parts.voice = voice;
  return Buffer.from(mix.buffer);
}

export const SOUND_RATE = RATE;
