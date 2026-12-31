// Mountains drawn by hand: the builder draws along the top, or clicks for a single peak, and the land rises round it in level
// ledges with cliffs between them. Every cliff is as high as a drawn one (docs/tilesets.md), so nothing is stretched. It rises
// while the hand draws, and only the land near the newest piece of the line is worked out. The same line, settings and number
// always give the same mountain. It is land like any other when it is made. No screen (mountain.test.ts).

import { finish } from '../slices';
import { isHole, MAX_HEIGHT, tileAt, type IsoTile } from '../world/iso';
import { footprint, type Level, type Thing } from '../world/levelFile';
import { isSound } from '../world/levelSound';
import { isAir } from '../world/painterly/air';
import { DEFAULT_GROVE } from '../world/painterly/groves';
import { coversEdge } from '../world/painterly/ledges';
import { MATERIALS } from '../world/painterly/pack';
import { shaped, tileset } from '../world/painterly/tilesets';
import { landAt, type Part } from './document';
import { crags } from './crags';
import { tidyStairs, type Cell } from './edit';
import { goes } from './landscape';
import { plantSteps } from './nature';
import { dice, flowing } from './terrain';
import { slider, toggle } from './widgets';

/** `high`: steps from where it stands to its top. `wide`: tiles from the line to its foot. `cliffs`: from many low ledges to a few with tall cliffs, in per cent. */
export interface MountainLook { high: number; wide: number; cliffs: number; grows: boolean; seed: number }
export const DEFAULT_MOUNTAIN: Readonly<MountainLook> = { high: 10, wide: 16, cliffs: 60, grows: true, seed: 1 };
export const MOUNTAIN_RANGES = { high: [2, MAX_HEIGHT], wide: [6, 30], cliffs: [0, 100] } as const;
/** `last`: there is one that still follows the settings. */
export const mountainPanel = (o: MountainLook, last: boolean) => `<section>${slider('hill-high', 'Height', o.high, MOUNTAIN_RANGES.high, 'steps', 1)}${slider('hill-wide', 'Width', o.wide, MOUNTAIN_RANGES.wide, 'tiles', 1)}${slider('hill-cliffs', 'Tall cliffs', o.cliffs, MOUNTAIN_RANGES.cliffs, 'share', 10)}</section><section>${toggle('hill-grows', 'Trees and stones on it', o.grows)}${last ? '<button class="wide" data-act="hill-again">Another shape</button><p>The settings still change this mountain, until you draw the next one.</p>' : ''}</section>`;
/** A click or a drag there. True when a mountain that follows the settings is another one now. */
export function mountainAct(o: MountainLook, what: string, v: string): boolean {
  if (what === 'hill-high') o.high = +v; else if (what === 'hill-wide') o.wide = +v; else if (what === 'hill-cliffs') o.cliffs = +v;
  else if (what === 'hill-grows') o.grows = !o.grows; else if (what === 'hill-again') o.seed = (o.seed % 9999) + 1; else return false;
  return true;
}

/** Gives the things that stand between these tiles. In a gigantic level it takes long to ask every thing. */
export type Near = (cells: readonly Cell[]) => readonly Thing[];
const loose = (t: Thing) => isAir(t.kind) || isSound(t.kind) || goes(t);
/** Land that stays as it is. */
const stays = (t: IsoTile) => !!t.water || !!t.ramp || !!t.keep || !!t.gate || t.ground === 'bridge' || isHole(t);
const ROCK = MATERIALS.indexOf('rocky-ground'), TRAIL = MATERIALS.indexOf('trail');
/** The cliff it is made of, when none was chosen for the land, and how many steps high its pieces are at most. */
const CLIFF = 'granite-cliff', TALLEST = 4;
/** Tiles of ledge in front of a cliff, at least. */
const LEDGE = 2;

/** How high each cliff is, from the foot up. */
export function ledgesOf({ high, wide, cliffs, seed }: MountainLook): number[] {
  const usual = Math.max(1 + ((TALLEST - 1) * cliffs) / 100, high / (wide / (LEDGE + 1))), out: number[] = [];
  for (let left = high; left > 0; left -= out[out.length - 1]) out.push(Math.min(left, TALLEST, Math.max(1, Math.round(usual + 1.8 * (dice(out.length, 0, seed, 206) - 0.5)))));
  return out;
}


