// A Painterly Twilight level in the game. It does for LevelScene what IsoView does for the older looks, with the same public
// face. The land, the plants and the air are drawn by painterly/stage.ts, which the level editor uses too, in between
// Phaser's own sprites: an `Extern` for every stretch of the draw order that no sprite interrupts.

import * as Phaser from 'phaser';
import type { AnimsFile } from '../art/sprites';
import { inArc, type Swing } from '../combat/swing';
import type { Vec } from '../movement';
import { AURA, springStep } from '../nature/grass';
import type { WindParams } from '../nature/weather';
import { ofWind, windFrame } from '../nature/wind';
import { sfx } from '../audio/sound';
import { aliveMode, readyAlive, Squad64 } from '../fx/squad64';
import { probe } from '../valleyPerf';
import { TILE } from './constants';
import { isHole, moveTrunks, project, sortKey, STEP, surfaceZ, tileAt, unproject, type IsoGrid, type Trunk } from './iso';
import type { IsoLevel } from './isoTestLevel';
import { addLight } from './lamps';
import { FLAMES } from './lightArt';
import { DEFAULT_LIGHT, lampNumbers, moodSky, multiply, phaseAt, type Lamp, type LevelLight } from './lighting';
import { DEFAULT_SKY, leavesIn, puddlesIn, steadyCloud, swollen, type LevelWeather } from './levelWeather';
import { fillPuddles, fullPuddles, rainfall, wetGround } from './rain';
import { RUSH, toward } from './turning';
import { CHEST, CRACKS, paintChest, paintCracks, paintRubble } from './secretArt';
import { middleOf, type SecretSpot } from './secrets';
import { pressure } from './tallGrass';
import { daySeconds, ValleyClock } from './valleyClock';
import { FLY, pieceAt, piecesOf, SLIDE, type Piece } from './painterly/actions';
import type { AirSpot } from './painterly/air';
import { Drops, fallMist } from './painterly/drops';
import { effectDots, effectsOn, REACH, type Placed } from './painterly/effects';
import { haloOf, lampsOn, shines } from './painterly/glow';
import { airSpot, glowAt, glowPower, lampsRound, PLAIN_AIR, poolsOf, sparksAt, tintOn } from './painterly/moment';
import { layered } from './painterly/layers';
import { Leaves, shedOf, spotsOn, type Crown, type LeafDot, type Spot } from './painterly/leaves';
import { andLater, flora, FLORA_IDS, INK, type Flora, type FloraId } from './painterly/pack';
import type { Layer } from '../library/mask';
import { coatOn } from './painterly/coat';
import { BUILDS, coverOf, partOf, snowsAt } from './painterly/cover';
import { casts, crownOf, put, SMALL, stopsOf } from './painterly/parts';
import { snowyLevel, Tracks } from './painterly/tracks';
import { hasSnow } from './snow';
import { trunksOf, type Planted } from './painterly/place';
import { BIRD_KINDS, Birds, birdArt, topsOf, type Around, type Perch, type Seen } from './painterly/birds';
import { Fish, FISH_SHEET, fishArt, paintFish } from './painterly/fish';
import { BIRD_CELL, BIRD_SHEET, paintBirds } from './painterly/birdSheet';
import { between, sizeOf, whereIs, type Room } from './painterly/within';
import { Land } from './painterly/land';
import { Near, rectAt, type Rect } from './near';
import { boxOf, framed, turned } from './painterly/turn';
import { layerAt, layOut, leanOf, loopStep, paintPoses, poseCut, POSE_PAD, POSE_SHEET, yields } from './painterly/poses';
import { GUST, gustLines } from './painterly/gusts';
import { airAt } from './painterly/sky';
import { FLAT } from './painterly/slabs';
import { withTilesets } from './painterly/tilesetArt';
import { Stage, type Moment, type PoolOfLight, type Quad, type View } from './painterly/stage';

const FADED = 0.4; // what hides the active character goes this see-through
const STANDING = 10, KEY_SCALE = 1e-6; // as in IsoView; small plants lie just over flat ground
const LOW = 5; // depth of those small plants; what lies on flat ground has depth 1
const BODY = 9, TALL = 30; // px: half as wide as the squad and the dogs are, and how high they reach
const SWAY = 0.12; // s between two looks at a light wind. A storm needs more

/** How deep a sort key of the land is in Phaser's display list. */
const depthOfKey = (k: number) => (k === FLAT ? 0 : k < SMALL / 2 ? LOW + (k - SMALL) * KEY_SCALE : STANDING + k * KEY_SCALE);
const keyOfDepth = (d: number) => (d < LOW - 1 ? SMALL * 2 : d < STANDING - 1 ? SMALL + (d - LOW) / KEY_SCALE : (d - STANDING) / KEY_SCALE);

interface Sprig { a: Flora; key: number; /** Of two as deep, the one that was made first is behind. */ n: number; layer?: Layer; root: Vec & { z: number }; quad: Quad; from: number; to: number; down: number; /** Px from its foot to the left and the right edge of this part. */ span: readonly [number, number]; flip: boolean; pose: number; wind: number; push: number; v: number; target: number; box: { left: number; top: number; right: number; bottom: number }; under?: ReadonlySet<number> }
/** Something one can walk into, with all the parts of its picture. */
interface Inn { room: Room; sprigs: Sprig[]; box: Rect }
/** Everything that belongs to one plant or prop of the level. */
interface Grown { sprigs: Sprig[]; inn?: Inn; trunks: Trunk[]; lamps: Lamp[]; effects: Placed[]; crowns: Crown[] }
type Body = Phaser.GameObjects.Sprite | Phaser.GameObjects.Image;
const behind = (a: Sprig, b: Sprig) => a.key - b.key || a.n - b.n;
const meets = (a: Rect, b: Rect) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

const halved = (from: HTMLCanvasElement) => { const c = document.createElement('canvas'), ctx = c.getContext('2d')!; (c.width = from.width / 2), (c.height = from.height / 2), (ctx.imageSmoothingEnabled = false), ctx.drawImage(from, 0, 0, c.width, c.height); return c; };

const asGrown = ({ a, key, quad: { x, y, turn }, root: { z }, flip, down, span: [l, r] }: Sprig) => ({ a, key, x, y, z, flip, turn, down, span: [x + l, x + r] as const });

