// The lantern and the campfire, painted in code at the isometric art's density (two art px per world px).
// Each has a body, lit like everything else, and flame frames that keep their own colour.

import { mixLight } from '../nature/weather';
import { LAMP_COLOURS, type LampColour, type LightKind } from './lighting';

export const FLAMES = 8;
/** One frame's size, and where the foot stands in it, in art px. */
export const LIGHT_ART: Record<LightKind, { w: number; h: number; x: number; y: number }> = {
  lantern: { w: 34, h: 64, x: 10, y: 60 },
  campfire: { w: 48, h: 48, x: 24, y: 37 },
};

type Ctx = CanvasRenderingContext2D;
type Rect = [colour: string, x: number, y: number, w: number, h: number];
const rects = (ctx: Ctx, list: Rect[]) => { for (const [c, x, y, w, h] of list) (ctx.fillStyle = c), ctx.fillRect(x, y, w, h); };

function lantern(ctx: Ctx) {
  rects(ctx, [
    // the post, lit from the left as the bridge's posts are
    ['#22160f', 7, 6, 7, 55], ['#6f4a2a', 8, 7, 3, 53], ['#8d6336', 8, 7, 1, 53], ['#4a2f1c', 11, 7, 2, 53],
    ['#4a2f1c', 9, 20, 1, 5], ['#4a2f1c', 9, 38, 1, 7], ['#8d6336', 11, 30, 1, 4],
    // the arm and its brace
    ['#22160f', 13, 9, 15, 5], ['#7d5530', 13, 10, 14, 2], ['#4a2f1c', 13, 12, 14, 1],
    ['#22160f', 13, 17, 3, 3], ['#22160f', 15, 15, 3, 3], ['#5c3b22', 13, 17, 2, 2], ['#5c3b22', 15, 15, 2, 2],
    // stones at its foot
    ['#1f2526', 3, 57, 15, 6], ['#6d7774', 4, 58, 5, 3], ['#8b9590', 4, 58, 4, 1], ['#58615f', 11, 58, 6, 4], ['#7c8682', 11, 58, 4, 1], ['#474f4e', 8, 60, 4, 2],
    // the lantern: hook, roof, frame, base
    ['#181a1f', 24, 13, 2, 4], ['#181a1f', 21, 17, 8, 2], ['#181a1f', 19, 19, 12, 2], ['#3c4149', 21, 18, 7, 1], ['#181a1f', 20, 21, 10, 13], ['#181a1f', 19, 33, 12, 3], ['#3c4149', 20, 33, 9, 1],
    ['#5a4a35', 21, 22, 8, 10],
  ]);
}

function lanternFlame(ctx: Ctx, f: number) {
  const lean = [0, 0, 1, 1, 0, 0, -1, 0][f], tall = [5, 6, 6, 5, 6, 7, 6, 5][f];
  rects(ctx, [['#ffb347', 21, 22, 8, 10], ['#ffd27a', 22, 23, 6, 8], ['#fff1bd', 24 + lean, 31 - tall, 2, tall - 1], ['#ffffff', 24, 28, 2, 2],
    ['#d98a35', 21, 22, 1, 10], ['#d98a35', 28, 22, 1, 10]]);
}

function campfire(ctx: Ctx) {
  const { x, y } = LIGHT_ART.campfire;
  const stones = Array.from({ length: 11 }, (_, i) => { const a = i / 11 * Math.PI * 2; return { x: Math.round(x + Math.cos(a) * 16), y: Math.round(y + Math.sin(a) * 7.5), k: (i * 5) % 3 }; }).sort((a, b) => a.y - b.y);
  const stone = (s: { x: number; y: number; k: number }) => {
    const w = 7 + s.k % 2;
    rects(ctx, [['#1d2223', s.x - 4, s.y - 3, w + 1, 7], ['#1d2223', s.x - 3, s.y - 4, w - 1, 9], [['#6d7774', '#7a7d78', '#626c6b'][s.k], s.x - 3, s.y - 3, w - 1, 6], ['#98a19b', s.x - 2, s.y - 3, w - 4, 2], ['#454d4c', s.x - 3, s.y + 1, w - 1, 2]]);
  };
  ctx.fillStyle = '#1b1512';
  for (let v = -6; v <= 6; v++) { const w = Math.round(15 * Math.sqrt(1 - (v / 6.5) ** 2)); ctx.fillRect(x - w, y + v, w * 2, 1); }
  stones.filter((s) => s.y < y).forEach(stone);
  // charred logs, crossed
  for (let i = -10; i <= 10; i++) {
    const up = Math.round(-i / 2.6), down = Math.round(i / 2.6);
    rects(ctx, [['#17100d', x + i, y - 5 + up, 1, 6], [i > 5 ? '#7a4f2c' : '#4a2d1b', x + i, y - 4 + up, 1, 3], ['#17100d', x + i, y - 5 + down, 1, 6], [i < -5 ? '#8a5a33' : '#55341f', x + i, y - 4 + down, 1, 3]]);
  }
  rects(ctx, [['#c98d55', x + 10, y - 8, 1, 3], ['#c98d55', x - 11, y - 8, 1, 3]]);
  stones.filter((s) => s.y >= y).forEach(stone);
}

