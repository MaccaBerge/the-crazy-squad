// Cliffs with a broken edge: pieces that each stand for the whole side of a cliff, from its rim to its foot, one or two tiles wide
// or round a corner. This says which piece stands where. It goes by nothing but the land close by, so any part of a level can be
// worked out alone. Where no piece fits, the plain wall stands. Walking, sight and shadows know nothing of it. No Phaser.

import { isHole, tileAt, type IsoGrid, type IsoTile } from '../iso';
import { variation } from './pack';
import { cellAt, tileset, type Place, type PieceKind, type Tileset } from './tilesets';

/** One tile's part of a piece. */
export interface Strip extends Place {
  /** Rows from the top of the picture down to the rim, at the left side of this part. */
  rim: number;
  high: number; // px of the picture
}

const plain = (t: IsoTile | undefined): t is IsoTile => !!t && !isHole(t) && !t.water && t.ground !== 'bridge' && !t.ramp;

/** `set`: the tileset of the tile's wall, one with pieces. */
export function stripAt(g: IsoGrid, set: Tileset, x: number, y: number, east: boolean): Strip | undefined {
  const own = tileAt(g, x, y)!, front = (i: number, j: number, e: boolean) => tileAt(g, e ? i + 1 : i, e ? j : j + 1);
  const foot = front(x, y, east)?.h ?? 0, row = set.rows.find((r) => r.steps === own.h - foot);
  if (!row) return undefined;
  /** Whether that side of the land is as high as this one, of the same rock, with nothing in the way. */
  const like = (i: number, j: number, e: boolean) => { const t = tileAt(g, i, j), n = front(i, j, e); return plain(t) && plain(n) && t.h === own.h && t.wall === own.wall && n.h === foot; };
  if (!like(x, y, east)) return undefined;
  const has = (kind: PieceKind) => row.pieces.includes(kind);
  const outside = (i: number, j: number) => has('outside') && like(i, j, false) && like(i, j, true);
  /** `i`, `j`: the low tile in the corner, with land behind it on both sides. */
  const inside = (i: number, j: number) => has('inside') && like(i - 1, j, true) && like(i, j - 1, false) && !outside(i - 1, j) && !outside(i, j - 1);
  const taken = (i: number, j: number) => outside(i, j) || inside(east ? i + 1 : i, east ? j : j + 1);

  const cell = (kind: PieceKind, n: number, part: number, rim: number): Strip => {
    const of = row.pieces.flatMap((p, i) => (p === kind ? [i] : []));
    return { ...cellAt(set, row, of[n % of.length], part, east && kind !== 'outside' && kind !== 'inside'), rim, high: row.high };
  };
  if (outside(x, y)) return cell('outside', variation(x, y), east ? 1 : 0, east ? 16 : 8);
  const lx = x + (east ? 1 : 0), ly = y + (east ? 0 : 1);
  if (inside(lx, ly)) return cell('inside', variation(lx, ly), east ? 0 : 1, east ? 16 : 8);
  // The rest of the edge goes in pairs that lie still in the level, so a change far along a cliff moves none of them.
  const along = east ? y : x, line = east ? x : y, mate = along ^ 1, part = (along & 1) ^ (east ? 1 : 0), mx = east ? x : mate, my = east ? mate : y;
  if (has('wide') && like(mx, my, east) && !taken(mx, my)) return cell('wide', pick(row.pieces.filter((p) => p === 'wide').length, along >> 1, line), part, east ? 24 - 8 * part : 8 + 8 * part);
  return has('narrow') ? cell('narrow', pick(row.pieces.filter((p) => p === 'narrow').length, along, line), 0, east ? 16 : 8) : undefined;
}

/** Which of `n` pieces: by chance, but never the same as beside it. */
export function pick(n: number, along: number, line: number): number {
  if (n < 3) return n === 2 ? (along ^ variation(line, 7)) & 1 : 0;
  const even = (a: number) => variation(a, line) % n;
  if (!(along & 1)) return even(along);
  const left = Array.from({ length: n }, (_, i) => i).filter((i) => i !== even(along - 1) && i !== even(along + 1));
  return left[variation(along, line) % left.length];
}

/** Whether the set has pieces, and the wall that stands where none of them fits. */
export const cliffOf = (id: string | undefined): { wall?: Tileset; pieces?: Tileset } => {
  const pieces = tileset(id, 'cliff');
  return pieces ? { pieces, wall: tileset(pieces.wall, 'wall') } : { wall: tileset(id, 'wall') };
};
