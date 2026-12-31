// Mountains drawn by hand: the builder draws along the top, or clicks for a single peak, and the land rises round it, with spurs,
// gullies and rock faces. It rises while the hand draws, and only the land near the newest piece of the line is worked out. The
// same line, settings and number always give the same mountain. Also the hillside round land that is pulled up or levelled.
// It is soft land (world/soft.ts), so it is land like any other when it is made. No screen (mountain.test.ts).

import { finish } from '../slices';
import { isHole, MAX_HEIGHT, tileAt, type IsoTile } from '../world/iso';
import { footprint, type Level, type Thing } from '../world/levelFile';
import { isSound } from '../world/levelSound';
import { isAir } from '../world/painterly/air';
import { DEFAULT_GROVE } from '../world/painterly/groves';
import { coversEdge } from '../world/painterly/ledges';
import { MATERIALS } from '../world/painterly/pack';
import { tileset } from '../world/painterly/tilesets';
import { landAt, type Part } from './document';
import { tidyStairs, type Cell } from './edit';
import { goes } from './landscape';
import { plantSteps } from './nature';
import { flowing } from './terrain';
import { slider, toggle } from './widgets';

/** `high`: steps from where it stands to its top. `wide`: tiles from the line to its foot. `cliffs`: how much of it is rock faces, in per cent. */
export interface MountainLook { high: number; wide: number; cliffs: number; grows: boolean; seed: number }
export const DEFAULT_MOUNTAIN: Readonly<MountainLook> = { high: 9, wide: 12, cliffs: 50, grows: true, seed: 1 };
export const MOUNTAIN_RANGES = { high: [2, MAX_HEIGHT], wide: [4, 30], cliffs: [0, 100] } as const;
/** `last`: there is one that still follows the settings. */
export const mountainPanel = (o: MountainLook, last: boolean) => `<section>${slider('hill-high', 'Height', o.high, MOUNTAIN_RANGES.high, 'steps', 1)}${slider('hill-wide', 'Width', o.wide, MOUNTAIN_RANGES.wide, 'tiles', 1)}${slider('hill-cliffs', 'Rock faces', o.cliffs, MOUNTAIN_RANGES.cliffs, 'share', 10)}</section><section>${toggle('hill-grows', 'Trees and stones on it', o.grows)}${last ? '<button class="wide" data-act="hill-again">Another shape</button><p>The settings still change this mountain, until you draw the next one.</p>' : ''}</section>`;
/** A click or a drag there. True when a mountain that follows the settings is another one now. */
export function mountainAct(o: MountainLook, what: string, v: string): boolean {
  if (what === 'hill-high') o.high = +v; else if (what === 'hill-wide') o.wide = +v; else if (what === 'hill-cliffs') o.cliffs = +v;
  else if (what === 'hill-grows') o.grows = !o.grows; else if (what === 'hill-again') o.seed = (o.seed % 9999) + 1; else return false;
  return true;
}

