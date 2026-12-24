// What the squad can do with something from the asset library while a level runs: break it, open it, push it, read it and pick
// it up. Which of them, and what comes of it, is in its description (library/extras.ts, Action). This file knows the rules and
// what has happened so far; LevelScene asks it and shows it, painterlyView.ts draws the change. No Phaser.

import { libId } from '../../library/card';
import { shapesOf, type Action, type Deed, type Gift } from '../../library/extras';
import { outlineOf } from '../../library/shapes';
import type { Vec } from '../../movement';
import { LINE } from '../story';
import { TILE } from '../constants';
import { apart, feetGap, gap, nearest, soleOf, type Body } from '../blocks';
import { isHole, surfaceZ, tileAt, trunksNear, type IsoGrid, type Trunk } from '../iso';
import type { Sprout } from './groves';
import { andLater, blocks, FLORA, flora, isUnknown, type Flora, type FloraId } from './pack';
import { placed, touched } from './place';

export const BLOW = 10; // damage that counts as one ordinary blow
export const REACH = { use: 18, take: 10 } as const; // px from the feet to its edge
export const LEAN = 0.22; // s of walking against something before it moves
export const SLIDE = 0.28; // s it takes to slide a tile
const FREE = 1; // px from its edge to the last free ground
const CLOSE = 2.5; // px between the feet and what they lean on

/** One thing in the level that something can be done with. */
export interface Acting {
  readonly id: number; // its place in the level's list
  kind: FloraId;
  t: Sprout;
  hurt: number;
  gave?: Gift; // what came out of it: that happens once
  over: boolean; // opened, with nothing to turn into
  gone: boolean;
  drop?: Vec; // where the treat fell that came out of it
}
/** What a checkpoint remembers of one. */
export type Remembered = Pick<Acting, 'id' | 'kind' | 'gave' | 'over' | 'gone' | 'drop'> & { x: number; y: number };
/** What a deed did: what it was, what it is now, and what came out. */
export interface Outcome { was: FloraId; now?: FloraId; gift?: Gift }

/** The feet of someone, `w` wide and `h` deep, with the middle of their front edge at (x, y). */
export interface Feet extends Vec { w: number; h: number }

/** What can be done with this. Something nobody bumps into can't be pushed. */
export const actionOf = (a: Flora): Action | undefined => { const act = a.card?.action; return act?.does === 'push' && !blocks(a) ? undefined : act; };
/** The squad can get it out of the way: it breaks, opens or is picked up and leaves the way free, or it can be pushed. */
export function givesWay(k: FloraId): boolean {
  const act = actionOf(flora(k)), then = act?.then && FLORA.get(libId(act.then));
  return !!act && (act.does === 'push' || (act.does === 'open' ? !!then && !blocks(then) : act.does !== 'read' && !(then && blocks(then))));
}

export class Actions {
  readonly all: Acting[];
  private readonly touched_ = new Set<Acting>();

  /** `trunks`: everything solid in the level, kept up to date by whoever draws it. */
  constructor(sprouts: readonly Sprout[], private readonly grid: IsoGrid, private readonly trunks: readonly Trunk[], before: readonly Remembered[] = []) {
    this.all = sprouts.flatMap((t, id) => ([...andLater([t.kind])].some((k) => flora(k).card?.action) ? [{ id, kind: t.kind, t: { ...t }, hurt: 0, over: false, gone: false }] : []));
    for (const { x, y, ...b } of before) { const a = this.all.find((o) => o.id === b.id); if (a) Object.assign(a, b), (a.t.x = x), (a.t.y = y), this.touched_.add(a); }
  }

  /** Those that are not as the level has them any more. */
  get changed(): readonly Acting[] { return [...this.touched_]; }
  remember(): Remembered[] { return this.changed.map(({ id, kind, gave, over, gone, drop, t: { x, y } }) => ({ id, kind, gave, over, gone, x, y, ...(drop ? { drop } : {}) })); }

  /** What can be done with it now. */
  can(a: Acting): Action | undefined { return a.gone || a.over ? undefined : actionOf(flora(a.kind)); }
  with(does: Deed) { return this.all.filter((a) => this.can(a)?.does === does); }

