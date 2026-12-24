// The Painterly Twilight in the level editor: the same land, plants and light as in the game, drawn by the same shaders
// (world/painterly/stage.ts) on a canvas of its own, at one px for each px of the level. It lies enlarged behind the editor's canvas, so
// the browser never copies it.

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { project, sortKey, STEP, surfaceZ, tileAt, type IsoGrid } from '../world/iso';
import { isDog, MAX_HEIGHT, type Level, type Thing } from '../world/levelFile';
import { leavesIn, puddlesIn, steadyCloud, steadyRain, windOf } from '../world/levelWeather';
import { spotOf } from '../world/offGrid';
import { isLight, type Lamp } from '../world/lighting';
import { isAir, readAir } from '../world/painterly/air';
import { effectDots, effectsOn } from '../world/painterly/effects';
import { haloOf, lampsOn } from '../world/painterly/glow';
import { airSpot, glowAt, PLAIN_AIR, poolsOf } from '../world/painterly/moment';
import { layered } from '../world/painterly/layers';
import { Leaves, shedOf, spotsOn, type Crown, type Spot } from '../world/painterly/leaves';
import { FLORA, flora, isFlora, PASS, type Flora, type FloraId } from '../world/painterly/pack';
import { casts, put } from '../world/painterly/parts';
import { loopStep, poseCut, POSE_PAD, windPose } from '../world/painterly/poses';
import { airAt, phaseOf } from '../world/painterly/sky';
import { FLAT, landOf, type Slab } from '../world/painterly/slabs';
import { groundAt } from '../world/painterly/soil';
import { basinsOf } from '../world/painterly/puddles';
import { fullPuddles } from '../world/rain';
import { Stage, type Moment, type Quad, type View } from '../world/painterly/stage';
import { disguise, riseOf } from '../world/secrets';
import { windFrame } from '../nature/wind';
import type { Art, Cut, Picture } from './art';
import { roundFoot } from '../world/painterly/turn';
import type { Item } from './picture';

/** px round a level that its trees can reach into. */
const ROUND = 140;
/** Flat ground is under everything, small plants just over it. */
const GROUND = -4e6;

const slabItem = (s: Slab, art: Art): Item => {
  const img = art.painterly[s.sheet], cut = (tick: number): Cut => ({ img, x: s.sx + (s.steps ? ((tick + s.phase!) % s.steps) * PASS.size : 0), y: s.sy, w: s.w, h: s.h });
  return { cut: cut(0), x: s.x + (s.flip ? s.w : 0), y: s.y, ox: 0, oy: 0, scale: 1, depth: s.depth === FLAT ? GROUND : s.depth, flip: s.flip, land: true, ...(s.steps ? { frame: cut } : {}) };
};

/** One plant, stone or log, or something from the asset library. A long one comes in columns, each with a depth of its own. */
export function floraItems(l: Level, art: Art, kind: FloraId, t: Pick<Thing, 'x' | 'y' | 'dx' | 'dy' | 'flip' | 'turn'>, thing?: Thing): Item[] {
  const a = flora(kind), { x, y, z, root, parts } = put(l.grid, a, t), foot = a.anchor[0] + POSE_PAD, img = art.painterly.poses;
  return parts.map(({ key, from, to, down, layer }) => { const cut = poseCut(kind, 0, layer); return { cut: { img, x: cut.x + from, y: cut.y, w: to - from, h: cut.h }, x, y, ox: foot - from, oy: a.anchor[1], scale: 1, depth: key, flip: t.flip, turn: t.turn, thing, plant: a, z, root, down, from, layer, casts: casts(a) && layer !== 'under' }; });
}