function campfireFlame(ctx: Ctx, f: number) {
  const { x, y } = LIGHT_ART.campfire, turn = f / FLAMES * Math.PI * 2;
  // Three tongues, each a stack of rows that sway more the higher they are.
  const tongues = [{ at: -4, w: 4.5, h: 15, s: 0 }, { at: 5, w: 4, h: 13, s: 2.4 }, { at: 0, w: 6.5, h: 25, s: 4.2 }];
  for (const [colour, k] of [['#c8371f', 1], ['#f07a26', 0.8], ['#ffb93e', 0.58], ['#fff0b0', 0.3]] as const) {
    ctx.fillStyle = colour;
    for (const t of tongues) {
      const h = t.h * (0.86 + 0.14 * Math.sin(turn + t.s)) * (0.35 + 0.65 * k);
      for (let v = 0; v < h; v++) {
        const up = v / h, w = t.w * k * Math.sin(Math.PI * Math.min(1, 0.3 + up * 0.7)) ** 0.8;
        const cx = x + t.at * (1 - up * 0.5) + Math.sin(turn + t.s - up * 3) * 2.6 * up, left = Math.round(cx - w);
        ctx.fillRect(left, Math.round(y - 2 - v), Math.max(1, Math.round(cx + w) - left), 1);
      }
    }
  }
  // sparks
  for (const i of [0, 1, 2]) { const up = ((f / FLAMES + i / 3) % 1); ctx.fillStyle = up > 0.6 ? '#f07a26' : '#ffd77a'; ctx.fillRect(Math.round(x + [-6, 3, 8][i] + Math.sin(up * 5 + i) * 2), Math.round(y - 14 - up * 20), 1, 1); }
}

/** Turns the flame frames from amber to another colour, keeping how light and dark each pixel is. */
function recolour(ctx: Ctx, from: number, to: number, h: number, colour: LampColour) {
  const data = ctx.getImageData(from, 0, to - from, h), p = data.data, { air } = LAMP_COLOURS[colour];
  for (let i = 0; i < p.length; i += 4) {
    if (!p[i + 3]) continue;
    const light = (0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2]) / 255;
    const c = light < 0.6 ? mixLight(0x140c1c, air, light / 0.6) : mixLight(air, 0xffffff, ((light - 0.6) / 0.4) ** 2 * 0.9);
    (p[i] = c >> 16), (p[i + 1] = (c >> 8) & 255), (p[i + 2] = c & 255);
  }
  ctx.putImageData(data, from, 0);
}

/** The whole sheet: the body, then the flame frames, side by side. */
export function paintLight(kind: LightKind, colour: LampColour = 'amber'): HTMLCanvasElement {
  const { w, h } = LIGHT_ART[kind], canvas = document.createElement('canvas');
  canvas.width = w * (FLAMES + 1);
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  (kind === 'lantern' ? lantern : campfire)(ctx);
  for (let f = 0; f < FLAMES; f++) {
    ctx.setTransform(1, 0, 0, 1, w * (f + 1), 0);
    (kind === 'lantern' ? lanternFlame : campfireFlame)(ctx, f);
  }
  if (colour !== 'amber') recolour(ctx, w, canvas.width, h, colour);
  return canvas;
}
