// Marking what goes: boxes, shapes and patches that wait until they are erased (areas.ts), with the pointer, what is drawn over the
// level and the bar with what can be done. The brush, which takes at once, is in main.ts.

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { project, surfaceZ, unproject } from '../world/iso';
import { MIN_SIZE, type Level, type Thing } from '../world/levelFile';
import { spotOf } from '../world/offGrid';
import { boxOf, boxPulled, Census, centreOf, fewer, Marked, middlesOf, safeTiles, sidesOf, sizeOf, sweep, tally, type Area, type Sums } from './areas';
import type { Camera } from './camera';
import type { LevelDoc } from './document';
import { Doomed } from './doomed';
import { canErase } from './edit';
import type { By } from './enlarge';
import { groupOf, kindOf, takeOut, wants, type Eraser, type Taken } from './eraser';
import type { What } from './eraserPanel';
import { Kept } from './kept';
import { crossOver, dotAt, lineOver } from './lines';
import { Patches } from './patches';
import type { Item } from './picture';
import type { Rect } from '../world/near';
import { nameFor } from './tools';
import { meant } from './under';

export interface Host {
  readonly view: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly cam: Camera;
  readonly doc: LevelDoc;
  readonly e: Eraser;
  readonly bar: HTMLElement;
  /** All that is drawn for the things in this part of the level, in order. */
  items(part: Rect): Item[];
  /** Another one when the level or the art is. */
  name(): string;
  /** The view is moving. */
  moving(): boolean;
  /** Px of the window that the panels cover on each side. */
  clear(): { l: number; r: number; t: number; b: number };
  redraw(): void;
  refresh(): void;
  /** The numbers in the panel are others. */
  counted(): void;
  take(v: Taken): void;
  /** Opens the level's size with this frame. */
  crop(by: By): void;
}
type Held =
  | { kind: 'draw'; from: Vec; had: number; free: boolean } // `had`: how many corners there were
  | { kind: 'box'; n: number; a: Vec; moved: boolean }
  | { kind: 'corner'; n: number; at: number; moved: boolean }
  | { kind: 'shift'; n: number; last: Vec; moved: boolean }
  | { kind: 'patch'; from: Vec; last: Vec; far: boolean };
interface Now { key: string; marked: Marked; red: Doomed; safe: ReadonlySet<number> }

const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const EYE = '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>', CROSS = '<path d="m6 6 12 12M18 6 6 18"/>';
const PULL = 26, HOLD = 34; // px on the screen: how near its start a line jumps to it, and how far it has to go to come loose again
const ONE: Record<string, string> = { Trees: 'tree', Bushes: 'bush', 'Rocks and wood': 'rock or log', 'Small plants': 'small plant' };

export class EraseTool {
  peeking = false;
  private areas: readonly Area[] = [];
  private on = 0; // the area that was made or held last
  private keep = false; // the next one is a part to keep
  private draft?: { at: Vec[]; keep: boolean };
  /** What was marked before each step. What is erased starts over. */
  private past: (readonly Area[])[] = [];
  private next: (readonly Area[])[] = [];
  private held?: Held;
  private mouse?: Vec;
  private spot?: Vec; // on the land under the pointer, in world px. Also a little outside the level
  private home = false; // the pointer is so near the start of the shape that the line jumps to it
  private touching = false;
  private version = 0;
  private level?: Level;
  private size = 0; // of that level, as one number
  private known = -1; // the version of the level these areas are of
  private readonly red = new Kept();
  private readonly pale = new Kept();
  private census?: Census;
  private censusOf = -1;
  private tallied?: { of: Level; version: number; all: What['all'] };
  private last?: Now;
  private sums?: { key: string; sums: Sums };
  private took = { ms: 0, at: 0 };
  private patches?: { key: string; all: Patches };
  private pointed?: { t: Thing; set: ReadonlySet<Thing>; red: Doomed; n: number };
  private lookedAt = '';
  private waits?: { set?: ReadonlySet<Thing>; since: number };

