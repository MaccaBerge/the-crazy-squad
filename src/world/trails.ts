// Trails that were made with the Trail tab, kept with the level so they can be worked on again: where each goes, how it should
// be, and what it changed in the land, so that can be put back. What grew for one is among the things, with its number (`made`).
// The game doesn't read any of it. What a trail grows is editor/trail.ts. No Phaser.

import { finish } from '../slices';
import { packPlants, packRows, unpackPlants, unpackRows, type PlantRows } from './compact';
import type { IsoGrid } from './iso';
import { soilFrom, soilMark } from './painterly/tilesets';
import type { Thing, ThingFile } from './levelFile';

export interface TrailLook {
  room: number; // tiles beside the trail that stay open
  soft: number; // and how far on into the trees the squad can wander, at most
  land: number; // per cent: how much of the edge is banks and water. 0: all of it is forest
  depth: number; // tiles from the trail to where the forest ends
  seed: number;
}
/** Heights from 0 up. */
export const BANKS = '0123456789ABCD', CUTS = 'abcdefghijklmn';
export const TRAIL_RANGES = { room: [0, 5], soft: [0, 6], land: [0, 100], depth: 24 } as const;

/** Never changed, only put another in its place. Tiles and corners by their number. */
export interface Trail {
  readonly id: number; // from the same row of numbers as planted areas
  readonly look: Readonly<TrailLook>;
  readonly line: readonly number[];
  readonly gaps: readonly number[]; // the hidden ways
  readonly tiles: readonly (readonly [number, string])[]; // what it did there: one of BANKS: a bank on land this high. One of CUTS: a cut that is this high now, through a bank a step up, ~ water where there was land, . land where there was water
  readonly soil: readonly (readonly [number, number])[]; // what lay there before
  readonly gone: readonly Thing[]; // what stood in its way
}
/** All in one box, from x, y: a row of the way (# trail, o hidden, @ both), of the land and of the ground. A dot is nothing. */
export interface TrailFile extends TrailLook { id: number; x: number; y: number; way: string[]; tiles?: string[]; soil?: string[]; gone?: PlantRows; rest?: ThingFile[] }

