// Drawing no-go areas on the level: a box or a shape that the squad can't walk into, or stays inside (world/limits.ts). What is drawn is in the
// level at once, as one step of undo. How it is drawn and changed after is the eraser's too (outlineTool.ts).

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { boundsOf, within, type Limit } from '../world/limits';
import type { Level } from '../world/levelFile';
import { boxOf, centreOf, type Area } from './areas';
import { landAt } from './document';
import type { LimitsShown } from './limitPanel';
import { OutlineTool, type OutlineHost, type Press } from './outlineTool';

/** What a new one says until something else is written. */
export const USUAL = "We shouldn't go this way.";
/** Its corners lie as a box's do: then it stays one when a corner is pulled. */
const isBox = (at: readonly Vec[]) => at.length === 4 && at.every((p, i) => { const q = at[(i + 1) % 4]; return p.x % TILE === 0 && p.y % TILE === 0 && (i % 2 ? p.x === q.x : p.y === q.y); });

export class LimitTool extends OutlineTool<OutlineHost> {
  how: 'box' | 'shape' = 'shape';
  stay = false; // the next one is to stay inside
  protected areas: readonly Area[] = [];
  protected on = -1; // none is picked
  private was: readonly Area[] = [];
  private level?: Level;
  private known = -1; // the version of the level these are from
  private readonly tests = new WeakMap<readonly Vec[], (p: Vec) => boolean>();

  private get limits() { return this.h.doc.level.limits ?? []; }
  protected fresh() {
    const { level, version } = this.h.doc;
    if (level === this.level && version === this.known) return;
    if (level !== this.level) this.drop();
    (this.level = level), (this.known = version), (this.areas = this.limits.map(({ at, stay }) => ({ how: isBox(at) ? 'box' : 'shape', keep: !!stay, at })));
    if (this.on >= this.areas.length) this.on = -1;
  }
  protected remember() { this.was = this.areas; }
  protected undone() { this.areas = this.was; if (!this.areas[this.on]) this.on = -1; }
  /** What was drawn or pulled goes into the level. */
  protected settled() {
    const { limits } = this, { on } = this;
    if (this.areas.length === limits.length && this.areas.every((a, n) => a.at === limits[n].at)) return;
    this.save(this.areas.map(({ at, keep }, n) => (!limits[n] ? { at, says: USUAL, ...(keep ? { stay: true } : {}) } : limits[n].at === at ? limits[n] : { ...limits[n], at }))), (this.on = on);
  }
  private save(all: Limit[]) {
    const { doc } = this.h;
    doc.begin(), this.write(all), doc.commit();
  }
  private write(all: Limit[]) { const { doc } = this.h; if (all.length) doc.level.limits = all; else delete doc.level.limits; doc.touch({ ...landAt([]), less: true }); }

  /** One to stay inside has a broken line. */
  protected keeps() { return this.stay; }
  /** Only the one that is picked shows its corners. */
  protected gripped(n: number) { return n === this.on; }
  /** The one at a point of the window. One to stay inside is only taken by its edge: the rest of the level is in it, and is drawn on. */
  private under(m: Vec) { const p = this.spot!; return this.areas.findLastIndex(({ at, keep }) => { if (keep) return this.onEdge(at, m); let is = this.tests.get(at); if (!is) this.tests.set(at, (is = within(at))); return is(p); }); }
  private onEdge(at: readonly Vec[], m: Vec) {
    const { ctx, cam } = this.h;
    ctx.save(), ctx.resetTransform(), (ctx.lineWidth = (this.touching ? 28 : 16) * cam.dpr);
    const on = ctx.isPointInStroke(this.trace(cam.origin, at), m.x * cam.dpr, m.y * cam.dpr);
    return ctx.restore(), on;
  }
  press(at: Vec, ev: Press) {
    this.fresh(), (this.touching = ev.pointerType === 'touch'), this.track(at);
    const n = this.draft || this.gripAt(at) ? -1 : this.under(at);
    if (n >= 0) return this.remember(), (this.on = n), (this.held = { kind: 'shift', n, last: this.spot!, moved: false, from: at }), this.changed();
    super.press(at, ev);
    if (this.draft) this.on = -1;
  }