  constructor(private readonly h: Host) {
    const { bar } = h;
    bar.addEventListener('click', (ev) => {
      const what = (ev.target as Element).closest<HTMLElement>('[data-do]')?.dataset.do;
      if (what === 'more' || what === 'keep') { this.keep = what === 'keep'; if (h.e.how === 'patch' && this.keep) h.e.how = 'shape'; h.refresh(); }
      if (what === 'erase') this.erase();
      if (what === 'drop') this.drop(), h.refresh();
    });
    const eye = (ev: Event) => !!(ev.target as Element).closest('[data-do=look]');
    bar.addEventListener('pointerdown', (ev) => { if (eye(ev)) this.look(true); });
    bar.addEventListener('keydown', (ev) => { if (eye(ev) && (ev.key === ' ' || ev.key === 'Enter')) ev.preventDefault(), ev.stopPropagation(), this.look(true); });
    for (const type of ['pointerup', 'pointercancel', 'keyup', 'blur']) addEventListener(type, () => this.look(false));
    bar.addEventListener('focusout', () => this.look(false));
  }
  private look(on: boolean) { if (this.peeking !== on) (this.peeking = on), this.h.redraw(); }

  // ---------- what is marked ----------
  /** Something is marked, or being drawn. */
  get any() { return this.areas.length > 0 || !!this.draft; }
  get drawing() { return !!this.draft; }
  get busy() { return !!this.held && this.held.kind !== 'patch'; }
  private changed() { this.version++, this.h.redraw(); }
  private remember() { this.past.push(this.areas), (this.next = []); }
  private put(n: number, a: Area) { (this.areas = this.areas.map((o, i) => (i === n ? a : o))), this.changed(); }
  /** Lets go of all that is marked. */
  drop() {
    (this.areas = []), (this.past = []), (this.next = []), (this.draft = this.held = this.pointed = undefined), (this.keep = this.home = this.peeking = false), (this.on = 0), (this.h.e.outside = false);
    this.changed();
  }
  /** The level may be another one, or not what it was when things were marked. */
  private fresh() {
    const { doc } = this.h, { level, version } = doc;
    if (level === this.level && version === this.known) return;
    if (this.any && (level !== this.level || this.size !== level.grid.w * 1000 + level.grid.h)) this.drop();
    else if (this.areas.some((a) => a.things)) (this.areas = this.areas.filter((a) => !a.things)), (this.past = this.next = []), this.changed();
    (this.level = level), (this.size = level.grid.w * 1000 + level.grid.h), (this.known = version), (this.pointed = undefined), (this.lookedAt = '');
  }
  private counts(): Census {
    const { doc } = this.h;
    if (!this.census || this.census.level !== doc.level || this.censusOf !== doc.version) (this.census = new Census(doc.level)), (this.censusOf = doc.version);
    return this.census;
  }
  /** What the eraser is set to, as one word. */
  private setting() { const { e, name } = this.h; return [name.call(this.h), e.only, e.ground, e.part, e.outside, ...e.kinds].join(); }
  private redFor(marked: Marked, setting: string, safe: ReadonlySet<number>) {
    let look = 7;
    for (let i = 0; i < setting.length; i++) look = Math.imul(look ^ setting.charCodeAt(i), 16777619);
    return new Doomed(this.h.doc.level, { ...this.h.e }, marked, safe, (part) => this.h.items(part), look);
  }
  /** The areas there are, and the one that is being drawn as if it were closed here. */
  private now(): Now {
    this.fresh();
    const { draft, spot, held, h } = this, setting = this.setting(), at = draft && [...draft.at, ...(spot && !(held?.kind === 'draw' && held.free && !this.home) ? [spot] : [])], key = [setting, this.version, at && spot && `${spot.x},${spot.y}`].join();
    if (this.last?.key === key) return this.last;
    const all = draft && at!.length > 2 ? [...this.areas, { how: 'shape' as const, keep: draft.keep, at: at! }] : this.areas, marked = new Marked(h.doc.level, all, h.e.outside), safe = safeTiles(this.counts(), h.e);
    return (this.last = { key, marked, safe, red: this.redFor(marked, setting, safe) });
  }
  private summed(): Sums {
    const now = this.now();
    if (this.sums?.key !== now.key) { const t = performance.now(); (this.sums = { key: now.key, sums: sweep(this.counts(), this.h.e, now.marked) }), (this.took = { ms: performance.now() - t, at: performance.now() }); }
    return this.sums.sums;
  }
  /** What the panel says there is. */
  what(): What {
    this.fresh();
    const { doc } = this.h;
    if (this.tallied?.of !== doc.level || this.tallied.version !== doc.version) this.tallied = { of: doc.level, version: doc.version, all: tally(doc.level) };
    return { all: this.tallied.all, here: this.any ? this.summed() : undefined, crop: !doc.level.room && this.areas.some((a) => !a.things && !a.keep) };
  }
  /** The level as it would be, for as long as someone holds the eye. `had`: the last one, when it is still right. */
  without<T extends { key: string }>(had: T | undefined, make: (key: string, level: Level) => T): T | undefined {
    if (!this.peeking || !this.areas.length) return;
    const now = this.now(), key = `without ${now.key}`, { doc, e } = this.h;
    if (had?.key === key) return had;
    const out: Taken = { things: [], built: [], ground: [] }, l = doc.level, level: Level = { ...l, grid: { ...l.grid, tiles: l.grid.tiles.slice() } }; // a tile is never changed, only put another in its place
    sweep(this.counts(), e, now.marked, out), takeOut(level, out);
    return make(key, level);
  }

