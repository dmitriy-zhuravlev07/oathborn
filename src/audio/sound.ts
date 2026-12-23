/**
 * The sound of the page: one long loop of music and the sounds of the interface.
 *
 * The music (scripts/process-audio.mjs) runs on by itself wherever the reader
 * is: it once followed the chapters, but they pass too quickly for it, and it
 * came out in scraps. The interface sounds are made in code (effects.ts);
 * scenes ask for theirs with playSound(), links and buttons get one here.
 *
 * Sound is off until the reader turns it on, and nothing is downloaded before
 * that. The choice is remembered, but a browser lets a page play only after a
 * click or a key: on the next visit the music comes in with the first of
 * them, and until then the button truly shows "off".
 *
 * The page fades out in a hidden tab and comes back where it was.
 */
import { showSound } from '../ui/controls.ts';
import { INTERACTIVE } from '../ui/cursor.ts';
import { createEffects, type EffectName } from './effects.ts';
import loop from '../generated/audio.json';

const BASE = `${import.meta.env.BASE_URL}audio/`;
const STORE = 'oathborn-sound';
/** The loop is at -18 LUFS; behind a page to read it stands well below that. */
const VOLUME = 0.26;
const EFFECTS_VOLUME = 0.8;
/** Seconds the music takes to come in and to go out. */
const FADE_IN = 2.4;
const FADE_OUT = 0.7;

let context: AudioContext | null = null;
let music: GainNode | null = null;
let effects: GainNode | null = null;
let play: ((name: EffectName) => void) | null = null;
let loading: Promise<void> | null = null;

let on = false;
/** The trailer is on: it has a sound of its own. */
let hushed = false;
let resting: number | undefined;
/** When a click was last answered with a sound of its own: the common press then keeps still. */
let spoke = 0;
/** Sounds of the page, not of the thing clicked: the press is heard with them. */
const PLACES: ReadonlySet<EffectName> = new Set<EffectName>(['travel', 'strain', 'shatter', 'rift', 'tear']);

function remember(value: boolean): void {
  try {
    localStorage.setItem(STORE, value ? 'on' : 'off');
  } catch {
    // Storage is closed: the choice lasts as long as the page.
  }
}

function remembered(): boolean {
  try {
    return localStorage.getItem(STORE) === 'on';
  } catch {
    return false;
  }
}

/** Opus where the browser reads it, MP3 elsewhere or if it turns out it does not. */
async function fetchMusic(ctx: AudioContext): Promise<AudioBuffer> {
  const read = async (type: string): Promise<AudioBuffer> => {
    const response = await fetch(`${BASE}music.${type}`);
    if (!response.ok) throw new Error(`${response.url}: ${response.status}`);
    return ctx.decodeAudioData(await response.arrayBuffer());
  };
  if (!document.createElement('audio').canPlayType('audio/webm; codecs="opus"')) return read('mp3');
  return read('webm').catch(() => read('mp3'));
}

/**
 * The encoder wrote the two ends of the loop a little differently, enough for
 * a faint tick. The last 50 ms before the end become those before the start.
 */
function mendSeam(buffer: AudioBuffer, start: number, end: number): void {
  const from = Math.round(start * buffer.sampleRate);
  const to = Math.round(end * buffer.sampleRate);
  const n = Math.round(buffer.sampleRate * 0.05);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const x = buffer.getChannelData(c);
    for (let i = 1; i <= n; i++) {
      const part = i / n;
      const own = x[to - n + i - 1] ?? 0;
      x[to - n + i - 1] = own + ((x[from - n + i - 1] ?? 0) - own) * part;
    }
  }
}

async function load(ctx: AudioContext, out: AudioNode): Promise<void> {
  const buffer = await fetchMusic(ctx);
  const source = ctx.createBufferSource();
  source.loop = true;
  // One loop length, from the middle of the margin: past the encoder's
  // silence, and the file repeats itself there, so the two ends meet.
  source.loopStart = loop.margin / 2;
  source.loopEnd = loop.margin / 2 + loop.length;
  mendSeam(buffer, source.loopStart, source.loopEnd);
  source.buffer = buffer;
  source.connect(out);
  source.start(0, source.loopStart);
}

