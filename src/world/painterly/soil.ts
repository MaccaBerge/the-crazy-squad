// The ground of a Painterly Twilight level: a material on every corner of every tile, so it runs on across tile edges and
// each tile has a finished picture for the four it touches. No Phaser.

import { tileAt, type IsoGrid } from '../iso';
import { groundId, groundNumber, likeOf, soilFrom, soilMark } from './tilesets';

/** Numbers of grounds (tilesets.ts), (w + 1) a row and (h + 1) rows. */
export type Soil = number[];
export const newSoil = (w: number, h: number, m = 0): Soil => Array.from({ length: (w + 1) * (h + 1) }, () => m);
export const soilAt = (g: IsoGrid, x: number, y: number) => g.soil![y * (g.w + 1) + x];

/** North, east, south and west corner of a tile. */
export const cornersAt = (g: IsoGrid, x: number, y: number) => [soilAt(g, x, y), soilAt(g, x + 1, y), soilAt(g, x + 1, y + 1), soilAt(g, x, y + 1)] as const;

export function layAt(g: IsoGrid, x: number, y: number, m: string) {
  if (x >= 0 && y >= 0 && x <= g.w && y <= g.h) g.soil![y * (g.w + 1) + x] = groundNumber(m);
}

/** Every corner joined to this one with the same material. It stops at a change of height, so a hill keeps its own ground. */
export function sameSoil(g: IsoGrid, x: number, y: number): { x: number; y: number }[] {
  const want = soilAt(g, x, y), w = g.w + 1, seen = new Uint8Array(w * (g.h + 1)), out = [{ x, y }];
  seen[y * w + x] = 1;
  const level = (i: number, j: number) => tileAt(g, Math.min(i, g.w - 1), Math.min(j, g.h - 1))!.h, high = level(x, y);
  for (const c of out) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const i = c.x + dx, j = c.y + dy, k = j * w + i;
    if (i < 0 || j < 0 || i > g.w || j > g.h || seen[k] || soilAt(g, i, j) !== want || level(i, j) !== high) continue;
    (seen[k] = 1), out.push({ x: i, y: j });
  }
  return out;
}

/** `names`: the tilesets of the file, which gets those that lie here. */
export const writeSoil = (g: IsoGrid, names: string[]): string[] | undefined => g.soil && Array.from({ length: g.h + 1 }, (_, y) => g.soil!.slice(y * (g.w + 1), (y + 1) * (g.w + 1)).map((n) => soilMark(n, names)).join(''));
/** Refuses rows that don't fit: a ground that was guessed would look like the builder's own. */
export function readSoil(g: IsoGrid, rows: unknown, names: readonly string[]): Soil {
  const no = () => new Error('The ground of this level can\'t be read.');
  if (!Array.isArray(rows) || rows.length !== g.h + 1 || !rows.every((r) => typeof r === 'string' && r.length === g.w + 1)) throw no();
  return rows.flatMap((r: string) => [...r].map((c) => { const n = soilFrom(c, names); if (n === undefined) throw no(); return n; }));
}

/** The one of the first six materials that most of a tile is like, whether another ground meets it there, and whether a path or a clearing runs over it. */
export function materialOf(g: IsoGrid, x: number, y: number) {
  const own = cornersAt(g, x, y), c = own.map(likeOf), count = (m: number) => c.filter((k) => k === m).length;
  const m = [...c].sort((a, b) => count(b) - count(a) || a - b)[0];
  return { m, edge: own.some((n) => n !== own[0]), clear: c.includes(2) || c.includes(3) };
}
