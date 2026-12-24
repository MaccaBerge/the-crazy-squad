// A level's light: the time of day it starts at, whether time passes, its mist, and what the lights placed in it reach.
// The game (valleyWeather.ts) and the level editor (editor/lightPreview.ts) both light the world from here. No Phaser.

import { mixLight } from '../nature/weather';
import type { Vec } from '../movement';
import { STEP } from './iso';
import { skyAt } from './valleyClock';

export const MISTS = ['natural', 'none', 'thick'] as const;
/** `natural`: mist comes with dawn and night by itself. */
export type Mist = (typeof MISTS)[number];

export const LAMP_HOURS = ['dusk', 'always', 'off'] as const;
/** When lamps, fires and windows are lit. `dusk`: they come up as the daylight goes. */
export type LampHours = (typeof LAMP_HOURS)[number];

export interface LevelLight {
  time: number; // the hour it starts at, 0 up to 24
  moves: boolean; // time passes while the level is played
  day: number; // minutes a whole day takes
  mist: Mist;
  lamps: LampHours;
  // The mood, laid over whatever the hour brings. -100 to 100, 0 leaves it alone:
  warmth: number;
  brightness: number;
  // Per cent of what the hour brings, 0 to 200:
  haze: number;
  shadows: number;
  beams: number;
  motes: number; // dust by day, fireflies by night
}

/** What a level has when its file doesn't say: the evening the isometric levels have always started in. */
export const DEFAULT_LIGHT: Readonly<LevelLight> = { time: 19, moves: true, day: 4, mist: 'natural', lamps: 'dusk', warmth: 0, brightness: 0, haze: 100, shadows: 100, beams: 100, motes: 100 };

/** Whole moods to start from: the hour, the mist and every dial at once. */
export const READY_MOODS = ['normal', 'twilight'] as const;
export type ReadyMood = (typeof READY_MOODS)[number];
/** Twilight is the light of the Twilight Clearing. The twilight look (`painted`) has cool colours of its own; the green looks get theirs from the light. */
export const moodLight = (m: ReadyMood, painted: boolean): LevelLight =>
  m === 'normal' ? { ...DEFAULT_LIGHT } : { ...DEFAULT_LIGHT, time: 22, moves: false, haze: 60, motes: 170, ...(painted ? { warmth: 6, brightness: 38 } : { warmth: -100, brightness: 30 }) };
/** The ready mood a level has right now, if nothing about it was changed. */
export const readyMood = (l: LevelLight, painted: boolean) => READY_MOODS.find((m) => { const ready = moodLight(m, painted); return (Object.keys(ready) as (keyof LevelLight)[]).every((k) => l[k] === ready[k]); });

/** The settings that are a plain number, and how far each goes. */
export const RANGES = { day: [1, 30], warmth: [-100, 100], brightness: [-100, 100], haze: [0, 200], shadows: [0, 200], beams: [0, 200], motes: [0, 200] } as const;
export type Dial = keyof typeof RANGES;
export const DIALS = Object.keys(RANGES) as Dial[];
/** What format 2 of a level file could already say. The rest needs format 3 (levelFile.ts). */
const FIRST = ['time', 'moves', 'mist'] as const;

const wrap = (n: number, by: number) => ((n % by) + by) % by;
const within = (n: unknown, [low, high]: readonly [number, number], or: number) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(low, Math.min(high, Math.round(n))) : or);

/** Reads the `light` key of a level file. Anything missing or odd becomes the default. */
export function readLight(data: unknown): LevelLight {
  const l = (data && typeof data === 'object' ? data : {}) as Partial<LevelLight>;
  return {
    time: typeof l.time === 'number' && Number.isFinite(l.time) ? wrap(l.time, 24) : DEFAULT_LIGHT.time,
    moves: typeof l.moves === 'boolean' ? l.moves : DEFAULT_LIGHT.moves,
    mist: MISTS.includes(l.mist as Mist) ? l.mist! : DEFAULT_LIGHT.mist,
    lamps: LAMP_HOURS.includes(l.lamps as LampHours) ? l.lamps! : DEFAULT_LIGHT.lamps,
    ...(Object.fromEntries(DIALS.map((k) => [k, within(l[k], RANGES[k], DEFAULT_LIGHT[k])])) as Record<Dial, number>),
  };
}

