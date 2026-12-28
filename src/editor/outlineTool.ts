// Drawing boxes and shapes on the level, and changing them after: the pointer, the corners and the lines. What they are for is up
// to the tool that goes on from here: eraseTool.ts marks what goes, limitTool.ts makes areas where the squad can't go.

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { project, surfaceZ, unproject } from '../world/iso';
import { boxOf, boxPulled, centreOf, fewer, middlesOf, sidesOf, sizeOf, type Area } from './areas';
import type { Camera } from './camera';
import type { LevelDoc } from './document';
import { crossOver, dotAt, lineOver } from './lines';

export interface OutlineHost {
  readonly ctx: CanvasRenderingContext2D;
  readonly cam: Camera;
  readonly doc: LevelDoc;
  redraw(): void;
  refresh(): void;
}
type Held =
  | { kind: 'draw'; from: Vec; had: number; free: boolean } // `had`: how many corners there were
  | { kind: 'box'; n: number; a: Vec; moved: boolean }
  | { kind: 'corner'; n: number; at: number; moved: boolean }
  | { kind: 'shift'; n: number; last: Vec; moved: boolean; from?: Vec }; // `from`: it only moves once the pointer is well away from here
/** What was pressed with the pointer. */
export interface Press { altKey: boolean; shiftKey: boolean; pointerType: string }
const PULL = 26, HOLD = 34; // px on the screen: how near its start a line jumps to it, and how far it has to go to come loose again

export abstract class OutlineTool<H extends OutlineHost = OutlineHost> {
  protected abstract areas: readonly Area[];
  protected on = 0; // the area that was made or held last
  protected draft?: { at: Vec[]; keep: boolean };
  protected held?: Held;
  protected mouse?: Vec;
  protected spot?: Vec; // on the land under the pointer, in world px. Also a little outside the level
  protected home = false; // the pointer is so near the start of the shape that the line jumps to it
  protected touching = false;

  constructor(protected readonly h: H) {}

  /** What the next area is drawn as. */
  protected abstract get how(): Area['how'];
  /** An area is about to be made or changed. */
  protected abstract remember(): void;
  /** It came to nothing, so it is as if it never was. */
  protected abstract undone(): void;
  /** The level may be another one, or not what it was. */
  protected abstract fresh(): void;
  /** A gesture is over, and what it did stays. */
  protected settled() {}
  protected changed() { this.h.redraw(); }
  /** Whether the next area is a part to keep. */
  protected keeps(_: Press) { return false; }
  /** Whether this area shows its corners, so they can be held. */
  protected gripped(_: number) { return true; }
  get drawing() { return !!this.draft; }
  protected put(n: number, a: Area) { (this.areas = this.areas.map((o, i) => (i === n ? a : o))), this.changed(); }

  /** Lets go of the corner that was set last. */
  less() {
    if (!this.draft || this.held) return false;
    this.draft.at.pop();
    if (!this.draft.at.length) this.draft = undefined;
    if (this.mouse) this.track(this.mouse);
    return this.changed(), this.h.refresh(), true;
  }

  // ---------- the pointer ----------
  protected px() { const { cam } = this.h; return cam.dpr / cam.scale; }
  protected onLand(p: Vec) { const { grid: g } = this.h.doc.level; return project(p.x, p.y, surfaceZ(g, p.x, p.y)); }
  /** Where a place in the level is in the window. */
  protected inWindow(p: Vec): Vec { const { cam } = this.h, o = cam.origin, q = this.onLand(p); return { x: (o.x + q.x * cam.scale) / cam.dpr, y: (o.y + q.y * cam.scale) / cam.dpr }; }
  protected near(p: Vec, at: Vec, px: number) { const q = this.inWindow(p); return Math.hypot(q.x - at.x, q.y - at.y) <= (this.touching ? 1.8 * px : px); }
  protected placeAt(at: Vec): Vec {
    const { cam, doc } = this.h, hit = cam.pick(doc.level.grid, at);
    if (hit) return { x: (hit.x + 0.5) * TILE + hit.off.x, y: (hit.y + 0.5) * TILE + hit.off.y };
    const q = cam.toLevel(at);
    return unproject(q.x, q.y);
  }
  /** It pulls from 26 px and holds a little longer, so it doesn't flicker. A small shape pulls less, so there is room for its corners. */
  protected nearHome(at: Vec) {
    const all = this.draft?.at;
    if (!all || all.length < 3) return false;
    const a = this.inWindow(all[0]), far = Math.max(...all.map((q) => { const b = this.inWindow(q); return Math.hypot(b.x - a.x, b.y - a.y); }));
    return Math.hypot(at.x - a.x, at.y - a.y) <= Math.min(this.home ? HOLD : PULL, far * 0.4);
  }
  protected track(at: Vec) { (this.mouse = at), (this.home = this.nearHome(at)), (this.spot = this.home ? this.draft!.at[0] : this.placeAt(at)); }
  leave() { (this.mouse = this.spot = undefined), (this.home = false); }
  /** Where an area is held to move it, when it is big enough to have room for that. */
  protected holdOf(a: Area): Vec | undefined {
    if (a.things || this.how === 'patch') return;
    const q = a.at.map((p) => this.inWindow(p)), xs = q.map((p) => p.x), ys = q.map((p) => p.y);
    return Math.max(...xs) - Math.min(...xs) < 90 || Math.max(...ys) - Math.min(...ys) < 50 ? undefined : centreOf(a.at);
  }
  /** What can be held at a point: a corner, the dot between two of them, or the middle. The area that was held last comes first. */
  protected gripAt(at: Vec): { n: number; corner?: number; between?: number } | undefined {
    if (this.draft || this.how === 'patch') return;
    const order = this.areas.map((_, n) => n).sort((a, b) => +(b === this.on) - +(a === this.on));
    for (const n of order) {
      const a = this.areas[n];
      if (a.things || !this.gripped(n)) continue;
      const corner = a.at.findIndex((q) => this.near(q, at, 11));
      if (corner >= 0) return { n, corner };
      const between = a.how === 'shape' ? middlesOf(a.at).findIndex((q) => this.near(q, at, 9)) : -1;
      if (between >= 0) return { n, between };
      const hold = this.holdOf(a);
      if (hold && this.near(hold, at, 15)) return { n };
    }
  }

