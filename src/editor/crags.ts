// Big rocks on a mountain: pieces out of the art library that say where on it they belong (`mountain` in library/card.ts). They
// break the straight line of its cliffs. Each is a thing like any other afterwards, to move, turn and erase. The same land and
// number always give the same rocks. No screen (crags.test.ts).

import type { Crag } from '../library/card';
import { TILE } from '../world/constants';
import { tileAt, type IsoGrid } from '../world/iso';
import type { Thing } from '../world/levelFile';
import { FLORA, mirrors, type Flora } from '../world/painterly/pack';
import { dice } from './terrain';

/** How often there is one where one fits: at a corner, along a cliff, on loose ground at the foot of one, and on an edge at the back. */
const OFTEN = { corner: 0.6, face: 0.3, foot: 0.14, rim: 0.3 };
/** Tiles of the top for each peak. */
const PEAK = 70;

/** The rocks for this land. `raised`: the tiles of the mountain. `free`: whether nothing stands on a tile and it may be built on. */
export function crags(g: IsoGrid, raised: ReadonlySet<number>, free: (k: number) => boolean, seed: number): Thing[] {
  const all = [...FLORA.values()].filter((a) => a.card?.mountain && !a.card.retired).sort((a, b) => (a.id < b.id ? -1 : 1)), out: Thing[] = [], full = new Set<number>();
  if (!all.length) return out;
  const { w } = g, high = (x: number, y: number) => tileAt(g, x, y)?.h ?? NaN;
  const some = (part: Crag['part'], x: number, y: number, fits: (a: Flora) => boolean) => { const of = all.filter((a) => a.card!.mountain!.part === part && fits(a)); return of[Math.floor(dice(x, y, seed, 221) * of.length)]; };
  /** Stands it with its middle at a spot, in tiles, when all the ground it covers at height `h` is free. `flip`: along the other side of the land. */
  const stand = (a: Flora | undefined, x: number, y: number, h: number, flip = false): boolean => {
    if (!a || (flip && !mirrors(a.id))) return false;
    const [p, q] = a.card!.blocks, [wide, deep] = flip ? [q, p] : [p, q], on: number[] = [];
    for (let j = Math.floor(y - deep / 2 + 0.01); j < y + deep / 2 - 0.01; j++) for (let i = Math.floor(x - wide / 2 + 0.01); i < x + wide / 2 - 0.01; i++) {
      const t = tileAt(g, i, j), k = j * w + i;
      if (!t || t.h < h || (t.h === h && (full.has(k) || !free(k)))) return false;
      if (t.h === h) on.push(k);
    }
    for (const k of on) full.add(k);
    const tx = Math.floor(x), ty = Math.floor(y), dx = Math.round((x - tx - 0.5) * TILE), dy = Math.round((y - ty - 0.5) * TILE);
    out.push({ kind: a.id, x: tx, y: ty, ...(dx ? { dx } : {}), ...(dy ? { dy } : {}), ...(flip ? { flip: true } : {}) });
    return true;
  };
  const tiles = [...raised].sort((a, b) => a - b), at = (k: number): [number, number, number] => { const x = k % w; return [x, (k - x) / w, g.tiles[k].h]; };
  // The top first, then corners, then what stands between them.
  const top = Math.max(...tiles.map((k) => g.tiles[k].h)), summit = tiles.filter((k) => g.tiles[k].h === top).sort((a, b) => dice(a % w, a, seed, 222) - dice(b % w, b, seed, 222));
  let peaks = 1 + Math.floor(summit.length / PEAK);
  for (const k of summit) { if (!peaks) break; const [x, y] = at(k), a = some('peak', x, y, () => true); if (!a) break; const { blocks: [p, q] } = a.card!; if ([[-1, 0], [p, 0], [0, -1], [0, q]].every(([i, j]) => high(x + i, y + j) >= top) && stand(a, x + p / 2, y + q / 2, top, dice(x, y, seed, 223) > 0.5 && p === q)) peaks--; }
  for (const k of tiles) {
    const [x, y, h] = at(k), d = h - high(x + 1, y);
    if (d > 0 && h - high(x, y + 1) === d && h - high(x + 1, y + 1) === d && dice(x, y, seed, 224) < OFTEN.corner) stand(some('corner', x, y, (a) => a.card!.mountain!.steps === d), x + 1, y + 1, h - d, dice(x, y, seed, 225) > 0.5);
  }
  for (const k of tiles) for (const east of [false, true]) {
    const [x, y, h] = at(k), d = h - (east ? high(x + 1, y) : high(x, y + 1)), roll = dice(x, y, seed, east ? 226 : 227);
    if (!(d > 0)) continue;
    if (roll < OFTEN.face) {
      const a = some('face', x, y, (a) => a.card!.mountain!.steps === d), [p, q] = a?.card!.blocks ?? [0, 0], n = Math.ceil(p);
      // All of the cliff behind it is as high.
      if (n && Array.from({ length: n }, (_, i) => (east ? high(x, y + i) - high(x + 1, y + i) === d && high(x, y + i) === h : high(x + i, y) - high(x + i, y + 1) === d && high(x + i, y) === h)).every(Boolean) && (east ? stand(a, x + 1 + q / 2, y + n / 2, h - d, true) : stand(a, x + n / 2, y + 1 + q / 2, h - d))) continue;
    }
    if (roll > 1 - OFTEN.foot) { const a = some('foot', x, y, () => true); if (a) east ? stand(a, x + 1 + a.card!.blocks[1] / 2, y + 0.5, h - d, true) : stand(a, x + 0.5, y + 1 + a.card!.blocks[1] / 2, h - d); }
  }
  for (const k of tiles) for (const west of [false, true]) {
    const [x, y, h] = at(k), d = h - (west ? high(x - 1, y) : high(x, y - 1));
    if (d > 0 && dice(x, y, seed, west ? 228 : 229) < OFTEN.rim) { const a = some('rim', x, y, () => true); if (a) west ? stand(a, x + a.card!.blocks[1] / 2, y + 0.5, h, true) : stand(a, x + 0.5, y + a.card!.blocks[1] / 2, h); }
  }
  return out;
}
