// A level at one px a tile: the colour its ground or its trees have there. It is quick however big the level is, so it stands
// in for the finished picture from far away, and is the map in the corner of a big level.

import { isHole, MAX_HEIGHT, STEP } from '../world/iso';
import { coverAt, coverOf, PAINTED } from '../world/painterly/cover';
import type { Level } from '../world/levelFile';
import { flora, groundCut, isFlora, PASS, type Flora } from '../world/painterly/pack';
import { poseCut } from '../world/painterly/poses';
import { groundAt, groundCount, groundId, likeOf, tileset } from '../world/painterly/tilesets';
import type { Art, Picture } from './art';

type Rgb = readonly [number, number, number];
/** The colours of the ground by its material, of water and bridges, and of a plant with how much of its tile it hides. */
export interface Colours { soil: readonly Rgb[]; water: Rgb; bridge: Rgb; plant: (a: Flora) => { colour: Rgb; hides: number } }

/** How white snow makes each tile, 0 to 1. The older looks have none on this map. */
function whiteOf({ grid: { tiles, soil }, weather }: Level): (tile: number) => number {
  const cover = soil && weather && coverOf(weather), white = (deep: number) => (cover ? 0.85 * Math.max(0, Math.min(1, deep / 0.4 + 0.3)) : 0);
  const level = Array.from({ length: MAX_HEIGHT + 1 }, (_, n) => (cover ? white(coverAt(cover, n * STEP)) : 0)), own = PAINTED.map(white);
  return (i) => (tiles[i].snow === undefined ? level[tiles[i].h] : own[tiles[i].snow!]);
}
/** Only the snow, a px a tile, to lay over a finer picture. */
export function snowOver(l: Level): HTMLCanvasElement {
  const { w, h, tiles } = l.grid, to = document.createElement('canvas'), px = new ImageData(w, h), white = whiteOf(l);
  tiles.forEach((t, i) => { if (!t.water && !isHole(t)) px.data.set([222, 232, 246, 190 * white(i)], i * 4); });
  (to.width = w), (to.height = h), to.getContext('2d')!.putImageData(px, 0, 0);
  return to;
}

/** The pixels of a level, row by row: red, green, blue and 255. */
export function smallPixels(l: Level, c: Colours): Uint8ClampedArray<ArrayBuffer> {
  const { w, h, tiles, soil } = l.grid, px = new Uint8ClampedArray(w * h * 4), row = w + 1;
  // The four corners of a tile mostly have the same ground, so a sum of quarters is all it takes.
  const quarter = Array.from({ length: groundCount() }, (_, n) => (c.soil[n] ?? c.soil[likeOf(n)]).map((v) => v / 4)), high = Array.from({ length: MAX_HEIGHT + 1 }, (_, n) => 1 + 0.05 * n);
  const white = whiteOf(l);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const t = tiles[i], k = y * row + x, up = t.h, at = i * 4;
    // High land is a little lighter, and the side of a cliff that faces the viewer darker.
    let lit = high[up];
    if (up) { const south = y + 1 < h ? tiles[i + w].h : up, east = x + 1 < w ? tiles[i + 1].h : up; lit -= 0.16 * Math.min(2, Math.max(0, up - south) + Math.max(0, up - east)); }
    if (isHole(t)) { (px[at] = 5), (px[at + 1] = 2), (px[at + 2] = 25), (px[at + 3] = 255); continue; } // the dark round the level
    if (t.water || t.ground === 'bridge') { const m = t.water ? c.water : c.bridge; (px[at] = m[0] * lit), (px[at + 1] = m[1] * lit), (px[at + 2] = m[2] * lit); }
    else {
      const n = quarter[soil ? soil[k] : 0], e = quarter[soil ? soil[k + 1] : 0], s = quarter[soil ? soil[k + row + 1] : 0], u = quarter[soil ? soil[k + row] : 0];
      (px[at] = (n[0] + e[0] + s[0] + u[0]) * lit), (px[at + 1] = (n[1] + e[1] + s[1] + u[1]) * lit), (px[at + 2] = (n[2] + e[2] + s[2] + u[2]) * lit);
      const pale = white(i);
      if (pale) (px[at] += (222 * lit - px[at]) * pale), (px[at + 1] += (232 * lit - px[at + 1]) * pale), (px[at + 2] += (246 * lit - px[at + 2]) * pale);
    }
    px[at + 3] = 255;
  }
  const looks = new Map<string, { r: number; g: number; b: number; hides: number; up: number } | undefined>();
  for (const t of l.things) {
    let is = looks.get(t.kind);
    if (is === undefined) {
      if (looks.has(t.kind)) continue;
      if (isFlora(t.kind)) { const a = flora(t.kind), { colour: [r, g, b], hides } = c.plant(a); is = { r, g, b, hides, up: Math.min(5, Math.floor((a.anchor[1] - a.bounds[1]) / 16)) }; }
      looks.set(t.kind, is);
      if (!is) continue;
    }
    const k = 0.6 * white(t.y * w + t.x), r = is.r + (222 - is.r) * k, g = is.g + (232 - is.g) * k, b = is.b + (246 - is.b) * k;
    // A tall one covers what is behind it, up the screen: that is where x and y are both less.
    for (let n = Math.min(is.up, t.x, t.y); n >= 0; n--) { const i = ((t.y - n) * w + t.x - n) * 4; (px[i] += (r - px[i]) * is.hides), (px[i + 1] += (g - px[i + 1]) * is.hides), (px[i + 2] += (b - px[i + 2]) * is.hides); }
  }
  return px;
}

