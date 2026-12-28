// Cliffs with a broken edge: pieces that each stand for the whole side of a cliff, from its rim to its foot, one or two tiles wide
// or round a corner. This says which piece stands where. It goes by nothing but the land close by, so any part of a level can be
// worked out alone. A natural or wild cliff bends too: that is only how it is drawn. Where no piece fits, the plain wall stands. Walking, sight and shadows know nothing of it. No Phaser.

import { isHole, tileAt, type IsoGrid, type IsoTile } from '../iso';
import { noise } from './puddles';
import { variation } from './pack';
import { cellAt, cliffOf, type Place, type PieceKind, type Tileset } from './tilesets';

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
  const like = (i: number, j: number, e: boolean) => { const t = tileAt(g, i, j), n = front(i, j, e); return plain(t) && plain(n) && t.h === own.h && cliffOf(t.wall).pieces === set && n.h === foot; };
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

// ---------- how a cliff bends ----------

// The rim that one sees always runs from left to right: 8 px down along a south side, 8 px up along an east side. So a bend is so many
// px that the rim and the foot go up or down at a spot of it. It is worked out from the few sides next to it and where it lies in the
// level, so it is the same whichever part of the level is drawn, and nothing far away changes it.

/** A side of a tile that shows. */
interface Side { x: number; y: number; east: boolean }
/** Sides to each side of one that count. The smoothing reaches 3. */
const REACH = 4;
/** How much each side counts, for a rim without its corners. It makes a straight line of a rim that goes up and down with every tile. */
const SMOOTH = [20 / 64, 15 / 64, 6 / 64, 1 / 64];
/** Px that it may go up and down. Further up, and whoever walks along the rim would stand in the air. Further down, and one below would stand on the rock. */
export const MOST_UP = 7, MOST_DOWN = 13;

const next = ({ x, y, east }: Side, right: boolean): Side[] =>
  right ? (east ? [{ x: x + 1, y: y - 1, east: false }, { x, y: y - 1, east }] : [{ x: x + 1, y, east }, { x, y, east: true }])
    : (east ? [{ x, y: y + 1, east }, { x, y, east: false }] : [{ x: x - 1, y: y + 1, east: true }, { x: x - 1, y, east }]);
/** The tile at that end of a side that would hide where the rim goes on. */
const before = ({ x, y, east }: Side, right: boolean): [number, number] | undefined => (right === !east ? [x + 1, y + 1] : undefined);

/** How far the rim goes down, in px, at the left end of this side of a tile, in its middle and at its right end. Undefined where it stays. */
export function bendAt(g: IsoGrid, set: Tileset, x: number, y: number, east: boolean): readonly [number, number, number] | undefined {
  const own = tileAt(g, x, y)!, foot = tileAt(g, east ? x + 1 : x, east ? y : y + 1)?.h ?? 0;
  const at = (i: number, j: number, h: number) => { const t = tileAt(g, i, j); return plain(t) && t.h === h; };
  const like = (s: Side) => at(s.x, s.y, own.h) && at(s.east ? s.x + 1 : s.x, s.east ? s.y : s.y + 1, foot) && cliffOf(tileAt(g, s.x, s.y)!.wall).pieces === set;
  /** How much a side bends: not at all without room for it on the land above and below. */
  const bent = ({ x: i, y: j, east: e }: Side) => {
    const { bent: much } = cliffOf(tileAt(g, i, j)!.wall);
    return much && at(i - 1, j, own.h) && at(i, j - 1, own.h) && at(i + 1, j + 1, foot) && (e ? at(i + 2, j, foot) && at(i + 2, j + 1, foot) : at(i, j + 2, foot) && at(i + 1, j + 2, foot)) ? much : 0;
  };
  const mine = bent({ x, y, east });
  if (!mine) return undefined;
  /** The sides from this one on, as far as the same cliff goes, and how much each bends. */
  const walk = (right: boolean) => {
    const out: { east: boolean; bent: number }[] = [];
    for (let s: Side = { x, y, east }; out.length < REACH; ) {
      const hides = before(s, right), t = hides && tileAt(g, hides[0], hides[1]);
      if (t && t.h > foot) break;
      const on = next(s, right).find(like);
      if (!on) break;
      out.push({ east: on.east, bent: bent(on) }), (s = on);
    }
    return out;
  };
  const left = walk(false), right = walk(true), down = (e: boolean) => (e ? -8 : 8);
  /** One end of this side: the sides on its own side of it and those beyond, from there. */
  const end = (inner: typeof left, outer: typeof left, way: number) => {
    const here = [{ east, bent: mine }, ...inner];
    // How high the rim is at the ends of the sides next to it, from this end. Past the last side it goes straight on.
    let smooth = 0;
    for (const [sides, sign] of [[here, way], [outer, -way]] as const) {
      let z = 0;
      for (let k = 0; k < 3; k++) (z += sign * down((sides[k] ?? sides[sides.length - 1] ?? { east }).east)), (smooth += SMOOTH[k + 1] * z);
    }
    // It bends less close to where it has to stay: none at the end of the cliff, all of it two sides away.
    const still = (sides: typeof left) => { const k = sides.findIndex((s) => !s.bent); return k >= 0 ? k : sides.length < REACH ? sides.length : 9; };
    const near = Math.min(2, still(here), still(outer)) / 2, much = (mine + (outer[0]?.bent ?? 0)) / 2;
    return { smooth, much: much * near * near * (3 - 2 * near) };
  };
  const a = end(right, left, 1), b = end(left, right, -1);
  /** The place in the level, `f` along this side from the left, gives it bends of its own, and small chips. */
  const wild = (f: number) => { const u = east ? x + 1 : x + f, v = east ? y + 1 - f : y + 1; return 36 * (noise(u / 3.7 + 40, v / 3.7 + 40) - 0.5) + 4 * (noise(u * 2.3 + 7, v * 2.3) - 0.5) + 2; };
  const to = (smooth: number, much: number, f: number) => Math.max(-MOST_UP, Math.min(MOST_DOWN, Math.round(much * (smooth + wild(f))))) || 0;
  const out = [to(a.smooth, a.much, 0), to((a.smooth + b.smooth) / 2, (a.much + b.much) / 2, 0.5), to(b.smooth, b.much, 1)] as const;
  return out.some((n) => n) ? out : undefined;
}
