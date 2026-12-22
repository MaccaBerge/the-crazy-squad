// A level's light: the time of day it starts at, whether time passes, its mist, and what the lights placed in it reach.
// The game (valleyWeather.ts) and the level editor (editor/lightPreview.ts) both light the world from here. No Phaser.

import { mixLight } from '../nature/weather';
import type { Vec } from '../movement';
import { STEP } from './iso';
import { skyAt } from './valleyClock';

export const MISTS = ['natural', 'none', 'thick'] as const;
/** `natural`: mist comes with dawn and night by itself. */
export type Mist = (typeof MISTS)[number];

export interface LevelLight {
  time: number; // the hour it starts at, 0 up to 24
  moves: boolean; // time passes while the level is played
  mist: Mist;
}

/** What a level has when its file doesn't say: the evening the isometric levels have always started in. */
export const DEFAULT_LIGHT: LevelLight = { time: 19, moves: true, mist: 'natural' };

const wrap = (n: number, by: number) => ((n % by) + by) % by;

/** Reads the `light` key of a level file. Anything missing or odd becomes the default. */
export function readLight(data: unknown): LevelLight {
  const l = (data && typeof data === 'object' ? data : {}) as Partial<LevelLight>;
  return {
    time: typeof l.time === 'number' && Number.isFinite(l.time) ? wrap(l.time, 24) : DEFAULT_LIGHT.time,
    moves: typeof l.moves === 'boolean' ? l.moves : DEFAULT_LIGHT.moves,
    mist: MISTS.includes(l.mist as Mist) ? l.mist! : DEFAULT_LIGHT.mist,
  };
}

/** The `light` key for the file, or undefined when it is all default and can be left out. */
export function writeLight({ time, moves, mist }: LevelLight): LevelLight | undefined {
  const same = time === DEFAULT_LIGHT.time && moves === DEFAULT_LIGHT.moves && mist === DEFAULT_LIGHT.mist;
  return same ? undefined : { time, moves, mist };
}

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

/** How thick the mist lies, given what the hour brings by itself. */
export const mistAt = (mist: Mist, natural: number) => (mist === 'none' ? 0 : mist === 'thick' ? Math.max(1.8, natural) : natural);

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

/** A light where it is drawn: `x`, `y` is its foot on screen, `z` the height of the ground it stands on. */
export interface Lamp extends Vec { z: number; kind: LightKind }

/** How much light the lamps give at the hour: all of it at night, a little when the light is low, none at midday. */
export const lampPower = (s: ReturnType<typeof skyAt>) => Math.min(1, s.night + 0.22 * s.beam * (1 - s.night) + 0.3 * s.fog * (1 - s.night));

/**
 * Lamplight, 0 to 1, on a point drawn at (x, y) that belongs to ground at height `z`. `up`: how far above that ground
 * it is, for things that stand. The ground is seen at half height, so the pool is an ellipse on screen.
 */
export function lampAt(lamp: Lamp, x: number, y: number, z: number, up = 0): number {
  const { reach, height } = LIGHTS[lamp.kind];
  const dx = x - lamp.x, dy = 2 * (y + up + z - lamp.y - lamp.z), dz = 1.5 * Math.max(0, Math.abs(z + up - lamp.z - height) - height);
  const near = 1 - Math.hypot(dx, dy, dz) / reach;
  if (near <= 0) return 0;
  // Ground above the flame only catches the edge of it, and ground at the foot of a cliff is in the cliff's shadow.
  const shade = z - lamp.z >= height ? 0.3 : lamp.z - z >= STEP ? 0.45 : 1;
  return near * near * (3 - 2 * near) * shade;
}

/** The colour something is multiplied by, `light` (0 to 1) of the way from the sky's light to lamplight. */
export const lit = (sky: number, light: number) => (light > 0.004 ? mixLight(sky, WARM, Math.min(1, light)) : sky);

/** A living flame, around 1. `seed` keeps two of them out of step. */
export const flicker = (t: number, seed = 0) => 1 + 0.05 * Math.sin(t * 9 + seed) + 0.035 * Math.sin(t * 17.3 + seed * 2.1) + 0.02 * Math.sin(t * 31 + seed);
