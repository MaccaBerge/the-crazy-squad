// The Painterly Twilight in the level editor: the same land, plants and light as in the game, drawn by the same shaders
// (world/painterly/stage.ts) on a canvas of its own, at one px for each px of the level. It lies enlarged behind the editor's canvas, so
// the browser never copies it.

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { project, sortKey, STEP, surfaceZ, tileAt } from '../world/iso';
import { isDog, MAX_HEIGHT, type Level, type Thing } from '../world/levelFile';
import { leavesIn } from '../world/levelWeather';
import { skyOf, type Sky } from '../world/turning';
import { spotOf } from '../world/offGrid';
import { isLight, type Lamp, type LightKind } from '../world/lighting';
import { isAir, readAir, type AirKind, type AirSpot } from '../world/painterly/air';
import { effectDots, effectsOn } from '../world/painterly/effects';
import { haloOf, lampsOn, shines } from '../world/painterly/glow';
import { airSpot, glowAt, glowPower, lampsRound, PLAIN_AIR, poolsOf, sparksAt } from '../world/painterly/moment';
import { layered } from '../world/painterly/layers';
import { Leaves, shedOf, spotsOn, type Crown, type Spot } from '../world/painterly/leaves';
import { flora, isFlora, PASS, variation, type Flora, type FloraId } from '../world/painterly/pack';
import { coatOn } from '../world/painterly/coat';
import { coverOf } from '../world/painterly/cover';
import { casts, crownOf, put, stopsOf } from '../world/painterly/parts';
import { leanOf, loopStep, poseCut, POSE_PAD } from '../world/painterly/poses';
import { airAt, phaseOf, type Air } from '../world/painterly/sky';
import { FLAT, landOf, type Corners, SLOPING, spanOf, type Slab } from '../world/painterly/slabs';
import { squaresIn } from '../world/painterly/land';
import { cliffOf, wallAt } from '../world/painterly/tilesets';
import { rectAt, type Rect } from '../world/near';
import { REACH } from './nearby';
import { Places } from './places';
import type { Part } from './document';
import { Stage, type Moment, type Quad, type View } from '../world/painterly/stage';
import { disguise, riseOf } from '../world/secrets';
import { ofWind, windFrame } from '../nature/wind';
import { curtainsOf } from '../world/painterly/drops';
import { Ripples } from '../world/painterly/ripples';
import { rippling } from '../world/painterly/river';
import { findFalls } from '../world/tileLook';
import type { Art, Cut, Picture } from './art';
import { roundFoot } from '../world/painterly/turn';
import { between, whereIs, type Room } from '../world/painterly/within';
import type { Item } from './picture';

/** px round a level that its trees can reach into. */
const ROUND = 140;
/** Flat ground is under everything, small plants just over it. */
const GROUND = -4e6;