/** The `light` key for the file, or undefined when it is all default and can be left out. */
export function writeLight(l: LevelLight): Partial<LevelLight> | undefined {
  const { time, moves, mist } = l, changed = (Object.keys(DEFAULT_LIGHT) as (keyof LevelLight)[]).filter((k) => l[k] !== DEFAULT_LIGHT[k]);
  return changed.length ? { time, moves, mist, ...Object.fromEntries(changed.map((k) => [k, l[k]])) } : undefined;
}
/** Whether a written light says more than format 2 could. */
export const newLight = (l?: Partial<LevelLight>) => !!l && Object.keys(l).some((k) => !(FIRST as readonly string[]).includes(k));

// ---------- the time of day ----------

/** The four painted skies (valleyClock.ts) and the hour each is at its fullest. */
export const TIMES = [{ name: 'Dawn', hour: 5 }, { name: 'Midday', hour: 12 }, { name: 'Evening', hour: 19 }, { name: 'Night', hour: 24 }] as const;

/** An hour → the sky clock's phase: 0 dawn, 1 midday, 2 golden hour, 3 night, and round again. */
export function phaseAt(hour: number): number {
  const h = wrap(hour, 24), stops = [0, 5, 12, 19, 24];
  const i = stops.findIndex((s, n) => h < stops[n + 1]);
  return wrap(i + 3 + (h - stops[i]) / (stops[i + 1] - stops[i]), 4);
}

