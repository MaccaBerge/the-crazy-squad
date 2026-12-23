// A small piece of a level round one asset from the library, drawn as the game draws it: with someone from the squad beside
// it, on any ground, by day or in the evening. Dragging the picture moves it on the ground it stands on.

import { project } from '../world/iso';
import { makeTile, newPainterly, type Level } from '../world/levelFile';
import { FLORA, MATERIALS, shelve, type Material } from '../world/painterly/pack';
import { circles, libId, type Card } from '../library/card';
import { boundsOf, type Pixels } from '../library/picture';
import type { Art } from './art';
import { TRYING } from './library';
import { inOrder, PainterlyScreen } from './painterlyPicture';
import { drawItems, picture, type Item } from './picture';

export type SceneGround = Extract<Material, 'forest-grass' | 'trail' | 'rocky-ground'>;
const SIZE = 18, MID = 9;

export class ArtScene {
  ground: SceneGround = 'forest-grass';
  day = false;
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

  constructor(private readonly root: HTMLElement, private readonly art: Art, /** The picture was dragged this many px. */ moved: (dx: number, dy: number, done: boolean) => void) {
    try { this.screen = new PainterlyScreen(art); root.append(this.screen.canvas); } catch { root.append(this.plain); }
    root.append(this.over);
    let from: { x: number; y: number; dx: number; dy: number } | undefined;
    root.onpointerdown = (e) => { if (!this.card) return; root.setPointerCapture(e.pointerId); from = { x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; };
    root.onpointermove = (e) => {
      if (!from) return;
      const k = this.scale / (devicePixelRatio || 1), dx = Math.round((e.clientX - from.x) / k), dy = Math.round((e.clientY - from.y) / k);
      if (dx !== from.dx || dy !== from.dy) moved((dx - from.dx) * (this.flip ? -1 : 1), dy - from.dy, false), (from.dx = dx), (from.dy = dy);
    };
    root.onpointerup = root.onpointercancel = () => { if (from && (from.dx || from.dy)) moved(0, 0, true); from = undefined; };
    root.onkeydown = (e) => {
      const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (by && this.card) e.preventDefault(), moved(by[0] * (this.flip ? -1 : 1), by[1], true);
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
  /** The same picture with another description, while it is dragged. */
  move(card: Card) { this.card = { ...card, id: TRYING, shows: this.card?.shows }; shelve(this.card), this.build(); }

  build() {
    const c = this.card;
    if (!c) return void (this.level = undefined);
    const l = newPainterly('Scene', SIZE), wet = c.on === 'water', [a, b] = this.flip ? [c.blocks[1], c.blocks[0]] : c.blocks, side = Math.ceil(a / 2) + 1, front = Math.ceil(b / 2);
    l.grid.soil = l.grid.soil!.map(() => MATERIALS.indexOf(this.ground)) as typeof l.grid.soil;
    if (wet) for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (Math.abs(x - MID) <= 2 + Math.ceil(a / 2) && Math.abs(y - MID) <= 1 + Math.ceil(b / 2)) l.grid.tiles[y * SIZE + x] = makeTile(0, '~')!;
    l.things = [
      { kind: libId(TRYING), x: MID, y: MID, ...(this.flip ? { flip: true } : {}) },
      { kind: 'start', ...(wet ? { x: Math.min(SIZE - 1, MID + 3 + Math.ceil(a / 2)), y: MID } : { x: MID + Math.max(1, Math.round((a + 1) / 2)), y: MID - Math.max(1, Math.round((b + 1) / 2)) + 1 }) },
      ...(this.beside ? [{ kind: libId(this.beside), x: MID - side - 2, y: MID + front + 2 } as const] : []),
      ...(wet ? [] : [{ kind: 'twilight-grass-tuft', x: MID - side, y: MID + front + 1 } as const, { kind: 'twilight-spruce', x: MID - side - 1, y: Math.max(0, MID - front - 4) } as const]),
    ];
    l.light = { ...l.light, ...(this.day ? { time: 13 } : {}), moves: false };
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
    const [left, top, right, bottom] = c.shows ?? [0, 0, ...c.frame], wide = Math.max(right - c.foot[0], c.foot[0] - left, (c.blocks[0] + c.blocks[1]) * 8 + 24) * 2 + 24, up = c.foot[1] - top, down = Math.max(bottom - c.foot[1], (c.blocks[0] + c.blocks[1]) * 4) + 20;
    const s = (this.scale = Math.max(1, Math.min(5 * dpr, Math.floor(Math.min(w / wide, h / (up + down + 24)))))), mid = project((MID + 0.5) * 16, (MID + 0.5) * 16, 0);
    const origin = { x: Math.round(w / 2 - mid.x * s), y: Math.round((h + (up - down) * s) / 2 - mid.y * s) }, still = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : t;
    if (this.screen && !this.screen.lost) this.screen.draw({ width: w, height: h }, dpr, l, inOrder(this.items), `${this.version}`, origin, s, { lit: true, seconds: still, marks: false, squash: () => 1, still: () => false });
    else { if (this.plain.width !== w || this.plain.height !== h) (this.plain.width = w), (this.plain.height = h); const p = this.plain.getContext('2d')!; p.clearRect(0, 0, w, h), drawItems(p, this.items, origin, s, 0, () => 1); }
    // Where it stands, and what nobody walks through.
    const at = (x: number, y: number) => { const p = project((MID + 0.5) * 16 + x, (MID + 0.5) * 16 + y, 0); return [origin.x + p.x * s, origin.y + p.y * s] as const; }, [i, j] = (this.flip ? [c.blocks[1], c.blocks[0]] : c.blocks).map((n) => n * 8);
    const line = () => { for (const [colour, width] of [['#241520', 4], ['#ffd75e', 2]] as const) (ctx.strokeStyle = colour), (ctx.lineWidth = width * dpr), ctx.stroke(); };
    ctx.beginPath();
    if (circles(c.blocks).length) for (const [x, y] of [[-i, -j], [i, -j], [i, j], [-i, j]]) ctx.lineTo(...at(x, y));
    ctx.closePath(), line();
    const [x, y] = at(0, 0), r = 5 * dpr;
    ctx.beginPath(), ctx.moveTo(x - r, y), ctx.lineTo(x + r, y), ctx.moveTo(x, y - r), ctx.lineTo(x, y + r), line();
  }
}
const canvasOf = ({ w, h, px }: Pixels) => { const c = document.createElement('canvas'); (c.width = w), (c.height = h), c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(px), w, h), 0, 0); return c; };