export class PainterlyView {
  readonly grid: IsoGrid;
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly trunks: Trunk[] = [];
  readonly casters = new Map<Body, number>();
  private readonly tracks: Tracks;
  /** The snow feet walk in, when the level has any. */
  get snow(): Tracks | undefined { return snowyLevel(this.weather.most(), this.painted) ? this.tracks : undefined; }
  private readonly painted: boolean; // snow was painted somewhere
  private coat!: () => Uint8Array; // where it settles on the plants
  readonly water: { ice: Drops['ice'] };
  readonly weather: ReturnType<PainterlyView['makeWeather']>;
  readonly grass: { disturb: (pos: Vec, width: number, strength: number, swing?: Swing, facing?: Vec) => void; step: (dt: number, wind?: WindParams) => void; readonly awakeCount: number };
  /** The bigger picture some attacks are drawn with, over the character's own. */
  also?: Phaser.GameObjects.Sprite;
  private readonly inUse: Flora[];
  private readonly origin: Vec;
  private readonly size: { w: number; h: number };
  private readonly footprint: Phaser.GameObjects.Graphics;
  private stage!: Stage;
  private poses!: WebGLTexture;
  private contact!: WebGLTexture;
  private cracks!: WebGLTexture;
  private readonly sprigs = new Near<Sprig>(); // by where they are, so a frame only looks at those near the view
  private readonly inns = new Near<Inn>();
  private made: Sprig[] = [];
  private count = 0;
  private readonly dim = new Set<Sprig>(); // see-through now
  private readonly covers: Sprig[] = []; // the trees of hidden paths
  private readonly byTile = new Map<number, Sprig[]>();
  private readonly awake = new Set<Sprig>();
  private readonly blocks = new Map<number, number>(); // tile → how high a cracked wall or a false cliff reaches
  private readonly walls = new Map<number, { spot: SecretSpot; stage: number }>();
  private readonly chests = new Map<number, Phaser.GameObjects.Image>();
  private readonly secret = new Map<number, ReadonlySet<number>>(); // a tile of a false cliff → all the tiles of that path
  private readonly faded = new Map<number, number>(); // land that is see-through now
  private readonly lamps = new Near<Lamp>();
  private readonly lampOf = new Map<Lamp, number>(); // each flickers in its own time
  private readonly zones: AirSpot[];
  private readonly effects: Placed[] = [];
  private readonly crowns = new Near<Crown>(); // what loses leaves
  private readonly spots = new Map<FloraId, Spot[]>(); // and where they come off
  private readonly leaves = new Leaves();
  private blown: LeafDot[] = [];
  private readonly birds = new Birds();
  private readonly fish: Fish;
  private birdTex!: WebGLTexture;
  private fishTex!: WebGLTexture;
  private readonly tops = new Map<FloraId, Vec[]>(); // where birds can sit on it
  private readonly grown: Grown[] = []; // in the order of the level's list
  private readonly slides = new Map<Sprig, { x: number; y: number; dx: number; dy: number; t: number }>(); // pushed, and still on the way
  private readonly pieces: { p: Piece; q: Quad; foot: readonly number[]; x: number; y: number; flip: boolean; t: number }[] = []; // of what broke
  private readonly loops = new Set<Sprig>();
  private readonly drops: Drops;
  private ground!: Land;
  private readonly layers: { extern: Phaser.GameObjects.Extern; from: number; to: number; last: boolean }[] = [];
  private readonly over: Phaser.GameObjects.Extern;
  private standing: { list: Quad[]; keys: number[] } = { list: [], keys: [] };
  private flying: Quad[] = [];
  private above: Quad[] = []; // what flies over water, mirrored in it
  private moment: Moment = { time: 0, air: PLAIN_AIR, wet: 0, rain: 0, pool: 0, blow: 0, zones: [], lamps: [], glow: 0, rings: [] };
  private readonly tinted = new WeakMap<Body, { own: number; now: number }>(); // the tint someone has for a reason of its own, and with the light on it
  private casting: Quad[] = [];
  private mirrored: Quad[] = [];
  private ready = false; // whether this frame's shadows are drawn
  private view: View = { x: 0, y: 0, w: 1, h: 1 };
  private pos: Vec = { x: 0, y: 0 };
  private squad?: Squad64;
  private alive = 0; // how people are blended in
  private time = 0;
  private nextSway = 0;

  private at(x: number, y: number, z = 0): Vec { const p = project(x, y, z); return { x: p.x + this.origin.x, y: p.y + this.origin.y }; }
  private depthOf(x: number, y: number, z: number) { return STANDING + sortKey(x, y, z) * KEY_SCALE; }

