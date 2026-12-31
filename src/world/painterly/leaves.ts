// Leaves that come off the trees and blow away in a Painterly Twilight level, for the game and the level editor. How a leaf
// falls is as in the first levels (nature/leafFall.ts). Each has the colour of the spot it left, lands on the ground that is
// really under it, and goes behind and in front of things like anyone who walks there. No Phaser.

import { FADE, LIE, moveLeaf, shedRate, swing, type Leaf } from '../../nature/leafFall';
import type { WindVec } from '../../nature/wind';
import { TILE } from '../constants';
import { isHole, sortKey, STEP, surfaceZ, tileAt, unproject, type IsoGrid } from '../iso';
import type { Vec } from '../../movement';
import { nearest } from './moment';
import type { Flora } from './pack';
import { LYING } from './parts';
import { POSE_PAD, poseCut } from './poses';
import { afloat, type Ripples } from './ripples';
import type { Dot, View } from './stage';
import { turned } from './turn';

/** Leaves a second in a light breeze. Big crowns lose more than small ones, and needles hardly fall. */
const SHED: Record<string, number> = {
  'twilight-old-oak': 0.8, 'twilight-silver-birch': 0.4, 'twilight-young-birch': 0.15, 'twilight-round-shrub': 0.08, 'twilight-berry-bush': 0.08, 'twilight-blueberry': 0.05,
  'twilight-spruce': 0.05, 'twilight-windswept-pine': 0.05,
};
const NEEDLES = /\b(spruce|pine|fir|cedar|cypress|conifer|juniper|evergreen|christmas)\b/i, BARE = /\b(dead|bare|burnt|snag|stump)\b/i;
export function shedOf(a: Flora): number {
  if (!a.wind) return 0;
  const c = a.card;
  if (!c) return SHED[a.id] ?? 0;
  const said = [c.id.replace(/-/g, ' '), c.name, ...c.words].join(' ');
  if ((c.group !== 'tree' && c.group !== 'bush') || BARE.test(said)) return 0;
  if (NEEDLES.test(said)) return 0.05;
  const [l, t, r, b] = a.bounds;
  return Math.min(1, ((r - l) * (b - t)) / 9000) * (c.group === 'tree' ? 0.7 : 0.4);
}

/** Where a leaf can come off: px from the foot, and a Squad 64 colour. */
export interface Spot { x: number; y: number; c: number }
const CROWN = 0.36; // the lowest part of a plant, where the trunk shows, loses none
/**
 * The leaves of a plant, from its picture: what is drawn in the colours of its crown, without the darkest half. A leaf keeps
 * the colour it has there, so it always matches the plant it fell from. A colour that is more at home by the trunk than up in
 * the crown is bark, and gives none. `px`: rgba.
 */
export function spotsIn(a: Flora, px: ArrayLike<number>, w: number, left: number): Spot[] {
  const [fx, fy] = a.anchor, low = fy - (fy - a.bounds[1]) * CROWN, colours = new Map<number, number>(), up = new Map<number, number>(), down = new Map<number, number>(), found: (Spot & { light: number })[] = [];
  let trunk = 0;
  for (let y = 0; y < Math.min(a.h, fy + 1); y++) for (let x = 0; x < a.w; x++) {
    const i = (y * w + x + left) * 4, r = px[i], g = px[i + 1], b = px[i + 2], rgb = (r << 16) | (g << 8) | b;
    if (px[i + 3] < 200) continue;
    let c = colours.get(rgb);
    if (c === undefined) colours.set(rgb, (c = nearest(rgb)));
    if (y >= low) trunk++, down.set(c, (down.get(c) ?? 0) + 1);
    else up.set(c, (up.get(c) ?? 0) + 1), found.push({ x: x - fx, y: y - fy, c, light: r * 0.3 + g * 0.59 + b * 0.11 });
  }
  const bark = (c: number) => (down.get(c) ?? 0) * found.length > up.get(c)! * trunk, green = found.filter((f) => !bark(f.c)), leaves = green.length ? green : found;
  const mid = leaves.map((f) => f.light).sort((p, q) => p - q)[leaves.length >> 1];
  return leaves.filter((f) => f.light >= mid).map(({ x, y, c }) => ({ x, y, c }));
}
/** The same, read off the sheet of poses. */
export function spotsOn(a: Flora, sheet: CanvasImageSource): Spot[] {
  const cut = poseCut(a.id), c = document.createElement('canvas');
  (c.width = cut.w), (c.height = cut.h);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(sheet, cut.x, cut.y, cut.w, cut.h, 0, 0, cut.w, cut.h);
  return spotsIn(a, ctx.getImageData(0, 0, cut.w, cut.h).data, cut.w, POSE_PAD);
}

/** A plant that loses leaves: its foot in projected px, on ground of height z. */
export interface Crown { x: number; y: number; z: number; flip?: boolean; turn?: number; shed: number; spots: readonly Spot[] }

