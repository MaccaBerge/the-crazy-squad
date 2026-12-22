// Snow for the editor's canvas: the ground's snow, repainted only where the level changed, and snowy copies of the things.

import { tileAt, type IsoGrid } from '../world/iso';
import type { Look } from '../world/levelFile';
import type { SnowDepth } from '../world/snow';
import { dress, type Dress } from '../world/snowDress';
import { isWater, SnowSurface, TILE_ART } from '../world/snowSurface';
import { tileTop } from '../world/tileLook';
import type { Art, Cut, Picture } from './art';

const copies = new WeakMap<Picture, Map<string, HTMLCanvasElement>>();

/** The same cut from a snowy copy of its picture. `depth`: how deep snow lies where it stands. */
export function snowy(cut: Cut, kind: Dress, depth = 0): Cut {
  if (!depth) return cut;
  const key = kind + (depth > 1), made = copies.get(cut.img) ?? new Map<string, HTMLCanvasElement>();
  copies.set(cut.img, made);
  let img = made.get(key);
  if (!img) {
    img = document.createElement('canvas');
    img.width = cut.img.width;
    img.height = cut.img.height;
    const ctx = img.getContext('2d')!;
    ctx.drawImage(cut.img, 0, 0);
    const data = ctx.getImageData(0, 0, img.width, img.height);
    dress(kind, data, depth > 1);
    ctx.putImageData(data, 0, 0);
    made.set(key, img);
  }
  return { ...cut, img };
}

/** Which pixels of the shore art are water, per art set and frame. */
const open = new Map<string, Uint8Array>();
function waterOf(art: Art, look: Look, frame: number) {
  const key = look + frame;
  let mask = open.get(key);
  if (!mask) {
    const c = document.createElement('canvas'), cut = art.banks(look, frame);
    c.width = cut.w;
    c.height = cut.h;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(cut.img, cut.x, cut.y, cut.w, cut.h, 0, 0, cut.w, cut.h);
    const d = ctx.getImageData(0, 0, cut.w, cut.h).data;
    open.set(key, (mask = Uint8Array.from({ length: cut.w * cut.h }, (_, i) => +(d[i * 4 + 3] > 0 && isWater(d[i * 4], d[i * 4 + 1], d[i * 4 + 2])))));
  }
  return mask;
}

/** What a picture is for. Each has its own sheet of snow, so one doesn't paint over another that is still on screen. */
export type Use = 'level' | 'preview' | 'small';
const sheets: Partial<Record<Use, { canvas: HTMLCanvasElement; w: number; h: number; painted: string[] }>> = {};

/** The snow on a level's ground: a function from tile to its picture, or undefined where none lies. */
export function groundSnow(g: IsoGrid, look: Look, art: Art, use: Use): (x: number, y: number) => Cut | undefined {
  if (!g.tiles.some((t) => t.snow)) return () => undefined;
  const { w: tw, h: th } = TILE_ART;
  let sheet = sheets[use];
  if (sheet?.w !== g.w || sheet.h !== g.h) {
    const canvas = document.createElement('canvas');
    canvas.width = g.w * tw;
    canvas.height = g.h * th;
    sheets[use] = sheet = { canvas, w: g.w, h: g.h, painted: [] };
  }
  const { canvas, painted } = sheet, ctx = canvas.getContext('2d')!, surface = new SnowSurface(g), piece = new ImageData(tw, th);
  const lies: boolean[] = [];
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const i = y * g.w + x;
    if (!(lies[i] = surface.reaches(x, y))) continue;
    const top = tileTop(g, x, y), shore = top.sheet === 'banks' && g.tiles[i].ground !== 'bridge' ? top.frame : -1;
    let key = look + shore;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const t = tileAt(g, x + dx, y + dy); key += t ? `,${t.h}${t.water ? 'w' : t.snow ?? 0}` : ',-'; }
    if (painted[i] === key) continue;
    painted[i] = key;
    const wet = shore >= 0 ? waterOf(art, look, shore) : undefined;
    surface.paint(x, y, piece.data, 0, tw, wet && ((px, py) => !!wet[py * tw + px]));
    ctx.putImageData(piece, x * tw, y * th);
  }
  return (x, y) => (lies[y * g.w + x] ? { img: canvas, x: x * tw, y: y * th, w: tw, h: th } : undefined);
}

/** A piece of snowy ground for the panel. */
export function snowSample(depth: SnowDepth | 0): Cut | undefined {
  if (!depth) return;
  const { w, h } = TILE_ART, img = document.createElement('canvas'), data = new ImageData(img.width = w, img.height = h);
  const surface = new SnowSurface({ w: 9, h: 9, tiles: Array.from({ length: 81 }, () => ({ h: 0, ground: 'grass', snow: depth })) });
  // A dusting is patchy: show a tile that is about two thirds white.
  for (let i = 1; i < 8; i++) {
    surface.paint(i, 4, data.data, 0, w);
    const white = data.data.filter((v, k) => k % 4 === 3 && v).length / (w * h / 2);
    if (depth > 1 || (white > 0.5 && white < 0.8)) break;
  }
  img.getContext('2d')!.putImageData(data, 0, 0);
  return { img, x: 0, y: 0, w, h };
}
