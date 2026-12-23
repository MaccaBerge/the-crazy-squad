// The secrets in a level from the editor: hidden paths, cracked walls, and chests that open once every cat treat is
// found. They are things on the map with one more field (`secret`). This file reads and writes that, and runs them.
// No Phaser. Design: docs/level-editor-blueprint.md, "Secrets".

import type { Vec } from '../movement';
import { TILE } from './constants';
import { tileAt, type IsoGrid } from './iso';
import type { Thing } from './levelFile';
import { offOf } from './offGrid';
import type { Seek } from './story';

export const SECRET_KINDS = ['hidden', 'wall', 'chest'] as const;
export type SecretKind = (typeof SECRET_KINDS)[number];
export const isSecret = (k: string): k is SecretKind => (SECRET_KINDS as readonly string[]).includes(k);

/** What a hidden path looks like: a tree or a cliff like any other, but the squad walks right through. */
export const DISGUISES = ['spruce', 'birch', 'rock'] as const;
export type Disguise = (typeof DISGUISES)[number];
export const REWARDS = ['health', 'power'] as const;
export type Reward = (typeof REWARDS)[number];

/** What is not as usual about a secret. */
export interface Secret {
  as?: Disguise; // a hidden path; usual: spruce
  plain?: boolean; // a hidden path that doesn't glint now and then
  holds?: Reward; // a chest; usual: health
}
export const disguise = (t: Pick<Thing, 'kind' | 'secret'>): Disguise | undefined => (t.kind === 'hidden' ? t.secret?.as ?? 'spruce' : undefined);
/** Drawn as a piece of cliff. */
export const isBlock = (t: Pick<Thing, 'kind' | 'secret'>) => t.kind === 'wall' || disguise(t) === 'rock';

/** The secret field of a thing, checked and in a fixed order. For reading a file and for writing one. */
export function secretFields(t: Thing): Pick<Thing, 'secret'> {
  const { as, plain, holds } = t.secret ?? {};
  const secret: Secret = t.kind === 'hidden' ? { ...(as === 'birch' || as === 'rock' ? { as } : {}), ...(plain === true ? { plain } : {}) }
    : t.kind === 'chest' && holds === 'power' ? { holds } : {};
  return Object.keys(secret).length ? { secret } : {};
}

/** A thing and those like it that touch it. */
function joined(things: Thing[], t: Thing, like: (o: Thing) => boolean): Thing[] {
  const row = [t];
  for (const a of row) for (const b of things) if (!row.includes(b) && Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1 && like(b)) row.push(b);
  return row;
}
/** Hidden paths or cracked walls side by side are one secret. */
export const sameSecret = (things: Thing[], t: Thing) => joined(things, t, (o) => o.kind === t.kind);

/** How many steps tall a cracked wall or a false cliff is: up to the cliff it stands in, or two on open ground. */
export function riseOf(grid: IsoGrid, things: Thing[], t: Thing): number {
  const row = joined(things, t, isBlock), base = tileAt(grid, t.x, t.y)!.h;
  let top = 0;
  for (const c of row) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const n = tileAt(grid, c.x + dx, c.y + dy);
    if (n && !n.water && !row.some((o) => o.x === c.x + dx && o.y === c.y + dy)) top = Math.max(top, n.h);
  }
  return top > base ? top - base : 2;
}

// ---------- the game ----------

/** A secret as the game runs it. Ids are by place, as for everything else in a run. */
export interface SecretSpot {
  id: number;
  kind: SecretKind;
  tx: number;
  ty: number;
  off?: Vec; // a chest that stands off the grid: world px from the middle of that tile
  row: number; // the same for all tiles of one secret
  as?: Disguise;
  rise?: number; // steps tall, when it is drawn as cliff
  flip?: boolean;
  hint?: boolean;
  holds?: Reward;
}

export function secretSpots(grid: IsoGrid, things: Thing[], place: (t: Thing) => number): SecretSpot[] {
  return things.flatMap((t): SecretSpot[] => {
    if (!isSecret(t.kind)) return [];
    const as = disguise(t);
    return [{
      id: place(t), kind: t.kind, tx: t.x, ty: t.y, row: Math.min(...sameSecret(things, t).map(place)),
      ...(as ? { as, hint: !t.secret?.plain } : {}), ...(isBlock(t) ? { rise: riseOf(grid, things, t) } : {}),
      ...(t.flip ? { flip: true } : {}), ...(t.kind === 'chest' ? { holds: t.secret?.holds ?? 'health', ...(t.dx || t.dy ? { off: offOf(t) } : {}) } : {}),
    }];
  });
}

