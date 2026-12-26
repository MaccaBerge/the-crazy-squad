// What a wide eraser takes, for while it hovers. A brush of 100 tiles is over thousands of things, and going through all of them
// each time the pointer moves takes longer than a frame. So the level is cut in plots of a few tiles: one that is wholly in the
// brush goes as it is, with its rings in one picture that is kept, and only the plots under the rim are looked at closely. The
// rules are those of `takenBy` in eraser.ts, and plots.test.ts holds the two against each other.

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { project, STEP } from '../world/iso';
import { MAX_HEIGHT, type Level, type Thing } from '../world/levelFile';
import type { Rect } from '../world/near';
import { isSound } from '../world/levelSound';
import { isAir } from '../world/painterly/air';
import { footRings, ringRoom } from './chosen';
import type { Part } from './document';
import { canErase } from './edit';
import { kindOf, reachOf, takenBy, wants, type Eraser, type Taken } from './eraser';
import { REACH, tilesOf } from './nearby';

const SIDE = 8; // tiles
const MOST = 16e6; // px of kept pictures, 64 MB

interface Plot {
  i: number;
  j: number;
  plain: Thing[]; // go when their own tile does
  odd: Thing[]; // are on several tiles, or never go: these are always looked at closely
  closed: boolean; // something in it never goes, so it isn't taken as a whole
  pic?: { canvas: HTMLCanvasElement; x: number; y: number; look: string }; // x, y: from the level's origin, in device px
  used: number;
}
/** `whole`: all that is plain in these goes. `rest`: what else goes, with all of the ground. */
export interface Found { whole: Plot[]; rest: Taken; count: number }

const boxOf = ({ i, j }: Plot, more: number): Rect => {
  const x = i * SIDE, y = j * SIDE;
  return { left: 16 * (x - y - SIDE) - more, right: 16 * (x + SIDE - y) + more, top: 8 * (x + y) - MAX_HEIGHT * STEP - more, bottom: 8 * (x + y + 2 * SIDE) + more };
};

export class Plots {
  private plots = new Map<number, Plot>();
  private of?: { level: Level; key: string; version: number };
  private count = 0;
  private size = 0; // px of all pictures

  /** `near`: the things of the level that may be in a part of it. `since`: what changed after a version, undefined: anything. */
  find(l: Level, e: Eraser, at: Vec, near: (r: Rect) => readonly Thing[], version: number, since: (version: number) => Part | undefined): Found {
    this.renew(l, e, version, since);
    const r = reachOf(e, at), wide = SIDE * TILE, whole: Plot[] = [], some = new Set<Thing>();
    let count = 0;
    const last = (n: number, of: number) => Math.min(Math.floor((of - 1) / SIDE), Math.floor(n / wide));
    for (let j = Math.max(0, Math.floor(r.top / wide)); j <= last(r.bottom, l.grid.h); j++) for (let i = Math.max(0, Math.floor(r.left / wide)); i <= last(r.right, l.grid.w); i++) {
      const key = j * 65536 + i, [x, y] = [i * wide, j * wide];
      let p = this.plots.get(key);
      if (!p) this.plots.set(key, (p = this.make(e, i, j, near)));
      for (const t of p.odd) some.add(t);
      // Never a drawn shape, only round or square: it bulges nowhere inwards: with its four corners in, all of it is in.
      if (!p.closed && [0, wide].every((v) => [0, wide].every((u) => r.has({ x: x + u, y: y + v })))) { if (p.plain.length) whole.push(p), (count += p.plain.length); }
      else for (const t of p.plain) some.add(t);
    }
    const rest = takenBy(l, e, [at], [...some]);
    return { whole, rest, count: count + rest.things.length };
  }

  /** The rings of whole plots, laid down as pictures. */
  draw(ctx: CanvasRenderingContext2D, l: Level, whole: readonly Plot[], origin: Vec, view: Rect, scale: number, dpr: number, colour: string) {
    const look = `${scale},${dpr},${colour}`, room = ringRoom(scale, dpr);
    this.count++;
    for (const p of whole) {
      const box = boxOf(p, room / scale);
      if (box.right < view.left || box.left > view.right || box.bottom < view.top || box.top > view.bottom) continue;
      p.used = this.count;
      if (p.pic?.look !== look) {
        this.drop(p);
        const x = Math.floor(box.left * scale), y = Math.floor(box.top * scale), canvas = document.createElement('canvas');
        (canvas.width = Math.ceil(box.right * scale) - x), (canvas.height = Math.ceil(box.bottom * scale) - y);
        footRings(canvas.getContext('2d')!, l.grid, p.plain, box, { left: x, top: y, scale, dpr }, colour);
        (p.pic = { canvas, x, y, look }), (this.size += canvas.width * canvas.height);
      }
      ctx.drawImage(p.pic!.canvas, origin.x + p.pic!.x, origin.y + p.pic!.y);
    }
    if (this.size > MOST) for (const p of this.plots.values()) if (p.used !== this.count) this.drop(p);
  }

  private drop(p: Plot) { if (p.pic) (this.size -= p.pic.canvas.width * p.pic.canvas.height), delete p.pic; }

  /** Lets go of what is no longer so. After a stroke that is only what it was over. */
  private renew(level: Level, e: Eraser, version: number, since: (version: number) => Part | undefined) {
    const key = [e.what, ...e.only].join(), { of } = this;
    if (of?.level === level && of.key === key && of.version === version) return;
    const part = of?.level === level && of.key === key ? since(of.version) : undefined;
    this.of = { level, key, version };
    if (!part) return this.plots.clear(), void (this.size = 0);
    const [x0, y0, x1, y1] = [part.x0 - REACH, part.y0 - REACH, part.x1 + REACH, part.y1 + REACH].map((n) => n / SIDE);
    for (const [k, p] of this.plots) if (p.i + 1 > x0 && p.i <= x1 && p.j + 1 > y0 && p.j <= y1) this.drop(p), this.plots.delete(k);
  }

  private make(e: Eraser, i: number, j: number, near: (r: Rect) => readonly Thing[]): Plot {
    const p: Plot = { i, j, plain: [], odd: [], closed: false, used: 0 }, x = i * SIDE, y = j * SIDE, on = (u: number, v: number) => u >= x && u < x + SIDE && v >= y && v < y + SIDE;
    const ground = e.what === 'ground';
    for (const t of near(boxOf(p, 0))) {
      const tiles = tilesOf(t);
      if (!tiles.some(([u, v]) => on(u, v))) continue;
      if (!canErase(t)) p.odd.push(t), (p.closed = true);
      else if (ground ? isAir(t.kind) || isSound(t.kind) : !wants(e, kindOf(t))) continue;
      else (tiles.length > 1 ? p.odd : p.plain).push(t);
    }
    return p;
  }
}
