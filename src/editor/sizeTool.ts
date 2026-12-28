// Changing the size of the level: a frame that is pulled, slid or typed, the new land as it would be, and then "Make it". What a
// plan means is in sizePlan.ts, the page with it in sizePanel.ts, and the line and its handles in frame.ts.

import type { Vec } from '../movement';
import { finish, goOn, type Slices } from '../slices';
import { TILE } from '../world/constants';
import { project, unproject } from '../world/iso';
import { MIN_SIZE, mostFor, type Level, type Thing } from '../world/levelFile';
import type { Camera } from './camera';
import type { Cell } from './edit';
import type { LevelDoc } from './document';
import type { By, Side } from './enlarge';
import { around, cursorOf, gripAt, gripsOf, rimOf, rowsAtOnce } from './frame';
import { crossOver, lineOver } from './lines';
import { grown, isPlan, NOTHING, pulled, resized, settle, sized, Standing, type Land, type Plan } from './sizePlan';
import { resay, type Sizing } from './sizePanel';

export interface SizeHost {
  readonly ctx: CanvasRenderingContext2D;
  readonly cam: Camera;
  readonly doc: LevelDoc;
  readonly side: HTMLElement;
  /** Px of the window that the panels cover on each side. */
  clear(): { l: number; r: number; t: number; b: number };
  /** Everything that can show the level from now on, for one that isn't there yet. */
  seen(level: Level, key: string): Shown;
  /** The name of a thing, over a place in the level. */
  label(t: Thing, text: string): void;
  redraw(): void;
  refresh(): void;
  /** All of the land went so many tiles. The view goes along. */
  slide(by: Cell): void;
  /** Before the level gets its new size: what knows places by number lets go of them. */
  before(): void;
  /** The page closes, after the size was made or let go of. */
  close(): void;
}
type Shown = { key: string; level?: Level };
type Grab = readonly Side[] | 'all';
const KEPT = 5, BIG = 160 * 160; // so many lands that were looked at stay ready, and only the last one of a level with so many tiles

export class SizeTool {
  by: Plan = NOTHING;
  private x = 0.5;
  private y = 0.5;
  private land: Land = 'on';
  private seed = 1;
  private making = false;
  private was?: { x: number; y: number; scale: number }; // the view when it was opened
  private of?: Level;
  private held?: { sides: Grab; from: Vec; by: Plan; fits: boolean };
  private standing?: { level: Level; version: number; all: Standing };
  private lands: { key: string; shown: Shown }[] = [];
  private work?: { key: string; steps: Slices<Level>; since: number };
  private later?: { of: Level; w: number; h: number; by: Plan }; // a plan that cuts something away, and was left without a word
  private pushed = 0;
  private touching = false;
  private keys = { altKey: false, shiftKey: false };

  constructor(private readonly h: SizeHost) {
    // Not with every letter: 128 begins with a 1.
    h.side.addEventListener('change', (e) => {
      if (!/^size-[wh]$/.test((e.target as HTMLElement).id)) return;
      const read = (id: string) => Number(h.side.querySelector<HTMLInputElement>(id)!.value);
      this.set(read('#size-w'), read('#size-h'));
    });
  }

