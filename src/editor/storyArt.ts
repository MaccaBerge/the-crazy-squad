// The editor's pictures of story things, on canvases of their own. Puzzles and gates look like the ones LevelScene draws
// in the game (drawPuzzles); a scene is only a marker, which the game doesn't show.

import { TILE } from '../world/constants';
import type { StoryKind } from '../world/story';

type Paint = (r: (colour: string, x: number, y: number, w: number, h: number) => void, ctx: CanvasRenderingContext2D) => void;
const INK = '#241520', DARK = '#1d1a24', STEEL = '#8a93a3';

/** Each stands on the middle of its bottom edge, except the crossing, which lies on its tile, and the gate, see GATE_FOOT. */
const ART: Record<StoryKind, { w: number; h: number; paint: Paint }> = {
  // A speech bubble on a pin.
  scene: { w: 19, h: 24, paint: (r) => {
    r(INK, 1, 0, 17, 14); r(INK, 0, 1, 19, 12); r('#f1e0c6', 1, 1, 17, 12);
    r(INK, 8, 14, 4, 10); r('#f1e0c6', 9, 13, 2, 10);
    r('#8e3a2c', 4, 4, 11, 2); r('#8e3a2c', 4, 8, 7, 2);
  } },
  hack: { w: 14, h: 16, paint: (r) => {
    r(DARK, 1, 1, 12, 15); r('#2a3140', 2, 2, 10, 13); r('#4fd8f0', 3, 3, 8, 5);
    for (const x of [3, 6, 9]) r('#6b7a90', x, 10, 2, 1);
  } },
  repair: { w: 16, h: 13, paint: (r) => {
    r(DARK, 1, 1, 14, 12); r('#6b4a3a', 2, 2, 12, 10); r('#3a3340', 4, 4, 6, 6); r(STEEL, 6, 6, 2, 2); r('#e0533d', 11, 3, 2, 2);
  } },
  freeze: { w: 14, h: 18, paint: (r) => {
    r(DARK, 5, 5, 4, 13); r(DARK, 1, 5, 12, 3); r(STEEL, 6, 6, 2, 12); r(STEEL, 2, 6, 10, 1); r('#7fe3ff', 5, 1, 4, 4);
  } },
  gate: { w: 22, h: 30, paint: (r, ctx) => {
    for (const [x, y] of [[1, 9], [17, 1]]) r(INK, x, y, 4, 20);
    ctx.strokeStyle = '#4fd8f0';
    ctx.lineWidth = 2;
    for (const h of [6, 13]) { ctx.beginPath(); ctx.moveTo(4, 28 - h); ctx.lineTo(18, 20 - h); ctx.stroke(); }
  } },
  crossing: { w: 2 * TILE, h: TILE, paint: (r, ctx) => {
    ctx.fillStyle = '#d6f3ff88';
    ctx.strokeStyle = '#e6f8ff';
    ctx.beginPath();
    for (const [x, y] of [[16, 1], [31, 8], [16, 15], [1, 8]]) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    for (const [x, y] of [[10, 7], [15, 5], [21, 8], [16, 11]]) r('#fff', x, y, 2, 1);
  } },
};
/** The spot in the gate's picture that stands on the middle of its tile. */
export const GATE_FOOT = { x: 11, y: 24 };

export function paintStory(kind: StoryKind): HTMLCanvasElement {
  const { w, h, paint } = ART[kind], c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  paint((colour, x, y, wide, high) => { ctx.fillStyle = colour; ctx.fillRect(x, y, wide, high); }, ctx);
  return c;
}