const shaped = new WeakMap<Picture, Map<string, HTMLCanvasElement>>();
const LIT = new Map([[SLOPING.W, 0.12], [SLOPING.S, 0.26], [SLOPING.E, 0.34]]);
/** A slab that isn't the whole of its picture: bent with a slope, cut beside one, or ground of a tileset that ends on this tile. The shader does the same. */
function shapedBy({ sx, sy, w, h, x, y, bend, cut, mask, ledge, tops, lit }: Slab, img: Picture): HTMLCanvasElement {
  let made = shaped.get(img);
  if (!made) shaped.set(img, (made = new Map()));
  const key = [sx, sy, w, bend, cut, mask, bend && ledge, tops, lit].join(), fray = mask && mask < 15 ? `${key},${x & 127},${y & 63}` : key, had = made.get(fray);
  if (had) return had;
  if (made.size > 4000) made.clear();
  if (tops) { const c = softly(img, sx, sy, w, h, x, y, mask, tops, lit!); made.set(fray, c); return c; }
  const lift = bend ? Math.floor(Math.min(bend[0], bend[1])) : 0, c = document.createElement('canvas'), ctx = c.getContext('2d')!;
  (c.width = w), (c.height = bend ? Math.ceil(h + Math.max(bend[2], bend[3])) - lift : h), (ctx.imageSmoothingEnabled = false);
  for (let i = 0; i < w; i++) {
    const f = (i + 0.5) / w, at = (a: number, b: number) => a + (b - a) * f;
    if (cut) { const a = Math.max(0, Math.round(at(cut[0], cut[1]))), b = Math.min(h, Math.round(at(cut[2], cut[3]))); if (b > a) ctx.drawImage(img, sx + i, sy + a, 1, b - a, i, a, 1, b - a); continue; }
    // A tile of a tileset is cut to the diamond here. The rest have it in their pictures.
    const n = i < w / 2 ? i : w - 1 - i, from = mask ? Math.floor((15 - n + 1) / 2) : 0, rows = h - 2 * from, up = bend ? at(bend[0], bend[1]) : 0, down = h + (bend ? at(bend[2], bend[3]) : 0), tall = (down - up) / h, a = Math.round(up + from * tall - lift), b = Math.round(down - from * tall - lift);
    if (rows > 0 && b > a) ctx.drawImage(img, sx + i, sy + from, 1, rows, i, a, 1, b - a);
  }
  if (mask && mask < 15) {
    const px = ctx.getImageData(0, 0, c.width, c.height), on = (k: number) => (mask >> k) & 1;
    for (let j = 0; j < c.height; j++) for (let i = 0; i < w; i++) {
      const f = (i + 0.5) / w, up = bend ? bend[0] + (bend[1] - bend[0]) * f : 0, down = h + (bend ? bend[2] + (bend[3] - bend[2]) * f : 0), v = (j + 0.5 + lift - up) / (down - up), u = f * 2 - 1, a = Math.max(0, Math.min(1, v + u / 2)), b = Math.max(0, Math.min(1, v - u / 2));
      if ((on(0) * (1 - a) + on(1) * a) * (1 - b) + (on(3) * (1 - a) + on(2) * a) * b + 0.5 * (variation((x + i) >> 2, (y + j) >> 1) / 8 - 0.44) <= 0.5) px.data[(j * w + i) * 4 + 3] = 0;
    }
    ctx.putImageData(px, 0, 0);
  }
  const dark = bend && LIT.get(ledge!);
  if (dark) (ctx.globalCompositeOperation = 'source-atop'), (ctx.fillStyle = `rgba(0,0,0,${dark})`), ctx.fillRect(0, 0, w, c.height);
  made.set(fray, c);
  return c;
}
/** A tile of soft land. Each column of its picture reaches from its far edge to its near one, and it is lit as the shader does it. */
function softly(img: Picture, sx: number, sy: number, w: number, h: number, x: number, y: number, mask: number | undefined, [a, b, c, d]: Corners, lit: Corners): HTMLCanvasElement {
  const half = w / 2, top = Math.floor(Math.min(-a, h / 2 - b, h / 2 - d, h - c)), out = document.createElement('canvas'), ctx = out.getContext('2d')!;
  (out.width = w), (out.height = Math.max(1, Math.ceil(Math.max(-a, h / 2 - b, h / 2 - d, h - c)) - top)), (ctx.imageSmoothingEnabled = false);
  for (let i = 0; i < w; i++) {
    const east = i >= half, f = (east ? w - i - 0.5 : i + 0.5) / half, side = h / 2 - (east ? b : d), from = side + (-a - side) * f, to = side + (h - c - side) * f; // f: from the side corner to the middle
    const u = (h / 2) * (1 - f), rows = h * f, p = Math.round(from) - top, q = Math.round(to) - top;
    if (q > p) ctx.drawImage(img, sx + i, sy + u + (rows > 2 ? 0.5 : 0), 1, rows > 2 ? rows - 1 : rows, i, p, 1, q - p);
  }
  const px = ctx.getImageData(0, 0, w, out.height), on = (k: number) => (mask! >> k) & 1;
  for (let i = 0; i < w; i++) {
    const east = i >= half, f = (east ? w - i - 0.5 : i + 0.5) / half, side = h / 2 - (east ? b : d), from = side + (-a - side) * f, to = side + (h - c - side) * f, beside = lit[east ? 1 : 3];
    for (let j = 0; j < out.height; j++) {
      const k = (j * w + i) * 4, v = Math.max(0, Math.min(1, (j + top + 0.5 - from) / (to - from || 1))), near = v * f, far = (1 - v) * f; // how much of the south, the north and the side corner there is in it
      if (!px.data[k + 3]) continue;
      const s = near + (east ? 1 - f : 0), t = near + (east ? 0 : 1 - f); // the spot on the tile, east and south
      if (mask && mask < 15 && (on(0) * (1 - s) + on(1) * s) * (1 - t) + (on(3) * (1 - s) + on(2) * s) * t + 0.5 * (variation((x + i) >> 2, (y + j + top) >> 1) / 8 - 0.44) <= 0.5) px.data[k + 3] = 0;
      const light = near * lit[2] + far * lit[0] + (1 - f) * beside;
      for (let n = 0; n < 3; n++) px.data[k + n] *= light;
    }
  }
  ctx.putImageData(px, 0, 0);
  return out;
}
const slabItem = (s: Slab, art: Art): Item => {
  const img = art.painterly[s.sheet];
  if (s.bend || s.cut || s.mask || s.tops) { const c = shapedBy(s, img); return { cut: { img: c, x: 0, y: 0, w: c.width, h: c.height }, x: s.x, y: Math.floor(spanOf(s)[0]), ox: 0, oy: 0, scale: 1, depth: s.depth === FLAT ? GROUND : s.depth, land: true }; }
  const cut = (tick: number): Cut => ({ img, x: s.sx + (s.steps ? ((tick + s.phase!) % s.steps) * PASS.size : 0), y: s.sy, w: s.w, h: s.h });
  return { cut: cut(0), x: s.x + (s.flip ? s.w : 0), y: s.y, ox: 0, oy: 0, scale: 1, depth: s.depth === FLAT ? GROUND : s.depth, flip: s.flip, land: true, ...(s.steps ? { frame: cut } : {}) };
};

