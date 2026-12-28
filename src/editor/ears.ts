// Hearing the level while building it, as the squad would from the middle of the view: its music, and the water, fires, weather
// and animals there. What is heard where comes from world/levelSound.ts, as in the game. This plays it without Phaser.

import { LOOP_FILES, MUSIC_FILES, UNDER } from '../audio/sound';
import type { Vec } from '../movement';
import { settings } from '../save/storage';
import type { IsoGrid } from '../world/iso';
import { soundFrom, type Level, type Thing } from '../world/levelFile';
import { clearTo, DULL, EASE, LOOPS, MIX, Soundscape, type Air, type Heard, type LevelSound, type Loop } from '../world/levelSound';
import { cornerOf } from '../world/offGrid';
import { findFalls } from '../world/tileLook';
import { fetched } from './listen';

const FALLS = 11; // tiles: just beyond where a waterfall is heard
const burns = (t: Thing) => t.kind === 'campfire' || t.kind === 'fireplace';

/** The few things in a level that make a sound. */
export function noisy(things: readonly Thing[]): Thing[] {
  const kinds = new Map<string, boolean>(); // each kind is asked once: a big level has a hundred thousand things
  return things.filter((t) => { let on = kinds.get(t.kind); if (on === undefined) kinds.set(t.kind, (on = burns(t) || !!soundFrom(t))); return on; });
}
/** What is heard at a place, in tiles. `from`: what `noisy` found. Only the land close by is looked at. */
export function heardAt(grid: IsoGrid, from: readonly Thing[], at: Vec, air: Air, nature: boolean): Heard {
  const on = (n: number, most: number) => Math.max(0, Math.min(most, Math.floor(n)));
  const falls = findFalls(grid, { x0: on(at.x - FALLS, grid.w), y0: on(at.y - FALLS, grid.h), x1: on(at.x + FALLS + 1, grid.w), y1: on(at.y + FALLS + 1, grid.h) });
  return new Soundscape(grid, falls, from.filter(burns).map(cornerOf), from.flatMap((t) => soundFrom(t) ?? [])).heard(at, air, nature);
}

interface Playing { source: AudioBufferSourceNode; gain: GainNode }
interface Nearby extends Playing { veil: BiquadFilterNode; pan: StereoPannerNode; still: number }

export class Ears {
  private out?: GainNode; // everything goes through it. Made when something is first heard
  private readonly files = new Map<string, AudioBuffer | 'coming' | 'none'>();
  private readonly loops = new Map<Loop, Nearby>();
  private music?: Playing & { key: string };
  private sleep = 0;
  private from: Thing[] = [];
  private of?: Level;
  private version = -1;

  /** Several times a second. `version`: of the level, or undefined while something in it is being dragged: then what made a sound is not looked for again. */
  hear(level: Level, version: number | undefined, at: Vec, air: Air, sound: LevelSound) {
    if (navigator.userActivation?.hasBeenActive === false) return; // a browser keeps silent until the first click
    const { context: audio } = (this.out ??= this.open()), now = audio.currentTime;
    if (level !== this.of || (version !== undefined && version !== this.version)) (this.from = noisy(level.things)), (this.of = level), (this.version = version ?? -1);
    clearTimeout(this.sleep), (this.sleep = 0);
    if (audio.state === 'suspended') void (audio as AudioContext).resume();
    this.out.gain.setTargetAtTime(1, now, 0.1);
    this.play(sound.music === 'none' ? undefined : sound.music);
    const heard = heardAt(level.grid, this.from, at, air, sound.nature);
    for (const loop of LOOPS) {
      const { loud, pan, clear } = heard[loop];
      let p = this.loops.get(loop);
      if (!p) {
        const buffer = loud ? this.file(LOOP_FILES[loop]) : undefined;
        if (!buffer) continue;
        const veil = new BiquadFilterNode(audio, { type: 'lowpass', frequency: DULL, Q: 0.4 }), side = new StereoPannerNode(audio, { pan });
        p = { ...this.start(buffer, Math.random() * buffer.duration), veil, pan: side, still: now };
        p.gain.connect(veil).connect(side).connect(this.out);
        this.loops.set(loop, p);
      }
      p.gain.gain.setTargetAtTime((loud * MIX[loop] * settings.sfx) / 10, now, 1 / EASE);
      if (loud) (p.still = now), p.veil.frequency.setTargetAtTime(clearTo(clear), now, 1 / EASE), p.pan.pan.setTargetAtTime(pan, now, 1 / EASE); // while it fades it stays on its side
      else if (now - p.still > 4) p.source.stop(), p.pan.disconnect(), this.loops.delete(loop);
    }
  }

  /** Nothing is heard, and nothing is worked out, until `hear` is called again. */
  rest() {
    if (!this.out || this.sleep) return;
    const audio = this.out.context as AudioContext;
    this.out.gain.setTargetAtTime(0, audio.currentTime, 0.05);
    this.sleep = window.setTimeout(() => void audio.suspend(), 300);
  }

  private open() { const audio = new AudioContext(), out = new GainNode(audio, { gain: 0 }); out.connect(audio.destination); return out; }
  private file(url?: string): AudioBuffer | undefined {
    if (!url) return;
    const have = this.files.get(url);
    if (!have) this.files.set(url, 'coming'), fetched(this.out!.context as AudioContext, url).then((b) => this.files.set(url, b), (e: Error) => { this.files.set(url, 'none'), console.error(e); });
    return typeof have === 'object' ? have : undefined;
  }
  private start(buffer: AudioBuffer, from = 0): Playing {
    const audio = this.out!.context, source = new AudioBufferSourceNode(audio, { buffer, loop: true }), gain = new GainNode(audio, { gain: 0 });
    source.connect(gain), source.start(0, from);
    return { source, gain };
  }
  private play(key?: string) {
    const now = this.out!.context.currentTime;
    if (this.music && this.music.key !== key) this.music.gain.gain.setTargetAtTime(0, now, 0.12), this.music.source.stop(now + 0.8), (this.music = undefined);
    const buffer = key && !this.music && this.file(MUSIC_FILES[key]);
    if (buffer) (this.music = { key, ...this.start(buffer) }), this.music.gain.connect(this.out!);
    this.music?.gain.gain.setTargetAtTime((settings.music / 10) * UNDER, now, 0.1);
  }
}
