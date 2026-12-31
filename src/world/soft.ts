// Soft land: tiles whose corners lie at heights of their own, so land rises and falls as hills do. Nothing about it is kept but
// that a tile is soft. How high a corner lies comes from the four tiles round it: the middle of those that are at most a step
// apart. Where two tiles are further apart there is a cliff between them, and it runs out into the hillside at its ends. Level
// land, water, stairs and slopes keep their height, and soft land meets them. No Phaser.

import { climbed, isHole, tileAt, type IsoGrid, type IsoTile } from './iso';

/** Heights in steps of the corners of a tile: north, east, south and west on the screen, so at (0, 0), (1, 0), (1, 1) and (0, 1). */
export type Tops = readonly [number, number, number, number];
const AT = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;
/** The tiles round a corner, one after the other, and which of their corners it is. */
const ROUND = [[-1, -1, 2], [0, -1, 3], [0, 0, 0], [-1, 0, 1]] as const;

const near: (IsoTile | undefined)[] = [undefined, undefined, undefined, undefined], high = [0, 0, 0, 0];
/** The corner at (`cx`, `cy`), for the tile that is number `own` of those round it. Also which of them it goes by, as bits. */
function corner(g: IsoGrid, cx: number, cy: number, own: number): number {
  if (cx > 0 && cy > 0 && cx < g.w && cy < g.h) { // most often: soft all round, and no cliff
    const k = cy * g.w + cx, a = g.tiles[k - g.w - 1], b = g.tiles[k - g.w], c = g.tiles[k], d = g.tiles[k - 1];
    if (a.soft && b.soft && c.soft && d.soft && Math.max(a.h, b.h, c.h, d.h) - Math.min(a.h, b.h, c.h, d.h) <= 1) return (high[0] = a.h), (high[1] = b.h), (high[2] = c.h), (high[3] = d.h), (mates = 15), (a.h + b.h + c.h + d.h) / 4;
  }
  for (let n = 0; n < 4; n++) {
    const [dx, dy, c] = ROUND[n], t = tileAt(g, cx + dx, cy + dy);
    near[n] = t && !isHole(t) ? t : undefined;
    if (t) high[n] = t.ramp ? t.h + climbed(t, AT[c][0], AT[c][1]) : t.h;
  }
  let set = 1 << own;
  for (const way of [1, 3]) for (let n = own, i = 0; i < 3; i++) { const to = (n + way) & 3; if (!joined(n, to)) break; (set |= 1 << to), (n = to); }
  let sum = 0, many = 0, fixed = Infinity;
  for (let n = 0; n < 4; n++) if (set & (1 << n)) { if (near[n]!.soft) (sum += high[n]), many++; else fixed = Math.min(fixed, high[n]); }
  mates = set;
  return fixed < Infinity ? fixed : sum / many;
}
const joined = (a: number, b: number) => { const s = near[a], t = near[b], d = high[a] - high[b]; return !!s && !!t && (!!s.soft || !!t.soft) && d <= 1 && d >= -1; };
let mates = 0;
/** The corners that were worked out while land is drawn: every tile is asked for many times. */
let known: { g: IsoGrid; tops: Map<number, Tops | null> } | undefined;
/** Does this with a memory of the corners. The land may not change in it. */
export function remembering<T>(g: IsoGrid, run: () => T): T {
  if (known) return run();
  known = { g, tops: new Map() };
  try { return run(); } finally { known = undefined; }
}

/** The corners of a soft tile. Undefined when all of them lie at its own height, and for any other tile. */
export function topsAt(g: IsoGrid, x: number, y: number): Tops | undefined {
  const t = tileAt(g, x, y);
  if (!t?.soft) return undefined;
  const k = y * g.w + x, tops = known?.g === g ? known.tops : undefined, had = tops?.get(k);
  if (had !== undefined) return had ?? undefined;
  const a = corner(g, x, y, 2), b = corner(g, x + 1, y, 3), c = corner(g, x + 1, y + 1, 0), d = corner(g, x, y + 1, 1);
  const all = a === t.h && b === t.h && c === t.h && d === t.h ? null : ([a, b, c, d] as const);
  tops?.set(k, all);
  return all ?? undefined;
}
/** How much the ground climbs at each corner of a soft tile, east and south, in steps a tile. It is the same for all tiles that meet there. */
export function leansAt(g: IsoGrid, x: number, y: number): (readonly [number, number])[] {
  return AT.map(([i, j], n) => {
    corner(g, x + i, y + j, (n + 2) & 3);
    const own = high[(n + 2) & 3], h = (k: number) => (mates & (1 << k) ? high[k] : own);
    return [(h(1) + h(2) - h(0) - h(3)) / 2, (h(2) + h(3) - h(0) - h(1)) / 2] as const;
  });
}
/** The height at a spot of a tile with such corners. It is folded from its north to its south corner. */
export const between = ([a, b, c, d]: Tops, fx: number, fy: number) => (fx >= fy ? a + (b - a) * fx + (c - b) * fy : a + (c - d) * fx + (d - a) * fy);
/** How high the ground of any tile lies at a spot of it, in steps. */
export function groundAt(g: IsoGrid, x: number, y: number, fx: number, fy: number): number {
  const t = tileAt(g, x, y);
  if (!t) return 0;
  const tops = t.soft && topsAt(g, x, y);
  return tops ? between(tops, fx, fy) : t.h + climbed(t, fx, fy);
}

const EIGHT = [[1, 0], [0, 1], [1, 1], [-1, 1], [-1, 0], [0, -1], [-1, -1], [1, -1]] as const;
/** The tiles of these (numbers, or all) that lie a step above or below the land beside them, and would be a hillside if they were soft. Beside stairs it stays level, so they lead where they did. `any`: one is enough. */
export function unrounded(g: IsoGrid, stays: (k: number) => boolean = () => false, any = false): number[] {
  const { w, h, tiles } = g, out: number[] = [], plain = (t: IsoTile) => !t.water && !t.ramp && !t.gate && !t.keep && t.ground !== 'bridge' && !isHole(t);
  for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k++) {
    const t = tiles[k];
    if (t.soft || !plain(t)) continue;
    let found = false;
    for (const [i, j] of EIGHT) {
      if (x + i < 0 || y + j < 0 || x + i >= w || y + j >= h) continue;
      const n = tiles[k + j * w + i];
      if (n.ramp) { found = false; break; }
      found ||= (n.h - t.h === 1 || t.h - n.h === 1) && plain(n);
    }
    if (!found || stays(k)) continue;
    out.push(k);
    if (any) return out;
  }
  return out;
}
