// A level's sound: its music, the sounds nature makes by itself, and sounds placed in it. The game (audio/ambience.ts) and
// the level editor (editor/soundPanel.ts) both read it from here. No Phaser.

import type { Vec } from '../movement';
import type { IsoGrid } from './iso';
import type { Wind } from './levelWeather';

/** The music there is to choose from. Files: src/audio/sounds/music, made by `npm run sounds` (art/sounds/music.mjs). */
export const TRACKS = ['valley', 'woods', 'night', 'snow', 'sneak', 'hunt'] as const;
export type Track = (typeof TRACKS)[number];
export const isTrack = (k: unknown): k is Track => (TRACKS as readonly unknown[]).includes(k);

/** Loops in src/audio/sounds/nature (art/sounds/nature.mjs). */
export const LOOPS = ['river', 'falls', 'wind', 'fire', 'rain', 'birds', 'crickets', 'hum', 'creak', 'drip'] as const;
export type Loop = (typeof LOOPS)[number];

export interface LevelSound {
  music: Track | 'none';
  nature: boolean; // water, fires, wind, rain, birds and crickets are heard by themselves
}
/** What a level has when its file doesn't say. */
export const DEFAULT_SOUND: Readonly<LevelSound> = { music: 'none', nature: true };

/** Reads the `sound` key of a level file. Anything missing or odd becomes the default. */
export function readSound(data: unknown): LevelSound {
  const s = (data && typeof data === 'object' ? data : {}) as Partial<LevelSound>;
  return { music: isTrack(s.music) ? s.music : DEFAULT_SOUND.music, nature: s.nature !== false };
}
/** Only what differs from the usual, or undefined. */
export function writeSound(s: LevelSound): Partial<LevelSound> | undefined {
  const changed = (Object.keys(DEFAULT_SOUND) as (keyof LevelSound)[]).filter((k) => s[k] !== DEFAULT_SOUND[k]);
  return changed.length ? Object.fromEntries(changed.map((k) => [k, s[k]])) : undefined;
}

// ---------- sounds placed in the level ----------
/** The kinds of thing that make a sound, and how many tiles away each is usually heard. */
export const PLACED_SOUNDS = { 'sound-river': 7, 'sound-falls': 10, 'sound-wind': 9, 'sound-fire': 6, 'sound-birds': 9, 'sound-crickets': 8 } as const;
export type SoundKind = keyof typeof PLACED_SOUNDS;
export const SOUND_KINDS = Object.keys(PLACED_SOUNDS) as SoundKind[];
export const isSound = (k: unknown): k is SoundKind => typeof k === 'string' && Object.hasOwn(PLACED_SOUNDS, k);
export const loopOf = (k: SoundKind) => k.slice('sound-'.length) as Loop;

export interface Voice {
  reach: number; // tiles
  loud: number; // per cent
}
export const VOICE_RANGES = { reach: [2, 24], loud: [10, 200] } as const;
const within = (n: unknown, [low, high]: readonly [number, number], or: number) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(low, Math.min(high, Math.round(n))) : or);
export function readVoice(kind: SoundKind, data: unknown): Voice {
  const v = (data && typeof data === 'object' ? data : {}) as Partial<Voice>;
  return { reach: within(v.reach, VOICE_RANGES.reach, PLACED_SOUNDS[kind]), loud: within(v.loud, VOICE_RANGES.loud, 100) };
}
/** Only what differs from the usual for that kind, or undefined. */
export function writeVoice(kind: SoundKind, data: unknown): Partial<Voice> | undefined {
  const { reach, loud } = readVoice(kind, data), changed = { ...(reach === PLACED_SOUNDS[kind] ? {} : { reach }), ...(loud === 100 ? {} : { loud }) };
  return Object.keys(changed).length ? changed : undefined;
}

// ---------- how it is played ----------
/** How loud each is at its loudest, so they sit under the music and the fighting. */
export const MIX: Record<Loop, number> = { river: 0.45, falls: 0.6, wind: 0.5, fire: 0.8, rain: 0.55, birds: 0.4, crickets: 0.4, hum: 0.3, creak: 0.45, drip: 0.5 };
export const EASE = 2.5; // how fast a sound comes and goes, per second
export const DULL = 650; // Hz: how much of a sound comes through from far off or through a wall
/** And how much for `clear` in `Heard`. */
export const clearTo = (clear: number) => DULL * (18000 / DULL) ** clear;

