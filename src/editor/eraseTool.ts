// Marking what goes: boxes, shapes and patches that wait until they are erased (areas.ts), with the pointer, what is drawn over the
// level and the bar with what can be done. The brush, which takes at once, is in main.ts.

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { type Level, type Thing } from '../world/levelFile';
import { spotOf } from '../world/offGrid';
import { Census, Marked, safeTiles, sweep, tally, type Area, type Sums } from './areas';
import { Doomed } from './doomed';
import { canErase } from './edit';
import { groupOf, kindOf, takeOut, wants, type Eraser, type Taken } from './eraser';
import type { What } from './eraserPanel';
import { planRound, type Plan } from './sizePlan';
import { Kept } from './kept';
import { lineOver } from './lines';
import { OutlineTool, type OutlineHost, type Press } from './outlineTool';
import { Patches } from './patches';
import type { Item } from './picture';
import type { Rect } from '../world/near';
import { nameFor } from './tools';
import { meant } from './under';

export interface Host extends OutlineHost {
  readonly view: HTMLCanvasElement;
  readonly e: Eraser;
  readonly bar: HTMLElement;
  /** All that is drawn for the things in this part of the level, in order. */
  items(part: Rect): Item[];
  /** The things whose pictures can be there. */
  things(part: Rect): Thing[];
  /** Another one when the level or the art is. */
  name(): string;
  /** The view is moving. */
  moving(): boolean;
  /** Px of the window that the panels cover on each side. */
  clear(): { l: number; r: number; t: number; b: number };
  /** The numbers in the panel are others. */
  counted(): void;
  take(v: Taken): void;
  /** Opens the level's size with this frame. */
  crop(by: Plan): void;
}
interface Now { key: string; marked: Marked; red: Doomed; safe: ReadonlySet<number> }

const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const EYE = '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>', CROSS = '<path d="m6 6 12 12M18 6 6 18"/>';
const ONE: Record<string, string> = { Trees: 'tree', Bushes: 'bush', 'Rocks and wood': 'rock or log', 'Small plants': 'small plant' };

export class EraseTool extends OutlineTool<Host> {
  peeking = false;
  protected areas: readonly Area[] = [];
  private keep = false; // the next one is a part to keep
  /** What was marked before each step. What is erased starts over. */
  private past: (readonly Area[])[] = [];
  private next: (readonly Area[])[] = [];
  private grab?: { from: Vec; last: Vec; far: boolean }; // pressed while patches are pointed at: a click, or the view is moved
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