/** One plant, stone or log, or something from the asset library. A long one comes in columns, each with a depth of its own. */
export function floraItems(l: Level, art: Art, kind: FloraId, t: Pick<Thing, 'x' | 'y' | 'dx' | 'dy' | 'flip' | 'turn'>, thing?: Thing): Item[] {
  const a = flora(kind), { x, y, z, root, parts, room } = put(l.grid, a, t), foot = a.anchor[0] + POSE_PAD, img = art.painterly.poses;
  return parts.map(({ key, from, to, down, layer }) => { const cut = poseCut(kind, 0, layer); return { cut: { img, x: cut.x + from, y: cut.y, w: to - from, h: cut.h }, x, y, ox: foot - from, oy: a.anchor[1], scale: 1, depth: key, flip: t.flip, turn: t.turn, thing, plant: a, z, root, down, from, layer, room, casts: casts(a) && layer !== 'under' }; });
}

/** Who and what stands near something one can walk into, before it, in it or behind it. The game does the same (`among` in painterlyView.ts). */
function passed(items: readonly Item[]): readonly Item[] {
  const rooms = new Map<Room, { key: number; layer?: Item['layer']; left: number; right: number }[]>();
  for (const i of items) if (i.room) { const [l, , r] = roundFoot(i), leaf = { key: i.depth, layer: i.layer, left: i.x + l, right: i.x + r }, had = rooms.get(i.room); if (had) had.push(leaf); else rooms.set(i.room, [leaf]); }
  if (!rooms.size) return items;
  return items.map((i) => {
    if (i.room || i.land || i.mark || i.depth < 0 || (!i.root && !i.thing) || (i.plant && (i.plant.layer === 'ground' || i.cut.w < i.plant.w))) return i;
    const [l, , r] = i.plant ? roundFoot(i) : [-9, 0, 9], at = i.root ?? spotOf(i.thing!);
    let { depth } = i;
    for (const [room, leaves] of rooms) depth = between(whereIs(room, at), leaves, [i.x + l, i.x + r], depth);
    return depth === i.depth ? i : { ...i, depth };
  });
}

/** The list back to front, with small plants over what they grow in front of. The items given stay as they are: the editor keeps them. */
export function inOrder(given: readonly Item[]): Item[] {
  const items = passed(given);
  const plants = items.filter((i) => i.plant), keys = layered(plants.map((i) => { const [l, , r] = roundFoot(i); return { a: i.plant!, x: i.x, y: i.y, z: i.z!, flip: i.flip, turn: i.turn, down: i.down, span: [i.x + l, i.x + r] as const, key: i.depth }; })), up = new Map(plants.map((i, n) => [i, keys[n]]));
  return items.map((i) => { const depth = up.get(i) ?? i.depth; return depth === i.depth ? i : { ...i, depth }; }).sort((a, b) => a.depth - b.depth);
}

