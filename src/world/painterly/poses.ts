// The plants bent by the wind and by whoever walks through them. No new art: each row of the approved picture moves whole
// px to the side, more the higher it is, so every pixel stays what it was. One sheet for the game and the level editor.

import type { Vec } from '../../movement';
import { FLORA, type Flora, type FloraId } from './pack';

export const POSES = 3; // to either side
const PAD = 5;

/** How many px the top of a plant moves at the furthest pose. Trunks hardly give, grass a lot. */
const bend = (a: Flora) => (!a.wind ? 0 : a.canopy ? 2 : a.category === 'detail' ? 4 : 3);
/** Does it give way to feet? What grows on the ground and can be walked through. */
export const yields = (a: Flora) => a.wind && !a.collision.length;

export interface PoseCut { x: number; y: number; w: number; h: number }
const cells = new Map<string, PoseCut>();
let width = 0, height = 0;
{ // Rows of plants of one size. Those that don't move have one picture.
  let x = 0, y = 0, row = 0;
  for (const a of [...FLORA.values()].sort((p, q) => q.size - p.size)) for (let p = a.wind ? -POSES : 0; p <= (a.wind ? POSES : 0); p++) {
    const w = a.size + 2 * PAD, h = a.size;
    if (x + w > 1024 || (row && row !== h)) (x = 0), (y += row), (row = 0);
    row = h;
    cells.set(`${a.id}${p}`, { x, y, w, h });
    x += w, (width = Math.max(width, x)), (height = y + h);
  }
}
export const POSE_SHEET = { w: 1024, h: height, used: width };
/** Where a plant's picture is, bent `pose` steps to the right (or left, below 0). */
export const poseCut = (id: FloraId, pose = 0): PoseCut => cells.get(`${id}${FLORA.get(id)!.wind ? Math.max(-POSES, Math.min(POSES, pose)) : 0}`)!;
export const POSE_PAD = PAD;

/** Paints the sheet from the three pictures of Phase 5I. */
export function paintPoses(ctx: CanvasRenderingContext2D, from: Record<'trees' | 'props' | 'details', CanvasImageSource>) {
  ctx.imageSmoothingEnabled = false;
  for (const a of FLORA.values()) for (let p = a.wind ? -POSES : 0; p <= (a.wind ? POSES : 0); p++) {
    const c = poseCut(a.id, p), foot = a.anchor[1], tall = Math.max(1, foot - a.bounds[1]);
    for (let y = 0; y < a.size; y++) {
      const up = Math.max(0, foot - y) / tall, dx = Math.round((p / POSES) * bend(a) * up * up);
      ctx.drawImage(from[a.sheet], a.sx, a.sy + y, a.size, 1, c.x + PAD + dx, c.y + y, a.size, 1);
    }
  }
}

/** The pose the wind gives a plant. `gust`: how hard it blows to the right there, -1 to 1. Trees answer late and little. */
export function windPose(a: Flora, gust: number, t: number, at: Vec): number {
  if (!a.wind) return 0;
  const flutter = 0.07 * Math.sin(t * (a.canopy ? 1.7 : 3.1) + at.x * 0.13 + at.y * 0.07);
  return Math.max(-POSES, Math.min(POSES, Math.round((gust + flutter) * (a.canopy ? 3.4 : 5))));
}
