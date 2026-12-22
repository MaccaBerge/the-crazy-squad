// The level map in the corner: the whole level, who and what matters most in it, and the part that is on screen. Click it
// to go there.

import type { Vec } from '../movement';
import { isEnemy } from '../world/enemies';
import { TILE } from '../world/constants';
import { project, STEP, tileAt } from '../world/iso';
import type { Level, Thing } from '../world/levelFile';
import type { Art } from './art';
import type { Camera } from './camera';
import { miniature, type Frame } from './miniature';
import type { Item } from './picture';

const WIDTH = 208, HEIGHT = 122; // CSS px
const REST = 150; // ms without a change before the map is drawn again
export const MARKS = { start: '#ffffff', exit: '#ffd75e', enemy: '#ff6a55' } as const;
const markOf = (t: Thing) => (t.kind === 'start' ? MARKS.start : t.kind === 'exit' ? MARKS.exit : isEnemy(t.kind) ? MARKS.enemy : undefined);

export class Overview {
  private readonly land = document.createElement('canvas');
  private frame?: Frame;
  private drawn = -1; // the version of the level that is on it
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

  /** Brings the map up to date. True while a change still waits to be drawn, so the caller comes back. */
  show(l: Level, version: number, items: Item[], now: number): boolean {
    const { cam, view } = this, dpr = cam.dpr, w = Math.round(WIDTH * dpr), h = Math.round(HEIGHT * dpr);
    let stale = version !== this.drawn || view.width !== w;
    if (version !== this.waits) (this.waits = version), (this.since = now);
    if (stale && (!this.frame || view.width !== w || now - this.since >= REST)) {
      this.frame = miniature(this.land, l, this.art, w, h, items);
      this.drawn = version;
      (stale = false), (this.seen = '');
    }
    const f = this.frame!, key = [cam.x, cam.y, cam.scale, cam.w, cam.h, version].join();
    if (key === this.seen) return stale;
    this.seen = key;
    if (view.width !== w || view.height !== h) (view.width = w), (view.height = h);
    const ctx = view.getContext('2d')!, at = (p: Vec) => ({ x: f.x + p.x * f.scale, y: f.y + p.y * f.scale });
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this.land, 0, 0);
    // The squad's start and the exit last, so nothing lies over them.
    const rank = (t: Thing) => (t.kind === 'start' ? 2 : t.kind === 'exit' ? 1 : 0);
    for (const t of l.things.filter(markOf).sort((a, b) => rank(a) - rank(b))) {
      const p = at(project((t.x + 0.5) * TILE, (t.y + 0.5) * TILE, tileAt(l.grid, t.x, t.y)!.h * STEP));
      ctx.beginPath(), ctx.arc(p.x, p.y, (rank(t) ? 3.5 : 2.5) * dpr, 0, 7);
      (ctx.fillStyle = markOf(t)!), (ctx.strokeStyle = '#241520'), (ctx.lineWidth = 2 * dpr);
      ctx.stroke(), ctx.fill();
    }
    const a = at(cam.toLevel({ x: 0, y: 0 })), b = at(cam.toLevel({ x: cam.w / dpr, y: cam.h / dpr }));
    const x = Math.max(dpr, a.x), y = Math.max(dpr, a.y);
    (ctx.strokeStyle = '#fff'), (ctx.lineWidth = 1.5 * dpr);
    ctx.strokeRect(x, y, Math.min(w - dpr, b.x) - x, Math.min(h - dpr, b.y) - y);
    return stale;
  }
}
