// The picture in the asset library, in one of two ways. Plain: the picture alone on a quiet background with the tiles under
// it, which stays put while things are set on it. In a level: a small piece of one, drawn as the game draws it, with someone
// from the squad beside it, on any ground, by day or in the evening. Both can be zoomed and moved round in.

import { project } from '../world/iso';
import { makeTile, newPainterly, type Level } from '../world/levelFile';
import { effectDots, effectsOn } from '../world/painterly/effects';
import { FLORA, flora, MATERIALS, shelve, SQUAD_64, type Material } from '../world/painterly/pack';
import { libId, type Card } from '../library/card';
import { around, shapesOf } from '../library/extras';
import { isDrawn, outlineOf, turnOf, type Drawn, type Solid } from '../library/shapes';
import { LAMP_COLOURS } from '../world/lighting';
import { boxRound, GROUND, PICTURE, pointsOf, type Grip } from './shapeTool';
import { boundsOf, type Pixels } from '../library/picture';
import type { Vec } from '../movement';
import { NIGHT, TWILIGHT } from '../world/painterly/sky';
import type { Art } from './art';
import type { Choice } from './choice';
import { Walker } from './artWalker';
import type { Guides } from './snap';
import { TRYING } from './library';
import { inOrder, PainterlyScreen } from './painterlyPicture';
import { drawItems, picture, type Item } from './picture';

export type SceneGround = Extract<Material, 'forest-grass' | 'trail' | 'rocky-ground'>;
export type SceneHour = 'day' | 'evening' | 'night';
export type Backdrop = 'dark' | 'grey' | 'light';
const BACKDROPS: Record<Backdrop, [string, string, string]> = { dark: ['#1d1e20', '#26282b', '#ffffff1c'], grey: ['#5d6066', '#666a70', '#00000030'], light: ['#d8d9d6', '#e4e5e2', '#00000026'] };
const ZOOMS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32];
const SIZE = 18, MID = 9, TILE = 16;
export const HOURS: Record<SceneHour, number> = { day: 13, evening: TWILIGHT.hour, night: NIGHT.hour };

/** Where the pointer is: px from the foot as the picture was drawn, the ground there in tiles from the foot, the px of the picture, and how many px still count as a hit. */
export interface Held { x: number; y: number; tile: [number, number]; on: [number, number]; near: number; /** Shift is held. */ even: boolean; /** ⌥ or Alt is held: finer steps. */ fine: boolean; /** ⌘ or Ctrl is held: it chooses. */ add: boolean }
/** What the pointer and the arrow keys do in the scene. */
export interface Hand { /** False: there is nothing to take there, so the view moves. */ down: (p: Held) => boolean; twice: (p: Held) => void; move: (p: Held) => void; up: () => void; /** A click that took nothing. */ miss: () => void; key: (dx: number, dy: number, fine: boolean, far: boolean) => void; /** The pointer to show there. */ over: (p: Held) => string }

export class ArtScene {
  ground: SceneGround = 'forest-grass';
  hour: SceneHour = 'evening';
  flip = false;
  /** The picture alone, to work on. */
  plain = true;
  backdrop: Backdrop = 'dark';
  tiles = true;
  /** What the pointer is over now, the point that is picked, and what is being drawn point by point. */
  over?: Grip;
  point?: number;
  sketch?: Drawn;
  /** The square that is drawn round things, in px of the picture, and what is chosen with it. */
  band?: readonly [readonly [number, number], readonly [number, number]];
  group: Choice = new Set();
  /** A shape that is being turned: as it was, and how far. */
  turning?: { of: Solid; by: number };
  /** What it lines up with, while something is dragged. */
  guides?: Guides;
  /** What it is held up against, on the left: the drawing it takes the place of. */
  private beside?: string;
  private card?: Card;
  private masked?: Card['mask']; // the mask its picture was split by last
  private level?: Level;
  private items: Item[] = [];
  private version = 0;
  private running = false;
  private screen?: PainterlyScreen;
  private readonly marks = document.createElement('canvas');
  private readonly page = document.createElement('canvas'); // the plain way, and a level without WebGL
  private img?: HTMLCanvasElement;
  private stale = false; // the level is made again when it is looked at
  private scale = 3;
  private placed?: { s: number; origin: Vec };
  private cam?: { s: number; origin: Vec }; // where it was zoomed or moved to. Without it all of it shows
  private fixed?: { s: number; origin: Vec }; // while something is held, the picture stays where it is
  private at?: Held; // the pointer
  private foot = { x: 0, y: 0 }; // on the canvas
  private stood: readonly [number, number] = [0, 0]; // and on the picture, as it was drawn last
  /** Someone to drag through what can be walked into. */
  private readonly walker = new Walker();
  /** What can be taken hold of now, and which of them is picked. */
  part: 'ground' | 'floor' | 'mask' | 'lights' | 'effects' | 'none' = 'ground';
  pick = 0;