/** One that is being drawn. The level changes with every tile that is added. */
export class Mountain {
  readonly line: Cell[] = [];
  private readonly far: Float32Array; // from each tile to the line, in tiles, and further than it is up the screen: nobody sees that side
  private readonly was = new Map<number, IsoTile>();
  private readonly soil = new Map<number, number>();
  private readonly shut: Uint8Array; // whether what stands on a tile or beside it keeps the land as it is: 0 not asked yet, 1 no, 2 yes
  private base = 0;
  private readonly bends; private readonly spurs; private readonly bare;
  private readonly ledges: { up: number; from: number; edge: (x: number, y: number) => number; joins: boolean }[] = [];

  readonly look: Readonly<MountainLook>;
  constructor(private readonly l: Level, look: Readonly<MountainLook>, private readonly near: Near) {
    // A high one needs some room, or it is a tower.
    const n = l.grid.w * l.grid.h, { seed } = look, wide = Math.max(look.wide, Math.round(look.high * 1.2));
    this.look = { ...look, wide };
    (this.far = new Float32Array(n).fill(Infinity)), (this.shut = new Uint8Array(n));
    (this.bends = flowing(Math.max(4, wide * 0.6), seed, 201)), (this.spurs = flowing(Math.max(3, wide * 0.4), seed, 202)), (this.bare = flowing(4, seed, 203));
    const drops = ledgesOf(this.look);
    // Each ledge has an edge of its own, so none goes round it like the layer of a cake. Two low cliffs may join and be one.
    drops.reduce((up, d, i) => (this.ledges.push({ up: up + d, from: 0.05 + (i && (0.75 * (i + 0.5 * (dice(i, 1, seed, 206) - 0.5))) / (drops.length - 1)), edge: flowing(6, seed, 210 + i), joins: i % 2 === 1 && d + drops[i - 1] <= TALLEST }), up + d), 0);
  }

  /** The line goes on over these tiles. Gives back where the land changed. */
  add(cells: readonly Cell[]): Part | undefined {
    const { grid: g } = this.l, { w, h } = g, fresh = cells.filter((c) => this.far[c.y * w + c.x] !== 0), reach = Math.ceil(this.look.wide * 1.45 + 2);
    if (!fresh.length) return;
    if (!this.line.length) this.base = tileAt(g, fresh[0].x, fresh[0].y)!.h;
    for (const c of fresh) {
      this.line.push(c);
      for (let y = Math.max(0, c.y - reach); y <= Math.min(h - 1, c.y + reach); y++) for (let x = Math.max(0, c.x - reach), k = y * w + x; x <= Math.min(w - 1, c.x + reach); x++, k++) {
        const dx = x - c.x, dy = y - c.y, d = Math.sqrt(dx * dx + dy * dy) + 0.45 * Math.max(0, -(dx + dy) * Math.SQRT1_2);
        if (d < this.far[k]) this.far[k] = d;
      }
    }
    // A ledge goes by the one below it, so a change can reach a little further than the line does.
    const at = landAt(fresh), more = reach + LEDGE * this.ledges.length + 3, x0 = Math.max(0, at.x0 - more), y0 = Math.max(0, at.y0 - more), x1 = Math.min(w - 1, at.x1 + more), y1 = Math.min(h - 1, at.y1 + more);
    this.clear(x0, y0, x1, y1);
    const high = this.heights(x0, y0, x1, y1), changed: Cell[] = [], wall = tileset(CLIFF, 'cliff') && shaped(CLIFF, 'natural');
    for (let y = y0, i = 0; y <= y1; y++) for (let x = x0, k = y * w + x; x <= x1; x++, k++, i++) {
      const t = g.tiles[k], own = this.was.get(k) ?? t, to = high[i] ? Math.max(own.h, Math.min(MAX_HEIGHT, this.base + high[i])) : own.h;
      if (to === t.h && (to === own.h || t !== own)) continue;
      if (own === t) this.was.set(k, t);
      if (to === own.h) g.tiles[k] = own; else { g.tiles[k] = { ...own, h: to, ...(own.wall || !wall ? {} : { wall }) }; delete g.tiles[k].tall, delete g.tiles[k].soft; }
      changed.push({ x, y });
    }
    if (!changed.length) return at;
    const part = landAt(changed);
    if (g.soil) for (let y = part.y0; y <= part.y1 + 1; y++) for (let x = part.x0; x <= part.x1 + 1; x++) this.ground(x, y);
    tidyStairs(g, changed);
    return { x0: Math.max(0, part.x0 - 1), y0: Math.max(0, part.y0 - 1), x1: part.x1 + 1, y1: part.y1 + 1 };
  }