  // ---------- what can be done ----------
  /** False when there is nothing to erase. */
  erase(): boolean {
    if (!this.areas.length || this.draft) return false;
    const out: Taken = { things: [], built: [], ground: [] };
    sweep(this.counts(), this.h.e, this.now().marked, out);
    if (!out.things.length && !out.built.length && !out.ground.length) return false;
    this.drop(), this.h.take(out);
    return true;
  }
  /** Return: closes what is drawn, or erases what is marked. */
  enter() { return this.draft ? this.close() : this.erase(); }
  /** Escape. False when there is nothing to let go of. `begun`: only what is being drawn. */
  escape(begun = false) {
    if (this.held) this.cancel();
    else if (this.draft) (this.draft = undefined), (this.home = false), this.changed();
    else if (this.areas.length && !begun) this.drop();
    else return false;
    if (!begun) this.h.refresh();
    return true;
  }
  /** Lets go of the corner that was set last. */
  less() {
    if (!this.draft || this.held) return false;
    this.draft.at.pop();
    if (!this.draft.at.length) this.draft = undefined;
    if (this.mouse) this.track(this.mouse);
    return this.changed(), this.h.refresh(), true;
  }
  /** Undo and redo go through what is marked first. False: there is nothing of that. */
  step(way: 'undo' | 'redo') {
    this.fresh();
    if (way === 'undo' && this.draft) return this.less();
    const [from, to] = way === 'undo' ? [this.past, this.next] : [this.next, this.past], was = from.pop();
    if (!was) return false;
    to.push(this.areas), (this.areas = was), (this.on = was.length - 1);
    if (!was.length) this.keep = false;
    return this.changed(), this.h.refresh(), true;
  }
  get canUndo() { return !!this.draft || this.past.length > 0; }
  get canRedo() { return this.next.length > 0; }
  /** The frame of the level, put round what is marked. */
  crop() {
    const { grid: g } = this.h.doc.level, all = this.areas.filter((a) => !a.keep).flatMap((a) => a.at), f = (n: number) => Math.round(n / TILE);
    if (!all.length) return;
    const along = (side: 'x' | 'y', long: number) => { const from = Math.min(long - MIN_SIZE, Math.max(0, f(Math.min(...all.map((p) => p[side]))))), to = Math.min(long, Math.max(from + MIN_SIZE, f(Math.max(...all.map((p) => p[side]))))); return [-from, to - long]; };
    const [W, E] = along('x', g.w), [N, S] = along('y', g.h);
    this.h.crop({ W, E, N, S });
  }
  /** What is marked, to have it back after the size was looked at. */
  saved() { const { areas, past, next, on } = this, { outside } = this.h.e; return () => { (this.areas = areas), (this.past = past), (this.next = next), (this.on = on), (this.h.e.outside = outside), this.changed(); }; }

