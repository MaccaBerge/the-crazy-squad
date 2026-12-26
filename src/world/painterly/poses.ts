// One sheet with the picture of every plant and of what comes from the asset library, with the pictures of a loop side by
// side, for the game and the level editor. And how far the wind and whoever walks through them bend the plants. No new art:
// each row of the approved picture moves whole px to the side, more the higher it is, which `stage.ts` does as it draws.

import type { Vec } from '../../movement';
import { cutIn, layersIn, maskOf, type Layer } from '../../library/mask';
import { findGlows, shines } from './glow';
import { blocks, FLORA, flora, isUnknown, type Flora, type FloraId } from './pack';

const PAD = 5, WIDE = 2048;

/** Does it give way to feet? What grows on the ground and can be walked through. */
export const yields = (a: Flora) => a.wind && !blocks(a);
/** The pictures it has: the steps of its loop. What the wind bends has one. */
const framesOf = (a: Flora) => (a.wind ? 1 : a.card?.frames ?? 1);
const steps = (a: Flora) => Array.from({ length: framesOf(a) }, (_, i) => i);

export interface PoseCut { x: number; y: number; w: number; h: number }
/** The layers it is drawn in, when parts of it are always over or under the squad. */
const layersOf = (a: Flora): Layer[] => (a.card ? cutIn(a.card) : []);
const cells = new Map<string, PoseCut>();
/** The sheet's size. It changes with what lies on it. */
export const POSE_SHEET = { w: WIDE, h: 0 };
let on: Flora[] = [];
const STRANGE: FloraId = 'lib:?'; // the one picture for everything this version has not got

/** Gives each a place, in rows of about one height. The game leaves out what the level hasn't got. `last`: comes after the others, so they lie where they lay without it. */
export function layOut(ids: Iterable<FloraId> = FLORA.keys(), last?: FloraId) {
  let x = 0, y = 0, row = 0;
  cells.clear();
  on = [...new Set(ids), STRANGE].filter((id) => !isUnknown(id)).map(flora);
  for (const a of [...on].sort((p, q) => +(p.id === last) - +(q.id === last) || q.h - p.h)) for (const p of steps(a)) for (const layer of [undefined, ...layersOf(a)]) {
    const w = a.w + 2 * PAD;
    if (x + w > WIDE) (x = 0), (y += row), (row = 0);
    cells.set(`${a.id}:${p}${layer ? `:${layer}` : ''}`, { x, y, w, h: a.h });
    (x += w), (row = Math.max(row, a.h));
  }
  POSE_SHEET.h = y + row;
}
layOut();

/** Where its picture is. `pose`: that step of its loop. `layer`: only that part of it. */
export function poseCut(id: FloraId, pose = 0, layer?: Layer): PoseCut {
  const a = flora(id), n = framesOf(a), p = ((pose % n) + n) % n;
  return cells.get(`${isUnknown(id) ? STRANGE : id}:${p}${layer ? `:${layer}` : ''}`) ?? { x: 0, y: 0, w: a.w + 2 * PAD, h: a.h };
}
export const POSE_PAD = PAD;