/** The list back to front, with small plants over what they grow in front of. The items given stay as they are: the editor keeps them. */
export function inOrder(items: readonly Item[]): Item[] {
  const plants = items.filter((i) => i.plant), keys = layered(plants.map((i) => { const [l, , r] = roundFoot(i); return { a: i.plant!, x: i.x, y: i.y, z: i.z!, flip: i.flip, turn: i.turn, down: i.down, span: [i.x + l, i.x + r] as const, key: i.depth }; })), up = new Map(plants.map((i, n) => [i, keys[n]]));
  return items.map((i) => { const depth = up.get(i) ?? i.depth; return depth === i.depth ? i : { ...i, depth }; }).sort((a, b) => a.depth - b.depth);
}

/** A cracked wall or a false cliff, in the pictures of the cliffs. */
function wall(l: Level, art: Art, t: Thing): Item[] {
  const h = tileAt(l.grid, t.x, t.y)!.h, top = h + riseOf(l.grid, l.things, t), items: Item[] = [], cut = (img: Picture, x: number, y: number, w: number, tall: number): Cut => ({ img, x, y, w, h: tall });
  for (let k = h; k < top; k++) {
    const p = project(t.x * TILE, t.y * TILE, (k + 1) * STEP), depth = sortKey((t.x + 0.5) * TILE, (t.y + 0.5) * TILE, k * STEP) + 0.04, base = { x: p.x, y: p.y, ox: 16, oy: 0, scale: 1, thing: t, z: h * STEP };
    if (k === top - 1) { const g = groundAt(l.grid, t.x, t.y); items.push({ ...base, cut: cut(art.painterly[g.sheet], g.x, g.y, 32, 16), depth }); }
    items.push({ ...base, cut: cut(art.painterly['twilight-pass'], PASS.face * 32, 0, 32, 32), depth: depth + 0.002 });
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

/** A number that changes when anything the land is drawn from does. */
function landMark({ w, h, tiles, soil }: IsoGrid): number {
  let n = w * 131 + h;
  const add = (v: number) => { n = Math.imul(n ^ v, 16777619); };
  for (const t of tiles) add(t.h + (t.water ? 8 : 0) + (t.ramp === 'N' ? 16 : t.ramp ? 32 : 0) + (t.ground === 'bridge' ? 64 : 0));
  for (const s of soil ?? []) add(s + 256);
  return n;
}
let kept: { mark: number; art: Art; slabs: Slab[]; items: Item[] } | undefined; // the land worked out last: most changes leave it as it is
const landNow = (g: IsoGrid, art: Art) => { const mark = landMark(g); if (kept?.mark !== mark || kept.art !== art) { const slabs = landOf(g); kept = { mark, art, slabs, items: slabs.map((s) => slabItem(s, art)) }; } return kept; };
export const landItems = (l: Level, art: Art): Item[] => landNow(l.grid, art).items;

/** What the picture is drawn with at one moment. */
export interface Showing { lit: boolean; hour?: number; seconds: number; marks: boolean; squash: (t: Thing) => number; /** Pointed at or picked: the wind leaves it alone, so the line round it fits. */ still: (t?: Thing) => boolean }

const moves = (a: Flora) => a.wind || (a.card?.frames ?? 1) > 1;
/** The same part of the plant in another pose. */
const bent = (i: Item, pose: number): Cut => { const c = poseCut(i.plant!.id, pose, i.layer); return { img: i.cut.img, x: c.x + (i.from ?? 0), y: c.y, w: i.cut.w, h: c.h }; };

/** The editor's own Painterly canvas. */
export class PainterlyScreen {
  readonly canvas = document.createElement('canvas');
  private readonly stage: Stage;
  private readonly textures = new WeakMap<Picture, WebGLTexture>();
  private land?: string;
  private sent?: number; // the land the graphics card has
  private basins?: number; // and the land its puddles are for: worked out only when they show
  private readonly gl: WebGLRenderingContext;
  private readonly leaves = new Leaves();
  private spots = new Map<Flora, Spot[]>(); // where leaves come off each kind of plant
  private sheet?: Picture; // the poses those were read from
  private crowned?: { key: string; things: Level['things']; all: Crown[] }; // worked out again only when the level changed
  private last = 0;
  lost = false;

  constructor(private readonly art: Art) {
    const gl = this.canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('This browser has no WebGL.');
    this.gl = gl;
    this.stage = new Stage(gl, art.painterly);
    this.canvas.addEventListener('webglcontextlost', () => { this.lost = true; });
  }

  private texture(img: Picture) {
    let t = this.textures.get(img);
    if (!t) this.textures.set(img, (t = this.stage.texture(img)));
    return t;
  }

  /** What of the level loses leaves. */
  private crowns(l: Level, key: string): Crown[] {
    const { poses } = this.art.painterly;
    if (this.sheet !== poses) (this.sheet = poses), this.spots.clear(), (this.crowned = undefined);
    if (this.crowned?.key === key && this.crowned.things === l.things) return this.crowned.all;
    const all = l.things.flatMap((o): Crown[] => {
      if (!isFlora(o.kind)) return [];
      const a = flora(o.kind), shed = shedOf(a);
      if (!shed) return [];
      let spots = this.spots.get(a);
      if (!spots) this.spots.set(a, (spots = spotsOn(a, poses)));
      const { x, y, z } = put(l.grid, a, o);
      return [{ x, y, z, flip: o.flip, turn: o.turn, shed, spots }];
    });
    this.crowned = { key, things: l.things, all };
    return all;
  }

  private quad(i: Item, cut: Cut, sy: number): Quad {
    const { img, x, y, w, h } = cut;
    return { tex: this.texture(img), u0: x / img.width, v0: y / img.height, u1: (x + w) / img.width, v1: (y + h) / img.height, w, h, ox: i.flip ? w - i.ox : i.ox, oy: i.oy, x: i.x, y: i.y, z: i.z ?? 0, scale: i.scale, sy, flip: i.flip, turn: i.turn, alpha: i.alpha, cast: i.plant?.card?.shadow };
  }

  /** Draws the level where a canvas of this size shows it. `key` names the land, so it is only sent to the graphics card when it changed. */
  draw(size: { width: number; height: number }, dpr: number, l: Level, items: readonly Item[], key: string, origin: Vec, scale: number, s: Showing) {
    const { stage, gl } = this, view: View = { x: Math.floor(-origin.x / scale), y: Math.floor(-origin.y / scale), w: Math.ceil(size.width / scale) + 1, h: Math.ceil(size.height / scale) + 1 };
    // Far out, the window shows more than there is. No px are spent on the emptiness round the level.
    if (scale < 1) {
      const { w, h } = l.grid, wide = (w + h) * TILE + 2 * ROUND, high = (w + h) * TILE / 2 + (MAX_HEIGHT + 1) * STEP + 2 * ROUND;
      if (wide < view.w) (view.x = -h * TILE - ROUND), (view.w = wide);
      if (high < view.h) (view.y = -(MAX_HEIGHT + 1) * STEP - ROUND), (view.h = high);
    }
    const { x: left, y: top } = view;
    if (this.canvas.width !== view.w || this.canvas.height !== view.h) (this.canvas.width = view.w), (this.canvas.height = view.h);
    if (this.land !== key) { const { mark, slabs } = landNow(l.grid, this.art); if (this.sent !== mark) stage.setLand(slabs), (this.sent = mark); this.land = key; }
    const rain = (s.lit && steadyRain(l.weather.rain)) || 0, pool = s.lit ? puddlesIn(l.weather, fullPuddles(rain)) : 0;
    if (pool && this.basins !== this.sent) stage.setBasins(basinsOf(l.grid), l.grid), (this.basins = this.sent);
    const { seconds: t } = s, phase = phaseOf(s.hour ?? l.light.time), cloud = steadyCloud(l.weather.rain), wind = windFrame(t, windOf(l.weather));
    const seen = items.filter((i) => !i.land && (s.marks || !i.mark) && i.x + (i.turn ? 260 : 140) > view.x && i.x - (i.turn ? 260 : 140) < view.x + view.w && i.y + (i.turn ? 260 : 130) > view.y && i.y - 260 < view.y + view.h);
    const quads = seen.map((i) => this.quad(i, i.plant && moves(i.plant) && !s.still(i.thing) ? bent(i, i.plant.wind ? windPose(i.plant, wind(i.x, i.y).x * (i.flip ? -1 : 1), t, i) : loopStep(i.plant, t, i.root!)) : i.frame?.(Math.floor(t * 10)) ?? i.cut, i.thing ? s.squash(i.thing) : 1));
    const lamps = l.things.flatMap((o): Lamp[] => { if (isFlora(o.kind)) return FLORA.get(o.kind)?.card?.lights ? lampsOn(flora(o.kind), put(l.grid, flora(o.kind), o), o.flip, o.turn) : []; if (!isLight(o.kind)) return []; const { x, y } = spotOf(o), z = surfaceZ(l.grid, x, y); return [{ ...project(x, y, z), z, kind: o.kind, look: o.lamp }]; });
    const effects = l.things.flatMap((o) => (isFlora(o.kind) && FLORA.get(o.kind)?.card?.effects ? effectsOn(flora(o.kind), put(l.grid, flora(o.kind), o), o.flip, o.turn) : [])), blows = wind(view.x + view.w / 2, view.y + view.h / 2).x;
    const zones = l.things.flatMap((o) => (isAir(o.kind) ? [airSpot(l.grid, { kind: o.kind, tx: o.x, ty: o.y, dx: o.dx, dy: o.dy }, readAir(o.kind, o.air))] : []));
    const air = s.lit ? airAt(s.hour === undefined ? l.light : { ...l.light, time: s.hour }, phase, cloud) : PLAIN_AIR;
    const moment: Moment = { time: t, air, wet: rain ? 1 : 0, rain, pool, blow: windOf(l.weather).windBase, zones: s.lit ? zones : [], lamps: s.lit ? poolsOf(lamps, l.light, phase, t) : [], rings: [] };
    stage.prepare(view, moment, quads.filter((_, n) => seen[n].casts), quads.filter((_, n) => !seen[n].mark && seen[n].plant?.layer !== 'ground' && seen[n].layer !== 'under' && seen[n].alpha === undefined));
    stage.open(view, [5 / 255, 2 / 255, 25 / 255]);
    stage.begin(view, moment);
    // Leaves blow between the plants, each at its own depth.
    const many = leavesIn(l.weather), all: Quad[] = [], keys: number[] = [];
    this.leaves.step(t - this.last, l.grid, view, many ? this.crowns(l, key) : [], wind, many), (this.last = t);
    const blown = this.leaves.drawn(l.grid, view);
    let b = 0;
    const until = (key: number) => { for (; b < blown.length && blown[b].key < key; b++) all.push(stage.dot(blown[b].dot)), keys.push(blown[b].key); };
    seen.forEach((i, n) => { until(i.depth), all.push(quads[n]), keys.push(i.depth); });
    until(Infinity);
    stage.drawSorted(view, all, keys);
    stage.drawSprites([...effects.flatMap((e) => effectDots(e, t, blows, air.flies)), ...zones.flatMap((z) => glowAt(z, t, air.flies)), ...moment.lamps.flatMap((p, i) => haloOf(lamps[i], p))].map((d) => stage.dot(d)));
    gl.viewport(0, 0, view.w, view.h);
    stage.finish({ ...view }, !s.lit);
    const k = scale / dpr, place = `translate(${(origin.x + left * scale) / dpr}px,${(origin.y + top * scale) / dpr}px)`, { style } = this.canvas;
    const smooth = scale < 1 ? 'auto' : '';
    if (style.imageRendering !== smooth) style.imageRendering = smooth;
    if (style.transform !== place) style.transform = place;
    if (style.width !== `${view.w * k}px`) style.width = `${view.w * k}px`;
    if (style.height !== `${view.h * k}px`) style.height = `${view.h * k}px`;
  }
}

export const isActor = (t: Thing) => isDog(t.kind) || t.kind === 'start';