/** A cracked wall or a false cliff, in the pictures of the cliffs. */
function wall(l: Level, art: Art, t: Thing): Item[] {
  const { grid: g } = l, tile = tileAt(g, t.x, t.y)!, { h } = tile, top = h + riseOf(g, l.things, t), items: Item[] = [], { wall: set } = cliffOf(tile.wall), own = t.y * g.w + t.x, box = { x0: t.x, y0: t.y, x1: t.x + 1, y1: t.y + 1 };
  const cut = (img: Picture, x: number, y: number): Cut => ({ img, x, y, w: 32, h: 32 });
  for (const s of landOf(g, [], new Map([[own, top]]), box)) if (s.tile !== own && (s.mask || s.sheet !== 'twilight-pass')) items.push({ ...slabItem(s, art), land: false, thing: t, z: h * STEP, depth: s.depth + 0.04 });
  for (let k = h; k < top; k++) {
    const p = project(t.x * TILE, t.y * TILE, (k + 1) * STEP), depth = sortKey((t.x + 0.5) * TILE, (t.y + 0.5) * TILE, k * STEP) + 0.04, base = { x: p.x, y: p.y, ox: 16, oy: 0, scale: 1, thing: t, z: h * STEP }, face = set ? wallAt(set, t.x, top - 1 - k, k - h) : { sx: PASS.face * 32, sy: 0 };
    items.push({ ...base, cut: cut(art.painterly['twilight-pass'], face.sx, face.sy), depth: depth + 0.002 });
    if (t.kind === 'wall') items.push({ ...base, ox: 32, cut: art.cracks, scale: 0.5, depth: depth + 0.003 });
  }
  return items;
}

/** What a thing is drawn with in this look, or undefined when it is the same in all of them. */
export function painterlyThing(l: Level, art: Art, t: Thing): Item[] | undefined {
  if (isFlora(t.kind)) return floraItems(l, art, t.kind, t, t);
  const as = disguise(t);
  if (as === 'rock' || t.kind === 'wall') return wall(l, art, t);
  if (as) return floraItems(l, art, as === 'birch' ? 'twilight-silver-birch' : 'twilight-spruce', t, t);
  const { x, y } = spotOf(t), z = surfaceZ(l.grid, x, y), p = project(x, y, z);
  if (isAir(t.kind)) { const cut = art.thing[t.kind]; return [{ cut, ...p, ox: cut.w / 2, oy: cut.h / 2, scale: 1, depth: 9e9, thing: t, z, mark: true }]; }
}

/** All the land of a level, for a picture of the whole of it. */
export const landItems = (l: Level, art: Art): Item[] => landOf(l.grid).map((s) => slabItem(s, art));

const AROUND = 256; // px: how far outside the view its pictures are ready
/** The pictures of a level near where one looks. One is made for every version of the level, and it works out no more than it is asked for. */
export class Scene {
  readonly places: Places;
  private readonly made: Map<Thing, Item[]>; // what each plant that was looked at is drawn with
  private readonly squares = new Map<number, Slab[]>();
  private box?: Rect;
  private kept: Item[] = [];
  private last?: { box: Rect; all: Item[]; kept: Item[]; of: Places }; // the last list there was, also of the version before

  /** `itemsOf`: everything drawn for one thing. `was`: the one before the last change, `part`: all of the land that the change touched. */
  constructor(readonly level: Level, private readonly art: Art, private readonly itemsOf: (t: Thing) => Item[], was?: Scene, part?: Part) {
    this.places = new Places(level, was?.places, part);
    if (!was || !part || was.level !== level || was.art !== art) { this.made = new Map(); return; }
    // What stands away from the change is drawn as it was.
    (this.made = was.made), (this.last = was.last);
    const { gone } = this.places;
    if (part.less) {
      for (const t of gone ?? []) this.made.delete(t);
      // Under a wide eraser all the rest stays as it was, and in the order it was. Only a wall or a dog may leave more behind.
      if (gone && this.last?.of === was.places && gone.every((t) => isFlora(t.kind))) {
        const out = new Set(gone), stays = (i: Item) => !i.thing || !out.has(i.thing), { box, all, kept } = this.last;
        this.last = { box, all: all.filter(stays), kept: kept.filter(stays), of: this.places };
      }
      return;
    }
    for (const t of this.made.keys()) if (t.x >= part.x0 - REACH && t.x <= part.x1 + REACH && t.y >= part.y0 - REACH && t.y <= part.y1 + REACH) this.made.delete(t);
  }
  private readonly drawn = (t: Thing): Item[] => {
    if (!isFlora(t.kind)) return this.itemsOf(t);
    let had = this.made.get(t);
    if (!had) this.made.set(t, (had = this.itemsOf(t)));
    return had;
  };

