// What the pointer is on, by the pixels that are drawn there, and the line round it that shows it.

import type { Vec } from '../movement';
import { isPlant, type Thing } from '../world/levelFile';
import type { Cut } from './art';
import { roundFoot, turned } from '../world/painterly/turn';
import type { Item } from './picture';

/** Is this pixel of a picture there to be seen? */
export type Solid = (cut: Cut, u: number, v: number) => boolean;

const sheets = new WeakMap<object, ImageData>();
const drawnAt: Solid = ({ img, x, y }, u, v) => {
  let data = sheets.get(img);
  if (!data) {
    const c = document.createElement('canvas'), { width, height } = img, ctx = (c.width = width, c.height = height, c.getContext('2d', { willReadFrequently: true })!);
    ctx.drawImage(img, 0, 0);
    sheets.set(img, (data = ctx.getImageData(0, 0, width, height)));
  }
  return data.data[((v + y) * data.width + u + x) * 4 + 3] > 40;
};

/** Where a picture lies, in px of the level. */
function box(i: Item) {
  const [l, t, r, b] = roundFoot(i);
  return { left: i.x + l, top: i.y + t, right: i.x + r, low: i.y + b };
}

function covers(i: Item, p: Vec, solid: Solid): boolean {
  const [x, y] = turned([p.x - i.x, p.y - i.y], -(i.turn ?? 0)), u = Math.floor((i.flip ? -x : x) / i.scale + i.ox), v = Math.floor(y / i.scale + i.oy);
  return u >= 0 && v >= 0 && u < i.cut.w && v < i.cut.h && solid(i.cut, u, i.upsideDown ? i.cut.h - 1 - v : v);
}

/** The front-most thing drawn at a projected point. Land in front of a thing hides it. `past`: plants are looked past, to someone behind them. */
function drawnThing(items: readonly Item[], p: Vec, past: boolean, solid: Solid): Thing | undefined {
  let plant: Thing | undefined;
  for (let n = items.length - 1; n >= 0; n--) {
    const i = items[n];
    if (!covers(i, p, solid)) continue;
    if (!i.thing) return plant;
    if (!past || !isPlant(i.thing.kind)) return i.thing;
    plant ??= i.thing;
  }
  return plant;
}

/** The same, but a gap of a pixel between leaves or bars still belongs to the thing round it. */
export function thingUnder(items: readonly Item[], p: Vec, past = false, solid: Solid = drawnAt): Thing | undefined {
  const close = (b: ReturnType<typeof box>) => p.x >= b.left - 1 && p.x <= b.right + 1 && p.y >= b.top - 1 && p.y <= b.low + 1;
  const near = items.filter((i) => (i.thing || i.land) && i.alpha === undefined && close(box(i)));
  for (const [x, y] of [[0, 0], [0, -1], [-1, 0], [1, 0], [0, 1]]) {
    const t = drawnThing(near, { x: p.x + x, y: p.y + y }, past, solid);
    if (t) return t;
  }
}

const RINGS = [0, 5, 10, 15].map((r) => ({ r, at: Array.from({ length: r ? 8 : 1 }, (_, i): readonly [number, number] => [Math.cos((i * Math.PI) / 4) * r, Math.sin((i * Math.PI) / 4) * r]) }));
/** What the hand means at a point: it need not hit a leaf exactly. `px`: px of the level for each on the screen. `cost`: how many px on the
 *  screen it counts as further away, undefined for what can't be meant at all. */
export function meant(items: readonly Item[], p: Vec, px: number, cost: (t: Thing) => number | undefined, solid: Solid = drawnAt): Thing | undefined {
  let best: Thing | undefined, least = 17;
  for (let n = items.length - 1; n >= 0; n--) {
    const i = items[n], more = i.thing && i.alpha === undefined ? cost(i.thing) : undefined;
    if (more === undefined || more >= least) continue;
    const b = box(i), far = 16 * px;
    if (p.x < b.left - far || p.x > b.right + far || p.y < b.top - far || p.y > b.low + far) continue;
    const ring = RINGS.find(({ r, at }) => r + more >= least || at.some(([x, y]) => covers(i, { x: p.x + x * px, y: p.y + y * px }, solid)));
    if (ring && ring.r + more < least) (best = i.thing), (least = ring.r + more);
  }
  return best;
}

/** The pixels round a shape: 1 is the line, 2 the dark edge outside it. Holes inside the shape stay empty. `mask`: 1 where the shape is. */
export function rim(mask: Uint8Array, w: number, h: number, line: number, edge: number): Uint8Array {
  const out = new Uint8Array(w * h), outside = new Uint8Array(w * h), next = (k: number, go: (n: number) => void) => {
    const x = k % w;
    if (x) go(k - 1);
    if (x < w - 1) go(k + 1);
    if (k >= w) go(k - w);
    if (k < w * (h - 1)) go(k + w);
  };
  const todo: number[] = [], flood = (k: number) => { if (!mask[k] && !outside[k]) (outside[k] = 1), todo.push(k); };
  for (let x = 0; x < w; x++) flood(x), flood((h - 1) * w + x);
  for (let y = 0; y < h; y++) flood(y * w), flood(y * w + w - 1);
  while (todo.length) next(todo.pop()!, flood);
  let ring: number[] = [];
  mask.forEach((on, k) => { if (on) ring.push(k); });
  for (let step = 1; step <= line + edge; step++) {
    const grown: number[] = [];
    for (const k of ring) next(k, (n) => { if (outside[n] && !out[n]) (out[n] = step <= line ? 1 : 2), grown.push(n); });
    ring = grown;
  }
  return out;
}