  // ---------- the pointer ----------
  private px() { const { cam } = this.h; return cam.dpr / cam.scale; }
  private onLand(p: Vec) { const { grid: g } = this.h.doc.level; return project(p.x, p.y, surfaceZ(g, p.x, p.y)); }
  /** Where a place in the level is in the window. */
  private inWindow(p: Vec): Vec { const { cam } = this.h, o = cam.origin, q = this.onLand(p); return { x: (o.x + q.x * cam.scale) / cam.dpr, y: (o.y + q.y * cam.scale) / cam.dpr }; }
  private near(p: Vec, at: Vec, px: number) { const q = this.inWindow(p); return Math.hypot(q.x - at.x, q.y - at.y) <= (this.touching ? 1.8 * px : px); }
  private placeAt(at: Vec): Vec {
    const { cam, doc } = this.h, hit = cam.pick(doc.level.grid, at);
    if (hit) return { x: (hit.x + 0.5) * TILE + hit.off.x, y: (hit.y + 0.5) * TILE + hit.off.y };
    const q = cam.toLevel(at);
    return unproject(q.x, q.y);
  }
  /** It pulls from 26 px and holds a little longer, so it doesn't flicker. A small shape pulls less, so there is room for its corners. */
  private nearHome(at: Vec) {
    const all = this.draft?.at;
    if (!all || all.length < 3) return false;
    const a = this.inWindow(all[0]), far = Math.max(...all.map((q) => { const b = this.inWindow(q); return Math.hypot(b.x - a.x, b.y - a.y); }));
    return Math.hypot(at.x - a.x, at.y - a.y) <= Math.min(this.home ? HOLD : PULL, far * 0.4);
  }
  private track(at: Vec) { (this.mouse = at), (this.home = this.nearHome(at)), (this.spot = this.home ? this.draft!.at[0] : this.placeAt(at)); }
  leave() { (this.mouse = this.spot = undefined), (this.home = false); }
  /** Where an area is held to move it, when it is big enough to have room for that. */
  private holdOf(a: Area): Vec | undefined {
    if (a.things || this.h.e.how === 'patch') return;
    const q = a.at.map((p) => this.inWindow(p)), xs = q.map((p) => p.x), ys = q.map((p) => p.y);
    return Math.max(...xs) - Math.min(...xs) < 90 || Math.max(...ys) - Math.min(...ys) < 50 ? undefined : centreOf(a.at);
  }
  /** What can be held at a point: a corner, the dot between two of them, or the middle. The area that was held last comes first. */
  private gripAt(at: Vec): { n: number; corner?: number; between?: number } | undefined {
    if (this.draft || this.h.e.how === 'patch') return;
    const order = this.areas.map((_, n) => n).sort((a, b) => +(b === this.on) - +(a === this.on));
    for (const n of order) {
      const a = this.areas[n];
      if (a.things) continue;
      const corner = a.at.findIndex((q) => this.near(q, at, 11));
      if (corner >= 0) return { n, corner };
      const between = a.how === 'shape' ? middlesOf(a.at).findIndex((q) => this.near(q, at, 9)) : -1;
      if (between >= 0) return { n, between };
      const hold = this.holdOf(a);
      if (hold && this.near(hold, at, 15)) return { n };
    }
  }