  // ---------- the plan ----------
  get isOpen() { return !!this.was; }
  get any() { return isPlan(this.by); }
  private get within() {
    const { level, version } = this.h.doc;
    if (this.standing?.level !== level || this.standing.version !== version) this.standing = { level, version, all: new Standing(level) };
    return this.standing.all.within(this.by);
  }
  now(): Sizing { const { by, x, y, land, seed, making } = this; return { by, x, y, land, seed, making, within: this.within }; }
  /** Opens or lets go when the page does. */
  shown(on: boolean) {
    const { cam, doc } = this.h;
    if (on && this.of !== doc.whole) this.clear(), (this.was = undefined), (this.of = doc.whole); // another level
    if (on === this.isOpen) return;
    if (on) {
      const { later } = this, { w, h } = doc.whole.grid;
      (this.was = { x: cam.x, y: cam.y, scale: cam.scale }), (this.later = undefined);
      const again = later?.of === doc.whole && later.w === w && later.h === h;
      if (again) this.plan(later.by);
      this.show();
      if (again) this.h.refresh(); // its page was written without it
    }
    else this.clear(), (this.was = undefined);
  }
  /** Back to the level as it is. */
  clear() { this.plan(NOTHING), (this.held = this.work = undefined), (this.lands = []), (this.making = false); }
  private plan(by: Plan) { (this.by = by), (this.h.cam.beyond = by); if (this.work) this.work.since = performance.now(); this.h.redraw(); }
  open(by: Plan) { this.plan(by), this.h.refresh(), this.show(); }
  set(w: number, h: number, anew = false) { if (!this.making) this.open(resized(this.h.doc.level, this.by, w, h, this.x, this.y, anew)); }
  act(what: string, v: string) {
    const { level } = this.h.doc;
    if (what === 'cancel') return this.cancel();
    if (this.making) return;
    if (what === 'ready') return this.set(+v, +v);
    if (what === 'stay') { const { w, h } = sized(level.grid, this.by); [this.x, this.y] = v.split(',').map(Number); return this.set(w, h, true); }
    if (what === 'make') return void this.make();
    if (what === 'land') this.land = v as Land;
    if (what === 'again') this.seed = (this.seed * 7 + 11) % 9973;
    this.h.refresh();
  }
  /** Leaves the level as it was, and the view too. */
  cancel() { this.clear(); if (this.was) Object.assign(this.h.cam, this.was); this.h.close(); }
  /** True when it was up to this. New land that isn't ready yet is made first. */
  make(): boolean {
    const { h, by } = this, { doc } = h, { stuck } = this.within, key = this.key();
    if (this.held || stuck) return true;
    if (!isPlan(by) || doc.frozen) return h.close(), true;
    const made = this.lands.find((l) => l.key === key)?.shown.level;
    if (key && !made) return (this.making = true), h.refresh(), true;
    this.put(made);
    return h.close(), true;
  }
  /** The page is left without Make it or Cancel. A bigger level is made, a cut waits until the page is opened again. Returns what to say. */
  leave(): string {
    const { by, h: { doc } } = this, { w, h } = doc.whole.grid, key = this.key();
    if (this.within.stuck || Object.values(by).some((n) => n < 0)) return (this.later = { of: doc.whole, w, h, by }), 'Nothing is cut yet. The new size waits in Level settings, under Size.';
    this.put(this.lands.find((l) => l.key === key)?.shown.level ?? finish(this.work?.key === key ? this.work.steps : this.grow()));
    const now = doc.whole.grid;
    return `The level is now ${now.w} × ${now.h}.`;
  }
  private put(made?: Level) {
    const { h, by } = this, { moves } = this.within;
    h.before();
    const slid = { x: by.W, y: by.N };
    h.doc.edit((l) => settle(l, by, moves, made), slid);
    this.clear(), h.slide(slid);
  }

  // ---------- the new land ----------
  /** Which land it is, or nothing when none comes. What is cut away changes nothing in it. */
  private key() { const { W, N, S, E } = this.by, on = [W, N, S, E].map((n) => Math.max(0, n)), { version, level } = this.h.doc; return on.some((n) => n) ? [version, ...on, level.look === 'painterly' ? this.land : 'bare', this.land === 'bare' || this.land === 'water' ? 0 : this.seed].join() : ''; }
  private grow() { const { level } = this.h.doc; return grown(level, this.by, level.look === 'painterly' ? this.land : 'bare', this.seed); }
  /** The level with its new land. It is made a little in every frame, and only once the frame lies still. `at`: where the level as it is begins in it. */
  ghost(): (Shown & { at: Vec }) | undefined {
    const key = this.isOpen && !this.held ? this.key() : '';
    if (!key) return;
    let had = this.lands.find((l) => l.key === key);
    if (!had) {
      const { h } = this, { level } = h.doc, { w, h: high } = sized(level.grid, this.by);
      if (this.work?.key !== key) this.work = { key, steps: this.grow(), since: performance.now() };
      h.redraw();
      if (performance.now() - this.work.since < 100 && !this.making) return;
      const done = goOn(this.work.steps, 9);
      if (!done) return;
      this.work = undefined;
      had = { key, shown: h.seen(done.value, `size ${key}`) };
      this.lands = [had, ...this.lands].slice(0, w * high > BIG ? 1 : KEPT);
      if (this.making) setTimeout(() => { if (this.making) this.make(); });
    }
    return { ...had.shown, at: { x: Math.max(0, this.by.W), y: Math.max(0, this.by.N) } };
  }

