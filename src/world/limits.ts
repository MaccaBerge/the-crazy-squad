// No-go areas: shapes on the map that the squad can't walk into, or can't walk out of, each with what is said when someone tries. Drawn in the level
// editor (editor/limitTool.ts), kept in the level file and asked by the game at every step. No Phaser.

import type { Vec } from '../movement';
import { TILE } from './constants';
import { rotated } from './iso';
import { LINE, SPEAKERS } from './story';

export interface Limit {
  readonly at: readonly Vec[]; // its corners, in world px
  readonly who?: string; // who says it: a speaker of story.ts, '' for nobody. Unset: whoever is being played
  readonly says: string; // empty: it only stops the squad
  readonly stay?: boolean; // the other way round: the squad stays inside. Where several meet, it walks from one to the next
}
/** The same in a level file. */
export interface LimitFile { at: [number, number][]; who?: string; says: string; stay?: true }

/** What is inside these corners. Where the line crosses itself, what it goes round twice is outside. */
export function within(at: readonly Vec[]): (p: Vec) => boolean {
  // By rows of a tile, so a spot is only held against the few sides that pass there, however many there are.
  const rows = new Map<number, [Vec, Vec][]>();
  if (at.length > 2) at.forEach((a, i) => {
    const b = at[(i + 1) % at.length];
    for (let r = Math.floor(Math.min(a.y, b.y) / TILE); r <= Math.floor(Math.max(a.y, b.y) / TILE); r++) { const row = rows.get(r); if (row) row.push([a, b]); else rows.set(r, [[a, b]]); }
  });
  return (p) => { let on = false; for (const [a, b] of rows.get(Math.floor(p.y / TILE)) ?? []) if (a.y > p.y !== b.y > p.y && p.x < a.x + ((p.y - a.y) / (b.y - a.y)) * (b.x - a.x)) on = !on; return on; };
}
/** From its first corner to its last, both ways. */
export function boundsOf(at: readonly Vec[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const { x, y } of at) (x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y));
  return { x0, y0, x1, y1 };
}

const speaker = (who: unknown): who is string => SPEAKERS.some(([id]) => id === who);
const tenth = (n: number) => Math.round(n * 10) / 10;
export const writeLimits = (all: readonly Limit[] | undefined): LimitFile[] | undefined =>
  all?.length ? all.map((l) => ({ at: l.at.map(({ x, y }): [number, number] => [tenth(x), tenth(y)]), ...(l.who !== undefined ? { who: l.who } : {}), says: l.says.slice(0, LINE), ...(l.stay ? { stay: true as const } : {}) })) : undefined;
/** What can't be an area is left out: the level is worth more than that. */
export function readLimits(all: unknown): Limit[] | undefined {
  if (!Array.isArray(all)) return;
  const out = (all as Partial<LimitFile>[]).flatMap((l): Limit[] => {
    if (!Array.isArray(l?.at) || l.at.length < 3 || !l.at.every((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))) return [];
    return [{ at: l.at.map(([x, y]) => ({ x, y })), ...(speaker(l.who) ? { who: l.who } : {}), says: typeof l.says === 'string' ? l.says.slice(0, LINE) : '', ...(l.stay === true ? { stay: true } : {}) }];
  });
  return out.length ? out : undefined;
}
/** The land went this many tiles, and is this big now: what is wholly beside it goes. */
export function movedLimits(all: readonly Limit[] | undefined, dx: number, dy: number, w: number, h: number): Limit[] | undefined {
  const out = all?.map((l) => ({ ...l, at: l.at.map((p) => ({ x: p.x + dx * TILE, y: p.y + dy * TILE })) })).filter(({ at }) => { const b = boundsOf(at); return b.x1 > 0 && b.y1 > 0 && b.x0 < w * TILE && b.y0 < h * TILE; });
  return out?.length ? out : undefined;
}

