// A small piece of a level round one asset from the library, drawn as the game draws it: with someone from the squad beside
// it, on any ground, by day or in the evening. Dragging the picture moves it on the ground it stands on.

import { project } from '../world/iso';
import { makeTile, newPainterly, type Level } from '../world/levelFile';
import { FLORA, MATERIALS, shelve, type Material } from '../world/painterly/pack';
import { libId, type Card } from '../library/card';
import { around, boxesOf } from '../library/extras';
import { boundsOf, type Pixels } from '../library/picture';
import type { Vec } from '../movement';
import { PRESETS } from '../world/painterly/sky';
import type { Art } from './art';
import { TRYING } from './library';
import { inOrder, PainterlyScreen } from './painterlyPicture';
import { drawItems, picture, type Item } from './picture';

export type SceneGround = Extract<Material, 'forest-grass' | 'trail' | 'rocky-ground'>;
export type SceneHour = 'day' | 'evening' | 'night';
const SIZE = 18, MID = 9, TILE = 16;
export const HOURS: Record<SceneHour, number> = { day: 13, evening: PRESETS[2].hour, night: PRESETS[3].hour };

/** Where the pointer is: px from the foot as the picture was drawn, the ground there in tiles from the foot, and how many px still count as a hit. */
export interface Held { x: number; y: number; tile: [number, number]; near: number }
/** What the pointer and the arrow keys do in the scene. */
export interface Hand { down: (p: Held) => void; move: (p: Held) => void; up: () => void; key: (dx: number, dy: number) => void; /** The pointer to show there. */ over: (p: Held) => string }

export class ArtScene {
  ground: SceneGround = 'forest-grass';
  hour: SceneHour = 'evening';
  flip = false;
  /** What it is held up against, on the left: the drawing it takes the place of. */
  private beside?: string;
  private card?: Card;
  private level?: Level;
  private items: Item[] = [];
  private version = 0;
  private running = false;
  private screen?: PainterlyScreen;
  private readonly over = document.createElement('canvas');
  private readonly plain = document.createElement('canvas'); // without WebGL
  private scale = 3;
  private placed?: { s: number; origin: Vec };
  private fixed?: { s: number; origin: Vec }; // while something is held, the picture stays where it is
  private foot = { x: 0, y: 0 }; // on the canvas
  /** What can be taken hold of now, and which of them is picked. */
  part: 'ground' | 'lights' | 'effects' | 'none' = 'ground';
  pick = 0;

  constructor(private readonly root: HTMLElement, private readonly art: Art, hand: Hand) {
    try { this.screen = new PainterlyScreen(art); root.append(this.screen.canvas); } catch { root.append(this.plain); }
    root.append(this.over);
    let down = false;
    const spot = (e: PointerEvent): Held => {
      const box = root.getBoundingClientRect(), dpr = devicePixelRatio || 1, k = this.scale;
      const x = ((e.clientX - box.left) * dpr - this.foot.x) / k * (this.flip ? -1 : 1), y = ((e.clientY - box.top) * dpr - this.foot.y) / k;
      return { x, y, tile: [(y + x / 2) / TILE, (y - x / 2) / TILE], near: 11 * dpr / k };
    };
    root.onpointerdown = (e) => { if (!this.card || e.button) return; root.setPointerCapture(e.pointerId), (down = true), (this.fixed = this.placed), hand.down(spot(e)); };
    root.onpointermove = (e) => { if (down) hand.move(spot(e)); else if (this.card) root.style.cursor = hand.over(spot(e)); };
    root.onpointerup = root.onpointercancel = () => { if (down) (down = false), (this.fixed = undefined), hand.up(); };
    root.onkeydown = (e) => {
      const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (by && this.card) e.preventDefault(), hand.key(by[0] * (this.flip ? -1 : 1), by[1]);
    };
  }

  /** Shows it with this description. `pixels`: when the picture or its bends have to be made again. */
  async show(card: Card | undefined, pixels?: Pixels, beside?: string) {
    this.card = card && { ...card, id: TRYING, ...(pixels ? { shows: boundsOf(pixels, card.frame[0]) } : {}) };
    this.beside = beside;
    if (this.card) {
      shelve(this.card);
      if (pixels) await this.art.painterly.restock({ id: libId(TRYING), img: canvasOf(pixels) });
    }
    this.build();
  }
  /** The size of the picture, where its foot is and what of it shows. */
  get size() { return this.card?.frame; }
  get stands(): readonly [number, number] { return this.card?.foot ?? [0, 0]; }
  get shows() { return this.card?.shows ?? [0, 0, 0, 0]; }
  /** The same picture with another description, while it is dragged. */
  move(card: Card) { this.card = { ...card, id: TRYING, shows: this.card?.shows }; shelve(this.card), this.build(); }