  /** The things that can be drawn in this view, back to front, without the land. The same list as long as the view keeps near. */
  items(v: View): Item[] {
    const b = this.box;
    if (!b || v.x < b.left || v.y < b.top || v.x + v.w > b.right || v.y + v.h > b.bottom) this.list(v);
    return this.kept;
  }
  private list(v: View) {
    const { last } = this, box = (this.box = last && v.x >= last.box.left && v.y >= last.box.top && v.x + v.w <= last.box.right && v.y + v.h <= last.box.bottom ? last.box : rectAt(v, AROUND));
    if (last?.of === this.places && last.box === box) return void (this.kept = last.kept);
    const all = this.places.near(box).flatMap(this.drawn);
    // Putting them in order is most of the work, and a stroke often leaves every plant as it was.
    this.kept = last && last.box === box && last.all.length === all.length && all.every((i, n) => i === last.all[n]) ? last.kept : inOrder(all);
    this.last = { box, all, kept: this.kept, of: this.places };
  }
  /** This dog looks another way, and nothing else changed: its pictures are exchanged where they are in the list. */
  again(t: Thing) {
    if (!this.last) return;
    const { all, kept, ...rest } = this.last, now = this.itemsOf(t), swap = (items: Item[]) => { let n = 0; return items.map((i) => (i.thing === t && now[n] ? { ...now[n++], depth: i.depth } : i)); };
    (this.last = { ...rest, all: swap(all), kept: swap(kept) }), (this.kept = this.last.kept);
  }
  near(r: Rect): Item[] { return inOrder(this.places.near(r).flatMap(this.drawn)); }

  /** What is drawn at one spot, land too, back to front. */
  at(p: Vec): Item[] {
    const land = squaresIn(this.level.grid, { ...p, w: 1, h: 1 }).flatMap(({ sx, sy }) => {
      const key = sy * 65536 + sx;
      let had = this.squares.get(key);
      if (!had) this.squares.set(key, (had = this.places.land.slabs(sx, sy)));
      return had.filter((s) => p.x > s.x - 4 && p.x < s.x + s.w + 4 && p.y > spanOf(s)[0] - 4 && p.y < spanOf(s)[1] + 4).map((s) => slabItem(s, this.art));
    });
    return inOrder([...land, ...this.places.near({ left: p.x, right: p.x, top: p.y, bottom: p.y }).flatMap(this.drawn)]);
  }
  /** The signs of light in the air in this view. */
  signs(r: Rect): Item[] { return this.places.airs.flatMap(this.itemsOf).filter((i) => i.x > r.left - 40 && i.x < r.right + 40 && i.y > r.top - 40 && i.y < r.bottom + 40); }
}

/** One more thing in a list that is in order. Only what stands near it is looked at. */
export function withOne(items: readonly Item[], more: readonly Item[]): Item[] {
  if (!more.length) return [...items];
  const [m] = more, close = (i: Item) => Math.abs(i.x - m.x) < 300 && Math.abs(i.y - m.y) < 300, near = inOrder([...items.filter((i) => !i.land && close(i)), ...more]), rest = items.filter((i) => i.land || !close(i)), out: Item[] = [];
  let n = 0;
  for (const i of rest) { while (n < near.length && near[n].depth < i.depth) out.push(near[n++]); out.push(i); }
  while (n < near.length) out.push(near[n++]);
  return out;
}

/** The part of a level that a canvas of this size shows, in px of the level. Far out no px are spent on the emptiness round the level. */
export function viewOf(size: { width: number; height: number }, { w, h }: { w: number; h: number }, origin: Vec, scale: number): View {
  const view: View = { x: Math.floor(-origin.x / scale), y: Math.floor(-origin.y / scale), w: Math.ceil(size.width / scale) + 1, h: Math.ceil(size.height / scale) + 1 };
  if (scale < 1) {
    const wide = (w + h) * TILE + 2 * ROUND, high = (w + h) * TILE / 2 + (MAX_HEIGHT + 1) * STEP + 2 * ROUND;
    if (wide < view.w) (view.x = -h * TILE - ROUND), (view.w = wide);
    if (high < view.h) (view.y = -(MAX_HEIGHT + 1) * STEP - ROUND), (view.h = high);
  }
  return view;
}

/** What the picture is drawn with at one moment. */
export interface Showing { lit: boolean; hour?: number; seconds: number; marks: boolean; squash: (t: Thing) => number; /** Pointed at or picked: the wind leaves it alone, so the line round it fits. */ still: (t?: Thing) => boolean; /** What is in the hand: its light, air and effects show before it is put down. */ hand?: Thing; /** What is being set. Light and air in the hand or picked can be seen at any hour. */ picked?: Thing; /** One picture that stays: no leaves in the air. */ calm?: boolean; /** The weather while it turns. Left out, it is the level's. */ sky?: Sky }

/** The same part of the picture at another step of its loop. */
const onward = (i: Item, pose: number): Cut => { const c = poseCut(i.plant!.id, pose, i.layer); return { img: i.cut.img, x: c.x + (i.from ?? 0), y: c.y, w: i.cut.w, h: c.h }; };