/** Damage a cracked wall takes before it falls: one combo, or two swings of Kristian's wrench. */
export const WALL = 36;
/** Px from the feet to the middle of a chest that opens it. */
export const CHEST_REACH = 22;
/** Times as hard the squad hits with a chest's golden power. */
export const POWER = 2;

/** Where it stands: the middle of its tile, in world px, unless it is a chest off the grid. */
export const middleOf = (s: SecretSpot): Vec => ({ x: (s.tx + 0.5) * TILE + (s.off?.x ?? 0), y: (s.ty + 0.5) * TILE + (s.off?.y ?? 0) });

/** The secrets of one run. It closes the tiles of walls that stand, and opens them when they fall. */
export class Secrets {
  /** Walls broken, chests opened, and hidden paths walked. What a checkpoint remembers. */
  readonly done: Set<number>;
  private hurt = new Map<number, number>();

  constructor(readonly spots: readonly SecretSpot[], private readonly grid: IsoGrid, done: Iterable<number> = []) {
    this.done = new Set(done);
    for (const s of spots) {
      const t = tileAt(grid, s.tx, s.ty)!;
      if (s.kind !== 'chest') t.lane = true;
      if (s.kind === 'wall') t.gate = !this.done.has(s.id);
      if (s.kind === 'hidden') t.veil = true;
    }
  }

  get walls() { return this.spots.filter((s) => s.kind === 'wall' && !this.done.has(s.id)); }
  /** How many secrets are found, of how many. Chests don't count: they are in plain sight. */
  get count(): [number, number] {
    const rows = (l: readonly SecretSpot[]) => new Set(l.map((s) => s.row)).size, hidden = this.spots.filter((s) => s.kind !== 'chest');
    return [rows(hidden.filter((s) => this.done.has(s.id))), rows(hidden)];
  }
  get power() { return this.spots.some((s) => s.holds === 'power' && this.done.has(s.id)) ? POWER : 1; }

  /** Marks a spot done. True when that finds a secret. */
  private find(s: SecretSpot) {
    const first = !this.spots.some((o) => o.row === s.row && o.kind === s.kind && this.done.has(o.id));
    this.done.add(s.id);
    return first;
  }

  /** Something hits a wall. How cracked it is now (0 to 2), or that it fell. */
  strike(s: SecretSpot, damage: number): { cracks: number } | { fell: true; found: boolean } {
    const hurt = (this.hurt.get(s.id) ?? 0) + damage;
    this.hurt.set(s.id, hurt);
    if (hurt < WALL) return { cracks: Math.min(2, Math.ceil(hurt / WALL * 2)) };
    tileAt(this.grid, s.tx, s.ty)!.gate = false;
    return { fell: true, found: this.find(s) };
  }

  /** The standing wall a shot that stopped at `p` ran into. Shots move a pixel at a time, so it is right beside it. */
  wallBeside(p: Vec): SecretSpot | undefined {
    const c = (s: SecretSpot) => { const m = middleOf(s); return Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)); };
    return this.walls.filter((s) => c(s) <= TILE / 2 + 1.5).sort((a, b) => c(a) - c(b))[0];
  }

  /** Walking on the ground at `p`: true when that finds a hidden path. */
  walk(p: Vec): boolean {
    const x = Math.floor(p.x / TILE), y = Math.floor(p.y / TILE), s = this.spots.find((o) => o.kind === 'hidden' && o.tx === x && o.ty === y);
    return !!s && !this.done.has(s.id) && this.find(s);
  }

  /** The shut chest within reach. */
  chestAt(p: Vec): SecretSpot | undefined {
    return this.spots.find((s) => { const c = middleOf(s); return s.kind === 'chest' && !this.done.has(s.id) && Math.hypot(c.x - p.x, c.y - p.y) <= CHEST_REACH; });
  }
  open(s: SecretSpot) { this.done.add(s.id); }
}

/** The last point on the way from `from` to a wall before its tile begins. */
export function edgeOf(s: SecretSpot, from: Vec): Vec {
  const to = middleOf(s), n = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y)));
  let last = from;
  for (let i = 0; i <= n; i++) {
    const p = { x: from.x + (to.x - from.x) * i / n, y: from.y + (to.y - from.y) * i / n };
    if (Math.floor(p.x / TILE) === s.tx && Math.floor(p.y / TILE) === s.ty) break;
    last = p;
  }
  return last;
}

// ---------- the builder's help ----------

/** What a secret still needs before it does something, or undefined. */
export const secretNeeds = (things: Thing[], t: Thing, anywhere: Seek = (is) => things.some(is)) =>
  (t.kind === 'chest' && !anywhere((o) => o.kind === 'treat') ? 'There are no cat treats to find, so it never opens.' : undefined);