  constructor(private readonly root: HTMLElement, private readonly art: Art, hand: Hand) {
    try { this.screen = new PainterlyScreen(art); root.append(this.screen.canvas); } catch { /* the page takes its place */ }
    root.append(this.page, this.marks);
    let down: 'hand' | 'view' | 'walker' | undefined, last = { x: 0, y: 0 }, from: Vec | undefined, space = false;
    const px = (e: MouseEvent) => { const box = root.getBoundingClientRect(), dpr = devicePixelRatio || 1; return { x: (e.clientX - box.left) * dpr, y: (e.clientY - box.top) * dpr }; };
    const spot = (e: MouseEvent): Held => {
      const k = this.scale, p = px(e), x = (p.x - this.foot.x) / k * (this.flip ? -1 : 1), y = (p.y - this.foot.y) / k;
      return { x, y, on: [this.stood[0] + x, this.stood[1] + y], tile: [(y + x / 2) / TILE, (y - x / 2) / TILE], near: 10 * (devicePixelRatio || 1) / k, even: e.shiftKey, fine: e.altKey, add: e.metaKey || e.ctrlKey };
    };
    const walks = (p: Held) => this.plain && !p.add && !this.sketch && this.walker.hit(p.x, p.y);
    const hover = (p: Held) => { const on = walks(p); root.style.cursor = space || on ? 'grab' : hand.over(p); if (on) this.over = undefined; };
    root.onpointerdown = (e) => {
      if (!this.card || (e.button > 1 && !e.ctrlKey)) return;
      root.setPointerCapture(e.pointerId), (last = px(e));
      this.fixed = this.placed;
      if (!e.button && !space && walks(spot(e))) return this.walker.grab(spot(e)), (root.style.cursor = 'grabbing'), void (down = 'walker');
      down = e.button === 1 || space || !hand.down(spot(e)) ? 'view' : 'hand';
      from = down === 'view' && !e.button && !space ? last : undefined;
      if (down === 'view') (this.fixed = undefined), (root.style.cursor = 'grabbing');
      if (e.button === 1) e.preventDefault();
    };
    root.onpointermove = (e) => {
      this.at = spot(e);
      if (down === 'hand') hand.move(this.at);
      else if (down === 'walker') this.walker.drag(this.at);
      else if (down) { const p = px(e); this.pan(p.x - last.x, p.y - last.y), (last = p); } else if (this.card) hover(this.at);
    };
    root.onpointerleave = () => { if (!down) (this.at = undefined), (this.over = undefined); };
    root.onpointerup = root.onpointercancel = (e) => { const was = down; (down = undefined), (this.fixed = undefined), (this.walker.held = false); if (was === 'hand') hand.up(); if (from && e.type === 'pointerup') { const p = px(e); if (Math.hypot(p.x - from.x, p.y - from.y) <= 4 * (devicePixelRatio || 1)) hand.miss(); } from = undefined; if (was && this.card) hover(spot(e)); };
    root.ondblclick = (e) => { if (this.card) hand.twice(spot(e)); };
    // As in the level: two fingers or the wheel move it, and a pinch or ⌘ with the wheel zooms.
    let wheel = 0;
    root.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (!this.card || down === 'hand') return;
      const dpr = devicePixelRatio || 1;
      if (e.ctrlKey || e.metaKey) { if (Math.abs(wheel += e.deltaY) > 12) this.zoom(wheel > 0 ? -1 : 1, px(e)), (wheel = 0); } else this.pan(-(e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * dpr, -(e.shiftKey && !e.deltaX ? 0 : e.deltaY) * dpr);
      this.at = spot(e);
    }, { passive: false });
    root.oncontextmenu = (e) => e.preventDefault(); // Ctrl and a click is one on a Mac
    const onSpace = (e: KeyboardEvent) => {
      if (['Meta', 'Control', 'Shift'].includes(e.key) && this.running && this.at && !down) return void (root.style.cursor = hand.over((this.at = { ...this.at, [e.key === 'Shift' ? 'even' : 'add']: e.type === 'keydown' })));
      if (e.code !== 'Space' || !this.running || (e.target as Element).matches?.('input, textarea, select, button')) return;
      e.preventDefault(), (space = e.type === 'keydown');
      if (!down) root.style.cursor = space ? 'grab' : this.at ? hand.over(this.at) : '';
    };
    addEventListener('keydown', onSpace), addEventListener('keyup', onSpace), addEventListener('blur', () => { space = false; });
    root.onkeydown = (e) => {
      const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (by && this.card) e.preventDefault(), hand.key(by[0] * (this.flip ? -1 : 1), by[1], e.altKey, e.shiftKey);
    };
  }

  private pan(dx: number, dy: number) { const p = this.placed; if (p) this.placed = this.cam = { s: p.s, origin: { x: p.origin.x + dx, y: p.origin.y + dy } }; }
  /** A step closer or further away. What is under the pointer stays there. */
  zoom(step: 1 | -1, at = { x: this.marks.width / 2, y: this.marks.height / 2 }) {
    const p = this.placed;
    if (!p) return;
    const s = (step > 0 ? ZOOMS.find((z) => z > p.s) : [...ZOOMS].reverse().find((z) => z < p.s)) ?? p.s, k = s / p.s;
    (this.placed = this.cam = { s, origin: { x: Math.round(at.x - (at.x - p.origin.x) * k), y: Math.round(at.y - (at.y - p.origin.y) * k) } }), (this.scale = s);
  }
  /** Shows all of it again. */
  fit() { this.cam = undefined; }
  /** Shows all of it if this shape is not in view. */
  reveal(o: Solid) {
    const { width: w, height: h } = this.marks, side = this.flip ? -1 : 1;
    if (outlineOf(o).some(([a, b]) => { const flat = this.part === 'mask', x = this.foot.x + (flat ? a - this.stood[0] : (a - b) * TILE) * this.scale * side, y = this.foot.y + (flat ? b - this.stood[1] : (a + b) * TILE / 2) * this.scale; return x < 0 || y < 0 || x > w || y > h; })) this.fit();
  }
  /** Shows all of it if what rises from here on the picture would leave the view. */
  clear([, v]: readonly [number, number]) { if (this.foot.y + (v - RISE - this.stood[1]) * this.scale < 0) this.fit(); }
  /** Between the picture alone and a level. */
  turn(plain: boolean) { if (this.plain !== plain) (this.plain = plain), this.fit(), this.build(); }

  /** Shows it with this description. `pixels`: when the picture or its bends have to be made again. */
  async show(card: Card | undefined, pixels?: Pixels, beside?: string, another = false) {
    if (another) this.fit();
    this.card = card && { ...card, id: TRYING, ...(pixels ? { shows: boundsOf(pixels, card.frame[0]) } : {}) };
    this.beside = beside;
    this.img = card && pixels ? canvasOf(pixels) : undefined;
    if (another) this.walker.leave();
    if (this.card) {
      shelve(this.card);
      this.masked = this.card.mask;
      if (pixels) await this.art.painterly.restock({ id: libId(TRYING), img: canvasOf(pixels) });
    }
    this.build();
  }
  /** The size of the picture, where its foot is and what of it shows. */
  get size() { return this.card?.frame; }
  get stands(): readonly [number, number] { return this.card?.foot ?? [0, 0]; }
  get shows() { return this.card?.shows ?? [0, 0, 0, 0]; }
  /** The same picture with another description, while it is dragged. */
  move(card: Card) { this.card = { ...card, id: TRYING, shows: this.card?.shows }; shelve({ ...this.card, mask: this.masked }), this.build(); }

  /** How much ground it takes to either side of its foot, twice. */
  private wide(c: Card) { const [l, u, r, d] = around(shapesOf(c)), all = [2 * Math.max(-l, r), 2 * Math.max(-u, d)]; return this.flip ? [all[1], all[0]] : all; }

  build() {
    const c = this.card;
    if (!c) return void (this.level = undefined);
    if (this.plain) return void (this.stale = true);
    this.stale = false;
    const l = newPainterly('Scene', SIZE), wet = c.on === 'water', [a, b] = this.wide(c), side = Math.ceil(a / 2) + 1, front = Math.ceil(b / 2);
    l.grid.soil = l.grid.soil!.map(() => MATERIALS.indexOf(this.ground)) as typeof l.grid.soil;
    if (wet) for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (Math.abs(x - MID) <= 2 + Math.ceil(a / 2) && Math.abs(y - MID) <= 1 + Math.ceil(b / 2)) l.grid.tiles[y * SIZE + x] = makeTile(0, '~')!;
    l.things = [
      { kind: libId(TRYING), x: MID, y: MID, ...(this.flip ? { flip: true } : {}) },
      { kind: 'start', ...(wet ? { x: Math.min(SIZE - 1, MID + 3 + Math.ceil(a / 2)), y: MID } : { x: MID + Math.max(1, Math.round((a + 1) / 2)), y: MID - Math.max(1, Math.round((b + 1) / 2)) + 1 }) },
      ...(this.beside ? [{ kind: libId(this.beside), x: MID - side - 2, y: MID + front + 2 } as const] : []),
      ...(wet ? [] : [{ kind: 'twilight-grass-tuft', x: MID - side, y: MID + front + 1 } as const, { kind: 'twilight-spruce', x: MID - side - 1, y: Math.max(0, MID - front - 4) } as const]),
    ];
    l.light = { ...l.light, time: HOURS[this.hour], moves: false };
    (this.level = l), this.version++;
    this.items = picture(l, this.art);
  }

  start() { if (!this.running) (this.running = true), this.frame(); }
  stop() { this.running = false; this.cam = this.over = this.sketch = this.at = this.band = this.guides = this.turning = undefined; FLORA.delete(libId(TRYING)); (this.card = undefined), (this.level = undefined); }
  private frame = () => { if (!this.running) return; this.draw(performance.now() / 1000), requestAnimationFrame(this.frame); };

  private draw(t: number) {
    const { root, marks, page, card: c } = this, dpr = devicePixelRatio || 1, w = Math.round(root.clientWidth * dpr), h = Math.round(root.clientHeight * dpr), ctx = marks.getContext('2d')!;
    if (marks.width !== w || marks.height !== h) (marks.width = w), (marks.height = h), this.fit();
    ctx.clearRect(0, 0, w, h);
    if (!this.plain && this.stale) this.build();
    const l = this.plain ? undefined : this.level, lit = !!l && !!this.screen && !this.screen.lost;
    if (this.screen) this.screen.canvas.hidden = !lit;
    page.hidden = !c || lit;
    if (!c || !w || !h || (!this.plain && !l)) return;
    if (!page.hidden && (page.width !== w || page.height !== h)) (page.width = w), (page.height = h);
    const [left, top, right, bottom] = c.shows ?? [0, 0, ...c.frame], [bx, by] = this.wide(c), roomy = this.plain ? 12 : 24, rise = Math.max(0, ...(c.effects ?? []).filter((e) => e.kind === 'smoke' || e.kind === 'sparks').map((e) => top - e.at[1] + RISE)), still = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : t;
    const wide = Math.max(right - c.foot[0], c.foot[0] - left, (bx + by) * 8 + roomy) * 2 + roomy, up = Math.max(c.foot[1] - top, c.foot[1] - top + rise), down = Math.max(bottom - c.foot[1], (bx + by) * 4) + roomy - 4;
    const room = this.plain ? Math.min(w / (right - left + 24), h / (Math.max(bottom, c.foot[1] + (bx + by) * 4) - top + rise + 24), w / ((bx + by) * 16 + 24)) : Math.min(5 * dpr, w / wide, h / (up + down + 24));
    const now = this.fixed ?? this.cam, s = (this.scale = now?.s ?? (ZOOMS.filter((z) => z <= Math.min(room, 16 * dpr)).at(-1) || 1)), mid = project((MID + 0.5) * 16, (MID + 0.5) * 16, 0), side = this.flip ? -1 : 1;
    // Plain, the origin is the middle of what is drawn, so the picture stays put when its foot moves. In a level it is that of the level.
    const heart = [(left + right) / 2, (top + bottom) / 2], origin = now?.origin ?? (this.plain ? { x: Math.round(w / 2), y: Math.round((h + rise * s) / 2) } : { x: Math.round(w / 2 - mid.x * s), y: Math.round((h + (up - down) * s) / 2 - mid.y * s) });
    this.placed = { s, origin };
    if (this.plain && !now) this.cam = this.placed; // what is set on it doesn't move the view
    const [x, y] = this.plain ? [Math.round(origin.x + (c.foot[0] - heart[0]) * s * side), Math.round(origin.y + (c.foot[1] - heart[1]) * s)] : [origin.x + mid.x * s, origin.y + mid.y * s];
    (this.foot = { x, y }), (this.stood = c.foot);
    const at = ([a, b]: readonly [number, number]) => [x + (a - b) * TILE * s * side, y + (a + b) * TILE / 2 * s] as const, on = ([u, v]: readonly [number, number]) => [x + (u - c.foot[0]) * s * side, y + (v - c.foot[1]) * s] as const;
    if (this.plain) this.alone(page.getContext('2d')!, c, at, on, s, still);
    else if (lit) this.screen!.draw({ width: w, height: h }, dpr, l!, inOrder(this.items), `${this.version}`, origin, s, { lit: true, seconds: still, marks: false, squash: () => 1, still: () => false });
    else { const p = page.getContext('2d')!; p.clearRect(0, 0, w, h), drawItems(p, this.items, origin, s, 0, () => 1); }

    // A shape lies on the ground, or flat on the picture when it says what is over the squad and what is under it.
    const flat = this.part === 'mask', onFloor = this.part === 'floor', plane = flat ? PICTURE : GROUND;
    let lie = flat ? on : at;
    // Where it stands, what nobody walks through, and what else can be set in the picture.
    const line = (colour = '#ffd75e', bold = 2) => { for (const [c, width] of [['#241520', bold + 2], [colour, bold]] as const) (ctx.strokeStyle = c), (ctx.lineWidth = width * dpr), ctx.stroke(); };
    const path = (all: readonly (readonly [number, number])[], shut = true) => { ctx.beginPath(); for (const p of all) ctx.lineTo(...lie(p)); if (shut) ctx.closePath(); };
    /** A thing to take hold of: square, or a dot where the line is rounded. It grows under the pointer. */
    const knob = (p: readonly [number, number], hot: boolean, dot = false, picked = false, small = false) => {
      const [u, v] = lie(p), r = (small ? 3 : 4) * dpr + (hot ? 2 * dpr : 0);
      for (const [colour, k] of [['#241520', r + 2 * dpr], [picked ? '#fff' : hot ? '#ffefb0' : '#ffd75e', r]] as const) { ctx.fillStyle = colour, ctx.beginPath(); if (dot) ctx.arc(u, v, k, 0, 7); else ctx.rect(u - k, v - k, 2 * k, 2 * k); ctx.fill(); }
    };
    const { group, band } = this, several = !!band || group.size > 0, masks = c.mask ?? [], shapes = flat ? masks.map((m) => m.shape) : onFloor ? c.floor ?? [] : shapesOf(c), ground = flat || onFloor || this.part === 'ground', { over: hot } = this, its = flat ? 'mask' : 'solid', tone = (i: number) => (onFloor ? '#9be58a' : !flat ? '#ffd75e' : masks[i]?.as === 'under' ? '#d9a2ff' : '#7fe7ff');
    const fill = (alpha: string, colour = '#ffd75e') => { (ctx.fillStyle = `${colour}${alpha}`), ctx.fill(); };
    if (onFloor) for (const o of shapesOf(c)) path(outlineOf(o)), line('#b9975a', 1);
    shapes.forEach((o, i) => { path(outlineOf(o)); if (ground) fill(i === this.pick && !this.sketch && !several ? '40' : hot?.i === i ? '38' : flat ? '30' : '1c', tone(i)); if (several && group.has(`${its}:${i}`)) return fill('50', tone(i)), line('#fff', 2.5); line(flat || onFloor ? tone(i) : !several && ground && i !== this.pick ? '#b9975a' : '#ffd75e', flat && i !== this.pick ? 1 : 2); });
    if (ground && !several && !this.sketch && shapes[this.pick]) {
      const o = shapes[this.pick], t = this.turning, box = boxRound(t && isDrawn(o) ? t.of : o, 10 * dpr / s, t?.by, plane), its = hot?.i === this.pick ? hot : undefined, turns = !!t || its?.on === 'turn';
      if (isDrawn(o)) ctx.setLineDash([5 * dpr, 4 * dpr]), path(box.corners), line('#ffffffb0', 1), ctx.setLineDash([]);
      path([box.stem, box.handle], false), line(turns ? '#fff' : '#ffd75e', 1.5);
      this.knobs(o, box, knob, its), knob(box.handle, turns, true, turns);
      if (t) { const [u, v] = lie(box.handle), deg = isDrawn(o) ? t.by : turnOf(o), text = `${((deg + 540) % 360) - 180}°`; (ctx.font = `600 ${13 * dpr}px 'Figtree Variable', system-ui`), (ctx.textAlign = 'center'), (ctx.lineWidth = 4 * dpr), (ctx.strokeStyle = '#241520'), ctx.strokeText(text, u, v - 14 * dpr), (ctx.fillStyle = '#fff'), ctx.fillText(text, u, v - 14 * dpr); }
    }
    if (ground && this.sketch) {
      const { points: all } = this.sketch, next = this.at && [...(flat ? this.at.on : this.at.tile)] as [number, number], so: Drawn = { ...this.sketch, points: next ? [...all, next] : all };
      if (so.points.length > 1) path(outlineOf(so)), fill('30'), line('#fff', 1.5);
      all.forEach(([a, b, r], i) => knob([a, b], i === this.over?.i, !!r));
    }
    // Chosen with a square, those of the other kind show too.
    if (several) (lie = flat ? at : on), (flat ? shapesOf(c) : masks.map((m) => m.shape)).forEach((o, i) => { path(outlineOf(o)); if (group.has(`${flat ? 'solid' : 'mask'}:${i}`)) fill('50', flat ? '#ffd75e' : '#7fe7ff'), line('#fff', 2.5); else line(flat ? '#ffd75e' : '#7fe7ff', 1); }), (lie = flat ? on : at);
    const spots = this.part === 'lights' ? c.lights : this.part === 'effects' ? c.effects : undefined, r = 6 * dpr;
    if (ground || this.part === 'none') ctx.beginPath(), ctx.moveTo(x - r, y), ctx.lineTo(x + r, y), ctx.moveTo(x, y - r), ctx.lineTo(x, y + r), line(ground ? '#fff' : '#ffd75e');
    if (this.part === 'none' && this.plain) ctx.beginPath(), ctx.arc(x, y, 10 * dpr, 0, 7), line();
    if (several) for (const [k, all] of [['lights', c.lights], ['effects', c.effects]] as const) all?.forEach((g, i) => {
      const [u, v] = on(g.at), its = group.has(`${k}:${i}`);
      ctx.beginPath(), ctx.arc(u, v, (its ? 9 : 6) * dpr, 0, 7);
      if (its) fill('70');
      line(its ? '#fff' : '#ffd75e');
    });
    if (this.plain && c.floor && (flat || onFloor) && !this.sketch && !several) { if (this.walker.held) ctx.clearRect(0, 0, w, h); this.walker.name(ctx, x + this.walker.x * s * side, y + this.walker.y * s, s, dpr); }
    if (this.guides) {
      const { tile, px } = this.guides, long = 24, thin = () => { ctx.setLineDash([]); line('#7fe7ff', 1); };
      tile?.forEach((n, k) => { if (n !== undefined) path([[n, -long], [n, long]].map((p) => (k ? [p[1], p[0]] : p) as [number, number]), false), thin(); });
      px?.forEach((n, k) => { if (n === undefined) return; const [u, v] = on([n, n]); ctx.beginPath(), k ? (ctx.moveTo(0, v), ctx.lineTo(w, v)) : (ctx.moveTo(u, 0), ctx.lineTo(u, h)), thin(); });
    }
    if (band) {
      const [[a, b], [e, f]] = band.map(on);
      ctx.beginPath(), ctx.rect(Math.min(a, e), Math.min(b, f), Math.abs(e - a), Math.abs(f - b)), (ctx.fillStyle = '#ffffff1f'), ctx.fill(), line('#fff', 1);
    }
    if (!several) spots?.forEach((g, i) => { ctx.beginPath(), ctx.arc(...on(g.at), (i === this.pick ? 9 : 6) * dpr, 0, 7), line(i === this.pick ? '#fff' : '#ffd75e'); });
  }
  private knobs(o: Solid, box: ReturnType<typeof boxRound>, knob: (p: readonly [number, number], hot: boolean, dot?: boolean, picked?: boolean, small?: boolean) => void, hot?: Grip) {
    if (!isDrawn(o)) {
      box.sides.forEach((p, k) => knob(p, hot?.on === 'side' && hot.k === k, false, false, true));
      return box.corners.forEach((p, k) => knob(p, hot?.on === 'corner' && (hot.x === 0) === (k === 0 || k === 3) && (hot.y === 1) === k < 2));
    }
    if (hot?.on === 'line') knob(hot.at, false, true, true, true);
    pointsOf(o).forEach((p, n) => knob(p, hot?.on === 'point' && hot.n === n, !!o.points[n][2], n === this.point));
  }
  /** The picture alone, on the tiles it stands on. */
  private alone(p: CanvasRenderingContext2D, c: Card, at: (t: readonly [number, number]) => readonly [number, number], on: (p: readonly [number, number]) => readonly [number, number], s: number, t: number) {
    const { width: w, height: h } = p.canvas, [dark, check, thin] = BACKDROPS[this.backdrop], dpr = devicePixelRatio || 1, [fw, fh] = c.frame, side = this.flip ? -1 : 1;
    (p.fillStyle = dark), p.fillRect(0, 0, w, h);
    const [u, v] = on([this.flip ? fw : 0, 0]), size = 8 * s; // the frame it is drawn in, in squares of 8 px
    p.fillStyle = check;
    for (let y = 0; y * 8 < fh; y++) for (let x = y % 2; x * 8 < fw; x += 2) p.fillRect(u + x * size, v + y * size, Math.min(size, (fw - x * 8) * s), Math.min(size, (fh - y * 8) * s));
    if (this.tiles) {
      p.beginPath();
      for (let i = -FAR_TILES; i <= FAR_TILES; i++) for (const [a, b] of [[[i, -FAR_TILES], [i, FAR_TILES]], [[-FAR_TILES, i], [FAR_TILES, i]]] as const) p.moveTo(...at([a[0] + 0.5, a[1] + 0.5])), p.lineTo(...at([b[0] + 0.5, b[1] + 0.5]));
      (p.strokeStyle = thin), (p.lineWidth = dpr), p.stroke();
    }
    if (this.img) {
      const i = c.frames > 1 ? Math.floor(t * c.speed) % c.frames : 0, [x, y] = on([0, 0]);
      p.imageSmoothingEnabled = false;
      const draw = (img: HTMLCanvasElement) => { p.setTransform(side, 0, 0, 1, x, y), p.drawImage(img, i * fw, 0, fw, fh, 0, 0, fw * s, fh * s), p.setTransform(1, 0, 0, 1, 0, 0); };
      const [fx, fy] = on(c.foot), shown = !!c.floor && !this.sketch && (this.part === 'mask' || this.part === 'floor');
      this.walker.draw(p, this.art, shown ? c : undefined, this.img, i, draw, (dx, dy) => [fx + dx * s * side, fy + dy * s], s);
    }
    // What it gives shows while that is worked on, not while shapes are drawn.
    if (this.part !== 'lights' && this.part !== 'effects' && !this.group.size) return;
    for (const g of c.lights ?? []) {
      const [x, y] = on(g.at), r = g.reach * s, rgb = LAMP_COLOURS[g.colour].air, glow = p.createRadialGradient(x, y, 0, x, y, r), air = (a: number) => `rgba(${rgb >> 16},${(rgb >> 8) & 255},${rgb & 255},${a})`;
      glow.addColorStop(0, air(Math.min(0.6, 0.4 * g.bright / 100))), glow.addColorStop(1, air(0)), (p.fillStyle = glow), p.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    // The effects as in a level, in still air, and stronger, as smoke hardly shows on a dark background. Fireflies are out whatever the hour.
    const [x, y] = on(c.foot);
    for (const e of effectsOn(flora(libId(TRYING)), { x: 0, y: 0, z: 0 }, this.flip)) for (const d of effectDots(e, t, 0, 1)) (p.globalAlpha = Math.min(1, 1.8 * d.a)), (p.fillStyle = SQUAD_64[d.c]), p.fillRect(x + d.x * s, y + d.y * s, d.w * s, d.h * s);
    p.globalAlpha = 1;
  }
}
const FAR_TILES = 6;
/** How far up smoke and sparks get, in px. */
const RISE = 42;
const canvasOf = ({ w, h, px }: Pixels) => { const c = document.createElement('canvas'); (c.width = w), (c.height = h), c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(px), w, h), 0, 0); return c; };