const CLEAR = { fog: 0.7, rays: 0.6, flies: 0.8 }; // about as at dusk
/** Light and air that is worked on, as strong as at dusk when the hour or the weather gives it less. The rest of the level stays as it is. */
export function plainly<T extends AirSpot & { out: boolean }>(air: Air, all: readonly T[]): { air: Air; zones: readonly T[] } {
  if (!all.some((z) => z.out)) return { air, zones: all };
  const now = { ...air, fog: Math.max(air.fog, 0.01), rays: Math.max(air.rays, 0.01) }; // never none, so that it can be made up for
  return { air: now, zones: all.map((z) => { const by = z.kind === 'air-mist' || z.kind === 'air-depth' ? 'fog' : z.kind === 'air-beam' || z.kind === 'air-moon' ? 'rays' : undefined; return z.out && by ? { ...z, power: z.power * Math.max(1, CLEAR[by] / now[by]) } : z; }) };
}

/** The editor's own Painterly canvas. */
export class PainterlyScreen {
  readonly canvas = document.createElement('canvas');
  readonly stage: Stage;
  private readonly textures = new WeakMap<Picture, WebGLTexture>();
  private land?: { key: string; of: Level; places: Places }; // the level that is on the graphics card
  private readonly gl: WebGLRenderingContext;
  private leaves = new Leaves();
  private rippled?: { of: string; water: Ripples }; // what falls on the water of this level
  private spots = new Map<Flora, Spot[]>(); // where leaves come off each kind of plant
  private sheet?: Picture; // the poses those were read from
  private crowned?: { of: readonly Item[]; all: Crown[] }; // worked out again only when the pictures are others
  private last = 0;
  lost = false;

  constructor(private readonly art: Art) {
    const gl = this.canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('This browser has no WebGL.');
    this.gl = gl;
    this.stage = new Stage(gl, art.painterly);
    this.canvas.addEventListener('webglcontextlost', () => { this.lost = true; });
  }

  /** Another level is shown: the leaves of the one before are gone. */
  fresh() { this.leaves = new Leaves(); }

  private texture(img: Picture) {
    let t = this.textures.get(img);
    if (!t) this.textures.set(img, (t = this.stage.texture(img)));
    return t;
  }

  /** What among these loses leaves. */
  private crowns(items: readonly Item[]): Crown[] {
    const { poses } = this.art.painterly;
    if (this.sheet !== poses) (this.sheet = poses), this.spots.clear(), (this.crowned = undefined);
    if (this.crowned?.of !== items) {
      const all = new Map<Thing, Crown>();
      for (const { plant: a, thing, x, y, z, flip, turn, alpha } of items) {
        const shed = a && thing && alpha === undefined && !all.has(thing) ? shedOf(a) : 0;
        if (!shed) continue;
        let spots = this.spots.get(a!);
        if (!spots) this.spots.set(a!, (spots = spotsOn(a!, poses)));
        all.set(thing!, { x, y, z: z!, flip, turn, shed, spots });
      }
      this.crowned = { of: items, all: [...all.values()] };
    }
    return this.crowned.all;
  }

  private quad(i: Item, cut: Cut, sy: number, bow = 0): Quad {
    const { img, x, y, w, h } = cut;
    return { tex: this.texture(img), u0: x / img.width, v0: y / img.height, u1: (x + w) / img.width, v1: (y + h) / img.height, w, h, ox: i.flip ? w - i.ox : i.ox, oy: i.oy, x: i.x, y: i.y, z: i.z ?? 0, scale: i.scale, sy, bow, flip: i.flip, turn: i.turn, alpha: i.alpha, takes: i.mark ? undefined : i.thing && isActor(i.thing) ? 'lives' : (i.plant ? shines(i.plant) : i.thing && isLight(i.thing.kind)) ? 'shines' : 'stands', cast: i.plant?.card?.shadow, crown: i.plant && crownOf(i.plant), stops: i.plant && stopsOf(i.plant) };
  }

  /** Draws the level where a canvas of this size shows it. `key` names the version of the level, `places` says where all is in it, `view` is what to paint: more than shows, if `place` shall be able to move it. */
  draw(size: { width: number; height: number }, dpr: number, l: Level, items: readonly Item[], key: string, origin: Vec, scale: number, s: Showing, places?: Places, view = viewOf(size, l.grid, origin, scale)) {
    if (this.canvas.width !== view.w || this.canvas.height !== view.h) (this.canvas.width = view.w), (this.canvas.height = view.h);
    this.compose(view, l, items, key, s, places), this.stage.finish(view, !s.lit);
    (this.view = view), this.place(dpr, origin, scale);
  }