/** From wherever the volume is now, so a quick second click makes no jump. */
function fade(node: GainNode, value: number, seconds: number): void {
  const now = node.context.currentTime;
  const from = node.gain.value;
  node.gain.cancelScheduledValues(now);
  node.gain.setValueAtTime(from, now);
  node.gain.linearRampToValueAtTime(value, now + seconds);
}

/** Playing or not follows from two things: the reader's choice, and whether the tab is seen. */
async function follow(): Promise<void> {
  const ctx = context;
  if (!ctx || !music || !effects) return;
  window.clearTimeout(resting);
  if (on && !hushed && !document.hidden) {
    // Not awaited: without a click behind it this may stay open for good.
    void ctx.resume().catch(() => undefined);
    fade(effects, EFFECTS_VOLUME, 0.02);
    await loading;
    if (on && !hushed && !document.hidden) fade(music, VOLUME, FADE_IN);
    return;
  }
  fade(effects, 0, FADE_OUT);
  fade(music, 0, FADE_OUT);
  // Silent, it lets the sound card go.
  resting = window.setTimeout(() => void ctx.suspend(), FADE_OUT * 1000 + 100);
}

function setUp(): void {
  if (context) return;
  context = new AudioContext();
  [music, effects] = [context.createGain(), context.createGain()];
  for (const node of [music, effects]) {
    node.gain.value = 0;
    node.connect(context.destination);
  }
  play = createEffects(context, effects);
}

function setSound(value: boolean): void {
  if (value === on) return;
  on = value;
  showSound(on);
  if (on) {
    setUp();
    if (context && music) loading ??= load(context, music);
    loading?.catch((error: unknown) => {
      // No music: say so on the button, and let the next click try again.
      console.error(error);
      loading = null;
      setSound(false);
    });
  }
  void follow().catch(() => undefined);
}

/** The page keeps still while something else is heard, and comes back after it. */
export function hushSound(value: boolean): void {
  hushed = value;
  void follow().catch(() => undefined);
}

/** Plays a sound of the interface, if sound is on. */
export function playSound(name: EffectName): void {
  if (!on || hushed || document.hidden) return;
  if (!PLACES.has(name)) spoke = performance.now();
  play?.(name);
}

/** Links and buttons: a breath of a tone under the pointer, a press on a click. */
function initTouch(): void {
  let over: Element | null = null;
  let last = 0;
  document.addEventListener('pointerover', (event) => {
    const target = (event.target as Element | null)?.closest(INTERACTIVE) ?? null;
    if (target === over) return;
    over = target;
    const now = performance.now();
    // A banner answers with its own sound; a sweep over a row does not rattle.
    if (!on || hushed || !target || event.pointerType !== 'mouse' || target.matches('.banner') || now - last < 160) return;
    last = now;
    play?.('hover');
  });
  document.addEventListener('click', (event) => {
    const target = (event.target as Element | null)?.closest(`${INTERACTIVE}, input`);
    if (!target) return;
    if (target.matches('.sound-toggle')) {
      setSound(!on);
      remember(on);
      playSound('wake');
    } else if (performance.now() - spoke > 80) playSound(target.matches('[role="tab"], label, input') ? 'select' : 'press');
  });
}

export function initSound(): void {
  initTouch();
  document.addEventListener('visibilitychange', () => void follow().catch(() => undefined));

  if (!remembered()) return;
  // Clicked already, on the loader.
  if (navigator.userActivation?.hasBeenActive) {
    setSound(true);
    return;
  }
  const events = ['pointerup', 'keydown'] as const;
  const wake = (event: Event): void => {
    // The button speaks for itself, and some keys (Escape) are no permission to play.
    if ((event.target as Element | null)?.closest?.('.sound-toggle')) return;
    if (navigator.userActivation?.hasBeenActive === false) return;
    for (const name of events) window.removeEventListener(name, wake);
    // The button may have been used, and the sound turned off again, before this.
    if (remembered()) setSound(true);
  };
  for (const name of events) window.addEventListener(name, wake);
}