  // ---------- the frame ----------
  private free() { const { cam, clear } = this.h, f = clear(), a = cam.toLevel({ x: f.l, y: f.t }), b = cam.toLevel({ x: innerWidth - f.r, y: innerHeight - f.b }); return (p: Vec) => p.x > a.x && p.x < b.x && p.y > a.y && p.y < b.y; }
  private grips() { return gripsOf(this.h.doc.level.grid, this.by, this.free()); }
  private get middle() { const { W, N, S, E } = this.by, { w, h } = this.h.doc.level.grid; return project(((w + E - W) / 2) * TILE, ((h + S - N) / 2) * TILE); }
  private fits() { const free = this.free(); return this.grips().every((g) => g.sides.length < 2 || free(g.at)); }
  /** All of the frame, in the part of the window that is free. */
  show() { const { cam, doc, clear } = this.h, f = clear(); cam.fit(doc.level.grid, { l: f.l + 24, r: f.r + 24, t: f.t + 24, b: f.b + 24 }, this.by), this.h.redraw(); }
  /** After the window has changed. */
  keep() { if (!this.fits()) this.show(); }
  private grabAt(at: Vec): Grab | undefined {
    if (this.making) return;
    const { cam, doc } = this.h, px = cam.dpr / cam.scale, p = cam.toLevel(at), m = this.middle, wide = this.touching ? 1.5 : 1;
    return Math.hypot(m.x - p.x, m.y - p.y) < 26 * px ? 'all' : gripAt(doc.level.grid, this.by, p, this.grips(), 20 * wide * px, 9 * wide * px);
  }
  /** True when something was taken hold of. */
  press(at: Vec, touch: boolean): boolean {
    this.touching = touch;
    const sides = this.grabAt(at), p = this.h.cam.toLevel(at);
    if (sides) (this.held = { sides, from: unproject(p.x, p.y), by: this.by, fits: this.fits() }), (this.work = undefined);
    return !!sides;
  }
  pull(at: Vec, keys: { altKey: boolean; shiftKey: boolean }) {
    const { held, h: { cam, doc, side } } = this;
    if (!held) return;
    this.keys = keys;
    const q = cam.toLevel(at), p = unproject(q.x, q.y), step = rowsAtOnce(cam.scale / cam.dpr), rows = (n: number) => Math.round(n / TILE / step) * step;
    this.plan(pulled(doc.level, held.by, held.sides, rows(p.x - held.from.x), rows(p.y - held.from.y), step, keys.altKey, keys.shiftKey)), resay(side, doc.level, this.now());
  }
  release() {
    const { held } = this, free = this.free();
    this.held = undefined;
    if (!held) return;
    const there = held.sides === 'all' ? free(this.middle) : this.grips().some((g) => g.sides.join() === (held.sides as readonly Side[]).join() && free(g.at));
    if ((held.fits && !this.fits()) || !there) this.show();
    this.h.refresh();
  }
  /** Back to how it was before it was taken hold of. */
  let() { if (this.held) this.plan(this.held.by), (this.held = undefined), this.h.refresh(); }
  /** An edge held against the side of the window: the view goes on that way, so the level can get bigger than what shows. */
  push(now: number, at: Vec | undefined) {
    const ms = Math.min(50, now - this.pushed), { cam, clear, doc } = this.h;
    this.pushed = now;
    if (!this.held || !at) return;
    const f = clear(), past = (a: number, low: number, high: number) => Math.max(-60, Math.min(60, a < low ? a - low : a > high ? a - high : 0)) / 60, x = past(at.x, f.l, innerWidth - f.r), y = past(at.y, f.t, innerHeight - f.b);
    if (!x && !y) return;
    const r = around(doc.level.grid, this.by), was = { x: cam.x, y: cam.y };
    cam.pan(-x * ms * 0.4, -y * ms * 0.4);
    if (x) cam.x = Math.max(Math.min(r.left, was.x), Math.min(Math.max(r.right, was.x), cam.x));
    if (y) cam.y = Math.max(Math.min(r.top, was.y), Math.min(Math.max(r.bottom, was.y), cam.y));
    this.pull(at, this.keys);
    return true;
  }
  cursor(at: Vec | undefined) { const g = this.held?.sides ?? (at && this.grabAt(at)); return !g ? '' : g === 'all' ? 'move' : cursorOf(g); }
  /** What the pointer says while the frame is in the hand. */
  chip(): { text: string; no: boolean } | undefined {
    if (!this.held) return;
    const { level } = this.h.doc, { w, h } = sized(level.grid, this.by), { lost } = this.within, most = mostFor(level.look);
    return { text: [`${w} × ${h}`, lost && (lost === 1 ? 'one thing goes' : `${lost.toLocaleString('en')} things go`), w >= most || h >= most ? `${most} is the most` : w <= MIN_SIZE || h <= MIN_SIZE ? `${MIN_SIZE} is the least` : ''].filter(Boolean).join(' · '), no: lost > 0 };
  }