  /** Steps that each tile of this part rises. */
  private heights(x0: number, y0: number, x1: number, y1: number): Uint8Array {
    const w = x1 - x0 + 1, h = y1 - y0 + 1, n = w * h, out = new Uint8Array(n), form = new Float32Array(n), { wide } = this.look;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      const X = x + x0, Y = y + y0, k = Y * this.l.grid.w + X, d = this.far[k];
      // Spurs and gullies run down its sides. On top the line that was drawn is what counts.
      form[i] = d > wide * 1.45 || this.shut[k] === 2 ? -1 : 1 - (d + Math.min(1, d / (wide * 0.4)) * wide * (0.9 * (this.bends(X, Y) - 0.5) + 0.4 * (2 * Math.abs(this.spurs(X, Y) - 0.5) - 0.28))) / wide;
    }
    let below = new Uint8Array(n).fill(1);
    for (const { up, from, edge, joins } of this.ledges) {
      let on = new Uint8Array(n), some = false;
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (below[i] && form[i] > 0 && form[i] + 0.3 * (edge(x + x0, y + y0) - 0.5) > from) on[i] = 1;
      on = rounded(on, w, h);
      // In front of a cliff there is a ledge. Behind it nobody sees one.
      if (up !== this.ledges[0].up) for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (on[i] && !(joins && edge(x + x0 + 40, y + y0) > 0.45)) for (let b = 0; b <= LEDGE && on[i]; b++) for (let a = 0; a <= LEDGE; a++) if (x + a < w && y + b < h && !below[i + b * w + a]) { on[i] = 0; break; }
      on = broad(on, w, h, up === this.ledges[0].up ? 4 : 2);
      for (let i = 0; i < n; i++) if (on[i]) (out[i] = up), (some = true);
      if (!some) break;
      below = on;
    }
    return out;
  }

  /** What stands there keeps its place, and the mountain begins a tile away. */
  private clear(x0: number, y0: number, x1: number, y1: number) {
    const { grid: g } = this.l, { w, h } = g;
    let some = false;
    for (let y = y0; y <= y1 && !some; y++) for (let k = y * w + x0; k <= y * w + x1; k++) if (!this.shut[k]) { some = true; break; }
    if (!some) return;
    const round = (x: number, y: number) => { for (let b = Math.max(y0, y - 1); b <= Math.min(y1, y + 1); b++) for (let a = Math.max(x0, x - 1); a <= Math.min(x1, x + 1); a++) if (!this.shut[b * w + a]) this.shut[b * w + a] = 3; };
    for (let y = Math.max(0, y0 - 1); y <= Math.min(h - 1, y1 + 1); y++) for (let x = Math.max(0, x0 - 1); x <= Math.min(w - 1, x1 + 1); x++) if (stays(g.tiles[y * w + x])) round(x, y);
    for (const t of this.near([{ x: Math.max(0, x0 - 1), y: Math.max(0, y0 - 1) }, { x: Math.min(w - 1, x1 + 1), y: Math.min(h - 1, y1 + 1) }])) if (!loose(t)) { const on = footprint(t); if (on.length > 1) for (const [x, y] of on) round(x, y); }
    for (let y = y0; y <= y1; y++) for (let x = x0, k = y * w + x; x <= x1; x++, k++) this.shut[k] = this.shut[k] > 1 ? 2 : 1;
  }

  /** Bare rock here and there, and more of it near the top. What lay there stays everywhere else. */
  private ground(x: number, y: number) {
    const { grid: g } = this.l, k = y * (g.w + 1) + x, own = this.soil.get(k) ?? g.soil![k];
    let low = Infinity, changed = false;
    for (const [i, j] of [[x - 1, y - 1], [x, y - 1], [x - 1, y], [x, y]]) { const t = tileAt(g, i, j); if (!t) continue; if (stays(t)) return; (low = Math.min(low, t.h)), (changed ||= this.was.has(j * g.w + i)); }
    if (!changed || own === TRAIL) return;
    const to = this.bare(x, y) + 0.3 * ((low - this.base) / this.look.high) > 0.8 ? ROCK : own;
    if (to === g.soil![k]) return;
    if (!this.soil.has(k)) this.soil.set(k, own);
    g.soil![k] = to;
  }

  /** The hand lets go: big rocks lean on its cliffs, trees grow at its foot and on the lower ledges, and stones further up. */
  done() {
    const { l, look } = this, { grid: g } = l, { w } = g;
    if (!look.grows || !this.was.size) return;
    const wood: number[] = [], bare: number[] = [], raised = new Set<number>(), part = landAt([...this.was.keys()].map((k) => ({ x: k % w, y: Math.floor(k / w) }))), taken = new Set<number>();
    for (const [k, own] of this.was) if (g.tiles[k].h !== own.h) raised.add(k);
    for (const t of this.near([{ x: Math.max(0, part.x0 - 4), y: Math.max(0, part.y0 - 4) }, { x: Math.min(w - 1, part.x1 + 4), y: Math.min(g.h - 1, part.y1 + 4) }])) if (!loose(t)) for (const [x, y] of footprint(t)) taken.add(y * w + x);
    l.things.push(...crags(g, raised, (k) => !taken.has(k) && !stays(g.tiles[k]), look.seed));
    for (const [k, own] of this.was) {
      const x = k % w, y = (k - x) / w, { h } = g.tiles[k];
      if (h === own.h || coversEdge(g, x, y)) continue;
      ((h - this.base) / look.high < 0.3 + 0.5 * this.bends(x, y) ? wood : bare).push(k);
    }
    const usual = { ...DEFAULT_GROVE, seed: look.seed };
    if (wood.length) finish(plantSteps(l, { ...usual, preset: 'Forest edge', density: 130, solids: true }, wood));
    if (bare.length) finish(plantSteps(l, { ...usual, preset: 'Sparse clearing', density: 130, solids: true }, bare));
    l.things = l.things.filter((t) => t.kind !== 'twilight-stump' || !this.was.has(t.y * w + t.x) || (t.x + 3 * t.y) % 5 === 0); // nobody felled a whole wood up here
  }
}