const FINE = 2; // px of the shape for each px of the level: the finest art has two
const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); (c.width = w), (c.height = h); return c; };

type Made = { pic: HTMLCanvasElement; x: number; y: number }; // x, y: from the first picture's place
const MOST = 200; // lines that are kept: things that look the same share theirs, so a brush over a forest makes few
const lines = new Map<string, Made>();
const numbers = new WeakMap<object, number>();
let counted = 0;
const numberOf = (img: object) => { let n = numbers.get(img); if (n === undefined) numbers.set(img, (n = counted++)); return n; };

/** The line round one thing. It is worked out once for each shape, so a thing that is dragged only takes its line along. */
export class Outline {
  private seen?: { key: string; thing: Thing; items: readonly Item[] };

  /** `key`: changes when the level does. `tint`: how much of the colour lies over the thing. False when nothing of it is drawn. */
  draw(ctx: CanvasRenderingContext2D, items: () => readonly Item[], thing: Thing, key: string, origin: Vec, scale: number, dpr: number, colour: readonly [number, number, number], tint: number): boolean {
    if (this.seen?.key !== key || this.seen.thing !== thing) this.seen = { key, thing, items: items().filter((i) => i.thing === thing && i.alpha === undefined) };
    const own = this.seen.items, first = own[0];
    if (!first) return false;
    const line = Math.max(1, Math.min(4, Math.round(1.75 * dpr / scale * FINE)));
    const shape = [thing.kind, line, colour, tint, ...own.map((i) => [numberOf(i.cut.img), i.cut.x, i.cut.y, i.cut.w, i.cut.h, i.ox, i.oy, i.scale, !!i.flip, i.turn ?? 0, (i.x - first.x).toFixed(1), (i.y - first.y).toFixed(1)])].join();
    const made = lines.get(shape) ?? this.make(own.map((i) => ({ ...i, x: i.x - first.x, y: i.y - first.y })), line, colour, tint), { pic, x, y } = made;
    lines.delete(shape), lines.set(shape, made); // the last one used is the last to go
    if (lines.size > MOST) lines.delete(lines.keys().next().value!);
    ctx.imageSmoothingEnabled = scale < FINE;
    ctx.drawImage(pic, origin.x + (first.x + x) * scale, origin.y + (first.y + y) * scale, pic.width * scale / FINE, pic.height * scale / FINE);
    return true;
  }

  private make(items: readonly Item[], line: number, colour: readonly [number, number, number], tint: number): Made {
    const pad = line + 2, boxes = items.map(box);
    const x = Math.floor(Math.min(...boxes.map((b) => b.left))) - pad, y = Math.floor(Math.min(...boxes.map((b) => b.top))) - pad;
    const w = Math.ceil(Math.max(...boxes.map((b) => b.right)) - x + pad) * FINE, h = Math.ceil(Math.max(...boxes.map((b) => b.low)) - y + pad) * FINE;
    const desk = canvas(w, h), c = desk.getContext('2d', { willReadFrequently: true })!;
    c.imageSmoothingEnabled = false;
    items.forEach((i, n) => {
      const { cut } = i, b = boxes[n], iw = cut.w * i.scale * FINE, ih = cut.h * i.scale * FINE;
      if (i.turn) {
        c.setTransform(1, 0, 0, 1, (i.x - x) * FINE, (i.y - y) * FINE), c.rotate((i.turn * Math.PI) / 180), c.scale(i.flip ? -1 : 1, 1);
        return c.drawImage(cut.img, cut.x, cut.y, cut.w, cut.h, -i.ox * i.scale * FINE, -i.oy * i.scale * FINE, iw, ih);
      }
      c.setTransform(i.flip ? -1 : 1, 0, 0, i.upsideDown ? -1 : 1, (b.left - x) * FINE + (i.flip ? iw : 0), (b.top - y) * FINE + (i.upsideDown ? ih : 0));
      c.drawImage(cut.img, cut.x, cut.y, cut.w, cut.h, 0, 0, iw, ih);
    });
    const data = c.getImageData(0, 0, w, h), px = data.data, mask = new Uint8Array(w * h);
    for (let k = 0; k < mask.length; k++) mask[k] = px[k * 4 + 3] > 40 ? 1 : 0;
    rim(mask, w, h, line, 1).forEach((what, k) => {
      const [r, g, b, a] = what === 1 ? [...colour, 255] : what === 2 ? [36, 21, 32, 200] : mask[k] ? [...colour, tint * 255] : [0, 0, 0, 0];
      (px[k * 4] = r), (px[k * 4 + 1] = g), (px[k * 4 + 2] = b), (px[k * 4 + 3] = a);
    });
    c.putImageData(data, 0, 0);
    const pic = canvas(w, h); // drawn from the graphics card's memory from now on
    pic.getContext('2d')!.drawImage(desk, 0, 0);
    return { pic, x, y };
  }
}
