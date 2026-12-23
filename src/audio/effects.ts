/**
 * The sounds of the interface, made in code: no files to load.
 *
 * They are of the same stuff as the light on the page: struck glass, breath
 * and a little warmth below, all in one large room. The notes are those of the
 * music (D minor, mostly D, F and A), so a sound is never wrong over it. They
 * stay under or level with the music; only the oath rises above it.
 *
 * Built from a few things: `glass` (a struck tone), `air` (a sweep of noise),
 * `knock` (a soft low touch), `swell` (a tone with no strike) and `crackle`
 * (grains of noise). Levels are peak amplitudes before VOLUME of
 * src/audio/sound.ts.
 */

const D2 = 73.42;
const A2 = 110;
const D3 = 146.83;
const A3 = 220;
const D4 = 293.66;
const F4 = 349.23;
const A4 = 440;
const D5 = 587.33;
const F5 = 698.46;
const A5 = 880;
const D6 = 1174.66;
const F6 = 1396.91;
const A6 = 1760;
const D7 = 2349.32;

interface Kit {
  /** A struck glass tone: `long` is how many seconds it takes to die away, `wide` its place from -1 left to 1 right. */
  glass(note: number, level: number, long: number, at?: number, wide?: number): void;
  /** Noise through a band that moves over the three pitches; loudest in the middle one. */
  air(pitches: [number, number, number], level: number, long: number, at?: number, narrow?: number): void;
  /** A soft low touch, its pitch falling a little. */
  knock(note: number, level: number, long: number, at?: number): void;
  /** Tiny cracks between two pitches, thick at first and then sparse. */
  crackle(count: number, pitches: [number, number], level: number, long: number, at?: number): void;
  /** A tone that swells and goes, with no strike. */
  swell(note: number, level: number, long: number, at?: number, wide?: number): void;
}

const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)] as T;