  private view: View = { x: 0, y: 0, w: 0, h: 0 }; // what is on the canvas
  /** Whether all of this is on the canvas. */
  holds(v: View) { const { x, y, w, h } = this.view; return v.x >= x && v.y >= y && v.x + v.w <= x + w && v.y + v.h <= y + h; }
  /** Moves what was drawn to where it belongs now. The browser does it without a px being painted. */
  place(dpr: number, origin: Vec, scale: number) {
    const { view, canvas: { style } } = this;
    const k = scale / dpr, place = `translate(${(origin.x + view.x * scale) / dpr}px,${(origin.y + view.y * scale) / dpr}px)`, smooth = scale < 1 ? 'auto' : '';
    if (style.imageRendering !== smooth) style.imageRendering = smooth;
    if (style.transform !== place) style.transform = place;
    if (style.width !== `${view.w * k}px`) style.width = `${view.w * k}px`;
    if (style.height !== `${view.h * k}px`) style.height = `${view.h * k}px`;
  }

  /** The canvas was drawn on by someone else (far.ts), and covers the window. */
  covers(size: { width: number; height: number }, dpr: number) { this.view = { x: 0, y: 0, w: size.width, h: size.height }, this.place(dpr, { x: 0, y: 0 }, 1), (this.view = { x: 0, y: 0, w: 0, h: 0 }); }