  foot = (a: Acting): Vec => { const { x, y } = placed(flora(a.kind), a.t); return { x, y }; };
  private solids(a: Acting): readonly Body[] { return placed(flora(a.kind), a.t).blockers; }
  /** The part of it that is nearest: a point on the edge of what is solid, or its foot. */
  nearest(a: Acting, p: Vec): Vec { const all = this.solids(a), d = (b: Body) => gap(b, p.x, p.y); return all.length ? nearest(all.reduce((b, q) => (d(q) < d(b) ? q : b)), p) : this.foot(a); }
  /** Px from there to its edge. */
  gap(a: Acting, p: Vec) { const n = this.nearest(a, p); return Math.max(0, Math.hypot(n.x - p.x, n.y - p.y) - (blocks(flora(a.kind)) ? FREE : 0)); }
  /** The last free ground on the way there. */
  beside(a: Acting, p: Vec): Vec {
    const n = this.nearest(a, p), d = Math.hypot(n.x - p.x, n.y - p.y), k = d ? Math.min(1, this.gap(a, p) / d) : 0;
    return { x: p.x + (n.x - p.x) * k, y: p.y + (n.y - p.y) * k };
  }
  /** On the same height as someone there. */
  level(a: Acting, p: Vec) { const f = this.foot(a); return Math.abs(surfaceZ(this.grid, f.x, f.y) - surfaceZ(this.grid, p.x, p.y)) <= 4; }
  /** The nearest one to do this with from there. */
  at(p: Vec, does: readonly Deed[], reach: number): Acting | undefined {
    return this.all.filter((a) => { const act = this.can(a); return act && does.includes(act.does) && this.gap(a, p) <= reach && this.level(a, p); }).sort((a, b) => this.gap(a, p) - this.gap(b, p))[0];
  }

  /** It takes a hit. True when that is enough to break it. */
  strike(a: Acting, damage: number): boolean { return (a.hurt += damage) >= this.can(a)!.hits * BLOW; }
  /** Something gave the golden power. */
  get golden() { return this.changed.some((a) => a.gave === 'power'); }
  /** It breaks, opens or is picked up. */
  finish(a: Acting): Outcome {
    const act = this.can(a)!, was = a.kind, then = act.then && !isUnknown(libId(act.then)) ? libId(act.then) : undefined, gift = a.gave ? undefined : act.gives;
    a.hurt = 0;
    a.gave ??= act.gives;
    if (then) { a.kind = then; if (flora(then).card?.mirror === false) a.t.flip = false; } else if (act.does === 'open') a.over = true; else a.gone = true;
    this.touched_.add(a);
    return { was, now: a.gone ? undefined : a.kind, gift };
  }
  /** Whether what it turns into would stand on someone's feet: a door doesn't shut on anyone. */
  jams(a: Acting, everyone: readonly Feet[]): boolean {
    const then = this.can(a)?.then, next = then && FLORA.get(libId(then));
    return !!next && placed(next, a.t).blockers.some((b) => everyone.some((f) => feetGap(b, f) < 0));
  }

  /** What someone who walks that way leans on, and the way it would go: along the tiles, away from them. */
  leaning(f: Feet, move: Vec): { a: Acting; dir: Vec } | undefined {
    const size = Math.hypot(move.x, move.y);
    if (size < 0.1) return;
    for (const a of this.with('push')) {
      if (!this.level(a, f)) continue;
      for (const b of this.solids(a)) {
        if (feetGap(b, f) > CLOSE) continue;
        const mid = soleOf(f), to = nearest(b, mid), dx = to.x - mid.x, dy = to.y - mid.y, wide = 0.7 * Math.max(Math.abs(dx), Math.abs(dy)); // at a corner it can go either way
        for (const dir of [{ x: Math.sign(dx), y: 0 }, { x: 0, y: Math.sign(dy) }]) if (Math.abs(dir.x ? dx : dy) >= wide && (move.x * dir.x + move.y * dir.y) / size > 0.6) return { a, dir };
      }
    }
  }
  /** Whether it can go a tile that way: flat, dry, free ground, with nobody on it. */
  free(a: Acting, dir: Vec, everyone: readonly Feet[] = []): boolean {
    const own = this.solids(a), from = tileAt(this.grid, a.t.x, a.t.y), next = own.map((b) => ({ ...b, x: b.x + dir.x * TILE, y: b.y + dir.y * TILE })), over = touched(next), to = placed(flora(a.kind), { ...a.t, x: a.t.x + dir.x, y: a.t.y + dir.y });
    if (!from) return false;
    if (![...over, { x: a.t.x + dir.x, y: a.t.y + dir.y }].every(({ x, y }) => { const t = tileAt(this.grid, x, y); return t && !t.water && !t.gate && !t.ramp && !t.off && !isHole(t) && t.h === from.h; })) return false;
    const z = surfaceZ(this.grid, to.x, to.y), mine = (t: Vec) => own.some((b) => Math.abs(b.x - t.x) < 0.01 && Math.abs(b.y - t.y) < 0.01);
    const near = new Set(over.flatMap(({ x, y }) => trunksNear(this.trunks, { x: x * TILE, y: y * TILE })));
    if ([...near].some((t) => Math.abs(t.z - z) <= 4 && !mine(t) && next.some((b) => apart(b, t, 0) < -1))) return false;
    return !next.some((b) => everyone.some((f) => feetGap(b, f) < 0));
  }
  push(a: Acting, dir: Vec) { (a.t.x += dir.x), (a.t.y += dir.y), this.touched_.add(a); }
  /** A treat came out of it and lies there. */
  drops(a: Acting, at: Vec) { a.drop = at; }