  /** The line round the level with its handles, what comes and what goes. */
  draw(origin: Vec, mouse: Vec | undefined) {
    const { ctx, cam, doc, label } = this.h, { grid: g } = doc.level, k = cam.scale, { by, held } = this, on = (p: Vec) => ({ x: origin.x + p.x * k, y: origin.y + p.y * k });
    const path = (of: By) => { const p = new Path2D(); for (const c of rimOf(g, of)) { const q = on(c); p.lineTo(q.x, q.y); } p.closePath(); return p; }, was = path({}), now = this.any ? path(by) : was;
    if (this.any) {
      const both = new Path2D(was);
      both.addPath(now);
      for (const [inside, colour] of [[now, held || this.work ? '#86c95f59' : ''], [was, '#d2452f80']] as const) if (colour) ctx.save(), ctx.clip(inside), (ctx.fillStyle = colour), ctx.fill(both, 'evenodd'), ctx.restore();
      (ctx.globalAlpha = 0.7), lineOver(ctx, was, '#b9b7c4', 1, cam.dpr, [4, 6]), (ctx.globalAlpha = 1);
    }
    lineOver(ctx, now, '#fff', 2.5, cam.dpr);
    const hot = held?.sides ?? (mouse && this.grabAt(mouse));
    for (const { sides, at } of this.grips()) {
      const lit = !!hot && hot !== 'all' && hot.join() === sides.join(), { x, y } = on(at), p = new Path2D(), r = 16 * cam.dpr, slope = sides[0] === 'W' || sides[0] === 'E' ? -0.5 : 0.5;
      if (sides.length > 1) p.moveTo(x, y), p.lineTo(x + 0.01, y); else p.moveTo(x - r, y - r * slope), p.lineTo(x + r, y + r * slope);
      lineOver(ctx, p, lit ? '#ffd75e' : '#fff', (sides.length > 1 ? 15 : 8) + (lit ? 3 : 0), cam.dpr);
    }
    crossOver(ctx, on(this.middle), 20, hot === 'all', cam.dpr); // it slides the whole frame
    for (const { t, to } of this.within.moves) {
      const [a, b] = [t, to].map((c) => on(project((c.x + 0.5) * TILE, (c.y + 0.5) * TILE))), p = new Path2D();
      p.moveTo(a.x, a.y), p.lineTo(b.x, b.y), lineOver(ctx, p, '#ffd75e', 2, cam.dpr, [2, 7]);
      label({ kind: t.kind, x: to.x, y: to.y }, `${t.kind === 'start' ? 'Start' : 'Exit'} comes here`);
    }
  }
}