/** 19.5 → "19:30". */
export function clockText(hour: number): string {
  const minutes = Math.round(wrap(hour, 24) * 60) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/**
 * The banks of mist drifting over the view: how many, how tall in px (from, and up to that much more) and how dense at
 * most. `natural`: what the hour brings by itself, 0 to 1. Thick mist covers what is behind it, the other only brightens it.
 */
export const mistAt = (mist: Mist, natural: number) => mist === 'thick'
  ? { banks: MIST_BANKS, tall: [56, 54], alpha: 0.5, covers: true }
  : { banks: 15, tall: [20, 21], alpha: mist === 'none' ? 0 : natural * 0.19, covers: false };
export const MIST_BANKS = 26;

// ---------- the mood ----------

type Sky = ReturnType<typeof skyAt>;
const COOL = 0x8fb4ff, GLOW = 0xffbe78, CLOUD = 0x778fb0;
/** Two colours of light on the same thing, as one. */
export function multiply(a: number, b: number): number {
  if (a === 0xffffff) return b;
  const channel = (shift: number) => Math.round(((a >> shift) & 255) * ((b >> shift) & 255) / 255) << shift;
  return channel(16) | channel(8) | channel(0);
}

/** The sky at a phase of the clock with the level's own mood on it. The defaults change nothing. */
export function moodSky(l: LevelLight, phase: number): Sky {
  const sky = skyAt(phase), warm = l.warmth / 100, bright = l.brightness / 100;
  const grade = (c: number) => {
    const toned = warm ? multiply(mixLight(0xffffff, warm > 0 ? GLOW : COOL, Math.abs(warm)), c) : c;
    return bright ? mixLight(toned, bright > 0 ? 0xffffff : 0x05070d, Math.abs(bright) * 0.75) : toned;
  };
  return { ...sky, tint: grade(sky.tint), water: grade(sky.water), veil: Math.min(0.8, sky.veil * (l.haze / 100) * (1 - 0.6 * Math.max(0, bright))), shade: Math.min(1, sky.shade * (l.shadows / 100)) };
}

/** Clouds take the colour out of the light, less at night. `cover`: 0 to 1. */
export const underCloud = (tint: number, cover: number, night: number) => mixLight(tint, CLOUD, cover * (0.48 - 0.39 * night));

// ---------- lights that stand in the level ----------

export const LIGHT_KINDS = ['lantern', 'campfire'] as const;
export type LightKind = (typeof LIGHT_KINDS)[number];
export const isLight = (k: unknown): k is LightKind => LIGHT_KINDS.includes(k as LightKind);

/** `reach`: screen px it lights to either side. `height`: px from the ground up to the flame. `glow`: the light in the air round it. */
export const LIGHTS: Record<LightKind, { reach: number; height: number; glow: number }> = {
  lantern: { reach: 92, height: 21, glow: 34 },
  campfire: { reach: 118, height: 8, glow: 46 },
};
/** What full lamplight multiplies the art by. */
export const WARM = 0xffd9a3;

/** The colours a lamp can burn in. `on`: what its full light multiplies the art by. `air`: the glow round the flame. */
export const LAMP_COLOURS = {
  amber: { on: WARM, air: 0xff9a3c },
  white: { on: 0xf4f6ff, air: 0xdfe8ff },
  red: { on: 0xff8f80, air: 0xff4a38 },
  pink: { on: 0xffa6d8, air: 0xff5cb4 },
  violet: { on: 0xc9a6ff, air: 0x9a5cff },
  blue: { on: 0x94c2ff, air: 0x4a8cff },
  green: { on: 0xa9f0a0, air: 0x58d860 },
} as const;
export type LampColour = keyof typeof LAMP_COLOURS;

/** How one lamp is set. `reach` and `bright` are per cent of the usual. */
export interface LampLook { colour: LampColour; reach: number; bright: number; steady: boolean }
export const DEFAULT_LAMP: Readonly<LampLook> = { colour: 'amber', reach: 100, bright: 100, steady: false };
export const LAMP_RANGES = { reach: [40, 250], bright: [20, 200] } as const;

export function readLamp(data: unknown): LampLook {
  const l = (data && typeof data === 'object' ? data : {}) as Partial<LampLook>;
  return {
    colour: typeof l.colour === 'string' && Object.hasOwn(LAMP_COLOURS, l.colour) ? l.colour : DEFAULT_LAMP.colour,
    reach: within(l.reach, LAMP_RANGES.reach, DEFAULT_LAMP.reach),
    bright: within(l.bright, LAMP_RANGES.bright, DEFAULT_LAMP.bright),
    steady: l.steady === true,
  };
}
/** Only what differs from the usual, or undefined. */
export function writeLamp(data: unknown): Partial<LampLook> | undefined {
  const l = readLamp(data), changed = (Object.keys(DEFAULT_LAMP) as (keyof LampLook)[]).filter((k) => l[k] !== DEFAULT_LAMP[k]);
  return changed.length ? Object.fromEntries(changed.map((k) => [k, l[k]])) : undefined;
}

/** A light where it is drawn: `x`, `y` is its foot on screen, `z` the height of the ground it stands on. */
export interface Lamp extends Vec { z: number; kind: LightKind; look?: Partial<LampLook>; own?: OwnLight }
/** The light of something from the asset library, which has numbers of its own. `always`: by day too. */
export interface OwnLight { height: number; reach: number; bright: number; steady: boolean; always: boolean; on: number; air: number }

/** A lamp's numbers with its own settings in them. */
export function lampNumbers({ kind, look, own }: Pick<Lamp, 'kind' | 'look' | 'own'>) {
  if (own) return { ...own, glow: own.reach * 0.37 };
  const { colour, reach, bright, steady } = { ...DEFAULT_LAMP, ...look }, usual = LIGHTS[kind];
  return { height: usual.height, reach: usual.reach * reach / 100, glow: usual.glow * Math.sqrt(reach / 100), bright: bright / 100, steady, ...LAMP_COLOURS[colour] };
}

/** How much light the lamps give at the hour: all of it at night, a little when the light is low, none at midday. */
export function lampPower(s: Sky, l: Pick<LevelLight, 'lamps' | 'brightness'> = DEFAULT_LIGHT) {
  if (l.lamps === 'off') return 0;
  const natural = s.night + 0.22 * s.beam * (1 - s.night) + 0.3 * s.fog * (1 - s.night), dark = Math.max(0, -l.brightness / 100);
  return Math.min(1, Math.max(natural + 0.6 * dark, l.lamps === 'always' ? 0.8 : 0));
}
/** How brightly the cabin's windows shine. */
export const windowPower = (s: Sky, l: Pick<LevelLight, 'lamps'>) => (l.lamps === 'off' ? 0 : Math.max(l.lamps === 'always' ? 0.94 : 0, s.night * 0.94 + s.beam * 0.14));

/**
 * Lamplight, 0 to 1, on a point drawn at (x, y) that belongs to ground at height `z`. `up`: how far above that ground
 * it is, for things that stand. The ground is seen at half height, so the pool is an ellipse on screen.
 */
export function lampAt(lamp: Lamp, x: number, y: number, z: number, up = 0): number {
  const { reach, height } = lampNumbers(lamp);
  const dx = x - lamp.x, dy = 2 * (y + up + z - lamp.y - lamp.z), dz = 1.5 * Math.max(0, Math.abs(z + up - lamp.z - height) - height);
  const near = 1 - Math.hypot(dx, dy, dz) / reach;
  if (near <= 0) return 0;
  // Ground above the flame only catches the edge of it, and ground at the foot of a cliff is in the cliff's shadow.
  const shade = z - lamp.z >= height ? 0.3 : lamp.z - z >= STEP ? 0.45 : 1;
  return near * near * (3 - 2 * near) * shade;
}

/**
 * How much of its own glow each lamp keeps, given the others round it. Glows in the air add up, so without this a few
 * lamps together turn the ground white. `size`: how far a lamp's glow reaches to either side, `flat`: seen at half height.
 */
export function glowShares(lamps: readonly Vec[], size: (n: number) => number, flat: boolean): number[] {
  // From left to right, each only looks at those near enough to touch: this runs every frame, with every lamp of a village.
  const sizes = lamps.map((_, n) => size(n)), most = Math.max(0, ...sizes), order = lamps.map((_, n) => n).sort((a, b) => lamps[a].x - lamps[b].x), sums = lamps.map(() => 1);
  order.forEach((n, i) => {
    for (let j = i + 1; j < order.length; j++) {
      const m = order[j], x = lamps[m].x - lamps[n].x, touch = (sizes[n] + sizes[m]) / 2;
      if (x >= most) break;
      const y = (lamps[n].y - lamps[m].y) * (flat ? 2 : 1);
      if (Math.abs(y) >= touch) continue;
      const near = 1 - Math.sqrt(x * x + y * y) / touch;
      if (near > 0) (sums[n] += near), (sums[m] += near);
    }
  });
  return sums.map((s) => 1 / s);
}

/** The colour something is multiplied by, `light` (0 to 1) of the way from the sky's light to lamplight. */
export const lit = (sky: number, light: number, lamp: number = WARM) => (light > 0.004 ? mixLight(sky, lamp, Math.min(1, light)) : sky);

/** The colour where several lamps meet: each counts by how much light it gives. */
export function blendLamps(parts: readonly { on: number; light: number }[]): number {
  const all = parts.reduce((sum, p) => sum + p.light, 0);
  if (!all) return WARM;
  const channel = (shift: number) => Math.round(parts.reduce((sum, p) => sum + ((p.on >> shift) & 255) * p.light, 0) / all) << shift;
  return channel(16) | channel(8) | channel(0);
}

/** A living flame, around 1. `seed` keeps two of them out of step. */
export const flicker = (t: number, seed = 0) => 1 + 0.05 * Math.sin(t * 9 + seed) + 0.035 * Math.sin(t * 17.3 + seed * 2.1) + 0.02 * Math.sin(t * 31 + seed);