export function smallOf(l: Level, c: Colours): HTMLCanvasElement {
  const to = document.createElement('canvas');
  (to.width = l.grid.w), (to.height = l.grid.h);
  to.getContext('2d')!.putImageData(new ImageData(smallPixels(l, c), l.grid.w, l.grid.h), 0, 0);
  return to;
}

/** The mean colour of a part of a picture, and how many px of it are there. */
function meanOf(img: Picture, x: number, y: number, w: number, h: number): { colour: Rgb; px: number } {
  const c = document.createElement('canvas'), ctx = ((c.width = w), (c.height = h), c.getContext('2d', { willReadFrequently: true })!), sum = [0, 0, 0];
  ctx.drawImage(img, x, y, w, h, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  let px = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 40) px++, (sum[0] += data[i]), (sum[1] += data[i + 1]), (sum[2] += data[i + 2]);
  return { colour: [sum[0] / (px || 1), sum[1] / (px || 1), sum[2] / (px || 1)], px };
}
export function coloursOf(art: Art): Colours {
  const p = art.painterly, plants = new Map<Flora, { colour: Rgb; hides: number }>(), pass = (i: number) => meanOf(p['twilight-pass'], i * PASS.size, 0, PASS.size, PASS.size).colour;
  return {
    soil: Array.from({ length: groundCount() }, (_, n) => { const set = tileset(groundId(n), 'ground'), m = likeOf(n), g = groundCut(m, m, m, m, 0), at = set && groundAt(set, 0, 0); return (at ? meanOf(p['twilight-pass'], at.sx, at.sy, 32, 16) : meanOf(p[g.sheet], g.x, g.y, 32, 16)).colour; }), water: meanOf(p.water, 40 * PASS.size, 0, PASS.size, PASS.size / 2).colour, bridge: pass(PASS.deck),
    plant(a) {
      let had = plants.get(a);
      if (!had) { const cut = poseCut(a.id, 0), { colour, px } = meanOf(p.poses, cut.x, cut.y, cut.w, cut.h); plants.set(a, (had = { colour, hides: Math.min(0.85, px / 256 / Math.min(6, 1 + Math.floor((a.anchor[1] - a.bounds[1]) / 16))) })); }
      return had;
    },
  };
}