const SOUNDS = {
  /** The pointer comes to a link: a breath of a tone, with no strike. */
  hover: (k) => k.swell(pick([D5, F5, A5]), 0.007, 0.24),
  /** A button or link is pressed. */
  press: (k) => {
    k.knock(190, 0.12, 0.09);
    k.glass(D6, 0.05, 0.3, 0.004);
  },
  /** A tab, a skill, a platform: one of several is chosen. */
  select: (k) => {
    k.knock(230, 0.06, 0.06);
    k.glass(A5, 0.05, 0.25);
    k.glass(D6, 0.045, 0.4, 0.06);
  },
  /** A window or the menu opens... */
  open: (k) => {
    k.air([300, 1300, 2200], 0.08, 0.6);
    k.glass(D5, 0.1, 0.9, 0.02, -0.25);
    k.glass(A5, 0.08, 1.1, 0.1, 0.25);
  },
  /** ...and closes. */
  close: (k) => {
    k.air([1500, 700, 260], 0.06, 0.45);
    k.glass(A5, 0.065, 0.45, 0, 0.2);
    k.glass(D5, 0.08, 0.7, 0.08, -0.2);
  },
  /** Another class: the hero burns away into light and the next one lights up. */
  hero: (k) => {
    k.air([700, 3200, 5200], 0.075, 1);
    k.knock(D3, 0.13, 0.35, 0.04);
    [D5, F5, A5, D6, F6].forEach((note, i) => k.glass(note, 0.05 - i * 0.004, 1.1, 0.06 + i * 0.055, -0.5 + i * 0.25));
  },
  /** Another House: heavy cloth moves in the wind. Pointing is enough for it, so it is low. */
  banner: (k) => {
    k.air([200, 480, 260], 0.085, 0.42, 0, 0.7);
    k.air([220, 640, 280], 0.05, 0.36, 0.16, 0.7);
  },
  /** Seams of light run through something whole: the Crown, the face of the king. */
  strain: (k) => {
    k.crackle(9, [1800, 5200], 0.05, 0.9);
    k.swell(D3, 0.025, 1.2);
    k.glass(A6, 0.012, 0.6, 0.1, -0.3);
    k.glass(F6, 0.012, 0.7, 0.42, 0.3);
  },
  /** The Crown flies apart: a soft blow, then its shards ring as they go. */
  shatter: (k) => {
    k.knock(D2, 0.13, 0.9);
    k.crackle(16, [1500, 6000], 0.09, 0.5);
    k.air([2600, 1500, 400], 0.06, 1.5);
    for (let i = 0; i < 12; i++) {
      const late = (i / 12) ** 1.5 * 1.5;
      k.glass(pick([D6, F6, A6, D7]), 0.034 * (1 - i / 16), 0.5 + Math.random() * 0.8, 0.01 + late + Math.random() * 0.05, Math.random() * 1.6 - 0.8);
    }
  },
  /** The Hollow shows through: something vast breathes in, far below. */
  rift: (k) => {
    k.swell(D2, 0.06, 3.2);
    k.swell(A2, 0.045, 3, 0.15, -0.3);
    k.swell(D3, 0.035, 2.6, 0.3, 0.3);
    k.air([140, 420, 170], 0.1, 2.8, 0, 0.8);
    k.crackle(7, [900, 2600], 0.03, 1.8, 0.2);
  },
  /** The face of the king tears open: the same breath, begun with a rip. */
  tear: (k) => {
    k.crackle(18, [700, 3200], 0.07, 0.8);
    k.air([1400, 500, 150], 0.1, 1.1, 0, 0.7);
    k.knock(D2, 0.14, 0.9, 0.04);
    k.swell(D2, 0.06, 3.4, 0.1);
    k.swell(A2, 0.04, 3.2, 0.25, 0.3);
    k.air([130, 380, 150], 0.09, 3, 0.4, 0.8);
  },
  /** The page goes dark on the way to a far chapter. */
  travel: (k) => {
    k.air([160, 520, 180], 0.17, 1.3, 0, 0.8);
    k.swell(D3, 0.05, 1.4);
  },
  /** Sound is turned on: the first thing heard. */
  wake: (k) => {
    k.glass(D5, 0.1, 1, 0.02, -0.2);
    k.glass(A5, 0.085, 1.3, 0.14, 0.2);
  },
  /** "Your oath is sworn": a bell over an open chord. */
  oath: (k) => {
    k.air([260, 1500, 3000], 0.06, 1.6);
    [D3, A3, D4, F4, A4].forEach((note, i) => k.swell(note, 0.055 - i * 0.006, 3.6, i * 0.05, (i % 2 ? 1 : -1) * 0.12 * i));
    k.knock(D3 / 2, 0.14, 0.9, 0.12);
    // A bell: the hum below the note, the note, the minor third, the fifth and the octave above.
    [D4, D5, F5, A5, D6].forEach((note, i) => k.glass(note, [0.06, 0.09, 0.045, 0.04, 0.04][i] ?? 0, 3.6 - i * 0.5, 0.12));
  },
} satisfies Record<string, (kit: Kit) => void>;

export type EffectName = keyof typeof SOUNDS;

/** Two seconds of white noise, for the air and the room. */
function noise(ctx: BaseAudioContext, channels: number, seconds: number, shape: (t: number) => number): AudioBuffer {
  const buffer = ctx.createBuffer(channels, Math.round(ctx.sampleRate * seconds), ctx.sampleRate);
  for (let c = 0; c < channels; c++) {
    const x = buffer.getChannelData(c);
    for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * shape(i / x.length);
  }
  return buffer;
}