/** Gives the things that stand between these tiles. In a gigantic level it takes long to ask every thing. */
export type Near = (cells: readonly Cell[]) => readonly Thing[];
const loose = (t: Thing) => isAir(t.kind) || isSound(t.kind) || goes(t);
const AROUND = [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const;
/** Land that stays as it is. */
const stays = (t: IsoTile) => !!t.water || !!t.ramp || !!t.keep || !!t.gate || t.ground === 'bridge' || isHole(t);
const ROCK = MATERIALS.indexOf('rocky-ground'), TRAIL = MATERIALS.indexOf('trail'), PER = 1.15; // PER: steps that a hillside may rise for each tile away from what stays

/** One that is being drawn. The level changes with every tile that is added. */
export class Mountain {
  readonly line: Cell[] = [];
  private readonly far: Float32Array; // from each tile to the line, in tiles, and further than it is up the screen: nobody sees that side
  private readonly side: Float32Array; // from -1 where the slope faces the viewer to 1 where it faces away
  private readonly was = new Map<number, IsoTile>();
  private readonly soil = new Map<number, number>();
  private readonly room: Float32Array; // how high the land may be for what stands near it. NaN until it is asked for
  private base = 0;
  private readonly bends; private readonly spurs; private readonly peaks; private readonly faces; private readonly small; private readonly tilt;

  readonly look: Readonly<MountainLook>;
  constructor(private readonly l: Level, look: Readonly<MountainLook>, private readonly near: Near) {
    // A high one needs some room, or it is a tower.
    const n = l.grid.w * l.grid.h, { seed } = look, wide = Math.max(look.wide, Math.round(look.high * 1.15));
    this.look = { ...look, wide };
    (this.far = new Float32Array(n).fill(Infinity)), (this.side = new Float32Array(n)), (this.room = new Float32Array(n).fill(NaN));
    (this.bends = flowing(Math.max(3, wide * 0.55), seed, 201)), (this.spurs = flowing(Math.max(2.5, wide * 0.34), seed, 202)), (this.peaks = flowing(Math.max(4, wide * 0.7), seed, 203)), (this.faces = flowing(7, seed, 204)), (this.small = flowing(2.2, seed, 205)), (this.tilt = flowing(9, seed, 207));
  }

  /** The line goes on over these tiles. Gives back where the land changed. */
  add(cells: readonly Cell[]): Part | undefined {
    const { grid: g } = this.l, { w, h } = g, { high, wide } = this.look, fresh = cells.filter((c) => this.far[c.y * w + c.x] !== 0);
    if (!fresh.length) return;
    if (!this.line.length) this.base = tileAt(g, fresh[0].x, fresh[0].y)!.h;
    // Down from land that lies high it goes on, as far as it has to.
    const reach = Math.ceil(wide * 1.45 + 2 + (this.base * wide) / high);
    let { x0, y0, x1, y1 } = landAt(fresh);
    (x0 = Math.max(0, x0 - reach)), (y0 = Math.max(0, y0 - reach)), (x1 = Math.min(w - 1, x1 + reach)), (y1 = Math.min(h - 1, y1 + reach));
    for (const c of fresh) {
      this.line.push(c);
      for (let y = Math.max(0, c.y - reach); y <= Math.min(h - 1, c.y + reach); y++) for (let x = Math.max(0, c.x - reach), k = y * w + x; x <= Math.min(w - 1, c.x + reach); x++, k++) {
        const dx = x - c.x, dy = y - c.y, to = Math.sqrt(dx * dx + dy * dy), away = -(dx + dy) * Math.SQRT1_2, d = to + 0.45 * Math.max(0, away);
        if (d < this.far[k]) (this.far[k] = d), (this.side[k] = to && away / to);
      }
    }
    this.clear(x0, y0, x1, y1);
    const changed: Cell[] = [];
    for (let y = y0; y <= y1; y++) for (let x = x0, k = y * w + x; x <= x1; x++, k++) {
      if (this.far[k] > reach) continue;
      const t = g.tiles[k], own = this.was.get(k) ?? t;
      if (stays(own)) continue;
      const to = Math.max(own.h, Math.min(this.highAt(x, y, k), this.room[k]));
      if (to === t.h && (t.soft || to === own.h)) continue;
      if (own === t) this.was.set(k, t);
      (g.tiles[k] = { ...own, h: to, soft: true, ...(own.wall || !tileset(ROCKS, 'wall') ? {} : { wall: ROCKS }) }), delete g.tiles[k].tall;
      changed.push({ x, y });
    }
    if (!changed.length) return landAt(fresh);
    // The land round it leans against it, and its ground is rock where it is steep.
    const part = landAt(changed);
    for (let y = Math.max(0, part.y0 - 1); y <= Math.min(h - 1, part.y1 + 1); y++) for (let x = Math.max(0, part.x0 - 1), k = y * w + x; x <= Math.min(w - 1, part.x1 + 1); x++, k++) {
      const t = g.tiles[k];
      if (!t.soft && !stays(t) && AROUND.some(([i, j]) => { const n = (y + j) * w + x + i, before = x + i >= 0 && x + i < w && this.was.get(n); return before && before.h !== g.tiles[n].h; })) this.was.set(k, t), (g.tiles[k] = { ...t, soft: true });
    }
    if (g.soil) for (let y = part.y0; y <= part.y1 + 1; y++) for (let x = part.x0; x <= part.x1 + 1; x++) this.ground(x, y);
    tidyStairs(g, changed);
    return { x0: Math.max(0, part.x0 - 1), y0: Math.max(0, part.y0 - 1), x1: part.x1 + 1, y1: part.y1 + 1 };
  }

  /** How high it is on this tile, in whole steps. */
  private highAt(x: number, y: number, k: number): number {
    const { high, wide, cliffs } = this.look, d = this.far[k];
    // Spurs and gullies run down its sides. On top the line that was drawn is what counts.
    const out = Math.min(1, d / (wide * 0.4)), spur = 1 - Math.abs(2 * this.spurs(x, y) - 1), f = 1 - (d + out * wide * (0.9 * (this.bends(x, y) - 0.5) + 0.42 * (0.72 - spur))) / wide;
    if (f <= 0) return this.base + Math.ceil(f * high * 0.8);
    let up = high * f * (0.7 + 0.3 * f) * (0.84 + 0.42 * (this.peaks(x, y) - 0.35)) + 0.9 * (this.small(x, y) - 0.5);
    // Rock faces: in some places it climbs in ledges, a few steps each, with a wall between them. The ledges tilt, so none goes round it like the layers of a cake. Not at the back, where a wall is only an edge, and not round the very top, where it is a pillar.
    const steep = this.faces(x, y) - (1 - cliffs / 100) * 0.75 - 0.12 - Math.max(0, this.side[k] + 0.35) - 3 * Math.max(0, f - 0.72);
    if (cliffs && steep > 0) {
      const ledge = Math.min(4, Math.max(2, high / 2.6)), at = (up + 1.2 * (this.small(x + 50, y) - 0.5)) / ledge + 2.4 * this.tilt(x, y), n = Math.floor(at), s = Math.max(0, Math.min(1, (at - n - 0.5) * 9 + 0.5));
      up += (ledge * (n + s - 2.4 * this.tilt(x, y)) - up) * Math.min(1, steep * 6);
    }
    return Math.min(MAX_HEIGHT, this.base + Math.max(0, Math.round(up)));
  }

  /** What stands there keeps its place on level ground, and the mountain begins beside it. */
  private clear(x0: number, y0: number, x1: number, y1: number) {
    const { grid: g } = this.l, { w } = g, round = Math.ceil(MAX_HEIGHT / PER), todo = (k: number) => Number.isNaN(this.room[k]);
    let some = false;
    for (let y = y0; y <= y1 && !some; y++) for (let k = y * w + x0; k <= y * w + x1; k++) if (todo(k)) { some = true; break; }
    if (!some) return;
    const bx = Math.max(0, x0 - round), by = Math.max(0, y0 - round), ex = Math.min(w - 1, x1 + round), ey = Math.min(g.h - 1, y1 + round), bw = ex - bx + 1, bh = ey - by + 1, most = new Float32Array(bw * bh).fill(Infinity);
    for (let y = by, i = 0; y <= ey; y++) for (let x = bx; x <= ex; x++, i++) { const t = g.tiles[y * w + x]; if (!stays(t) || isHole(t) || this.was.has(y * w + x)) continue; most[i] = t.h; if (t.ramp) for (let b = Math.max(by, y - 1); b <= Math.min(ey, y + 1); b++) for (let a = Math.max(bx, x - 1); a <= Math.min(ex, x + 1); a++) most[(b - by) * bw + a - bx] = tileAt(g, a, b)!.h; } // what stairs lead to stays too
    for (const t of this.near([{ x: bx, y: by }, { x: ex, y: ey }])) if (!loose(t)) { const on = footprint(t); if (on.length > 1) for (const [x, y] of on) if (x >= bx && y >= by && x <= ex && y <= ey) most[(y - by) * bw + x - bx] = (this.was.get(y * w + x) ?? g.tiles[y * w + x]).h; }
    // Every number spreads to the tiles beside it.
    const near = (i: number, j: number, by: number) => { if (most[j] + by < most[i]) most[i] = most[j] + by; }, SLANT = PER * Math.SQRT2;
    for (let y = 0, i = 0; y < bh; y++) for (let x = 0; x < bw; x++, i++) { if (x) near(i, i - 1, PER); if (y) { near(i, i - bw, PER); if (x) near(i, i - bw - 1, SLANT); if (x < bw - 1) near(i, i - bw + 1, SLANT); } }
    for (let y = bh - 1, i = bw * bh - 1; y >= 0; y--) for (let x = bw - 1; x >= 0; x--, i--) { if (x < bw - 1) near(i, i + 1, PER); if (y < bh - 1) { near(i, i + bw, PER); if (x < bw - 1) near(i, i + bw + 1, SLANT); if (x) near(i, i + bw - 1, SLANT); } }
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.room[y * w + x] = Math.floor(most[(y - by) * bw + x - bx]);
  }

  /** Bare rock where it is steep and round the top, and what lay there everywhere else. */
  private ground(x: number, y: number) {
    const { grid: g } = this.l, k = y * (g.w + 1) + x, own = this.soil.get(k) ?? g.soil![k];
    let low = Infinity, high = -Infinity, changed = false;
    for (const [i, j] of [[x - 1, y - 1], [x, y - 1], [x - 1, y], [x, y]]) { const t = tileAt(g, i, j); if (!t) continue; if (stays(t)) return; (low = Math.min(low, t.h)), (high = Math.max(high, t.h)), (changed ||= this.was.has(j * g.w + i)); }
    if (!changed || own === TRAIL) return;
    const bare = high - low + 1.5 * (this.faces(x + 30, y) - 0.5) + 1.6 * Math.max(0, (low - this.base) / this.look.high - 0.6), to = bare > 1.75 ? ROCK : own;
    if (to === g.soil![k]) return;
    if (!this.soil.has(k)) this.soil.set(k, own);
    g.soil![k] = to;
  }

  /** Takes away single tiles that stand up like a pillar. */
  private smooth() {
    const { grid: g } = this.l, { w } = g;
    for (const [k, own] of this.was) {
      const x = k % w, y = (k - x) / w, t = g.tiles[k], most = Math.max(...AROUND.slice(0, 4).map(([i, j]) => tileAt(g, x + i, y + j)?.h ?? 0));
      if (t.h > most + 1 && t.h !== own.h) t.h = Math.max(own.h, most + 1);
    }
  }

  /** The hand lets go: trees grow at its foot and on its gentle sides, and stones further up. */
  done() {
    this.smooth();
    const { l, look } = this, { grid: g } = l, { w } = g;
    if (!look.grows || !this.was.size) return;
    const wood: number[] = [], bare: number[] = [];
    for (const [k] of this.was) {
      const x = k % w, y = (k - x) / w, { h } = g.tiles[k], up = (h - this.base) / look.high;
      if (h <= this.base - 1 || coversEdge(g, x, y) || AROUND.some(([i, j]) => Math.abs((tileAt(g, x + i, y + j)?.h ?? h) - h) > 1)) continue; // not where a rock face would cut it off
      (up < 0.3 + 0.5 * this.bends(x, y) ? wood : bare).push(k);
    }
    const usual = { ...DEFAULT_GROVE, seed: look.seed };
    if (wood.length) finish(plantSteps(l, { ...usual, preset: 'Forest edge', density: 190, solids: true }, wood));
    if (bare.length) finish(plantSteps(l, { ...usual, preset: 'Sparse clearing', density: 130, solids: true }, bare));
    l.things = l.things.filter((t) => t.kind !== 'twilight-stump' || !this.was.has(t.y * w + t.x) || (t.x + 3 * t.y) % 5 === 0); // nobody felled a whole wood up here
  }
}
/** The rock its faces are of, when none was chosen for the land. */
const ROCKS = 'tidefall-granite';

/** A whole one. */
export function raise(l: Level, line: readonly Cell[], look: MountainLook, near: Near): Mountain {
  const m = new Mountain(l, look, near);
  m.add(line), m.done();
  return m;
}

/**
 * Sets these tiles to a height, and lets the land beside them run out to it as a hillside does. Gives back where the land changed.
 * `to`: how high each of them is to be.
 */
export function hillside(l: Level, cells: readonly Cell[], to: (i: number) => number, near: Near): Part {
  const { grid: g } = l, { w } = g, least = new Map<number, number>(), changed: Cell[] = [], bends = flowing(3, 17, 206), own = new Set<number>();
  let far = 0;
  cells.forEach((c, i) => { const k = c.y * w + c.x, n = Math.max(0, Math.min(MAX_HEIGHT, to(i))), was = g.tiles[k].h; own.add(k), (far = Math.max(far, Math.abs(n - was))); least.set(k, n); });
  const { x0, y0, x1, y1 } = landAt(cells), all = Math.ceil(far * SLOPE) + 2, box = { x0: Math.max(0, x0 - all), y0: Math.max(0, y0 - all), x1: Math.min(w - 1, x1 + all), y1: Math.min(g.h - 1, y1 + all) }, solid = new Set<number>();
  for (const t of near([{ x: box.x0, y: box.y0 }, { x: box.x1, y: box.y1 }])) if (!loose(t)) { const on = footprint(t); if (on.length > 1) for (const [x, y] of on) solid.add(y * w + x); }
  // How far each tile is from the ones that were set, and how high the nearest of those is.
  const bw = box.x1 - box.x0 + 1, bh = box.y1 - box.y0 + 1, d = new Float32Array(bw * bh).fill(Infinity), high = new Int16Array(bw * bh);
  for (const [k, n] of least) { const x = k % w, i = ((k - x) / w - box.y0) * bw + x - box.x0; (d[i] = 0), (high[i] = n); }
  const spread = (i: number, j: number, by: number) => { if (d[j] + by < d[i]) (d[i] = d[j] + by), (high[i] = high[j]); }, S = Math.SQRT2;
  for (let y = 0, i = 0; y < bh; y++) for (let x = 0; x < bw; x++, i++) { if (x) spread(i, i - 1, 1); if (y) { spread(i, i - bw, 1); if (x) spread(i, i - bw - 1, S); if (x < bw - 1) spread(i, i - bw + 1, S); } }
  for (let y = bh - 1, i = bw * bh - 1; y >= 0; y--) for (let x = bw - 1; x >= 0; x--, i--) { if (x < bw - 1) spread(i, i + 1, 1); if (y < bh - 1) { spread(i, i + bw, 1); if (x < bw - 1) spread(i, i + bw + 1, S); if (x) spread(i, i + bw - 1, S); } }
  for (let y = 0, i = 0; y < bh; y++) for (let x = 0; x < bw; x++, i++) {
    const c = { x: x + box.x0, y: y + box.y0 }, k = c.y * w + c.x, t = g.tiles[k], mine = own.has(k);
    if (isHole(t) || solid.has(k) || (!mine && stays(t))) continue;
    const off = mine ? 0 : Math.max(1, Math.ceil(d[i] / SLOPE + 1.2 * (bends(c.x, c.y) - 0.5))), h = mine ? high[i] : Math.max(high[i] - off, Math.min(high[i] + off, t.h));
    if (h === t.h && !mine) continue;
    (t.h = h), changed.push(c);
    if (!t.water && !t.ramp && t.ground !== 'bridge' && !t.gate) t.soft = true;
  }
  // Those beside it lean against it.
  const part = landAt(changed.length ? changed : cells), by = { x0: Math.max(0, part.x0 - 1), y0: Math.max(0, part.y0 - 1), x1: Math.min(w - 1, part.x1 + 1), y1: Math.min(g.h - 1, part.y1 + 1) }, set = new Set(changed.map((c) => c.y * w + c.x));
  for (const k of set) { const x = k % w, y = (k - x) / w; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const t = tileAt(g, x + i, y + j); if (t && !t.soft && !stays(t) && !solid.has((y + j) * w + x + i)) t.soft = true; } }
  tidyStairs(g, changed);
  return by;
}
/** Tiles that such a hillside takes for each step. */
const SLOPE = 1.4;