/** Paints the sheet, from the three pictures of Phase 5I and those of the library. */
export function paintPoses(ctx: CanvasRenderingContext2D, from: Record<'trees' | 'props' | 'details', CanvasImageSource>, library: (id: FloraId) => CanvasImageSource | undefined = () => undefined) {
  ctx.imageSmoothingEnabled = false;
  for (const a of on) {
    const whole = a.sheet === 'library' ? library(a.id) : from[a.sheet], parts = whole && (layersOf(a).length || a.card?.floor) ? split(a, whole) : undefined;
    if (whole && a.card && !a.card.lights && shines(a)) findGlows(a, pixels(a, whole), a.w);
    for (const layer of [undefined, ...layersOf(a)]) for (const p of steps(a)) {
      const img = layer ? parts?.[layer] : whole;
      const c = poseCut(a.id, p, layer);
      if (!img) { if (a.id === STRANGE) question(ctx, c.x + PAD, c.y); continue; }
      ctx.drawImage(img, a.sx + p * a.w, a.sy, a.w, a.h, c.x + PAD, c.y, a.w, a.h);
    }
  }
}
/** The first picture of it, px for px. */
function pixels(a: Flora, img: CanvasImageSource) {
  const c = document.createElement('canvas'), ctx = ((c.width = a.w), (c.height = a.h), c.getContext('2d', { willReadFrequently: true })!);
  ctx.drawImage(img, a.sx, a.sy, a.w, a.h, 0, 0, a.w, a.h);
  return ctx.getImageData(0, 0, a.w, a.h).data;
}
const covers = new Map<FloraId, Uint8Array>();
/** Which layer has something to see at this px of the picture. */
export const layerAt = (a: Flora, x: number, y: number): Layer | undefined => (x >= 0 && y >= 0 && x < a.w && y < a.h ? ([undefined, 'rest', 'over', 'under'] as const)[covers.get(a.id)?.[Math.floor(y) * a.w + Math.floor(x)] ?? 0] : undefined);
/** The picture in its layers, each a picture of the same size with only its own px. */
function split(a: Flora, img: CanvasImageSource): Record<Layer, CanvasImageSource> {
  const w = a.w * (a.card!.frames ?? 1), { h } = a, m = layersIn(a.card!), of = m ? maskOf(m, a.card!.frame) : new Uint8Array(w * h).fill(1), sheet = () => { const c = document.createElement('canvas'); (c.width = w), (c.height = h); return c; };
  const all = sheet().getContext('2d', { willReadFrequently: true })!;
  all.drawImage(img, a.sx, a.sy, w, h, 0, 0, w, h);
  const { data } = all.getImageData(0, 0, w, h);
  covers.set(a.id, Uint8Array.from(of, (n, i) => (data[(Math.floor(i / a.w) * w + (i % a.w)) * 4 + 3] > 127 ? n + 1 : 0)));
  return Object.fromEntries((['rest', 'over', 'under'] as const).map((layer, n) => {
    const c = sheet(), px = new ImageData(new Uint8ClampedArray(data), w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (of[y * a.w + (x % a.w)] !== n) px.data[(y * w + x) * 4 + 3] = 0;
    c.getContext('2d')!.putImageData(px, 0, 0);
    return [layer, c];
  })) as unknown as Record<Layer, CanvasImageSource>;
}
/** What stands where something is that this version has not got. */
function question(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const box = (c: string, a: number, b: number, w: number, h: number) => { ctx.fillStyle = c; ctx.fillRect(x + a, y + b, w, h); };
  box('#231437', 0, 0, 24, 28), box('#9B81A9', 1, 1, 22, 26), box('#432E52', 2, 2, 20, 24);
  for (const [a, b, w, h] of [[8, 6, 8, 2], [14, 8, 2, 5], [11, 12, 3, 2], [11, 14, 2, 3], [11, 19, 2, 2]]) box('#FCC549', a, b, w, h);
}

/** The step of its loop at a time. `at`: where it stands, so that two of a kind don't move as one. */
export const loopStep = (a: Flora, t: number, at: Vec) => (a.card && a.card.frames > 1 ? Math.floor(t * a.card.speed + Math.abs(at.x * 7 + at.y * 3)) % a.card.frames : 0);

const PUSH = 3; // how hard feet and blades push at most
/**
 * How many px the top of a plant's picture leans to the right. `gust`: how hard it blows to the right there, -1 to 1. A breeze
 * moves a crown by a px or two. The harder it blows, the more every bit of wind counts, so a storm bends whole trees and lays
 * the grass flat. `push`: feet and blades, to the right.
 */
export function leanOf(a: Flora, gust: number, t: number, at: Vec, push = 0): number {
  if (!a.wind) return 0;
  const foot = a.anchor[1], tall = Math.max(1, foot - a.bounds[1]), small = a.category === 'detail' ? 4 : 3, hard = gust * gust;
  const g = gust + 0.07 * Math.sin(t * (a.canopy ? 1.7 : 3.1) + at.x * 0.13 + at.y * 0.07) + 0.09 * hard * Math.sin(t * 9 + at.x * 0.9 + at.y * 0.4); // it flutters, and shakes in a storm
  const most = (yields(a) ? 0.6 : 0.35) * tall, lean = (a.canopy ? 2.3 : 1.5 * small) * g + (yields(a) ? 0.45 : 0.36) * tall * g * hard + (Math.max(-PUSH, Math.min(PUSH, push)) / PUSH) * small;
  // From the top of what shows to the top of the picture, and in half px, so that a crown rests between two moves.
  return Math.round(2 * Math.max(-most, Math.min(most, lean * (a.card?.bend ?? 100) / 100)) * (foot / tall) ** 2) / 2;
}
