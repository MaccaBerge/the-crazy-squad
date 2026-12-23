// The plants bent by the wind and by whoever walks through them. No new art: each row of the approved picture moves whole
// px to the side, more the higher it is, so every pixel stays what it was. What comes from the asset library lies here too,
// with the pictures of a loop side by side. One sheet for the game and the level editor.

import type { Vec } from '../../movement';
import { FLORA, flora, isUnknown, type Flora, type FloraId } from './pack';

export const POSES = 3; // to either side
const PAD = 5, WIDE = 2048;

/** How many px the top of a plant moves at the furthest pose. Trunks hardly give, grass a lot. */
const bend = (a: Flora) => (!a.wind ? 0 : Math.min(PAD, (a.canopy ? 2 : a.category === 'detail' ? 4 : 3) * (a.card?.bend ?? 100) / 100));
/** Does it give way to feet? What grows on the ground and can be walked through. */
export const yields = (a: Flora) => a.wind && !a.collision.length;
/** The pictures it has: bent to the left and the right, or the steps of its loop. */
const steps = (a: Flora) => (a.wind ? Array.from({ length: 2 * POSES + 1 }, (_, i) => i - POSES) : Array.from({ length: a.card?.frames ?? 1 }, (_, i) => i));

export interface PoseCut { x: number; y: number; w: number; h: number }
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
  for (const a of [...on].sort((p, q) => +(p.id === last) - +(q.id === last) || q.h - p.h)) for (const p of steps(a)) {
    const w = a.w + 2 * PAD;
    if (x + w > WIDE) (x = 0), (y += row), (row = 0);
    cells.set(`${a.id}:${p}`, { x, y, w, h: a.h });
    (x += w), (row = Math.max(row, a.h));
  }
  POSE_SHEET.h = y + row;
}
layOut();

/** Where a plant's picture is, bent `pose` steps to the right (or left, below 0). Of a loop: that step of it. */
export function poseCut(id: FloraId, pose = 0): PoseCut {
  const a = flora(id), n = a.card?.frames ?? 1, p = a.wind ? Math.max(-POSES, Math.min(POSES, pose)) : ((pose % n) + n) % n;
  return cells.get(`${isUnknown(id) ? STRANGE : id}:${p}`) ?? { x: 0, y: 0, w: a.w + 2 * PAD, h: a.h };
}
export const POSE_PAD = PAD;

/** Paints the sheet, from the three pictures of Phase 5I and those of the library. */
export function paintPoses(ctx: CanvasRenderingContext2D, from: Record<'trees' | 'props' | 'details', CanvasImageSource>, library: (id: FloraId) => CanvasImageSource | undefined = () => undefined) {
  ctx.imageSmoothingEnabled = false;
  for (const a of on) {
    const img = a.sheet === 'library' ? library(a.id) : from[a.sheet];
    for (const p of steps(a)) {
      const c = poseCut(a.id, p), foot = a.anchor[1], tall = Math.max(1, foot - a.bounds[1]);
      if (!img) { if (a.id === STRANGE) question(ctx, c.x + PAD, c.y); continue; }
      if (!a.wind) { ctx.drawImage(img, a.sx + p * a.w, a.sy, a.w, a.h, c.x + PAD, c.y, a.w, a.h); continue; }
      for (let y = 0; y < a.h; y++) {
        const up = Math.max(0, foot - y) / tall, dx = Math.round((p / POSES) * bend(a) * up * up);
        ctx.drawImage(img, a.sx, a.sy + y, a.w, 1, c.x + PAD + dx, c.y + y, a.w, 1);
      }
    }
  }
}
/** What stands where something is that this version has not got. */
function question(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const box = (c: string, a: number, b: number, w: number, h: number) => { ctx.fillStyle = c; ctx.fillRect(x + a, y + b, w, h); };
  box('#231437', 0, 0, 24, 28), box('#9B81A9', 1, 1, 22, 26), box('#432E52', 2, 2, 20, 24);
  for (const [a, b, w, h] of [[8, 6, 8, 2], [14, 8, 2, 5], [11, 12, 3, 2], [11, 14, 2, 3], [11, 19, 2, 2]]) box('#FCC549', a, b, w, h);
}

/** The step of its loop at a time. `at`: where it stands, so that two of a kind don't move as one. */
export const loopStep = (a: Flora, t: number, at: Vec) => (a.card && a.card.frames > 1 ? Math.floor(t * a.card.speed + Math.abs(at.x * 7 + at.y * 3)) % a.card.frames : 0);

/** The pose the wind gives a plant. `gust`: how hard it blows to the right there, -1 to 1. Trees answer late and little. */
export function windPose(a: Flora, gust: number, t: number, at: Vec): number {
  if (!a.wind) return 0;
  const flutter = 0.07 * Math.sin(t * (a.canopy ? 1.7 : 3.1) + at.x * 0.13 + at.y * 0.07);
  return Math.max(-POSES, Math.min(POSES, Math.round((gust + flutter) * (a.canopy ? 3.4 : 5))));
}