  /** What is written on it, in pieces that fit the speech box. */
  text(a: Acting): string[] { return pages(a.t.says || this.can(a)?.text || 'There is nothing on it that you can read.'); }
}

/** Breaks a text into pages of at most `most` letters, after a sentence or a word where it can. A new line starts a new page. */
export function pages(text: string, most = LINE): string[] {
  const out: string[] = [];
  for (let rest of text.split(/\n+/).map((l) => l.trim()).filter(Boolean)) {
    while (rest.length > most) {
      const part = rest.slice(0, most + 1), end = Math.max(...['. ', '! ', '? '].map((s) => part.lastIndexOf(s))) + 1, cut = end > most / 2 ? end : part.lastIndexOf(' ') > 0 ? part.lastIndexOf(' ') : most;
      out.push(rest.slice(0, cut).trim()), (rest = rest.slice(cut).trim());
    }
    if (rest) out.push(rest);
  }
  return out;
}

// ---------- the pieces that fly ----------

/** A piece of the picture: from where in it, how big, and how it flies, in px and px a second. */
export interface Piece { x: number; y: number; w: number; h: number; vx: number; vy: number; ground: number }
const STEPS = 5;
/** Cuts what shows of it in pieces that fly apart from its middle. Each falls on the ground about where it stood. */
export function piecesOf(a: Flora, luck: () => number = Math.random): Piece[] {
  const [l, t, r, b] = a.bounds, w = r - l, h = b - t, across = Math.max(2, Math.min(STEPS, Math.round(w / 7))), down = Math.max(2, Math.min(STEPS, Math.round(h / 7))), out: Piece[] = [], deep = a.card ? Math.max(0, ...shapesOf(a.card).flatMap(outlineOf).map(([x, y]) => (x + y) * 4)) : 0;
  for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) {
    const x = Math.round(l + w * i / across), y = Math.round(t + h * j / down), side = (i + 0.5) / across - 0.5;
    out.push({ x, y, w: Math.round(l + w * (i + 1) / across) - x, h: Math.round(t + h * (j + 1) / down) - y, vx: side * 110 + (luck() - 0.5) * 50, vy: -50 - luck() * 70 - (1 - (j + 0.5) / down) * 30, ground: a.anchor[1] + (luck() - 0.3) * (deep + 4) });
  }
  return out;
}
export const FLY = 0.9; // s
const PULL = 420; // px a second, every second
/** Where a piece is after so long, and how much of it still shows. It bounces once, low. */
export function pieceAt(p: Piece, age: number): { x: number; y: number; a: number } {
  const y0 = p.y + p.h, far = Math.max(0, p.ground - y0), land = (-p.vy + Math.sqrt(p.vy * p.vy + 2 * PULL * far)) / PULL, up = 45, hop = (2 * up) / PULL;
  const t = Math.min(age, land), after = Math.max(0, Math.min(hop, age - land)), y = age < land ? p.y + p.vy * age + PULL * age * age / 2 : Math.max(p.y, p.ground - p.h) - up * after + PULL * after * after / 2;
  return { x: p.x + p.vx * (t + after * 0.4), y, a: Math.max(0, Math.min(1, (FLY - age) / 0.3)) };
}
