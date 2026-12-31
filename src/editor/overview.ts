// The level map in the corner: the whole level, who and what matters most in it, and the part that is on screen. Click it
// to go there.

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import type { Level } from '../world/levelFile';
import type { Art } from './art';
import type { Camera } from './camera';
import { frameOf, miniature, type Frame } from './miniature';
import type { Item } from './picture';
import { hasSnow } from '../world/snow';
import { smallOf, snowOver, type Colours } from './small';

const WIDTH = 208, HEIGHT = 122; // CSS px
const BIG = 64 * 64; // tiles
const REST = 150, CALM = 1200; // ms without a change before the map is drawn again, and that of a gigantic level
/** A dot on it: a spot in px of the level. The higher its rank, the bigger, and the later it is drawn. */
export interface Dot { at: Vec; colour: string; rank: number }

export class Overview {
  private readonly land = document.createElement('canvas');
  private frame?: Frame;
  private drawn = -1; // the version of the level that is on it
  private marked: Dot[] = []; // its dots. Places, not things: until it is drawn again the level may be another one
  private undotted = true;
  private waits = -1;
  private since = 0;
  private seen = '';

  constructor(private readonly view: HTMLCanvasElement, private readonly art: Art, private readonly cam: Camera, go: (to: Vec) => void) {
    view.style.width = `${WIDTH}px`;
    view.style.height = `${HEIGHT}px`;
    const look = (e: PointerEvent) => {
      const f = this.frame, box = view.getBoundingClientRect(), k = view.width / box.width;
      if (f) go({ x: ((e.clientX - box.left) * k - f.x) / f.scale, y: ((e.clientY - box.top) * k - f.y) / f.scale });
    };
    view.addEventListener('pointerdown', (e) => { view.setPointerCapture(e.pointerId); look(e); });
    view.addEventListener('pointermove', (e) => { if (view.hasPointerCapture(e.pointerId)) look(e); });
  }

  /** A big level, where a tile is hardly a px: its colours alone. */
  private plain(l: Level, colours: Colours, w: number, h: number): Frame {
    const f = frameOf(l, w, h), ctx = ((this.land.width = w), (this.land.height = h), this.land.getContext('2d')!), k = TILE * f.scale;
    (ctx.imageSmoothingEnabled = true), (ctx.imageSmoothingQuality = 'high');
    ctx.setTransform(k, k / 2, -k, k / 2, f.x, f.y), ctx.drawImage(smallOf(l, colours), 0, 0), ctx.setTransform(1, 0, 0, 1, 0, 0);
    return f;
  }
  /** A small level as it is, but for the snow, which only the shader makes: that is laid over it tile by tile. */
  private fine(l: Level, w: number, h: number, items: Item[]): Frame {
    const f = miniature(this.land, l, this.art, w, h, items), k = TILE * f.scale, ctx = this.land.getContext('2d')!;
    if (l.look === 'painterly' && (l.weather.snow || hasSnow(l.grid))) (ctx.globalCompositeOperation = 'source-atop'), ctx.setTransform(k, k / 2, -k, k / 2, f.x, f.y), ctx.drawImage(snowOver(l), 0, 0), ctx.setTransform(1, 0, 0, 1, 0, 0), (ctx.globalCompositeOperation = 'source-over');
    return f;
  }

  /** Its dots are others than before, though the level is the same. */
  redot() { this.undotted = true; }

  /** Brings the map up to date. True while a change still waits to be drawn, so the caller comes back. */
  show(l: Level, version: number, items: () => Item[], colours: () => Colours, dots: () => Dot[], now: number): boolean {
    const { cam, view } = this, dpr = cam.dpr, w = Math.round(WIDTH * dpr), h = Math.round(HEIGHT * dpr);
    let stale = version !== this.drawn || view.width !== w;
    if (version !== this.waits) (this.waits = version), (this.since = now);
    if (stale && (!this.frame || view.width !== w || now - this.since >= (l.grid.w * l.grid.h > 4 * BIG ? CALM : REST))) {
      this.frame = l.look === 'painterly' && l.grid.w * l.grid.h > BIG ? this.plain(l, colours(), w, h) : this.fine(l, w, h, items());
      this.drawn = version;
      (stale = false), (this.undotted = true);
    }
    // The squad's start and the exit last, so nothing lies over them.
    if (this.undotted && !stale) (this.undotted = false), (this.marked = dots().sort((a, b) => a.rank - b.rank)), (this.seen = '');
    const f = this.frame!, key = [cam.x, cam.y, cam.scale, cam.w, cam.h, version].join();
    if (key === this.seen) return stale;
    this.seen = key;
    if (view.width !== w || view.height !== h) (view.width = w), (view.height = h);
    const ctx = view.getContext('2d')!, at = (p: Vec) => ({ x: f.x + p.x * f.scale, y: f.y + p.y * f.scale });
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this.land, 0, 0);
    for (const { at: spot, colour, rank } of this.marked) {
      const p = at(spot);
      ctx.beginPath(), ctx.arc(p.x, p.y, (rank > 1 ? 3.5 : 2.5) * dpr, 0, 7);
      (ctx.fillStyle = colour), (ctx.strokeStyle = '#241520'), (ctx.lineWidth = 2 * dpr);
      ctx.stroke(), ctx.fill();
    }
    const a = at(cam.toLevel({ x: 0, y: 0 })), b = at(cam.toLevel({ x: cam.w / dpr, y: cam.h / dpr }));
    const x = Math.max(dpr, a.x), y = Math.max(dpr, a.y);
    (ctx.strokeStyle = '#fff'), (ctx.lineWidth = 1.5 * dpr);
    ctx.strokeRect(x, y, Math.min(w - dpr, b.x) - x, Math.min(h - dpr, b.y) - y);
    return stale;
  }
}