  constructor(h: Host) {
    super(h);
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
  protected get how() { const { how } = this.h.e; return how === 'brush' ? 'box' : how; }
  protected changed() { this.version++, super.changed(); }
  protected keeps(ev: Press) { return ev.altKey || (this.keep && !ev.shiftKey); }
  protected undone() { (this.areas = this.past.pop() ?? []), (this.on = this.areas.length - 1); }
  protected remember() { this.past.push(this.areas), (this.next = []); }
  /** Lets go of all that is marked. */
  drop() {
    (this.areas = []), (this.past = []), (this.next = []), (this.draft = this.held = this.grab = this.pointed = undefined), (this.keep = this.home = this.peeking = false), (this.on = 0), (this.h.e.outside = false);
    this.changed();
  }
  /** Another tool, or the brush: what is marked waits. True when there is any. */
  rest(): boolean {
    this.fresh(), (this.draft = this.held = this.grab = this.pointed = undefined), (this.home = this.peeking = false), this.changed();
    return this.areas.length > 0;
  }
  /** The level may be another one, or not what it was when things were marked. */
  protected fresh() {
    const { doc } = this.h, { level, version } = doc;
    if (level === this.level && version === this.known) return;
    if (this.any && (level !== this.level || this.size !== level.grid.w * 1000 + level.grid.h)) this.drop();
    else if (this.areas.some((a) => a.things)) { const there = new Set(level.things); (this.areas = this.areas.flatMap((a) => { if (!a.things) return a; const things = new Set([...a.things].filter((t) => there.has(t))); return things.size ? { ...a, things } : []; })), (this.past = this.next = []), this.changed(); } // what still stands stays marked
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
    return new Doomed(this.h.doc.level, { ...this.h.e }, marked, safe, this.h, look);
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
    return { all: this.tallied.all, here: this.any && this.h.e.how !== 'brush' ? this.summed() : undefined, crop: !doc.level.room && this.areas.some((a) => !a.things && !a.keep) };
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
    if (this.held || this.grab) this.cancel();
    else if (this.draft) (this.draft = undefined), (this.home = false), this.changed();
    else if (this.areas.length && !begun) this.drop();
    else return false;
    if (!begun) this.h.refresh();
    return true;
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
    const { grid: g } = this.h.doc.level, all = this.areas.filter((a) => !a.keep).flatMap((a) => a.at), f = (n: number) => Math.round(n / TILE), xs = all.map((p) => p.x), ys = all.map((p) => p.y);
    if (all.length) this.h.crop(planRound(g, { x0: f(Math.min(...xs)), y0: f(Math.min(...ys)), x1: f(Math.max(...xs)), y1: f(Math.max(...ys)) }));
  }

  // ---------- the pointer ----------
  press(at: Vec, ev: Press) {
    if (this.how !== 'patch') return super.press(at, ev);
    this.fresh(), (this.touching = ev.pointerType === 'touch'), this.track(at), this.patch(true), (this.grab = { from: at, last: at, far: false });
  }
  move(at: Vec, ev: { pointerType: string }) {
    super.move(at, ev);
    const { grab: d, h: { cam, doc } } = this;
    if (!d) return;
    if (Math.hypot(at.x - d.from.x, at.y - d.from.y) > 6) d.far = true;
    if (d.far) cam.pan(at.x - d.last.x, at.y - d.last.y), cam.keepIn(doc.level.grid);
    d.last = at;
  }
  release() {
    const d = this.grab;
    if (!d) return super.release();
    this.grab = undefined;
    if (!d.far) this.mark();
    this.changed(), this.h.refresh();
  }
  cancel() { if (this.grab) (this.grab = undefined), this.changed(); super.cancel(); }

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
    if (this.grab) return this.pointed;
    const all = this.patchesNow(), { cam } = h, look = [this.patches!.key, this.setting(), mouse.x, mouse.y, cam.x, cam.y, cam.scale].join();
    if (look === this.lookedAt) return this.pointed;
    const t = this.under(mouse), set = t && all.of(t, at ? 1e4 : 6);
    if (t && !set) return h.redraw(), this.pointed; // it is a gigantic one
    // Another patch has to be meant for a moment before it takes over, so crossing one leaf of it changes nothing.
    if (this.pointed && set !== this.pointed.set) {
      if (!this.waits || this.waits.set !== set) this.waits = { set, since: performance.now() };
      if (!at && performance.now() - this.waits.since < 80) return setTimeout(h.redraw, 85), this.pointed;
    }
    (this.lookedAt = look), (this.waits = undefined);
    if (!t || !set) return void (this.pointed = undefined);
    if (this.pointed?.set === set && this.pointed.red) return (this.pointed.t = t), this.pointed;
    const marked = new Marked(h.doc.level, [{ how: 'patch', keep: false, at: [], things: set }]);
    let n = 0;
    for (const o of set) if (wants(h.e, kindOf(o))) n++;
    return (this.pointed = { t, set, n, red: this.redFor(marked, `patch ${++this.version} ${this.setting()}`, new Set()) });
  }
  private markedAt(set: ReadonlySet<Thing>) { return this.areas.findIndex((a) => a.things === set || (!!a.things && [...set].some((t) => a.things!.has(t)))); }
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
    if (e.how !== 'patch' || !pointed || this.grab || !this.mouse) return '';
    const k = kindOf(pointed.t), group = groupOf(k), all = (e.alike ? group : nameFor(k, doc.whole.look)).toLowerCase();
    return `${pointed.n.toLocaleString('en')} ${pointed.n === 1 && e.alike ? ONE[group] ?? all : all}${this.markedAt(pointed.set) >= 0 ? ' marked. Click to let go' : ''}`;
  }
  cursor(): string {
    if (this.h.e.how === 'patch') return this.grab?.far ? 'grabbing' : 'pointer';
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
    const { h } = this, { ctx, cam, doc } = h, { grid: g } = doc.level, still = !h.moving(), pointed = this.patch();
    if (this.any) {
      const now = this.now();
      if (this.red.draw(ctx, now.red, [now.red], g, origin, cam, !still)) h.redraw();
      // The numbers follow as often as they can without holding the hand up.
      if (this.sums?.key !== now.key) { if (performance.now() - this.took.at > 4 * this.took.ms) this.summed(), h.counted(), this.shown(true); else h.redraw(); }
    } else this.red.forget();
    if (pointed && this.markedAt(pointed.set) < 0) { ctx.globalAlpha = 0.65; if (this.pale.draw(ctx, pointed.red, [pointed.red], g, origin, cam, !still)) h.redraw(); ctx.globalAlpha = 1; }
    super.draw(origin);
  }
}