export function writeTrails(all: readonly Trail[] | undefined, { w }: IsoGrid, write: (t: Thing) => ThingFile, names: string[]): TrailFile[] | undefined {
  if (!all?.length) return;
  return all.map(({ id, look, line, gaps, tiles, soil, gone }) => {
    const at = (k: number, row = w) => [k % row, Math.floor(k / row)], spots = [...[...line, ...gaps, ...tiles.map(([k]) => k)].map((k) => at(k)), ...soil.map(([k]) => at(k, w + 1)), ...gone.map((t) => [t.x, t.y])];
    let x0 = Infinity, y0 = Infinity, x1 = 0, y1 = 0;
    for (const [x, y] of spots) (x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y));
    const rows = (marks: Iterable<readonly [number, string | number]>, row = w) => { const out = Array.from({ length: y1 - y0 + 1 }, () => Array<string>(x1 - x0 + 1).fill('.')); for (const [k, c] of marks) { const [x, y] = at(k, row); out[y - y0][x - x0] = `${c}`; } return packRows(out.map((r) => r.join(''))); };
    const on = new Set(line), hidden = gaps.map((k) => [k, on.has(k) ? '@' : 'o'] as const), { plants, rest } = finish(packPlants(gone.map((t) => ({ ...t, x: t.x - x0, y: t.y - y0 })), y1 - y0 + 1));
    return {
      id, ...look, x: x0, y: y0, way: rows([...line.map((k) => [k, '#'] as const), ...hidden]),
      ...(tiles.length ? { tiles: rows(tiles.map(([k, c]) => [k, c === '.' ? ',' : c] as const)) } : {}), ...(soil.length ? { soil: rows(soil.map(([k, n]) => [k, soilMark(n, names)] as const), w + 1) } : {}),
      ...(plants.sets.length ? { gone: plants } : {}), ...(rest.length ? { rest: rest.map((t) => write({ ...t, x: t.x + x0, y: t.y + y0 })) } : {}),
    };
  });
}
/** One that can't be read is left out: the level is all there without it. */
export function readTrails(all: unknown, { w, h }: IsoGrid, read: (t: ThingFile) => Thing, names: readonly string[]): Trail[] | undefined {
  if (!Array.isArray(all)) return;
  const out = (all as TrailFile[]).flatMap((f): Trail[] => {
    try {
      const whole = (n: unknown, least: number, most: number) => Number.isInteger(n) && (n as number) >= least && (n as number) <= most, way = unpackRows(f.way)!, wide = way[0].length, line: number[] = [], gaps: number[] = [], tiles: [number, string][] = [], soil: [number, number][] = [];
      if (!whole(f.id, 0, 1e9) || !whole(f.x, 0, w) || !whole(f.y, 0, h) || f.x + wide > w + 1 || f.y + way.length > h + 1) return [];
      const look = { room: f.room, soft: f.soft, land: f.land, depth: f.depth, seed: f.seed };
      if (!whole(look.room, ...TRAIL_RANGES.room) || !whole(look.soft, ...TRAIL_RANGES.soft) || !whole(look.land, ...TRAIL_RANGES.land) || !whole(look.depth, 0, TRAIL_RANGES.depth) || !whole(look.seed, 0, 10000)) return [];
      const each = (rows: string[] | undefined, row: number, visit: (k: number, c: string) => void) => rows?.forEach((r, j) => { for (let i = 0; i < Math.min(r.length, wide); i++) if (r[i] !== '.' && f.x + i < row && j < way.length) visit((f.y + j) * row + f.x + i, r[i]); });
      each(way, w, (k, c) => { if (k >= w * h) return; if (c !== 'o') line.push(k); if (c !== '#') gaps.push(k); });
      each(unpackRows(f.tiles), w, (k, c) => { if (k < w * h && `${BANKS}${CUTS}~,`.includes(c)) tiles.push([k, c === ',' ? '.' : c]); });
      each(unpackRows(f.soil), w + 1, (k, c) => { const n = soilFrom(c, names); if (n !== undefined) soil.push([k, n]); });
      const gone = [...unpackPlants(f.gone, wide, way.length).map((t) => ({ ...t, x: t.x + f.x, y: t.y + f.y })), ...(Array.isArray(f.rest) ? f.rest.map(read) : [])].filter((t) => whole(t.x, 0, w - 1) && whole(t.y, 0, h - 1));
      return line.length + gaps.length ? [{ id: f.id, look, line, gaps, tiles, soil, gone }] : [];
    } catch { return []; }
  });
  return out.length ? out : undefined;
}

/** The land went this many tiles, and is `w` by `h` now instead of `old` wide. What is beside it goes. */
export function movedTrails(all: readonly Trail[] | undefined, old: number, dx: number, dy: number, w: number, h: number): Trail[] | undefined {
  const to = (k: number, more: number) => { const x = k % (old + more) + dx, y = Math.floor(k / (old + more)) + dy; return x >= 0 && y >= 0 && x < w + more && y < h + more ? y * (w + more) + x : -1; };
  const cells = (on: readonly number[]) => on.map((k) => to(k, 0)).filter((k) => k >= 0), marks = <T>(on: readonly (readonly [number, T])[], more: number) => on.map(([k, c]) => [to(k, more), c] as const).filter(([k]) => k >= 0);
  const out = all?.map((t): Trail => ({ ...t, line: cells(t.line), gaps: cells(t.gaps), tiles: marks(t.tiles, 0), soil: marks(t.soil, 1), gone: t.gone.map((g) => ({ ...g, x: g.x + dx, y: g.y + dy })).filter((g) => g.x >= 0 && g.y >= 0 && g.x < w && g.y < h) })).filter((t) => t.line.length + t.gaps.length);
  return out?.length ? out : undefined;
}