/** Without single tiles that stick out or go in: each goes as most of those round it do, twice. */
function rounded(on: Uint8Array, w: number, h: number): Uint8Array<ArrayBuffer> {
  let from = on, to = new Uint8Array(on.length);
  for (let n = 0; n < 2; n++, from = to, to = new Uint8Array(on.length)) for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) to[i] = +(from[i - w - 1] + from[i - w] + from[i - w + 1] + from[i - 1] + from[i] + from[i + 1] + from[i + w - 1] + from[i + w] + from[i + w + 1] > 4);
  return from as Uint8Array<ArrayBuffer>;
}
/** Only what is at least so many tiles wide both ways: a drawn piece of cliff takes two, and what stands alone would be a tower. */
function broad(on: Uint8Array, w: number, h: number, least: number): Uint8Array<ArrayBuffer> {
  const to = new Uint8Array(on.length);
  for (let y = 0; y <= h - least; y++) for (let x = 0, i = y * w; x <= w - least; x++, i++) {
    let all = true;
    for (let b = 0; b < least && all; b++) for (let a = 0; a < least; a++) if (!on[i + b * w + a]) { all = false; break; }
    if (all) for (let b = 0; b < least; b++) to.fill(1, i + b * w, i + b * w + least);
  }
  return to;
}

/** A whole one. */
export function raise(l: Level, line: readonly Cell[], look: MountainLook, near: Near): Mountain {
  const m = new Mountain(l, look, near);
  m.add(line), m.done();
  return m;
}