  constructor(private readonly scene: Phaser.Scene, level: IsoLevel) {
    const { grid } = level, { w, h } = grid;
    this.grid = grid;
    (this.painted = hasSnow(grid)), (this.tracks = new Tracks(grid, () => this.weather.cover()));
    const top = grid.tiles.reduce((n, t) => Math.max(n, t.h), 0) * STEP + 160; // room above the highest tile, so the camera can centre on it
    this.origin = { x: h * TILE, y: top };
    this.size = { w: (w + h) * TILE, h: (w + h) * TILE / 2 + top + 16 };
    scene.cameras.main.setBackgroundColor(INK).setBounds(0, 0, this.size.w, this.size.h);
    const kinds = andLater([...FLORA_IDS, ...(level.flora ?? []).map((f) => f.kind)]);
    layOut(kinds), (this.inUse = [...kinds].map(flora));
    this.textures();
    const secrets = level.secrets ?? [];
    for (const f of level.flora ?? []) this.grown.push(this.grow(f.kind, f));
    this.secrets(secrets);
    for (const l of level.lights ?? []) {
      const x = (l.tx + 0.5) * TILE, y = (l.ty + 0.5) * TILE, z = surfaceZ(grid, x, y), at = this.at(x, y, z), parts = addLight(scene, l.kind, at, this.projectFeet({ x, y }, z - 0.5).depth, z, l.look?.colour);
      const flame = parts.flame(), n = this.lamps.size;
      let burn = n * 3;
      scene.time.addEvent({ delay: 100, loop: true, callback: () => flame.setFrame(1 + ++burn % FLAMES).setVisible(this.weather.light.lamps !== 'off') });
      this.casters.set(parts.body, z);
      this.shine({ ...project(x, y, z), z, kind: l.kind, look: l.look });
      this.trunks.push({ x, y, z });
    }
    for (const s of this.made) this.pass(s);
    layered(this.made.map(asGrown)).forEach((key, i) => { this.made[i].key = key; });
    for (const s of this.made) this.settle(s);
    this.made = [];
    this.drops = new Drops(grid);
    this.fish = new Fish(grid);
    this.water = { ice: (pos, z) => { this.drops.ice(pos, z), this.fish.scare(pos); } };
    this.zones = [...(level.air ?? []).map((a) => airSpot(grid, a, a.look)), ...this.drops.curtains.map(fallMist)];
    this.weather = this.makeWeather({ ...(level.light ?? DEFAULT_LIGHT) }, level.weather ?? DEFAULT_SKY);
    this.grass = this.makeGrass();
    this.ground = new Land(grid, this.blocks);
    this.stage.setLand(this.ground);
    this.layer(), (this.over = this.extern(() => this.drawOver()).setDepth(23));
    this.footprint = scene.add.graphics().setDepth(100).setVisible(false);
    this.sprite = scene.add.sprite(0, 0, '__DEFAULT').setVertexRoundMode('full');
    // Everyone has moved by then, and Phaser has not sorted its list yet.
    const compose = () => this.compose(), rebuild = () => {
      this.textures(), this.stage.setLand(this.ground);
      for (const g of this.grown) for (const s of g.sprigs) s.quad.tex = this.poses;
      for (const s of this.covers) s.quad.tex = this.poses;
      this.outside(() => { for (const [id, a] of this.faded) this.stage.fade(id, a); });
    };
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, compose);
    scene.game.renderer.on(Phaser.Renderer.Events.RESTORE_WEBGL, rebuild);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.events.off(Phaser.Scenes.Events.POST_UPDATE, compose);
      scene.game.renderer.off(Phaser.Renderer.Events.RESTORE_WEBGL, rebuild);
      this.outside(() => this.stage.destroy());
    });
  }

  // ---------- what it draws with ----------

  private get renderer() { return this.scene.game.renderer as Phaser.Renderer.WebGL.WebGLRenderer; }
  /** Does something with WebGL behind Phaser's back, and then tells it that nothing is as it left it. */
  private outside(work: () => void) {
    const { renderer } = this;
    if (!renderer.gl || renderer.contextLost) return;
    renderer.renderNodes.startStandAloneRender();
    renderer.glWrapper.updateVAO({ vao: null } as never);
    work();
    renderer.glWrapper.update(renderer.glWrapper.state, true);
    renderer.glTextureUnits.unbindAllUnits();
  }
  private textures() {
    const picture = (n: string) => this.scene.textures.get('painterly:' + n).getSourceImage() as HTMLImageElement;
    const canvas = (w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); (c.width = w), (c.height = h), paint(c.getContext('2d')!); return c; };
    const art = (id: FloraId) => { const key = 'painterly:' + id; return this.scene.textures.exists(key) ? this.scene.textures.get(key).getSourceImage() as HTMLImageElement : undefined; };
    this.outside(() => {
      this.stage = new Stage(this.renderer.gl!, { 'terrain-0': picture('terrain-0'), 'terrain-1': picture('terrain-1'), 'twilight-pass': withTilesets(picture('twilight-pass'), (s) => (this.scene.textures.exists('painterly:set:' + s.id) ? picture('set:' + s.id) : undefined)), water: picture('water') });
      const paint = () => canvas(POSE_SHEET.w, POSE_SHEET.h, (ctx) => paintPoses(ctx, { trees: picture('trees'), props: picture('props'), details: picture('details') }, art)), poses = paint();
      this.stage.tracks = this.tracks;
      this.coat = () => { const c = paint(); return coatOn(c, c.getContext('2d')!); }; // painted again when it is asked for: most levels have no snow, and the sheet is large
      this.poses = this.stage.texture(poses);
      if (!this.spots.size) for (const a of this.inUse) if (shedOf(a)) this.spots.set(a.id, spotsOn(a, poses));
      this.birdTex = this.stage.texture(canvas(BIRD_SHEET.w, BIRD_SHEET.h, (ctx) => paintBirds(ctx, (k) => art(birdArt(k)))));
      this.fishTex = this.stage.texture(canvas(FISH_SHEET.w, FISH_SHEET.h, (ctx) => paintFish(ctx, (k) => art(fishArt(k)))));
      if (!this.tops.size) this.findTops(poses);
      this.contact = this.stage.texture(canvas(18, 6, (ctx) => { ctx.fillStyle = '#070e28'; for (let y = 0; y < 6; y++) { const w = Math.round(9 * Math.sqrt(1 - ((y - 2.5) / 3) ** 2)); ctx.fillRect(9 - w, y, 2 * w, 1); } }));
      this.cracks = this.stage.texture(halved(paintCracks()));
    });
  }
  private plant(id: FloraId, t: Planted, under?: ReadonlySet<number>) {
    const a = flora(id), { x, y, z, root, parts, room } = put(this.grid, a, t), flip = !!t.flip, turn = t.turn || undefined, [l, up, r, low] = boxOf(framed(a, flip), turn);
    const box = { left: x + l, right: x + r, top: y + up, bottom: y + low };
    const made: Sprig[] = [];
    for (const { key, from, to, ox, down, layer } of parts) {
      const [from_, , to_] = boxOf([-ox, -a.anchor[1], to - from - ox, a.h - a.anchor[1]], turn);
      const s: Sprig = { a, key, n: this.count++, layer, span: [from_, to_], root: { ...root, z }, from, to, down, flip, pose: NaN, wind: 0, push: 0, v: 0, target: 0, under, box, quad: { tex: this.poses, u0: 0, v0: 0, u1: 0, v1: 0, w: to - from, h: a.h, ox, oy: a.anchor[1], x, y, z, flip, turn, alpha: 1, crown: crownOf(a), stops: from ? undefined : stopsOf(a), takes: shines(a) ? 'shines' : 'stands', cast: a.card?.shadow } };
      this.bend(s, 0);
      made.push(s);
    }
    this.made.push(...made);
    if (under) this.covers.push(...made);
    if (room) { const inn: Inn = { room, sprigs: made, box }; this.inns.add(inn, box); return { sprigs: made, inn }; }
    return { sprigs: made };
  }
  /** What someone or something at that place on the ground is drawn after and before, near what one can walk into. `span`: what it takes up from left to right. */
  private among(at: Vec, box: Rect, span: readonly [number, number], key: number, own?: readonly Sprig[]) {
    if (this.inns.size) for (const { room, sprigs } of this.inns.in(box)) if (sprigs !== own) key = between(whereIs(room, at), sprigs.map((s) => ({ key: s.key, layer: s.layer, left: s.quad.x + s.span[0], right: s.quad.x + s.span[1] })), span, key);
    return key;
  }
  /** A tree, a crate and the like: before, in or behind what one can walk into. Long things have a depth for each part already. */
  private pass(s: Sprig) {
    if (s.a.layer === 'ground' || s.from || s.a.card?.floor || s.to < s.a.w + 2 * POSE_PAD) return;
    s.key = this.among(s.root, s.box, [s.box.left, s.box.right], s.key);
  }
  /** One more light. */
  private shine(l: Lamp) { const { reach } = lampNumbers(l); this.lampOf.set(l, this.lampOf.size), this.lamps.add(l, { left: l.x - reach, right: l.x + reach, top: l.y - reach, bottom: l.y + reach }); }
  /** Something of the level's list, with what it blocks, its lights and what rises from it. */
  private grow(id: FloraId, t: Planted): Grown {
    const a = flora(id), at = put(this.grid, a, t), g: Grown = { ...this.plant(id, t), trunks: trunksOf(this.grid, id, t), lamps: a.card ? lampsOn(a, at, t.flip, t.turn) : [], effects: a.card ? effectsOn(a, at, t.flip, t.turn) : [], crowns: this.spots.has(id) ? [{ x: at.x, y: at.y, z: at.z, flip: t.flip, turn: t.turn, shed: shedOf(a), spots: this.spots.get(id)! }] : [] };
    this.trunks.push(...g.trunks), g.lamps.forEach((l) => this.shine(l)), this.effects.push(...g.effects);
    for (const c of g.crowns) this.crowns.add(c, { left: c.x, right: c.x, top: c.y, bottom: c.y });
    return g;
  }
  private tileOf(s: Sprig) { return Math.floor(s.root.y / TILE) * this.grid.w + Math.floor(s.root.x / TILE); }
  /** Feet find it by its tile, when it gives way to them, and a loop plays. */
  private settle(s: Sprig) {
    this.sprigs.add(s, s.box);
    if ((s.a.card?.frames ?? 1) > 1) this.loops.add(s);
    if (!yields(s.a)) return;
    const k = this.tileOf(s), on = this.byTile.get(k);
    if (on) on.push(s); else this.byTile.set(k, [s]);
  }

  // ---------- what the squad does with things ----------

  /** Number `i` of the level's list is this now, and stands here. Without `now` it is gone. `slides`: it moves there from where it was. */
  change(i: number, now: FloraId | undefined, t: Planted, slides = false) {
    const old = this.grown[i], gone = new Set(old.sprigs), from = old.sprigs[0]?.quad, drop = <T,>(all: T[], out: readonly T[]) => { for (const x of out) { const k = all.indexOf(x); if (k >= 0) all.splice(k, 1); } };
    drop(this.effects, old.effects), this.birds.shake(gone);
    for (const l of old.lamps) this.lamps.delete(l);
    for (const c of old.crowns) this.crowns.delete(c);
    if (old.inn) this.inns.delete(old.inn);
    for (const s of gone) {
      this.sprigs.delete(s), this.loops.delete(s), this.awake.delete(s), this.slides.delete(s), this.dim.delete(s);
      const k = this.tileOf(s), on = this.byTile.get(k);
      if (on) this.byTile.set(k, on.filter((o) => o !== s));
    }
    drop(this.trunks, old.trunks);
    this.made = [];
    const next = (this.grown[i] = now ? this.grow(now, t) : { sprigs: [], trunks: [], lamps: [], effects: [], crowns: [] });
    this.made = [];
    moveTrunks(this.trunks, old.trunks, next.trunks);
    for (const s of next.sprigs) this.pass(s);
    // Its place in the drawing order goes by what stands near it.
    const near = [...new Set(next.sprigs.flatMap((o) => this.sprigs.in(o.box)))].sort(behind).concat(next.sprigs);
    layered(near.map(asGrown)).forEach((key, k) => { if (next.sprigs.includes(near[k])) near[k].key = key; });
    for (const s of next.sprigs) this.settle(s);
    if (slides && from) for (const s of next.sprigs) { const { x, y } = s.quad; this.slides.set(s, { x, y, dx: from.x - x, dy: from.y - y, t: 0 }), (s.quad.x = from.x), (s.quad.y = from.y); }
  }
  /** A few of the colours it is drawn in, for what flies off it. */
  coloursOf(id: FloraId): number[] {
    const old = this.shades.get(id);
    if (old) return old;
    const a = flora(id), key = 'painterly:' + (a.sheet === 'library' ? id : a.sheet), out: number[] = [];
    if (this.scene.textures.exists(key)) {
      const c = document.createElement('canvas'), ctx = c.getContext('2d')!, [l, t, r, b] = a.bounds;
      (c.width = r - l), (c.height = b - t), ctx.drawImage(this.scene.textures.get(key).getSourceImage() as HTMLImageElement, a.sx + l, a.sy + t, c.width, c.height, 0, 0, c.width, c.height);
      const px = ctx.getImageData(0, 0, c.width, c.height).data, count = new Map<number, number>();
      for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 200) { const n = (px[i] << 16) | (px[i + 1] << 8) | px[i + 2]; count.set(n, (count.get(n) ?? 0) + 1); }
      out.push(...[...count].sort((p, q) => q[1] - p[1]).slice(0, 4).map(([n]) => n));
    }
    this.shades.set(id, out);
    return out;
  }
  private readonly shades = new Map<FloraId, number[]>();
  /** Its picture flies apart. Call it before `change`. */
  shatter(i: number) {
    for (const s of this.grown[i].sprigs.slice(0, 1)) {
      const { a, quad: q, flip } = s, c = poseCut(a.id, 0);
      for (const p of piecesOf(a)) this.pieces.push({ p, foot: a.anchor, x: q.x, y: q.y, flip, t: 0, q: { ...q, u0: (c.x + POSE_PAD + p.x) / POSE_SHEET.w, v0: (c.y + p.y) / POSE_SHEET.h, u1: (c.x + POSE_PAD + p.x + p.w) / POSE_SHEET.w, v1: (c.y + p.y + p.h) / POSE_SHEET.h, w: p.w, h: p.h, ox: 0, oy: 0, cast: undefined } });
    }
  }
  /** What moves by itself: things on their way, and pieces in the air. */
  private act(dt: number) {
    for (const [s, w] of this.slides) {
      const k = Math.min(1, (w.t += dt) / SLIDE), left = (1 - k) ** 2;
      (s.quad.x = Math.round(w.x + w.dx * left)), (s.quad.y = Math.round(w.y + w.dy * left));
      if (k >= 1) this.slides.delete(s);
    }
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const o = this.pieces[i], [fx, fy] = o.foot, at = pieceAt(o.p, (o.t += dt));
      if (o.t >= FLY) { this.pieces.splice(i, 1); continue; }
      const [dx, dy] = turned([o.flip ? fx - o.p.x - o.p.w : o.p.x - fx, o.p.y - fy], o.q.turn), gone = at.x - o.p.x; // from where it is on the turned picture, it falls straight down
      (o.q.x = Math.round(o.x + dx + (o.flip ? -gone : gone))), (o.q.y = Math.round(o.y + dy + at.y - o.p.y)), (o.q.alpha = at.a);
    }
  }
  /** Shows it at that step of its loop. */
  private bend(s: Sprig, pose: number) {
    if (pose === s.pose) return;
    const c = poseCut(s.a.id, (s.pose = pose), s.layer), q = s.quad;
    (q.u0 = (c.x + s.from) / POSE_SHEET.w), (q.v0 = c.y / POSE_SHEET.h), (q.u1 = (c.x + s.to) / POSE_SHEET.w), (q.v1 = (c.y + c.h) / POSE_SHEET.h);
  }

  // ---------- birds and fish ----------

  /** Where birds can sit on what stands in this level, from its pictures. */
  private findTops(poses: HTMLCanvasElement) {
    const ctx = poses.getContext('2d', { willReadFrequently: true })!;
    for (const a of this.inUse) {
      if (a.layer === 'ground' || a.category === 'detail') continue;
      const c = poseCut(a.id), px = ctx.getImageData(c.x + POSE_PAD, c.y, a.w, a.h).data, tops = topsOf(a, (x, y) => px[(y * a.w + x) * 4 + 3] > 200);
      if (tops.length) this.tops.set(a.id, tops);
    }
  }
  /** Somewhere to sit in that part of the picture. */
  private readonly perch: Around['perch'] = (r, ground) => {
    const { grid } = this, any = <T,>(all: readonly T[]) => all[Math.floor(Math.random() * all.length)];
    if (ground) {
      const x = r.left + Math.random() * (r.right - r.left), y = r.top + Math.random() * (r.bottom - r.top);
      for (let h = 0; h < 5; h++) { // the same spot on the screen can be ground of any height
        const root = unproject(x, y, h * STEP), tx = Math.floor(root.x / TILE), ty = Math.floor(root.y / TILE), t = tileAt(grid, tx, ty);
        if (!t || t.h !== h || t.water || t.ramp || isHole(t) || this.blocks.has(ty * grid.w + tx)) continue;
        if (this.sprigs.in({ left: x - 10, right: x + 10, top: y - 6, bottom: y + 24 }).some((s) => s.a.layer !== 'ground')) return; // it would sit in a trunk, or unseen behind a tree
        return { x, y, up: 0, key: sortKey(root.x, root.y, h * STEP + 0.5), root };
      }
      return;
    }
    const s = any(this.sprigs.in(r).filter((s) => this.tops.has(s.a.id) && s.layer !== 'under' && !this.slides.has(s))), top = s && any(this.tops.get(s.a.id)!), px = top && top.x + s.a.anchor[0] + POSE_PAD;
    if (!s || !top || px! < s.from || px! >= s.to) return;
    const [dx, dy] = turned([s.flip ? -top.x - 1 : top.x, top.y], s.quad.turn), { quad: q } = s;
    if (q.x + dx < r.left || q.x + dx > r.right || q.y + dy < r.top || q.y + dy > r.bottom || dy > -12) return;
    return { x: q.x + dx, y: q.y, up: -dy, key: s.key + 0.002, root: s.root, of: s, sway: () => (q.bow ?? 0) * (dy / q.oy) ** 2, alpha: () => q.alpha ?? 1 };
  };
  /** How loud the water of a tile runs: a pond only laps. */
  private readonly runs = (x: number, y: number): number => { const { flow } = this.stage, k = 4 * (y * this.grid.w + x); return flow ? (Math.min(191, flow[k + 2]) * Math.min(170, flow[k + 4 * this.grid.w * this.grid.h])) / 32470 : 1; };
  /** Which way the river runs there, for the fish. */
  private readonly current = (x: number, y: number): Vec | undefined => { const { flow } = this.stage, k = 4 * (Math.floor(y / TILE) * this.grid.w + Math.floor(x / TILE)); return flow?.[k + 2] ? { x: ((flow[k] - 128) * flow[k + 2]) / 32385, y: ((flow[k + 1] - 128) * flow[k + 2]) / 32385 } : undefined; };
  /** Every frame: the birds and the fish live on. `danger`: how things stand for the squad, in world px. */
  wildlife(dt: number, danger: Pick<Around, 'hush' | 'running' | 'dogs'>, heard: boolean) {
    const v = this.seen(0), { rain, gust, night } = this.weather.air();
    for (const { what, at } of this.birds.step(dt, { ...danger, view: rectAt(v), night, rough: Math.max(rain * 1.4, (gust - 0.6) * 2.5), squad: this.pos, perch: this.perch }))
      if (heard) sfx(this.scene, what === 'wings' ? what : `bird-${what}`, { x: at.x + this.origin.x, y: at.y + this.origin.y });
    if (!this.stage.charted) return; // which fish come depends on where the rivers run
    for (const r of this.fish.step(dt, { ...danger, view: v, squad: this.pos, current: this.current })) {
      this.drops.fish(r);
      if (r.big && heard) sfx(this.scene, 'step-wet', this.at(r.x, r.y, r.z));
    }
  }
  private birdQuad({ kind, pose, x, y, flip, alpha }: Seen): Quad {
    const { w, h, foot } = BIRD_CELL, u = pose * w, v = BIRD_KINDS.indexOf(kind) * h;
    return { tex: this.birdTex, u0: u / BIRD_SHEET.w, v0: v / BIRD_SHEET.h, u1: (u + w) / BIRD_SHEET.w, v1: (v + h) / BIRD_SHEET.h, w, h, ox: foot[0], oy: foot[1], x, y, z: 0, flip, alpha, takes: 'stands' };
  }

  // ---------- secrets ----------

  private secrets(spots: readonly SecretSpot[]) {
    const { scene, grid } = this, { textures } = scene;
    if (!textures.exists('painterly-chest')) {
      const chest = textures.addCanvas('painterly-chest', halved(paintChest()))!;
      for (let i = 0; i < 2; i++) chest.add(i, 0, i * CHEST.w / 2, 0, CHEST.w / 2, CHEST.h / 2);
      textures.addCanvas('painterly-rubble', halved(paintRubble()));
    }
    for (const s of spots) {
      const tile = s.ty * grid.w + s.tx, { x, y } = middleOf(s), z = surfaceZ(grid, x, y);
      const under = s.kind === 'hidden' ? new Set(spots.filter((o) => o.kind === 'hidden' && o.row === s.row).map((o) => o.ty * grid.w + o.tx)) : undefined;
      if (s.kind === 'chest') {
        const p = this.at(x, y, z), img = scene.add.image(p.x, p.y + 4, 'painterly-chest', 0).setOrigin(0.5, 1).setDepth(this.projectFeet({ x, y }, z).depth);
        this.chests.set(s.id, img), this.casters.set(img, z), this.trunks.push({ x, y, z });
      } else if (s.rise) {
        this.blocks.set(tile, grid.tiles[tile].h + s.rise);
        if (under) this.secret.set(tile, under);
        if (s.kind === 'wall') this.walls.set(s.id, { spot: s, stage: 0 });
      } else this.plant(s.as === 'birch' ? 'twilight-silver-birch' : 'twilight-spruce', { x: s.tx, y: s.ty, flip: s.flip }, under);
    }
  }
  crackWall(id: number, stage: number) { const w = this.walls.get(id); if (w) w.stage = stage; }
  dropWall(id: number) {
    const w = this.walls.get(id);
    if (!w) return;
    const { tx, ty } = w.spot, p = this.at((tx + 0.5) * TILE, (ty + 0.5) * TILE, tileAt(this.grid, tx, ty)!.h * STEP);
    this.walls.delete(id), this.blocks.delete(ty * this.grid.w + tx), this.ground.changed(tx, ty);
    this.scene.add.image(p.x, p.y, 'painterly-rubble').setDepth(this.floorDepth(tx, ty) + 4e-8);
  }
  /** The ice of these tiles broke, or froze again. */
  thaw(tiles: readonly Vec[], broke = false) {
    this.outside(() => this.stage.thaw(tiles));
    if (broke) for (const { x, y } of tiles) { const at = { x: (x + 0.5) * TILE, y: (y + 0.5) * TILE }; this.water.ice(at, surfaceZ(this.grid, at.x, at.y)); }
  }
  openChest(id: number) { this.chests.get(id)?.setFrame(1); }

  // ---------- where things are ----------

  setCharacter(key: string) {
    const feet = (this.scene.cache.json.get(`${key}-anims`) as AnimsFile | undefined)?.feet ?? 0;
    this.sprite.stop().setTexture(key).setOrigin(0.5, 1 - feet / this.sprite.height);
  }
  /** How big the hall is that these feet are in (a cave, a hut), in tiles of floor; 0 in the open. */
  hall(p: Vec) {
    if (!this.inns.size) return 0;
    const { x, y } = this.projectFeet(p), u = x - this.origin.x, v = y - this.origin.y;
    for (const { room } of this.inns.in({ left: u - 1, right: u + 1, top: v - 1, bottom: v + 1 })) if (whereIs(room, p) === 'inside') return sizeOf(room);
    return 0;
  }
  /** Levels in this look have no rooms yet. */
  placeOf(_p: Vec) { return -1; }
  get shown() { return -1; }
  show(_place: number) { this.scene.cameras.main.setBounds(0, 0, this.size.w, this.size.h); }
  get debug() { return this.footprint.visible; }
  floorDepth(tx: number, ty: number) {
    const h = tileAt(this.grid, tx, ty)!.h;
    return h ? this.depthOf((tx + 0.5) * TILE, (ty + 0.5) * TILE, (h - 1) * STEP) + 3e-8 : 1;
  }
  projectFeet(pos: Vec, z = surfaceZ(this.grid, pos.x, pos.y)) {
    const p = this.at(pos.x, pos.y, z);
    const x = Math.round(p.x) - this.origin.x, y = Math.round(p.y) - this.origin.y, key = this.among(pos, { left: x - BODY, right: x + BODY, top: y - TALL, bottom: y }, [x - BODY, x + BODY], sortKey(pos.x, pos.y, z + 0.5));
    return { x: Math.round(p.x), y: Math.round(p.y), depth: STANDING + key * KEY_SCALE };
  }
  drawRoute(from: Vec, path: readonly Vec[]) {
    const g = this.footprint.lineStyle(1, 0xffcb66, 0.85);
    let prev = this.projectFeet(from);
    for (const waypoint of path) {
      const p = this.projectFeet(waypoint);
      g.lineBetween(prev.x, prev.y, p.x, p.y);
      g.fillStyle(0xffcb66).fillRect(p.x - 1, p.y - 1, 3, 3);
      prev = p;
    }
  }
  toggleFootprint() { this.footprint.setVisible(!this.footprint.visible); }

  place(pos: Vec, body: { w: number; h: number }, dt: number) {
    if (this.footprint.visible) {
      const corners = [[-1, 0], [1, 0], [1, -1], [-1, -1]].map(([dx, dy]) => { const x = pos.x + dx * (body.w / 2 - 0.001), y = pos.y + dy * body.h; return new Phaser.Math.Vector2(this.at(x, y, surfaceZ(this.grid, x, y))); });
      this.footprint.clear().lineStyle(1, 0x68ffff).strokePoints(corners, true);
      this.footprint.lineStyle(1, 0xff8d78, 0.9);
      for (const t of this.trunks) { const p = this.at(t.x, t.y, t.z); if (t.shape) this.footprint.strokePoints(t.shape.edge.map(([x, y]) => new Phaser.Math.Vector2(this.at(t.x + x, t.y + y, t.z))), true); else this.footprint.strokeEllipse(p.x, p.y, 14, 7); }
    }
    this.pos = pos;
    const { x, y, depth } = this.projectFeet(pos), z = surfaceZ(this.grid, pos.x, pos.y);
    this.casters.set(this.sprite, z);
    if (this.also) this.casters.set(this.also, z);
    this.sprite.setPosition(x, y).setDepth(depth);
    this.fade(dt);
  }

  /** How many of 21 places on someone who stands there are behind this part of a thing. */
  private hides({ a, layer, from, to, flip, quad: { x, y, turn } }: Sprig, feet: Vec) {
    let hid = 0;
    for (let v = 2; v <= 20; v += 3) for (let u = -4; u <= 4; u += 4) { const [i, j] = turned([feet.x - this.origin.x + u - x, feet.y - this.origin.y - v - y], -(turn ?? 0)), px = a.anchor[0] + (flip ? -i - 1 : i); if (px >= from - POSE_PAD && px < to - POSE_PAD && layerAt(a, px, a.anchor[1] + j) === (layer ?? 'over')) hid++; }
    return hid;
  }
  /** What stands in front of the active character lets it show through, so the squad never disappears behind a cliff or a tree. */
  private fade(dt: number) {
    const { grid, pos, origin } = this, b = this.sprite.getBounds(), s = { left: b.left - origin.x, right: b.right - origin.x, top: b.top - origin.y, bottom: b.bottom - origin.y }, feet = this.projectFeet(pos), me = keyOfDepth(feet.depth);
    const k = 1 - Math.exp(-8 * dt), tx = Math.floor(pos.x / TILE), ty = Math.floor(pos.y / TILE), tile = ty * grid.w + tx;
    const next = (now: number, to: number) => (Math.abs(to - now) < 0.004 ? to : now + (to - now) * k);
    const near = this.sprigs.in(s), hidden = new Map<Rect, number>(), hiding = new Set<Rect>(); // the parts of a long thing fade together
    for (const o of near) if (o.a.fade && o.key > me && !o.layer && !o.a.card?.floor && o.box.top < s.top + 4 && meets(o.box, s) && o.quad.x + o.span[0] < s.right && o.quad.x + o.span[1] > s.left) hiding.add(o.box);
    // Behind something one can walk into, all of it is in front, also what is behind whoever is inside.
    const past = new Set<Rect>();
    if (this.inns.size) for (const { room, box } of this.inns.in(s)) if (whereIs(room, pos) === 'behind') past.add(box);
    // One with a way through goes by what of the character is really hidden, so it stays whole for whoever can be seen in it.
    for (const o of near) if (o.a.fade && (o.layer || o.a.card?.floor) && (o.layer !== 'under' || past.has(o.box)) && o.key > me && meets(o.box, s)) hidden.set(o.box, (hidden.get(o.box) ?? 0) + this.hides(o, feet));
    for (const [box, n] of hidden) if (n >= 8) hiding.add(box);
    for (const o of new Set([...near, ...this.dim, ...this.covers])) {
      if (!o.a.fade && !o.under) continue;
      const to = o.under?.has(tile) || ((o.layer !== 'under' || past.has(o.box)) && hiding.has(o.box)) ? FADED : 1, now = o.quad.alpha!;
      if (now !== to) o.quad.alpha = next(now, to);
      if (o.quad.alpha === 1) this.dim.delete(o); else this.dim.add(o);
    }
    // The land: only what is a few tiles in front can hide anyone.
    const hide = new Set<number>(), count = grid.w * grid.h;
    const hides = (x: number, y: number, high: number) => { const p = project(x * TILE, y * TILE, high * STEP); return sortKey((x + 0.5) * TILE, (y + 0.5) * TILE, 0) > me && p.y < s.top + 4 && meets({ left: p.x - TILE, right: p.x + TILE, top: p.y, bottom: p.y + TILE + high * STEP }, s); };
    for (let y = Math.max(0, ty - 1); y < Math.min(grid.h, ty + 10); y++) for (let x = Math.max(0, tx - 1); x < Math.min(grid.w, tx + 10); x++) {
      const i = y * grid.w + x, h = grid.tiles[i].h + (grid.tiles[i].ramp ? 1 : 0), up = this.blocks.get(i);
      if (h && hides(x, y, h)) hide.add(i);
      if (up && hides(x, y, up)) hide.add(i + count);
    }
    for (const [i, under] of this.secret) if (under.has(tile)) hide.add(i + count);
    for (const i of hide) if (!this.faded.has(i)) this.faded.set(i, 1);
    if (!this.faded.size) return;
    this.outside(() => { for (const [i, now] of this.faded) { const a = next(now, hide.has(i) ? FADED : 1); if (a !== now) this.stage.fade(i, a); if (a === 1) this.faded.delete(i); else this.faded.set(i, a); } });
  }

  // ---------- the hour, the weather, the wind ----------

  private makeWeather(light: LevelLight, sky: LevelWeather) {
    const { birds } = this, clock = new ValleyClock(), params = new URLSearchParams(location.search), preview = params.has('rain') ? 'heavy' : params.get('weather');
    (clock.phase = phaseAt(light.time)), (clock.running = light.moves);
    const preset = ['dawn', 'midday', 'golden-hour', 'night'].indexOf(params.get('time') ?? '');
    if (preset >= 0) clock.select(preset);
    let white = sky, most = coverOf(white), built = sky.builds ? 0 : 1, cover = partOf(most, built), fury = 0; // built: how much of the snow lies there by now
    const winter = () => snowsAt(white, this.painted, surfaceZ(this.grid, this.pos.x, this.pos.y));
    let snowy: number | undefined; // how much of what falls is snow, where the squad is
    let mode: string | null = preview ?? sky.rain, overcast = preview ? 0 : steadyCloud(sky.rain), rain = rainfall(0, mode), falls = rain, flakes = 0, grey: number | undefined, wet = rain ? 1 : 0, elapsed = 0, enabled = true;
    let leaves = leavesIn(sky), puddles = sky.puddles, left = fullPuddles(rain), pool = puddlesIn({ puddles }, left), blow = 0;
    // Dev: the same keys as in the other looks: 5 to 8 pick an hour, C stops the clock, Y runs it fast, H takes the light away.
    if (import.meta.env.DEV) this.scene.input.keyboard!.on('keydown', (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (/^Digit[5-8]$/.test(e.code)) clock.select(Number(e.code.slice(-1)) - 5);
      else if (e.code === 'KeyC') clock.running = !clock.running;
      else if (e.code === 'KeyY') (clock.fast = !clock.fast), (clock.running = true);
      else if (e.code === 'KeyH') enabled = !enabled;
    });
    const step = (dt: number, wind: WindParams) => {
      const start = probe.enabled ? performance.now() : 0;
      elapsed += dt;
      clock.advance(dt * daySeconds / (60 * light.day));
      // Changed from the editor, the weather turns. By itself it never changes this fast.
      falls = toward(falls, rainfall(elapsed, mode), dt * RUSH);
      if (snowy === undefined && this.pos.x && (snowy = +winter())) (wet = 0), (left = 0), (pool = puddlesIn({ puddles }, 0)); // it has been winter here all along
      snowy = snowy === undefined ? undefined : toward(snowy, +winter(), dt * RUSH);
      (rain = enabled ? falls * (1 - (snowy ?? 0)) : 0), (flakes = enabled ? falls * (snowy ?? 0) : 0), (this.tracks.snows = flakes);
      if (white.builds) (built = Math.max(0, Math.min(1, built + dt * (flakes ? flakes / BUILDS.up : -(1 - rain) / BUILDS.down - rain / 60)))), (cover = partOf(most, built)); // rain takes it fastest
      fury = toward(fury, mode === 'blizzard' ? snowy ?? 0 : 0, dt * RUSH);
      const over = Math.max(overcast, falls, rainfall(elapsed + 4, mode), rainfall(Math.max(0, elapsed - 4), mode)), cloud = enabled ? (grey = toward(grey ?? over, over, dt * RUSH)) : 0;
      wet = wetGround(wet, rain, 1 - moodSky(light, clock.phase).night, dt);
      left = fillPuddles(left, rain, 1 - moodSky(light, clock.phase).night, dt);
      pool += (puddlesIn({ puddles }, left) - pool) * Math.min(1, dt * 1.5);
      const air = enabled ? airAt(light, clock.phase, cloud) : PLAIN_AIR, view = this.seen(0), blows = windFrame(elapsed, wind), breeze = blows(view.x + view.w / 2, view.y + view.h / 2);
      blow += (Math.min(1, Math.hypot(breeze.x, breeze.y)) - blow) * Math.min(1, dt * 1.5);
      this.leaves.step(dt, this.grid, view, leaves ? this.crowns.in(rectAt(view, 200)) : [], blows, leaves, this.drops.leafOn), (this.blown = this.leaves.drawn(this.grid, view));
      const near = enabled && this.lamps.size ? this.lamps.in(lampsRound(view)).sort((a, b) => this.lampOf.get(a)! - this.lampOf.get(b)!) : [], lamps = poolsOf(near, light, clock.phase, elapsed, (l) => this.lampOf.get(l)!), dots = this.drops.step(dt, view, rain, { ...breeze, x: breeze.x + 1.6 * fury * Math.sign(breeze.x || 1) }, lamps, flakes * (1 + fury)), above = this.leaves.over(this.grid, view);
      for (const z of this.zones) if (z.kind === 'air-flies' && Math.abs(z.x - view.x - view.w / 2) < view.w / 2 + 3 * z.radius && Math.abs(z.y - view.y - view.h / 2) < view.h / 2 + 3 * z.radius) dots.push(...glowAt(z, elapsed, air.flies)), above.push(...sparksAt(z, elapsed, air.flies));
      for (const e of this.effects) if (e.x > view.x - REACH && e.x < view.x + view.w + REACH && e.y > view.y - REACH && e.y < view.y + view.h + REACH) dots.push(...effectDots(e, elapsed, breeze.x, air.flies));
      if (wind.windRush > 1) gustLines(this.grid, view, elapsed, blows, (x, y, w, a) => dots.push({ x, y, w, h: 1, c: GUST, a }));
      lamps.forEach((p, i) => { if (Math.abs(p.x - view.x - view.w / 2) < view.w / 2 + 20 && Math.abs(p.y - view.y - view.h / 2) < view.h / 2 + 260) dots.push(...haloOf(near[i], p)); });
      this.act(dt);
      this.above = [...above.map((o) => this.stage.above(o)), ...this.fish.over(view).map((q) => ({ ...q, tex: this.fishTex }))];
      this.flying = [...this.pieces.map((o) => o.q), ...dots.map((d) => this.stage.dot(d))];
      this.moment = { time: elapsed, air, snow: cover, ice: white.ice, wet, rain, pool: enabled && pool > 0.02 ? pool : 0, swell: enabled ? swollen(left) : 0, blow, zones: enabled ? this.zones : [], lamps, glow: enabled ? glowPower(light, clock.phase) : 0, rings: this.drops.ripples(), hits: this.drops.water.take(), lean: Math.cos((ofWind(wind, (w) => w.windDir) * Math.PI) / 180) };
      if (probe.enabled) probe.weather = performance.now() - start;
    };
    return Object.assign(step, {
      /** How much of a blizzard it is, 0 to 1. */
      fury: () => (enabled ? fury : 0),
      /** All the snow there can be here. */
      most: () => most,
      /** Changes the light and the weather while the level runs. The hour jumps only when the starting hour was changed. */
      tune(next: LevelLight, weather: LevelWeather) {
        if (next.time !== light.time) clock.phase = phaseAt(next.time);
        clock.running = next.moves;
        Object.assign(light, next);
        (mode = weather.rain), (overcast = steadyCloud(weather.rain)), (puddles = weather.puddles), (leaves = leavesIn(weather)), (white = weather), (most = coverOf(white)), (built = weather.builds ? built : 1), (cover = partOf(most, built));
      },
      indoors(_on: boolean) {},
      light: light as Readonly<LevelLight>,
      cover: () => cover,
      air: () => ({ night: enabled ? moodSky(light, clock.phase).night : 0, snowy: (snowy ?? 0) > 0.5, rain: rain + flakes, swell: swollen(left), runs: this.runs, gust: blow, birds: birds.singing }),
      clock,
    });
  }

  /** Plants give way to feet and blades, and sway in the wind. */
  private makeGrass(): PainterlyView['grass'] {
    const wade = (pos: Vec, z: number) => this.drops.wade(pos, z, this.ground, this.moment.pool);
    const { grid, byTile, awake } = this, reachOf = (n: number) => Math.floor(n / TILE);
    const show = (s: Sprig) => { s.quad.bow = leanOf(s.a, s.wind, this.time, s.quad, s.push); };
    return {
      disturb(pos, width, strength, swing, facing) {
        const feet = { ...pos, z: surfaceZ(grid, pos.x, pos.y) }, reach = Math.max(AURA * (width / 2 + 4), swing?.radius ?? 0);
        wade(pos, feet.z);
        for (let y = reachOf(pos.y - reach); y <= reachOf(pos.y + reach); y++) for (let x = Math.max(0, reachOf(pos.x - reach)); x <= Math.min(grid.w - 1, reachOf(pos.x + reach)); x++)
          for (const s of byTile.get(y * grid.w + x) ?? []) {
            if (s.root.z !== feet.z) continue;
            const force = swing && facing && inArc(swing, feet, facing, s.root) ? (s.root.x - feet.x < s.root.y - feet.y ? -6 : 6) : pressure(s.root, feet, width, strength);
            if (Math.abs(force) > Math.abs(s.target)) (s.target = force), awake.add(s);
          }
      },
      step: (dt, wind) => {
        this.time += dt;
        if (this.loops.size) for (const s of this.sprigs.in(rectAt(this.seen(80)))) if (this.loops.has(s)) this.bend(s, loopStep(s.a, this.time, s.root));
        if (wind && this.time >= this.nextSway) {
          this.nextSway = this.time + SWAY / wind.windRush;
          const blow = windFrame(this.time, wind), v = this.seen(60);
          for (const s of this.sprigs.in(rectAt(v))) if (s.a.wind) (s.wind = blow(s.quad.x, s.quad.y).x), show(s);
        }
        for (const s of awake) {
          [s.push, s.v] = springStep(s.push, s.v, s.target, Math.min(dt, 0.05));
          if (!s.target && Math.abs(s.push) < 0.035 && Math.abs(s.v) < 0.2) (s.push = s.v = 0), awake.delete(s);
          (s.target = 0), show(s);
        }
      },
      get awakeCount() { return awake.size; },
    };
  }

  // ---------- a frame ----------

  /** The part of the level the camera shows, and `more` px round it. */
  private seen(more: number): View { const v = this.scene.cameras.main.worldView; return { x: v.x - this.origin.x - more, y: v.y - this.origin.y - more, w: v.width + 2 * more, h: v.height + 2 * more }; }
  private extern(draw: (view: View) => void) {
    const e = this.scene.add.extern();
    (e as unknown as { render: unknown }).render = (_r: unknown, dc: Phaser.Renderer.WebGL.DrawingContext, m: Phaser.GameObjects.Components.TransformMatrix) => {
      const { renderer } = this, { gl } = renderer, pixel = m.a === 1;
      this.view = { x: (pixel ? Math.round(-m.e) : -m.e / m.a) - this.origin.x, y: (pixel ? Math.round(-m.f) : -m.f / m.d) - this.origin.y, w: dc.width / m.a, h: dc.height / m.d };
      if (!this.ready) this.stage.prepare({ x: Math.floor(this.view.x), y: Math.floor(this.view.y), w: Math.ceil(this.view.w) + 1, h: Math.ceil(this.view.h) + 1 }, this.moment, this.casting, this.mirrored);
      renderer.glWrapper.updateBindingsFramebuffer({ bindings: { framebuffer: dc.framebuffer } } as never, true);
      gl!.viewport(0, 0, dc.width, dc.height);
      if (!this.ready) this.stage.begin(this.view, this.moment), (this.ready = true);
      if (this.squad) (this.squad.at.x = Math.round(this.view.x)), (this.squad.at.y = Math.round(this.view.y)); // this frame's camera: the patches stay on the ground as it moves
      draw(this.view);
      readyAlive(renderer);
    };
    return e;
  }
  private layer() {
    const l = { extern: this.extern((view) => this.stage.drawSorted(view, this.standing.list, this.standing.keys, l.from, l.to)), from: 0, to: 0, last: false };
    this.layers.push(l);
    return l;
  }
  private drawOver() { this.stage.drawSprites(this.flying), this.stage.veil(this.view, this.moment, this.weather.fury(), 1); }

  /** The light of the hour and of the lamps on one of Phaser's own sprites, as a tint over the one it has. A flash of white stays white. */
  private shed(body: Body, z: number, lamps: Near<PoolOfLight>) {
    const had = this.tinted.get(body), own = had && had.now === body.tintTopLeft ? had.own : body.tintTopLeft;
    if (body.tintMode === Phaser.TintModes.FILL) return void this.tinted.delete(body);
    const x = body.x - this.origin.x, y = body.y - this.origin.y, now = multiply(own, tintOn(this.moment.air, lamps.in({ left: x, right: x, top: y + z, bottom: y + z }), { x, y, z }));
    if (now !== body.tintTopLeft) body.setTint(now);
    this.tinted.set(body, { own, now });
  }

  /** Who is on screen, in which order, and between which of Phaser's own sprites the land has to be drawn. */
  private compose() {
    const start = probe.enabled ? performance.now() : 0, { scene, origin, layers } = this, v = this.seen(80), list: Quad[] = [], keys: number[] = [], extra: { q: Quad; key: number }[] = [], bodies: typeof extra = [];
    (this.casting = []), (this.mirrored = []), (this.ready = false);
    if (!this.stage.settled(v, this.moment.pool)) this.outside(() => this.stage.look(v, this.moment.pool));
    if (this.stage.lacksCoat(this.poses, this.weather.most())) this.outside(() => this.stage.wear(this.poses, this.coat(), POSE_SHEET.w, POSE_SHEET.h));
    const lamps = new Near<PoolOfLight>(); // by the ground they light
    for (const l of this.moment.lamps) if (l.power > 0) lamps.add(l, { left: l.x - l.reach, right: l.x + l.reach, top: l.y + l.z - l.reach / 2, bottom: l.y + l.z + l.reach / 2 });
    for (const [body, z] of this.casters) {
      if (body.x - origin.x < v.x - 100 || body.x - origin.x > v.x + v.w + 100 || body.y - origin.y < v.y - 100 || body.y - origin.y > v.y + v.h + 100) continue; // a level can have hundreds of lamps
      this.shed(body, z, lamps);
      if (body.type === 'Sprite' && body.blendMode !== this.alive) body.setBlendMode(this.alive);
      if (!body.visible || !body.alpha || !body.active) continue;
      const f = body.frame, tex = f.source.glTexture?.webGLTexture, x = Math.round(body.x - origin.x), y = Math.round(body.y - origin.y);
      if (!tex || x < v.x || x > v.x + v.w || y < v.y || y > v.y + v.h) continue;
      const q: Quad = { tex, u0: f.u0, v0: f.v0, u1: f.u1, v1: f.v1, w: f.width, h: f.height, ox: f.width * body.originX, oy: f.height * body.originY, x, y, z, scale: body.scaleX, sy: body.scaleY / body.scaleX, flip: body.flipX };
      this.casting.push(q), bodies.push({ q, key: keyOfDepth(body.depth) });
      if (body.type === 'Sprite') extra.push({ q: { tex: this.contact, u0: 0, v0: 0, u1: 1, v1: 1, w: 18, h: 6, ox: 9, oy: 3, x, y: y - 2, z, alpha: 0.4 }, key: keyOfDepth(body.depth) - 0.1 });
    }
    for (const { spot: s, stage } of this.walls.values()) for (let k = this.grid.tiles[s.ty * this.grid.w + s.tx].h; k < this.blocks.get(s.ty * this.grid.w + s.tx)!; k++) {
      const p = project(s.tx * TILE, s.ty * TILE, (k + 1) * STEP), n = 1 / CRACKS.stages;
      extra.push({ q: { tex: this.cracks, u0: stage * n, v0: 0, u1: (stage + 1) * n, v1: 1, w: 32, h: 32, ox: 16, oy: 0, x: p.x, y: p.y, z: 0, takes: 'stands' }, key: sortKey((s.tx + 0.5) * TILE, (s.ty + 0.5) * TILE, k * STEP) + 0.04 });
    }
    for (const { dot, key } of this.blown) extra.push({ q: this.stage.dot(dot, 'stands'), key });
    for (const { quad, key } of this.fish.drawn(v)) extra.push({ q: { ...quad, tex: this.fishTex }, key });
    for (const b of this.birds.drawn(rectAt(v))) extra.push({ q: this.birdQuad(b), key: b.key });
    extra.sort((a, b) => a.key - b.key), bodies.sort((a, b) => a.key - b.key);
    let e = 0, m = 0;
    for (const s of this.sprigs.in(rectAt(v)).sort(behind)) {
      while (e < extra.length && extra[e].key < s.key) list.push(extra[e].q), keys.push(extra[e++].key);
      list.push(s.quad), keys.push(s.key);
      if (casts(s.a) && s.layer !== 'under') this.casting.push(s.quad);
      while (m < bodies.length && bodies[m].key < s.key) this.mirrored.push(bodies[m++].q); // the water shows them in the same order
      if (s.a.layer !== 'ground' && s.layer !== 'under') this.mirrored.push(s.quad);
    }
    while (e < extra.length) list.push(extra[e].q), keys.push(extra[e++].key);
    while (m < bodies.length) this.mirrored.push(bodies[m++].q);
    this.mirrored.push(...this.above);
    this.standing = { list, keys };
    // Phaser's own pictures, by how deep they are. Between two of them one layer is enough.
    const cam = scene.cameras.main.worldView, own = new Set<unknown>([this.over, ...layers.map((l) => l.extern)]), splits: number[] = [];
    for (const o of scene.children.list as (Phaser.GameObjects.Image & { commandBuffer?: unknown[] })[]) {
      if (!o.visible || !(o.depth > 0) || o.depth > STANDING + 1 || own.has(o) || (o.commandBuffer && !o.commandBuffer.length)) continue;
      if (!o.commandBuffer && (o.x < cam.x - 80 || o.x > cam.right + 80 || o.y < cam.y - 80 || o.y > cam.bottom + 80)) continue;
      splits.push(o.depth);
    }
    splits.sort((a, b) => a - b);
    let n = 0, from = -Infinity;
    const drawn = [...this.stage.runs.map((r) => r.depth), ...keys].sort((a, b) => a - b);
    let i = 0;
    const put = (to: number) => {
      const began = i;
      while (i < drawn.length && drawn[i] < to) i++;
      if (i > began) { const l = layers[n++] ?? this.layer(); (l.from = from), (l.to = to), l.extern.setVisible(true).setDepth(depthOfKey(drawn[began])); }
      from = to;
    };
    for (const d of splits) { const key = keyOfDepth(d); if (key > from) put(key); }
    put(Infinity);
    for (; n < layers.length; n++) layers[n].extern.setVisible(false);
    if (probe.enabled) probe.shadow = performance.now() - start;
  }

  /** The step to the Squad 64 palette, before the camera's other filters. */
  finish(cam: Phaser.Cameras.Scene2D.Camera) { (this.squad = cam.filters.external.add(new Squad64(cam)) as Squad64), (this.alive = aliveMode(this.renderer)); }
}