  press(at: Vec, ev: Press) {
    this.fresh(), (this.touching = ev.pointerType === 'touch'), this.track(at);
    const p = this.spot!, g = this.gripAt(at);
    if (g) {
      this.remember(), (this.on = g.n);
      const a = this.areas[g.n];
      if (g.between !== undefined) this.put(g.n, { ...a, at: a.at.toSpliced(g.between + 1, 0, p) }), (this.held = { kind: 'corner', n: g.n, at: g.between + 1, moved: false });
      else this.held = g.corner !== undefined ? { kind: 'corner', n: g.n, at: g.corner, moved: false } : { kind: 'shift', n: g.n, last: p, moved: false };
      return;
    }
    const keep = this.keeps(ev);
    if (this.how === 'box') { this.remember(), (this.areas = [...this.areas, { how: 'box', keep, at: boxOf(p, p) }]), (this.on = this.areas.length - 1), (this.held = { kind: 'box', n: this.on, a: p, moved: false }); return this.changed(); }
    const d = this.draft;
    if (d && d.at.length > 2 && (this.home || this.near(d.at.at(-1)!, at, 5))) return void this.close(); // the first corner closes it, and so does a double click
    if (!d) this.draft = { at: [p], keep }; else d.at.push(p);
    (this.held = { kind: 'draw', from: at, had: this.draft!.at.length - 1, free: false }), this.changed();
  }
  move(at: Vec, ev: { pointerType: string }) {
    const was = this.held;
    this.fresh(), (this.touching = ev.pointerType === 'touch'), this.track(at), this.h.redraw();
    const { held: d } = this, p = this.spot!;
    if (!d || d !== was) return;
    if (d.kind === 'draw') {
      const all = this.draft!.at, last = all.at(-1)!;
      if (Math.hypot(at.x - d.from.x, at.y - d.from.y) > 10) d.free = true;
      if (d.free && !this.home && Math.hypot(p.x - last.x, p.y - last.y) > 3) all.push(p);
      return this.changed();
    }
    const a = this.areas[d.n];
    if (d.kind === 'box') d.moved = true, this.put(d.n, { ...a, at: boxOf(d.a, p) });
    if (d.kind === 'corner') d.moved = true, this.put(d.n, { ...a, at: a.how === 'box' ? boxPulled(a.at, d.at, p) : a.at.with(d.at, p) });
    if (d.kind === 'shift') {
      if (d.from && !d.moved && Math.hypot(at.x - d.from.x, at.y - d.from.y) <= 6) return;
      const f = (n: number) => (a.how === 'box' ? Math.round(n / TILE) * TILE : n), x = f(p.x - d.last.x), y = f(p.y - d.last.y);
      if (x || y) (d.moved = true), (d.last = { x: d.last.x + x, y: d.last.y + y }), this.put(d.n, { ...a, at: a.at.map((q) => ({ x: q.x + x, y: q.y + y })) });
    }
  }
  release() {
    const d = this.held;
    this.held = undefined;
    if (!d) return;
    if (d.kind === 'draw') {
      const all = this.draft?.at;
      if (all && d.free) {
        all.push(...fewer(all.splice(d.had), 6 * this.px()));
        // What was drawn inside the pull of the start would leave a little hook there.
        while (all.length > Math.max(3, d.had) && this.near(all.at(-1)!, this.inWindow(all[0]), PULL)) all.pop();
        if (all.length > 2 && (!d.had || this.home)) return void this.close();
      }
    } else if (!d.moved || !sizeOf(this.areas[d.n].at)) this.undone(); // one that moved nothing, or has nothing in it, is as if it never was
    else this.settled();
    this.changed(), this.h.refresh();
  }
  /** Two fingers on the level, or Escape: what was begun is let go of. */
  cancel() {
    const d = this.held;
    this.held = undefined;
    if (d?.kind === 'draw' && this.draft) { this.draft.at.length = d.had; if (!d.had) this.draft = undefined; }
    if (d && d.kind !== 'draw') this.undone();
    if (d) this.changed();
  }
  /** Closes the shape that is being drawn. */
  close(): boolean {
    const d = this.draft;
    if (!d || d.at.length < 3) return false;
    (this.draft = this.held = undefined), (this.home = false);
    if (sizeOf(d.at) >= (TILE * TILE) / 2) this.remember(), (this.areas = [...this.areas, { how: 'shape', keep: d.keep, at: d.at }]), (this.on = this.areas.length - 1), this.settled();
    return this.changed(), this.h.refresh(), true;
  }

