// What a plant can look like, and how much grows wild. The game (isoView.ts) and the level editor both read it. No Phaser.

import { TILE } from './constants';
import type { ValleyArt } from './valleyNature';

export const PLANT_COLOURS = ['natural', 'fresh', 'dark', 'gold', 'red'] as const;
export type PlantColour = (typeof PLANT_COLOURS)[number];
export interface PlantLook {
  size: number; // per cent of the usual
  colour: PlantColour;
  x: number; // how far it stands from the middle of its tile, in world px
  y: number;
}
export const DEFAULT_PLANT: Readonly<PlantLook> = { size: 100, colour: 'natural', x: 0, y: 0 };
/** The furthest from the middle that a plant grows by itself. */
export const FURTHEST = 7;
/** Where on its tile its foot can be: anywhere. */
const ON_TILE = [-TILE / 2, TILE / 2 - 1] as const;
export const SIZES = [50, 160] as const;
/** Rocks have no leaves to colour. */
export const hasColour = (kind: string) => kind !== 'granite';

const clamp = (v: unknown, [lo, hi]: readonly [number, number], usual: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.max(lo, Math.min(hi, v))) : usual);

/** Reads the `plant` key of a thing. Anything missing or odd becomes the usual. */
export function readPlant(data: unknown): PlantLook {
  const p = (data && typeof data === 'object' ? data : {}) as Partial<PlantLook>;
  return { size: clamp(p.size, SIZES, DEFAULT_PLANT.size), colour: PLANT_COLOURS.includes(p.colour as PlantColour) ? p.colour! : 'natural', x: clamp(p.x, ON_TILE, 0) || 0, y: clamp(p.y, ON_TILE, 0) || 0 };
}
/** Only what is not as usual, or undefined. */
export function writePlant(data: unknown): Partial<PlantLook> | undefined {
  const { size, colour, x, y } = readPlant(data);
  const changed = { ...(size === 100 ? {} : { size }), ...(colour === 'natural' ? {} : { colour }), ...(x ? { x } : {}), ...(y ? { y } : {}) };
  return Object.keys(changed).length ? changed : undefined;
}

type RGB = readonly [number, number, number];
const RAMPS: Record<'gold' | 'red', readonly [RGB, RGB, RGB]> = {
  gold: [[52, 34, 18], [196, 128, 34], [250, 220, 96]],
  red: [[50, 20, 26], [178, 58, 34], [244, 146, 66]],
};
// Dark leaves are lifted first, so an autumn spruce doesn't end up brown.
const LIFT: Partial<Record<ValleyArt, number>> = { spruce: 1.9, fern: 1.35, heather: 1.2 };

/** Gives a plant's picture other leaves, in place. Bark, roots and stones keep their colour. On heather the flowers change too. */
export function recolour(kind: ValleyArt, d: Uint8ClampedArray, colour: PlantColour) {
  if (colour === 'natural' || !hasColour(kind)) return;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const leaf = kind === 'spruce' ? Math.max(g, b) > r * 1.12 : g > b * 1.18 && g >= r * 0.95;
    const flower = kind === 'heather' && !leaf && b > g * 1.1;
    if (!d[i + 3] || !(leaf || flower)) continue;
    if (colour === 'fresh') { const k = flower ? [1.35, 1.6, 1.2] : [1.28, 1.24, 0.92]; for (let c = 0; c < 3; c++) d[i + c] = d[i + c] * k[c] + 6; continue; }
    if (colour === 'dark') { const k = flower ? [0.62, 0.5, 0.8] : [0.58, 0.7, 0.82]; for (let c = 0; c < 3; c++) d[i + c] *= k[c]; continue; }
    if (kind === 'heather' && !flower) continue; // its cushion stays green
    const at = Math.min(1, (0.3 * r + 0.6 * g + 0.1 * b) * (LIFT[kind] ?? 1) / 200) * 2, ramp = RAMPS[colour], n = Math.min(1, Math.floor(at));
    for (let c = 0; c < 3; c++) d[i + c] = ramp[n][c] + (ramp[n + 1][c] - ramp[n][c]) * (at - n);
  }
}

// ---------- what grows by itself ----------

export const WILD_KINDS = ['fern', 'heather', 'granite'] as const satisfies readonly ValleyArt[];
export type WildKind = (typeof WILD_KINDS)[number];
export const PLACES = ['water', 'cliffs', 'paths', 'open', 'meadow'] as const;
export type Place = (typeof PLACES)[number];
/** Per cent of the usual amount in each place. `meadow`: the small tufts and daisies in the grass. */
export interface Wild extends Record<Place, number> {
  without: WildKind[]; // what doesn't grow here
  seed: number; // another number, another arrangement
}
export const DEFAULT_WILD: Readonly<Wild> = { water: 100, cliffs: 100, paths: 100, open: 100, meadow: 100, without: [], seed: 0 };
export const AMOUNTS = [0, 300] as const;

/** Reads the `wild` key of a level file. */
export function readWild(data: unknown): Wild {
  const w = (data && typeof data === 'object' ? data : {}) as Partial<Wild>;
  return {
    ...(Object.fromEntries(PLACES.map((p) => [p, clamp(w[p], AMOUNTS, 100)])) as Record<Place, number>),
    without: Array.isArray(w.without) ? WILD_KINDS.filter((k) => w.without!.includes(k)) : [],
    seed: clamp(w.seed, [0, 9999], 0),
  };
}
/** Only what is not as usual, or undefined. */
export function writeWild(w: Wild): Partial<Wild> | undefined {
  const changed = { ...Object.fromEntries(PLACES.filter((p) => w[p] !== 100).map((p) => [p, w[p]])), ...(w.without.length ? { without: [...w.without] } : {}), ...(w.seed ? { seed: w.seed } : {}) };
  return Object.keys(changed).length ? changed : undefined;
}