/** Sets up the room once; the result plays a sound by its name. */
export function createEffects(ctx: BaseAudioContext, out: AudioNode): (name: EffectName) => void {
  // The room: noise that dies away, its highs taken off, as in a stone hall.
  const dry = ctx.createGain();
  const room = ctx.createConvolver();
  room.buffer = noise(ctx, 2, 2.6, (t) => (1 - t) ** 3.2);
  const dull = ctx.createBiquadFilter();
  dull.type = 'lowpass';
  dull.frequency.value = 2600;
  const wet = ctx.createGain();
  wet.gain.value = 0.42;
  dry.connect(out);
  dry.connect(dull).connect(room).connect(wet).connect(out);
  const hiss = noise(ctx, 1, 2, () => 1);

  return (name) => {
    const now = ctx.currentTime + 0.005;

    /** A gain that rises to `level` in `rise` seconds and dies away by the end. */
    const envelope = (level: number, rise: number, long: number, at: number, wide = 0): GainNode => {
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, now + at);
      gain.gain.linearRampToValueAtTime(level, now + at + rise);
      gain.gain.exponentialRampToValueAtTime(level / 1000, now + at + long);
      gain.gain.linearRampToValueAtTime(0, now + at + long + 0.01);
      if (wide) {
        const pan = ctx.createStereoPanner();
        pan.pan.value = wide;
        gain.connect(pan).connect(dry);
      } else gain.connect(dry);
      return gain;
    };
    const tone = (note: number, to: AudioNode, at: number, long: number): OscillatorNode => {
      const osc = ctx.createOscillator();
      osc.frequency.value = note;
      osc.connect(to);
      osc.start(now + at);
      osc.stop(now + at + long + 0.02);
      return osc;
    };

    const kit: Kit = {
      glass(note, level, long, at = 0, wide = 0) {
        // Glass rings slightly out of tune with itself, and its highs go first.
        const parts: Array<[ratio: number, share: number, life: number]> = [
          [1, 0.72, 1],
          [2.003, 0.2, 0.6],
          [3.76, 0.08, 0.25],
        ];
        for (const [ratio, share, life] of parts) tone(note * ratio, envelope(level * share, 0.004, long * life, at, wide), at, long * life);
      },
      air([low, mid, high], level, long, at = 0, narrow = 1.1) {
        const source = ctx.createBufferSource();
        source.buffer = hiss;
        const band = ctx.createBiquadFilter();
        band.type = 'bandpass';
        band.Q.value = narrow;
        band.frequency.setValueAtTime(low, now + at);
        band.frequency.exponentialRampToValueAtTime(mid, now + at + long * 0.4);
        band.frequency.exponentialRampToValueAtTime(high, now + at + long);
        source.connect(band).connect(envelope(level, long * 0.35, long, at));
        source.start(now + at, Math.random() * 0.4);
        source.stop(now + at + long + 0.02);
      },
      crackle(count, [low, high], level, long, at = 0) {
        for (let i = 0; i < count; i++) {
          const start = at + (i / count) ** 1.7 * long + Math.random() * 0.03;
          const life = 0.012 + Math.random() * 0.03;
          const source = ctx.createBufferSource();
          source.buffer = hiss;
          const band = ctx.createBiquadFilter();
          band.type = 'bandpass';
          band.Q.value = 3;
          band.frequency.value = low * (high / low) ** Math.random();
          source.connect(band).connect(envelope(level * (0.4 + Math.random() * 0.6), 0.001, life, start, Math.random() * 1.2 - 0.6));
          source.start(now + start, Math.random() * 1.9);
          source.stop(now + start + life + 0.02);
        }
      },
      knock(note, level, long, at = 0) {
        const osc = tone(note, envelope(level, 0.003, long, at), at, long);
        osc.frequency.setValueAtTime(note * 1.5, now + at);
        osc.frequency.exponentialRampToValueAtTime(note, now + at + 0.03);
      },
      swell(note, level, long, at = 0, wide = 0) {
        const gain = envelope(level, long * 0.3, long, at, wide);
        tone(note, gain, at, long);
        // A second voice a few cents off: they beat slowly, like a choir.
        tone(note * 1.004, gain, at, long);
      },
    };
    SOUNDS[name](kit);
  };
}