type Water = Pick<Ripples, 'land' | 'drift'>;
interface Blown extends Leaf { on: number; c: number; /** On water: how fast it moves there. */ afloat?: Vec } // y is that of the ground `on` px high under it
/** Some of a leaf, at the depth where it belongs. */
export interface LeafDot { dot: Dot; key: number }

const MOST = 200, NEAR = 90; // leaves at a time; px round the view where trees lose leaves too
const GONE = 160, LIFTS = 0.6; // px outside the view where nobody sees them any more; wind that takes leaves up from the ground again
const WARM = 7; // s that have gone by already when a level opens, so there are leaves in the air at once
// Left, top and width of the rows of a leaf, one px high: lying flat, and tilted either way.
const SHAPES = { flat: [[1, 0, 2], [0, 1, 4]], left: [[0, 0, 2], [1, 1, 2], [2, 2, 1]], right: [[2, 0, 2], [1, 1, 2], [1, 2, 1]] } as const;

export class Leaves {
  private readonly live: Blown[] = [];
  private t = 0;
  private warm = false;
  private water?: Water;

  constructor(private readonly random: () => number = Math.random) {}
  get count() { return this.live.length; }

  /** Lets time go by. `many`: how many times what `shedOf` says. `splash`: one came down on the water of that tile. With what it returns, the leaf floats there. */
  step(dt: number, grid: IsoGrid, view: View, crowns: readonly Crown[], wind: (x: number, y: number) => WindVec, many: number, splash?: (p: Vec, tile: number) => Water | undefined) {
    if (!many) this.warm = true; // chosen while one watches, leaves come one by one. Those in the air still land
    if (!(dt > 0)) return;
    if (!this.warm && crowns.length) { this.warm = true; for (let s = 0; s < WARM; s += 0.1) this.pass(0.1, grid, view, crowns, wind, many); }
    this.pass(Math.min(dt, 0.1), grid, view, crowns, wind, many, splash);
  }

  private pass(dt: number, grid: IsoGrid, view: View, crowns: readonly Crown[], wind: (x: number, y: number) => WindVec, many: number, splash?: (p: Vec, tile: number) => Water | undefined) {
    const t = (this.t += dt), { live, random } = this;
    for (const c of crowns) {
      if (!c.spots.length || c.x < view.x - NEAR || c.x > view.x + view.w + NEAR || c.y < view.y - NEAR || c.y > view.y + view.h + NEAR + 90) continue;
      const w = wind(c.x, c.y);
      if (live.length < MOST && random() < shedRate(c.shed, Math.hypot(w.x, w.y)) * many * dt) this.drop(c, t);
    }
    for (let i = live.length - 1; i >= 0; i--) {
      const l = live[i], flying = l.z > 0;
      if (l.afloat) { if (!this.floats(l, dt, grid, wind)) live.splice(i, 1); continue; }
      if (!moveLeaf(l, t, dt, flying ? wind(l.x, l.y - l.z) : NONE) || l.x < view.x - GONE || l.x > view.x + view.w + GONE) { live.splice(i, 1); continue; }
      if (!flying && l.age < LIE && random() < dt * 2) { const w = wind(l.x, l.y); if (Math.hypot(w.x, w.y) > LIFTS) { l.x -= swayOf({ ...l, z: 1 }, t), (l.z = 3 + random() * 9); continue; } }
      if (flying) this.ground(l, grid, () => live.splice(i, 1), splash);
    }
  }

  private drop(c: Crown, t: number) {
    const s = c.spots[Math.floor(this.random() * c.spots.length)], [dx, dy] = turned([c.flip ? -s.x - 1 : s.x, s.y], c.turn);
    const foot = c.y - 8 + this.random() * 18, l: Blown = { x: c.x + dx, y: Math.max(c.y + dy + 8, foot), z: 0, phase: this.random() * Math.PI * 2, age: 0, on: c.z, c: s.c };
    (l.z = l.y - c.y - dy), (l.x -= swayOf(l, t)); // it starts at the very spot it left
    this.live.push(l);
  }

  /** It drifts before the wind and away from what lands near it, turns slowly, comes to rest at a shore, and goes under in the end. */
  private floats(l: Blown, dt: number, grid: IsoGrid, wind: (x: number, y: number) => WindVec): boolean {
    const v = l.afloat!, w = wind(l.x, l.y), p = this.water?.drift(l.x, l.y, l.on) ?? NONE, k = Math.min(1, dt * 1.6);
    (v.x += (w.x * 34 + p.x - v.x) * k), (v.y += (w.y * 17 + p.y - v.y) * k);
    const x = l.x + v.x * dt, y = l.y + v.y * dt;
    if (afloat(grid, x, l.y, l.on)) l.x = x; else v.x *= -0.3;
    if (afloat(grid, l.x, y, l.on)) l.y = y; else v.y *= -0.3;
    if (this.random() < dt * 0.35) this.water?.land(l.x, l.y, l.on, 2, 0.25);
    return (l.age += dt) < FLOAT + FADE;
  }