  // ---------- over the level ----------
  private paths = new WeakMap<readonly Vec[], { version: number; path: Path2D }>();
  private pathOf(at: readonly Vec[], shut: boolean) { const p = new Path2D(); for (const q of sidesOf(at, shut)) { const c = this.onLand(q); p.lineTo(c.x, c.y); } if (shut) p.closePath(); return p; }
  /** An area's edge on the land, for a view that has its corner here. It is worked out once for each version of the level, and put in place after that. */
  protected trace(origin: Vec, at: readonly Vec[]): Path2D {
    const { cam: { scale }, doc: { version } } = this.h, had = this.paths.get(at), path = had?.version === version ? had.path : this.pathOf(at, true), out = new Path2D();
    if (path !== had?.path) this.paths.set(at, { version, path });
    return out.addPath(path, new DOMMatrix([scale, 0, 0, scale, origin.x, origin.y])), out;
  }
  draw(origin: Vec) {
    const { ctx, cam } = this.h;
    const s = cam.scale, on = (p: Vec) => { const q = this.onLand(p); return { x: origin.x + q.x * s, y: origin.y + q.y * s }; };
    const line = (at: readonly Vec[]) => { const p = new Path2D(); return p.addPath(this.pathOf(at, false), new DOMMatrix([s, 0, 0, s, origin.x, origin.y])), p; };
    const { mouse, held, draft } = this, grip = mouse && !held ? this.gripAt(mouse) : undefined, grips = this.how !== 'patch';
    for (const [n, a] of this.areas.entries()) {
      if (a.things) continue;
      lineOver(ctx, this.trace(origin, a.at), '#fff', n === this.on ? 2 : 1.5, cam.dpr, a.keep ? [6, 6] : []);
      if (!grips || !this.gripped(n)) continue;
      const hold = held ? undefined : this.holdOf(a);
      if (hold) crossOver(ctx, on(hold), 14, !!grip && grip.n === n && grip.corner === undefined && grip.between === undefined, cam.dpr);
      if (a.how === 'shape' && this.holdOf(a)) for (const [i, q] of middlesOf(a.at).entries()) { const hot = grip?.n === n && grip.between === i; dotAt(ctx, on(q), hot ? 5 : 3, hot ? '#ffd75e' : '#b9b7c4', cam.dpr); }
      a.at.forEach((q, i) => { const hot = (grip?.n === n && grip.corner === i) || (held?.kind === 'corner' && held.n === n && held.at === i); dotAt(ctx, on(q), hot ? 7 : 5, hot ? '#ffd75e' : '#fff', cam.dpr); });
    }
    if (!draft) return;
    const { at } = draft, free = held?.kind === 'draw' && held.free, ends = this.spot && mouse && (!free || this.home) ? [...at, this.spot] : at;
    lineOver(ctx, line(ends), '#fff', 2, cam.dpr, draft.keep ? [6, 6] : []);
    if (ends.length > 2 && !this.home) (ctx.globalAlpha = 0.5), lineOver(ctx, line([ends.at(-1)!, at[0]]), '#fff', 1, cam.dpr, [3, 6]), (ctx.globalAlpha = 1);
    if (!free) at.forEach((q, i) => i && dotAt(ctx, on(q), 4, '#fff', cam.dpr));
    if (this.home) dotAt(ctx, on(at[0]), 14, '#ffd75e66', cam.dpr);
    dotAt(ctx, on(at[0]), this.home ? 9 : at.length > 2 ? 7 : 5, '#ffd75e', cam.dpr);
  }
}
