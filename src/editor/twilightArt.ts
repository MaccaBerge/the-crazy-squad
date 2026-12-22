// The twilight look on the editor's canvas: its pictures, and its ground, repainted only where the level changed.

import type { IsoGrid } from '../world/iso';
import { cornersOf, paintGround, PIECE, sampleCorners, toTwilight, type Floor } from '../world/twilight';
import { plantArt, type ValleyArt } from '../world/valleyNature';
import type { Art, Cut, Picture } from './art';
import type { Use } from './snowArt';

function pixelsOf(img: Picture) {
  const c = document.createElement('canvas'), ctx = (c.width = img.width, c.height = img.height, c.getContext('2d', { willReadFrequently: true })!);
  ctx.drawImage(img, 0, 0);
  return { c, ctx, data: ctx.getImageData(0, 0, c.width, c.height) };
}
/** The valley's terrain art in twilight colours. */
export function twilit(img: Picture, wood: boolean): HTMLCanvasElement {
  const { c, ctx, data } = pixelsOf(img);
  toTwilight(data.data, wood);
  ctx.putImageData(data, 0, 0);
  return c;
}

export async function loadTwilight(load: (path: string) => Promise<Picture>) {
  const [ground, tufts, ...plants] = await Promise.all(['ground', 'tufts', ...plantArt].map((n) => load(`assets/iso/twilight/${n}.png`)));
  const field = pixelsOf(ground).data.data, samples = new Map<Floor | number, Cut>();
  const sample = (kind: Floor | number): Cut => {
    let cut = samples.get(kind);
    if (!cut) {
      const { w, h } = PIECE, img = document.createElement('canvas'), data = new ImageData((img.width = w), (img.height = h));
      paintGround(field, sampleCorners(kind), 3, 5, data.data, 0, w);
      img.getContext('2d')!.putImageData(data, 0, 0);
      samples.set(kind, (cut = { img, x: 0, y: 0, w, h }));
    }
    return cut;
  };
  return { field, tufts, sample, plants: Object.fromEntries(plantArt.map((k, i) => [k, plants[i]])) as Record<ValleyArt, Picture> };
}

const sheets: Partial<Record<Use, { canvas: HTMLCanvasElement; w: number; h: number; painted: string[] }>> = {};
/** The ground of a twilight level: a function from tile to its picture. */
export function twilightGround(g: IsoGrid, art: Art, use: Use): (x: number, y: number) => Cut {
  const { w, h } = PIECE;
  let sheet = sheets[use];
  if (sheet?.w !== g.w || sheet.h !== g.h) {
    const canvas = document.createElement('canvas');
    (canvas.width = g.w * w), (canvas.height = g.h * h);
    sheets[use] = sheet = { canvas, w: g.w, h: g.h, painted: [] };
  }
  const { canvas, painted } = sheet, ctx = canvas.getContext('2d')!, piece = new ImageData(w, h);
  return (x, y) => {
    const corners = cornersOf(g, x, y), key = corners.join(), i = y * g.w + x;
    if (painted[i] !== key) {
      painted[i] = key;
      paintGround(art.field, corners, x, y, piece.data, 0, w);
      ctx.putImageData(piece, x * w, y * h);
    }
    return { img: canvas, x: x * w, y: y * h, w, h };
  };
}