// ---------- what is heard where ----------
/** Something that sounds, in tiles. */
/** `of`: the plant or prop it comes from, by its place in the level's list. */
export interface Source extends Vec, Voice { loop: Loop; of?: number }
/** `loud`: 0 to 1, up to 2 beside something turned up. `pan`: -1 left to 1 right. `clear`: 0 far off or behind a wall, 1 close by. */
export type Heard = Record<Loop, { loud: number; pan: number; clear: number }>;
export interface Air { night: number; rain: number; /** How far the rivers have risen, 0 to 1. */ swell?: number; /** How much of a river the water of a tile is, 0 to 1. Unset: all water runs. */ runs?: (x: number, y: number) => number; wind: Wind; /** How hard it blows at this moment, 0 to 1, where that is known: gusts are heard. */ gust?: number; /** How much of the birdsong comes from birds that are really there, 0 to 1. */ birds?: number; snowy: boolean; indoors?: boolean }

/** How much of the weather and the animals outside is heard inside a building. */
const THROUGH_WALLS = 0.3;
const BREATH: Record<Wind, number> = { still: 0, breeze: 0.2, windy: 0.6, storm: 1.4 };
const WATER = { reach: 7, enough: 8 }; // tiles; a pool with fewer tiles than `enough` in earshot is quieter

/** What a level sounds like from where the squad stands. */
export class Soundscape {
  private readonly own: Source[];
  constructor(private readonly grid: IsoGrid, falls: Vec[], fires: Vec[], private placed: Source[]) {
    const at = (loop: Loop, reach: number, loud: number) => ({ x, y }: Vec): Source => ({ loop, reach, loud, x: x + 0.5, y: y + 0.5 });
    this.own = [...falls.map(at('falls', PLACED_SOUNDS['sound-falls'], 100)), ...fires.map(at('fire', PLACED_SOUNDS['sound-fire'], 100))];
  }

  /** Something is not what or where it was: this is what is heard from it now. */
  replace(of: number, now?: Source) { this.placed = [...this.placed.filter((s) => s.of !== of), ...(now ? [{ ...now, of }] : [])]; }

  /** `at` in tiles. The loudest of a kind is the one you hear, so ten fires are not ten times as loud. */
  heard(at: Vec, air: Air, nature: boolean): Heard {
    const out = Object.fromEntries(LOOPS.map((l) => [l, { loud: 0, pan: 0, clear: 1 }])) as Heard;
    const near = (s: Source, share = 1) => {
      const dx = s.x - at.x, dy = s.y - at.y, k = 1 - Math.hypot(dx, dy) / s.reach, loud = k > 0 ? (s.loud / 100) * share * k ** 1.5 : 0;
      // Right on the screen is x going up and y going down. Never all the way to one ear.
      if (loud > out[s.loop].loud) out[s.loop] = { loud, pan: Math.max(-1, Math.min(1, (dx - dy) / s.reach)) * 0.6, clear: k };
    };
    if (nature) {
      this.own.forEach((s) => near(s));
      // Only the tiles in earshot, however large the level is. A river is heard from all along it, so it doesn't jump from one side to the other on a bridge.
      const { grid } = this, r = WATER.reach;
      let far: number = r, count = 0, x = 0, y = 0;
      for (let j = Math.max(0, Math.floor(at.y - r)); j < Math.min(grid.h, at.y + r); j++) for (let i = Math.max(0, Math.floor(at.x - r)); i < Math.min(grid.w, at.x + r); i++) {
        const t = grid.tiles[j * grid.w + i], dx = i + 0.5 - at.x, dy = j + 0.5 - at.y, d = Math.hypot(dx, dy);
        if (d >= r || !((t.water && !t.ice) || t.ground === 'bridge')) continue;
        const k = (1 - d / r) ** 2;
        (far = Math.min(far, d)), (count += air.runs ? 0.15 + 0.85 * air.runs(i, j) : 1), (x += dx * k), (y += dy * k);
      }
      const way = Math.hypot(x, y) || 1;
      if (count) near({ x: at.x + (x / way) * far, y: at.y + (y / way) * far, loop: 'river', reach: r, loud: 100 }, Math.min(1, count / WATER.enough));
      if (!air.snowy) for (const l of ['river', 'falls'] as const) out[l].loud *= 1 + 0.5 * (air.swell ?? 0); // high water roars
      const dry = 1 - Math.min(1, air.rain * 1.5), alive = air.snowy ? 0 : dry;
      out.wind.loud = BREATH[air.wind] * (air.gust === undefined ? 1 : 0.6 + 0.6 * air.gust);
      out.rain.loud = air.snowy ? 0 : air.rain ** 0.6; // snow falls without a sound
      out.birds.loud = alive * Math.max(0, 1 - air.night * 1.6) * (1 - 0.65 * (air.birds ?? 0));
      out.crickets.loud = alive * Math.max(0, air.night * 1.6 - 0.6);
      if (air.indoors) for (const l of ['wind', 'rain', 'birds', 'crickets'] as const) (out[l].loud *= THROUGH_WALLS), (out[l].clear = 0);
    }
    this.placed.forEach((s) => near(s));
    return out;
  }
}