  /** Paints this part of the level, one px for each px of the level. `stage.finish` puts it somewhere. */
  compose(view: View, l: Level, items: readonly Item[], key: string, s: Showing, given?: Places) {
    const { stage } = this;
    if (this.land?.key !== key || this.land.of !== l || (given && this.land.places !== given)) {
      const same = this.land?.of === l;
      (this.land = { key, of: l, places: given ?? new Places(l) }), stage.setLand(this.land.places.land, same);
    }
    const { places } = this.land;
    const sky = s.sky ?? skyOf(l.weather), { cloud } = sky, rain = s.lit ? sky.rain : 0, pool = s.lit && sky.pool > 0.02 ? sky.pool : 0;
    stage.look(view, pool, !s.calm);
    const snow = coverOf(l.weather), sheet = this.art.painterly.poses;
    if (stage.lacksCoat(this.texture(sheet), snow)) stage.wear(this.texture(sheet), coatOn(sheet as HTMLCanvasElement, (sheet as HTMLCanvasElement).getContext('2d')!), sheet.width, sheet.height);
    const { seconds: t } = s, phase = phaseOf(s.hour ?? l.light.time), wind = windFrame(t, sky.wind);
    const seen = items.filter((i) => !i.land && (s.marks || !i.mark) && i.x + (i.turn ? 260 : 140) > view.x && i.x - (i.turn ? 260 : 140) < view.x + view.w && i.y + (i.turn ? 260 : 130) > view.y && i.y - 260 < view.y + view.h);
    const quads = seen.map((i) => {
      const a = s.still(i.thing) ? undefined : i.plant, sy = i.thing ? s.squash(i.thing) : 1;
      return a?.wind ? this.quad(i, i.cut, sy, leanOf(a, wind(i.x, i.y).x, t, i)) : this.quad(i, (a?.card?.frames ?? 1) > 1 ? onward(i, loopStep(a!, t, i.root!)) : i.frame?.(Math.floor(t * 10)) ?? i.cut, sy);
    });
    // A lamp keeps its number, which its flicker goes by, whatever else is in view.
    const lamps: Lamp[] = [], own: number[] = [], round = lampsRound(view), lamp = (at: Lamp, n: number) => { if (at.x > round.left && at.x < round.right && at.y > round.top && at.y < round.bottom) lamps.push(at), own.push(n); };
    let count = 0;
    for (const o of places.lamps) {
      if (isFlora(o.kind)) { const a = flora(o.kind); for (const at of lampsOn(a, put(l.grid, a, o), o.flip, o.turn)) lamp(at, count++); continue; }
      const { x, y } = spotOf(o), z = surfaceZ(l.grid, x, y);
      lamp({ ...project(x, y, z), z, kind: o.kind as LightKind, look: o.lamp }, count++);
    }
    const effects = (s.hand && isFlora(s.hand.kind) ? [...places.effects, s.hand] : places.effects).flatMap((o) => { const a = flora(o.kind as FloraId), at = put(l.grid, a, o); return at.x > view.x - 300 && at.x < view.x + view.w + 300 && at.y > view.y - 300 && at.y < view.y + view.h + 400 ? effectsOn(a, at, o.flip, o.turn) : []; }), blows = wind(view.x + view.w / 2, view.y + view.h / 2).x;
    const spots = (s.hand && isAir(s.hand.kind) ? [...places.airs, s.hand] : places.airs).map((o) => ({ ...airSpot(l.grid, { kind: o.kind as AirKind, tx: o.x, ty: o.y, dx: o.dx, dy: o.dy }, readAir(o.kind as AirKind, o.air)), out: o === s.hand || o === s.picked })).filter((z) => Math.abs(z.x - view.x - view.w / 2) < view.w / 2 + 3 * z.radius && Math.abs(z.y - view.y - view.h / 2) < view.h / 2 + 3 * z.radius);
    const now = s.lit ? airAt(s.hour === undefined ? l.light : { ...l.light, time: s.hour }, phase, cloud) : PLAIN_AIR;
    const { air, zones } = s.lit ? plainly(now, spots) : { air: now, zones: spots };
    const flies = (z: { out: boolean }) => (z.out ? Math.max(air.flies, CLEAR.flies) : air.flies);
    // Clear water takes in what falls on it, and leaves blow between the plants, each at its own depth.
    const many = s.calm ? 0 : leavesIn(l.weather), past = t - this.last;
    let water: Ripples | undefined;
    if (!s.calm && rippling()) {
      if (this.rippled?.water.grid !== l.grid) this.rippled = { of: '', water: new Ripples(l.grid) };
      const now = this.rippled, name = `${key},${view.x},${view.y},${view.w},${view.h}`, { w, h } = l.grid, tile = (n: number, most: number) => Math.max(0, Math.min(most, Math.floor(n / TILE)));
      water = now.water;
      // Only the falls in view: a stroke may not go through a gigantic level.
      if (now.of !== name) (now.of = name), (water.curtains = curtainsOf(l.grid, findFalls(l.grid, { x0: tile(view.y + view.x / 2, w), y0: tile(view.y - (view.x + view.w) / 2, h), x1: tile(view.y + view.h + (view.x + view.w) / 2 + 9 * STEP, w), y1: tile(view.y + view.h - view.x / 2 + 9 * STEP, h) })));
    }
    water?.step(Math.max(0, Math.min(past, 0.3)), view);
    if (!s.calm) this.leaves.step(past, l.grid, view, many ? this.crowns(items) : [], wind, many, (p, tile) => (water?.land(p.x, p.y, l.grid.tiles[tile].h * STEP, 3, 0.7), water)), (this.last = t);
    const moment: Moment = { time: t, air, snow, ice: l.weather.ice, wet: s.lit ? sky.wet : 0, rain, pool, swell: s.lit ? sky.swell : 0, blow: ofWind(sky.wind, (w) => w.windBase), zones: s.lit ? zones : [], lamps: s.lit ? poolsOf(lamps, l.light, phase, t, (_, i) => own[i]) : [], glow: s.lit ? glowPower(l.light, phase) : 0, rings: [], hits: water?.take(), lean: ofWind(sky.wind, (w) => Math.cos((w.windDir * Math.PI) / 180)) };
    stage.prepare(view, moment, quads.filter((_, n) => seen[n].casts), quads.filter((_, n) => !seen[n].mark && seen[n].plant?.layer !== 'ground' && seen[n].layer !== 'under' && seen[n].alpha === undefined).concat((s.calm ? [] : [...this.leaves.over(l.grid, view), ...zones.flatMap((z) => sparksAt(z, t, flies(z)))]).map((o) => stage.above(o))));
    stage.open(view, [5 / 255, 2 / 255, 25 / 255]);
    stage.begin(view, moment);
    const all: Quad[] = [], keys: number[] = [];
    const blown = s.calm ? [] : this.leaves.drawn(l.grid, view);
    let b = 0;
    const until = (key: number) => { for (; b < blown.length && blown[b].key < key; b++) all.push(stage.dot(blown[b].dot, 'stands')), keys.push(blown[b].key); };
    seen.forEach((i, n) => { until(i.depth), all.push(quads[n]), keys.push(i.depth); });
    until(Infinity);
    stage.drawSorted(view, all, keys);
    stage.drawSprites([...effects.flatMap((e) => effectDots(e, t, blows, air.flies)), ...zones.flatMap((z) => glowAt(z, t, flies(z))), ...moment.lamps.flatMap((p, i) => (Math.abs(p.x - view.x - view.w / 2) < view.w / 2 + 20 && Math.abs(p.y - view.y - view.h / 2) < view.h / 2 + 260 ? haloOf(lamps[i], p) : []))].map((d) => stage.dot(d)));
    if (s.lit) stage.veil(view, moment, 0.75 * sky.fury, 0.35);
  }
}

export const isActor = (t: Thing) => isDog(t.kind) || t.kind === 'start';