  /** The ground under it can be higher or lower than where it came from. */
  private ground(l: Blown, grid: IsoGrid, gone: () => void, splash?: (p: Vec, tile: number) => Water | undefined) {
    const at = unproject(l.x, l.y, l.on), z = surfaceZ(grid, at.x, at.y), up = z - l.on;
    if (up && tileAt(grid, Math.floor(at.x / TILE), Math.floor(at.y / TILE))) {
      // The same spot on the screen, over other ground.
      if (l.z - up < -4) return void ((l.y -= l.z), (l.z = 0), (l.age = LIE)); // against a cliff: it is gone soon
      (l.y -= up), (l.z = Math.max(0, l.z - up)), (l.on = z);
    }
    if (l.z > 0) return;
    const w = unproject(l.x, l.y, l.on), tx = Math.floor(w.x / TILE), ty = Math.floor(w.y / TILE), tile = tileAt(grid, tx, ty);
    if (!tile || isHole(tile)) gone();
    else if (tile.water && !tile.ice) { const x = l.x + swayOf({ ...l, z: 1 }, this.t); if ((this.water = splash?.({ x, y: l.y }, ty * grid.w + tx)) && afloat(grid, x, l.y, l.on)) (l.afloat = { x: 0, y: 0 }), (l.x = x); else gone(); }
    else l.x += swayOf({ ...l, z: 1 }, this.t); // it stays where it was seen to land
  }

  /** What there is to draw, back to front. */
  drawn(grid: IsoGrid, view: View): LeafDot[] {
    const out: LeafDot[] = [];
    for (const l of this.live) {
      const x = Math.round(l.x + swayOf(l, this.t)), y = Math.round(l.y - l.z), s = swing(l, this.t);
      if (x < view.x - 4 || x > view.x + view.w + 4 || y < view.y - 4 || y > view.y + view.h + 4) continue;
      const key = depthOf(l, grid), a = l.z > 0 ? 1 : Math.min(1, ((l.afloat ? FLOAT : LIE) + FADE - l.age) / FADE), turn = l.afloat ? Math.sin(l.phase + l.age * 0.5) : l.z <= 0 ? 0 : s;
      if (l.afloat) out.push({ dot: { x: x - 3, y: y - 1, w: 6, h: 3, c: DEEP, a: 0.7 * a }, key: key - 0.01 }, { dot: { x: x - 1, y: y - 1, w: 2, h: 1, c: WET, a: 0.8 * a }, key: key + 0.01 });
      for (const [dx, dy, w] of SHAPES[Math.abs(turn) < 0.6 ? 'flat' : turn > 0 ? 'right' : 'left']) out.push({ dot: { x: x + dx - 2, y: y + dy - 1, w, h: 1, c: l.c, a }, key });
    }
    return out.sort((p, q) => p.key - q.key);
  }
  /** Those in the air over water, for what it mirrors: a dot, and the row of the ground under it. */
  over(grid: IsoGrid, view: View): { dot: Dot; foot: number; z: number }[] {
    return this.live.flatMap((l) => {
      if (!(l.z > 0) || l.x < view.x || l.x > view.x + view.w || l.y < view.y || l.y - l.z > view.y + view.h) return [];
      const at = unproject(l.x, l.y, l.on);
      return tileAt(grid, Math.floor(at.x / TILE), Math.floor(at.y / TILE))?.water ? [{ dot: { x: l.x + swayOf(l, this.t) - 2, y: l.y - l.z, w: 3, h: 2, c: l.c, a: 1 }, foot: Math.round(l.y), z: l.on }] : [];
    });
  }
}

const FLOAT = 22; // s a leaf stays on the water
const DEEP = nearest(0x0c1a40), WET = nearest(0x4cb6cf);
const NONE: WindVec = { x: 0, y: 0 }, SWING = 5; // px to either side
const swayOf = (l: Leaf, t: number) => (l.z > 0 ? SWING * swing(l, t) : 0);

/** In the air it is as deep as the ground under it. On the ground it lies under everyone. */
function depthOf(l: Blown, grid: IsoGrid): number {
  const { x, y } = unproject(l.x, l.y, l.on), tx = Math.floor(x / TILE), ty = Math.floor(y / TILE), tile = tileAt(grid, tx, ty);
  if (l.z > 0 || !tile || tile.ramp || tile.ground === 'bridge') return sortKey(x, y, l.on + 0.6);
  return tile.h ? sortKey((tx + 0.5) * TILE, (ty + 0.5) * TILE, l.on - STEP) + 0.45 : LYING + x + y;
}