  // ---------- what the panel asks ----------
  get picked() { return this.on >= 0; }
  shown(): LimitsShown { this.fresh(); return { how: this.how, stay: this.stay, all: this.limits, on: this.limits[this.on] ? this.on : -1, start: this.start() }; }
  /** Whether the squad begins in the one that is picked: then it isn't kept out, or it is kept in. */
  private start() { const s = this.h.doc.level.things.find((t) => t.kind === 'start'), l = this.limits[this.on]; return !!s && !!l && within(l.at)({ x: (s.x + 0.5) * TILE, y: (s.y + 0.5) * TILE }); }
  /** Picks one. Returns where its middle is. */
  pick(n: number): Vec | undefined { this.fresh(); if (!this.areas[n]) return; (this.draft = undefined), (this.on = n), this.changed(); return centreOf(this.areas[n].at); }
  /** One to stay inside round the whole level. */
  round() { this.fresh(), this.drop(), this.remember(), (this.areas = [...this.areas, { how: 'box', keep: true, at: this.whole() }]), (this.on = this.areas.length - 1), this.settled(), this.changed(); }
  /** Who says what, and which way round it is. The gesture stays open while someone writes: whoever calls closes it. */
  tell(what: Partial<Limit>) {
    this.fresh();
    const { on, limits } = this;
    if (!limits[on]) return;
    const { who, ...rest } = { ...limits[on], ...what };
    this.h.doc.begin(), this.write(limits.map((l, n) => (n === on ? { ...rest, ...(who !== undefined ? { who } : {}) } : l)));
  }
  remove() { this.fresh(); const { on } = this; if (this.held || !this.limits[on]) return false; this.on = -1; this.save(this.limits.filter((_, n) => n !== on)); return this.changed(), this.h.refresh(), true; }
  drop() { (this.draft = this.held = undefined), (this.home = false), (this.on = -1); }
  /** Escape. False when there is nothing to let go of. */
  escape() {
    if (this.held) this.cancel();
    else if (this.draft || this.on >= 0) this.drop(), this.changed();
    else return false;
    return this.h.refresh(), true;
  }

  // ---------- over the level ----------
  private edge: readonly Vec[] = [];
  /** The level's own corners, the same ones as long as it is as big, so its edge is worked out once. */
  private whole() { const { w, h } = this.h.doc.level.grid, { x, y } = this.edge[2] ?? {}; return x === w * TILE && y === h * TILE ? this.edge : (this.edge = boxOf({ x: 0, y: 0 }, { x: w * TILE - 1, y: h * TILE - 1 })); }
  /** The note beside the pointer: what is said there. */
  chip() {
    if (this.draft) return this.home ? 'Click to close' : '';
    const n = this.mouse && this.spot && !this.held ? this.under(this.mouse) : -1;
    return n < 0 || n === this.on ? '' : this.limits[n]?.says ?? '';
  }
  cursor() { const { mouse } = this; return this.held ? '' : mouse && !this.draft && (this.gripAt(mouse) || (this.spot && this.under(mouse) >= 0)) ? 'move' : 'crosshair'; }
  draw(origin: Vec) {
    this.fresh();
    const { ctx } = this.h;
    // Red is where the squad can't go: in the one kind, and beside all of the other.
    for (const [n, a] of this.areas.entries()) if (!a.keep) (ctx.fillStyle = n === this.on ? '#ff5a4a66' : '#ff5a4a3a'), ctx.fill(this.trace(origin, a.at), 'evenodd');
    const stay = this.areas.filter((a) => a.keep);
    if (stay.length) {
      ctx.save();
      for (const { at } of stay) { const p = this.trace(origin, at); p.rect(-1, -1, ctx.canvas.width + 2, ctx.canvas.height + 2), ctx.clip(p, 'evenodd'); }
      (ctx.fillStyle = '#ff5a4a3a'), ctx.fill(this.trace(origin, this.whole())), ctx.restore();
    }
    super.draw(origin);
  }
}