/**
 * Whether a place is in an area. Only of the level itself, `w` by `h` tiles: the insides of buildings lie beside it, and no area
 * is about those. One to stay inside ends half a tile before the land does, so they stop there before they walk against the end of it.
 */
function reachOf({ at, stay }: Limit, w: number, h: number): (p: Vec) => boolean {
  const b = boundsOf(at), rim = stay ? TILE / 2 : 0, x0 = Math.max(rim, b.x0), y0 = Math.max(rim, b.y0), x1 = Math.min(w * TILE - rim, b.x1), y1 = Math.min(h * TILE - rim, b.y1), has = within(at);
  return (p) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1 && has(p);
}
/** Asked at every step someone takes, so an area that isn't near costs four comparisons. */
export class Limits {
  private readonly out: { limit: Limit; has: (p: Vec) => boolean }[];
  private readonly stay: { limit: Limit; has: (p: Vec) => boolean }[];
  /** `w`, `h`: the level in tiles. */
  constructor(limits: readonly Limit[], w: number, h: number) {
    const all = limits.map((limit) => ({ limit, has: reachOf(limit, w, h) }));
    (this.out = all.filter((a) => !a.limit.stay)), (this.stay = all.filter((a) => a.limit.stay));
  }
  /** The area that a step goes into, or the one to stay inside that it leaves. Whoever is on the wrong side already can walk on there and back, so nobody is ever stuck. */
  into(from: Vec, to: Vec): Limit | undefined {
    for (const { limit, has } of this.out) if (has(to) && !has(from)) return limit;
    return this.stay.some(({ has }) => has(to)) ? undefined : this.stay.find(({ has }) => has(from))?.limit;
  }
}
/** How far someone turns by themselves to walk on beside an area, in degrees. Less than the 45 between a box's edge and a key straight up. */
const TURNS = 35;
/**
 * Where someone goes who wants to go `move`, so that they stop before an area as if they chose to, and never walk against it.
 * Undefined: just there. `go` is the way beside the area when they were nearly going that way already, and nothing when they
 * have to stop. `ahead`: how far off, in px, they see to it.
 */
export function steer(limits: Limits, p: Vec, move: Vec, ahead: number): { limit: Limit; go?: Vec } | undefined {
  const len = Math.hypot(move.x, move.y), meets = (v: Vec, far: number) => limits.into(p, { x: p.x + (v.x / len) * far, y: p.y + (v.y / len) * far }), limit = len ? meets(move, ahead) : undefined;
  if (!limit) return;
  for (let a = 5; a <= TURNS; a += 5) for (const s of [a, -a]) { const go = rotated(move, s); if (!meets(go, ahead) && !meets(go, 5 * ahead)) return { limit, go }; } // seen from further off it goes along the edge, not just less steeply into it
  return { limit };
}

/** The tiles nobody gets to the middle of. An area that the squad starts in keeps it from nothing at first, so it is left out, and so are those to stay inside when it starts beside them. */
export function limitedTiles(limits: readonly Limit[], w: number, h: number, start?: { x: number; y: number }): number[] {
  const mid = (n: number) => (n + 0.5) * TILE, out: number[] = [], stay = limits.filter((l) => l.stay).map((l) => reachOf(l, w, h)), kept = (p: Vec) => stay.some((has) => has(p));
  if (stay.length && (!start || kept({ x: mid(start.x), y: mid(start.y) }))) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!kept({ x: mid(x), y: mid(y) })) out.push(y * w + x);
  for (const { at, stay } of limits) {
    if (stay) continue;
    const b = boundsOf(at), has = within(at);
    if (start && has({ x: mid(start.x), y: mid(start.y) })) continue;
    for (let y = Math.max(0, Math.floor(b.y0 / TILE)); y < Math.min(h, b.y1 / TILE); y++) for (let x = Math.max(0, Math.floor(b.x0 / TILE)); x < Math.min(w, b.x1 / TILE); x++) if (has({ x: mid(x), y: mid(y) })) out.push(y * w + x);
  }
  return out;
}