  /** How much ground it takes to either side of its foot, twice. */
  private wide(c: Card) { const [l, u, r, d] = around(boxesOf(c)), all = [2 * Math.max(-l, r), 2 * Math.max(-u, d)]; return this.flip ? [all[1], all[0]] : all; }

  build() {
    const c = this.card;
    if (!c) return void (this.level = undefined);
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
  stop() { this.running = false; FLORA.delete(libId(TRYING)); (this.card = undefined), (this.level = undefined); }
  private frame = () => { if (!this.running) return; this.draw(performance.now() / 1000), requestAnimationFrame(this.frame); };

  private draw(t: number) {
    const { root, over, level: l, card: c } = this, dpr = devicePixelRatio || 1, w = Math.round(root.clientWidth * dpr), h = Math.round(root.clientHeight * dpr), ctx = over.getContext('2d')!;
    if (over.width !== w || over.height !== h) (over.width = w), (over.height = h);
    ctx.clearRect(0, 0, w, h);
    const canvas = this.screen?.canvas ?? this.plain;
    canvas.hidden = !l;
    if (!l || !c || !w || !h) return;
    const [left, top, right, bottom] = c.shows ?? [0, 0, ...c.frame], [bx, by] = this.wide(c), wide = Math.max(right - c.foot[0], c.foot[0] - left, (bx + by) * 8 + 24) * 2 + 24, up = Math.max(c.foot[1] - top, ...(c.effects ?? []).filter((e) => e.kind === 'smoke').map((e) => c.foot[1] - e.at[1] + 40)), down = Math.max(bottom - c.foot[1], (bx + by) * 4) + 20;
    const s = (this.scale = this.fixed?.s ?? Math.max(1, Math.min(5 * dpr, Math.floor(Math.min(w / wide, h / (up + down + 24)))))), mid = project((MID + 0.5) * 16, (MID + 0.5) * 16, 0);
    const origin = this.fixed?.origin ?? { x: Math.round(w / 2 - mid.x * s), y: Math.round((h + (up - down) * s) / 2 - mid.y * s) }, still = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : t;
    this.placed = { s, origin };
    if (this.screen && !this.screen.lost) this.screen.draw({ width: w, height: h }, dpr, l, inOrder(this.items), `${this.version}`, origin, s, { lit: true, seconds: still, marks: false, squash: () => 1, still: () => false });
    else { if (this.plain.width !== w || this.plain.height !== h) (this.plain.width = w), (this.plain.height = h); const p = this.plain.getContext('2d')!; p.clearRect(0, 0, w, h), drawItems(p, this.items, origin, s, 0, () => 1); }
    // Where it stands, what nobody walks through, and what else can be set in the picture.
    const at = (x: number, y: number) => { const p = project((MID + 0.5) * TILE + (this.flip ? y : x) * TILE, (MID + 0.5) * TILE + (this.flip ? x : y) * TILE, 0); return [origin.x + p.x * s, origin.y + p.y * s] as const; };
    const line = (colour = '#ffd75e') => { for (const [c, width] of [['#241520', 4], [colour, 2]] as const) (ctx.strokeStyle = c), (ctx.lineWidth = width * dpr), ctx.stroke(); };
    const boxes = boxesOf(c), [x, y] = at(0, 0), r = 5 * dpr;
    (this.foot = { x, y });
    boxes.forEach(([a, b, d, e], i) => {
      const on = this.part === 'ground' && i === this.pick, corners = [at(a, b), at(d, b), at(d, e), at(a, e)];
      ctx.beginPath();
      for (const p of corners) ctx.lineTo(...p);
      ctx.closePath(), line(on || this.part !== 'ground' || boxes.length === 1 ? '#ffd75e' : '#b9975a');
      if (on) for (const [u, v] of corners) (ctx.fillStyle = '#241520'), ctx.fillRect(u - 6 * dpr, v - 6 * dpr, 12 * dpr, 12 * dpr), (ctx.fillStyle = '#ffd75e'), ctx.fillRect(u - 4 * dpr, v - 4 * dpr, 8 * dpr, 8 * dpr);
    });
    const spots = this.part === 'lights' ? c.lights : this.part === 'effects' ? c.effects : undefined;
    if (this.part === 'ground' || this.part === 'none') ctx.beginPath(), ctx.moveTo(x - r, y), ctx.lineTo(x + r, y), ctx.moveTo(x, y - r), ctx.lineTo(x, y + r), line();
    spots?.forEach((g, i) => {
      const u = x + (g.at[0] - c.foot[0]) * s * (this.flip ? -1 : 1), v = y + (g.at[1] - c.foot[1]) * s;
      ctx.beginPath(), ctx.arc(u, v, (i === this.pick ? 9 : 6) * dpr, 0, 7), line(i === this.pick ? '#fff' : '#ffd75e');
    });
  }
}
const canvasOf = ({ w, h, px }: Pixels) => { const c = document.createElement('canvas'); (c.width = w), (c.height = h), c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(px), w, h), 0, 0); return c; };