  press(at: Vec, ev: { altKey: boolean; shiftKey: boolean; pointerType: string }) {
    this.fresh(), (this.touching = ev.pointerType === 'touch'), this.track(at);
    const { e } = this.h, p = this.spot!;
    if (e.how === 'patch') return this.patch(true), void (this.held = { kind: 'patch', from: at, last: at, far: false });
    const g = this.gripAt(at);
    if (g) {
      this.remember(), (this.on = g.n);
      const a = this.areas[g.n];
      if (g.between !== undefined) this.put(g.n, { ...a, at: a.at.toSpliced(g.between + 1, 0, p) }), (this.held = { kind: 'corner', n: g.n, at: g.between + 1, moved: false });
      else this.held = g.corner !== undefined ? { kind: 'corner', n: g.n, at: g.corner, moved: false } : { kind: 'shift', n: g.n, last: p, moved: false };
      return;
    }
    const keep = ev.altKey || (this.keep && !ev.shiftKey);
    if (e.how === 'box') { this.remember(), (this.areas = [...this.areas, { how: 'box', keep, at: boxOf(p, p) }]), (this.on = this.areas.length - 1), (this.held = { kind: 'box', n: this.on, a: p, moved: false }); return this.changed(); }
    const d = this.draft;
    if (d && d.at.length > 2 && (this.home || this.near(d.at.at(-1)!, at, 5))) return void this.close(); // the first corner closes it, and so does a double click
    if (!d) this.draft = { at: [p], keep }; else d.at.push(p);
    (this.held = { kind: 'draw', from: at, had: this.draft!.at.length - 1, free: false }), this.changed();
  }
  move(at: Vec, ev: { pointerType: string }) {
    const was = this.held;
    this.fresh(), (this.touching = ev.pointerType === 'touch'), this.track(at), this.h.redraw();
    const { held: d, h: { cam, doc } } = this, p = this.spot!;
    if (!d || d !== was) return;
    if (d.kind === 'patch') {
      if (Math.hypot(at.x - d.from.x, at.y - d.from.y) > 6) d.far = true;
      if (d.far) cam.pan(at.x - d.last.x, at.y - d.last.y), cam.keepIn(doc.level.grid);
      return void (d.last = at);
    }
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
      const f = (n: number) => (a.how === 'box' ? Math.round(n / TILE) * TILE : n), x = f(p.x - d.last.x), y = f(p.y - d.last.y);
      if (x || y) (d.moved = true), (d.last = { x: d.last.x + x, y: d.last.y + y }), this.put(d.n, { ...a, at: a.at.map((q) => ({ x: q.x + x, y: q.y + y })) });
    }
  }
  release() {
    const d = this.held;
    this.held = undefined;
    if (!d) return;
    if (d.kind === 'patch') { if (!d.far) this.mark(); }
    else if (d.kind === 'draw') {
      const all = this.draft?.at;
      if (all && d.free) {
        all.push(...fewer(all.splice(d.had), 6 * this.px()));
        // What was drawn inside the pull of the start would leave a little hook there.
        while (all.length > Math.max(3, d.had) && this.near(all.at(-1)!, this.inWindow(all[0]), PULL)) all.pop();
        if (all.length > 2 && (!d.had || this.home)) return void this.close();
      }
    } else if (!d.moved || !sizeOf(this.areas[d.n].at)) this.undone(); // one that moved nothing, or has nothing in it, is as if it never was
    this.changed(), this.h.refresh();
  }
  private undone() { (this.areas = this.past.pop() ?? []), (this.on = this.areas.length - 1); }
  /** Two fingers on the level, or Escape: what was begun is let go of. */
  cancel() {
    const d = this.held;
    this.held = undefined;
    if (d?.kind === 'draw' && this.draft) { this.draft.at.length = d.had; if (!d.had) this.draft = undefined; }
    if (d && d.kind !== 'draw' && d.kind !== 'patch') this.undone();
    if (d) this.changed();
  }
  /** Closes the shape that is being drawn. */
  close(): boolean {
    const d = this.draft;
    if (!d || d.at.length < 3) return false;
    (this.draft = this.held = undefined), (this.home = false);
    if (sizeOf(d.at) >= (TILE * TILE) / 2) this.remember(), (this.areas = [...this.areas, { how: 'shape', keep: d.keep, at: d.at }]), (this.on = this.areas.length - 1);
    return this.changed(), this.h.refresh(), true;
  }

  // ---------- patches ----------
  private patchesNow() {
    const { e, name } = this.h, key = [name.call(this.h), e.loose, e.alike].join();
    if (this.patches?.key !== key) (this.patches = { key, all: new Patches(this.counts(), { ...e }) }), (this.pointed = undefined);
    return this.patches.all;
  }
  /** What is lit is held on to, and small plants give way to what is bigger. */
  private under(at: Vec): Thing | undefined {
    const { h, pointed } = this, p = h.cam.toLevel(at), px = this.px() * (this.touching ? 1.6 : 1), far = 16 * px;
    const items = h.items({ left: p.x - far, right: p.x + far, top: p.y - far, bottom: p.y + far });
    const t = meant(items, p, px, (o) => { if (!canErase(o) || !wants(h.e, kindOf(o))) return; return (groupOf(kindOf(o)) === 'Small plants' ? 11 : 0) + (pointed && !pointed.set.has(o) ? 5 : 0); });
    if (t || !pointed) return t;
    // In a gap between two of them it is still the same patch.
    const gap = Math.max(44, (Math.min(h.e.loose, 9) * TILE) / this.px() / 2) * this.px(), c = p, close = (o: Thing) => { const s = spotOf(o), q = this.onLand(s); return Math.hypot(q.x - c.x, q.y - c.y) < gap; };
    for (const o of pointed.set) if (close(o)) return pointed.t;
  }
  /** The patch that is pointed at. `at`: at once, for a click. */
  private patch(at = false) {
    const { h, mouse } = this;
    if (h.e.how !== 'patch' || !mouse || h.moving()) return void (this.pointed = undefined);
    if (this.held) return this.pointed;
    const all = this.patchesNow(), { cam } = h, look = [this.patches!.key, this.setting(), mouse.x, mouse.y, cam.x, cam.y, cam.scale].join();
    if (look === this.lookedAt) return this.pointed;
    const t = this.under(mouse), set = t && all.of(t, at ? 1e4 : 6);
    if (t && !set) return h.redraw(), this.pointed; // it is a gigantic one
    // Another patch has to be meant for a moment before it takes over, so crossing one leaf of it changes nothing.
    if (this.pointed && set !== this.pointed.set) {
      if (this.waits?.set !== set) this.waits = { set, since: performance.now() };
      if (!at && performance.now() - this.waits!.since < 80) return setTimeout(h.redraw, 85), this.pointed;
    }
    (this.lookedAt = look), (this.waits = undefined);
    if (!t || !set) return void (this.pointed = undefined);
    if (this.pointed?.set === set && this.pointed.red) return (this.pointed.t = t), this.pointed;
    const marked = new Marked(h.doc.level, [{ how: 'patch', keep: false, at: [], things: set }]);
    let n = 0;
    for (const o of set) if (wants(h.e, kindOf(o))) n++;
    return (this.pointed = { t, set, n, red: this.redFor(marked, `patch ${++this.version} ${this.setting()}`, new Set()) });
  }
  private markedAt(set: ReadonlySet<Thing>) { return this.areas.findIndex((a) => a.things === set); }
  /** A click marks the patch, or lets go of it when it is marked. */
  private mark() {
    const { pointed } = this;
    if (!pointed) return;
    const n = this.markedAt(pointed.set);
    this.remember(), (this.areas = n < 0 ? [...this.areas, { how: 'patch', keep: false, at: [], things: pointed.set }] : this.areas.filter((_, i) => i !== n)), (this.on = this.areas.length - 1);
  }

  // ---------- what is said ----------
  /** The note beside the pointer. */
  chip(): string {
    if (this.home) return this.held ? 'Let go to close' : 'Click to close';
    const { pointed, h: { e, doc } } = this;
    if (e.how !== 'patch' || !pointed || this.held || !this.mouse) return '';
    const k = kindOf(pointed.t), group = groupOf(k), all = (e.alike ? group : nameFor(k, doc.whole.look)).toLowerCase();
    return `${pointed.n.toLocaleString('en')} ${pointed.n === 1 && e.alike ? ONE[group] ?? all : all}${this.markedAt(pointed.set) >= 0 ? ' marked. Click to let go' : ''}`;
  }
  cursor(): string {
    if (this.h.e.how === 'patch') return this.held?.kind === 'patch' && this.held.far ? 'grabbing' : 'pointer';
    if (this.home) return 'pointer';
    const g = this.mouse && !this.held ? this.gripAt(this.mouse) : undefined;
    return this.held?.kind === 'shift' || (g && g.corner === undefined && g.between === undefined) ? 'move' : g ? 'pointer' : 'crosshair';
  }
  /** What can be done with what is marked. It has one place, at the bottom in the middle of the level, where the hint is otherwise. */
  shown(on: boolean) {
    const { bar, e } = this.h, show = on && this.areas.length > 0 && !this.draft;
    if (bar.hidden === show) (bar.hidden = !show), document.body.classList.toggle('marked', show);
    if (!show) return;
    const { things, going, ground } = this.summed(), exit = (going.get('exit') ?? 0) > 0, some = things - +exit, n = some.toLocaleString('en');
    const text = things ? (!exit ? `Erase ${n}<span class="lab"> thing${some === 1 ? '' : 's'}</span>` : some ? `Erase ${n} + the exit` : 'Erase the exit') : ground ? 'Erase the ground' : 'Nothing here';
    const html = `${e.how === 'patch' ? '' : `<div class="seg" role="group" aria-label="What the next area does"><button data-do="more" aria-pressed="${!this.keep}" aria-label="Mark more">Mark<span class="lab"> more</span></button><button data-do="keep" aria-pressed="${this.keep}" aria-label="Keep this part">Keep<span class="lab"> this part</span></button></div>`}<button data-do="look" title="Hold to see it without them">${svg(EYE)}<span class="lab">Hold to look</span></button><button class="go" data-do="erase"${things || ground ? '' : ' disabled'}>${text}</button><button data-do="drop" aria-label="Let go of what is marked" title="Let go of what is marked">${svg(CROSS)}</button>`;
    if (this.barWas !== html) { const id = bar.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.do : undefined; (bar.innerHTML = this.barWas = html), id && bar.querySelector<HTMLElement>(`[data-do=${id}]`)?.focus(); }
    this.place();
  }
  private barWas = '';
  place() {
    const { bar, clear } = this.h, f = clear(), w = bar.offsetWidth, map = document.getElementById('map')!.getBoundingClientRect(), phone = innerWidth <= 720;
    if (bar.hidden) return;
    const from = phone ? 8 : map.width ? Math.max(f.l, map.right + 12) : f.l, to = phone ? innerWidth - 8 : document.getElementById('zoom')!.getBoundingClientRect().left - 12;
    bar.style.left = `${Math.round(Math.max(from, Math.min(to - w, (phone ? innerWidth : f.l + innerWidth - f.r) / 2 - w / 2)))}px`;
    bar.style.top = phone ? `${Math.round(document.getElementById('side')!.getBoundingClientRect().top || innerHeight - 70) - bar.offsetHeight - 8}px` : '';
  }

  // ---------- over the level ----------
  draw(origin: Vec) {
    this.fresh();
    if (this.peeking) return;
    const { h } = this, { ctx, cam, doc, e } = h, { grid: g } = doc.level, still = !h.moving(), pointed = this.patch();
    if (this.any) {
      const now = this.now();
      if (this.red.draw(ctx, now.red, [now.red], g, origin, cam, !still)) h.redraw();
      // The numbers follow as often as they can without holding the hand up.
      if (this.sums?.key !== now.key) { if (performance.now() - this.took.at > 4 * this.took.ms) this.summed(), h.counted(), this.shown(true); else h.redraw(); }
    } else this.red.forget();
    if (pointed && this.markedAt(pointed.set) < 0) { ctx.globalAlpha = 0.65; if (this.pale.draw(ctx, pointed.red, [pointed.red], g, origin, cam, !still)) h.redraw(); ctx.globalAlpha = 1; }
    const s = cam.scale, on = (p: Vec) => { const q = this.onLand(p); return { x: origin.x + q.x * s, y: origin.y + q.y * s }; };
    const trace = (at: readonly Vec[], shut: boolean) => { const p = new Path2D(); for (const q of sidesOf(at, shut)) { const c = on(q); p.lineTo(c.x, c.y); } if (shut) p.closePath(); return p; };
    const { mouse, held, draft } = this, grip = mouse && !held ? this.gripAt(mouse) : undefined, grips = e.how !== 'patch';
    for (const [n, a] of this.areas.entries()) {
      if (a.things) continue;
      lineOver(ctx, trace(a.at, true), '#fff', n === this.on ? 2 : 1.5, cam.dpr, a.keep ? [6, 6] : []);
      if (!grips) continue;
      const hold = held ? undefined : this.holdOf(a);
      if (hold) crossOver(ctx, on(hold), 14, !!grip && grip.n === n && grip.corner === undefined && grip.between === undefined, cam.dpr);
      if (a.how === 'shape' && this.holdOf(a)) for (const [i, q] of middlesOf(a.at).entries()) { const hot = grip?.n === n && grip.between === i; dotAt(ctx, on(q), hot ? 5 : 3, hot ? '#ffd75e' : '#b9b7c4', cam.dpr); }
      a.at.forEach((q, i) => { const hot = (grip?.n === n && grip.corner === i) || (held?.kind === 'corner' && held.n === n && held.at === i); dotAt(ctx, on(q), hot ? 7 : 5, hot ? '#ffd75e' : '#fff', cam.dpr); });
    }
    if (!draft) return;
    const { at } = draft, free = held?.kind === 'draw' && held.free, ends = this.spot && mouse && (!free || this.home) ? [...at, this.spot] : at;
    lineOver(ctx, trace(ends, false), '#fff', 2, cam.dpr, draft.keep ? [6, 6] : []);
    if (ends.length > 2 && !this.home) (ctx.globalAlpha = 0.5), lineOver(ctx, trace([ends.at(-1)!, at[0]], false), '#fff', 1, cam.dpr, [3, 6]), (ctx.globalAlpha = 1);
    if (!free) at.forEach((q, i) => i && dotAt(ctx, on(q), 4, '#fff', cam.dpr));
    if (this.home) dotAt(ctx, on(at[0]), 14, '#ffd75e66', cam.dpr);
    dotAt(ctx, on(at[0]), this.home ? 9 : at.length > 2 ? 7 : 5, '#ffd75e', cam.dpr);
  }
}
