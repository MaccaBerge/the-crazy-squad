// Pictures for secrets, shared by the game and the level editor: the cracks on a wall, the rubble it leaves, and the
// treat chest. Drawn at the terrain's density, two art pixels to a game pixel.

type Ctx = CanvasRenderingContext2D;
const INK = '#0c0f16', EDGE = '#a9b8b4';

/** Cracks over a cliff face, a frame per stage. Same size and place as a `ledge` frame. */
export const CRACKS = { w: 64, h: 64, stages: 3 };
type Point = [number, number]; // across and down a face, 0 to 1
// A crack leaves a face where it enters the one below, so a tall wall has one long crack.
const LINES: Point[][][] = [
  [[[0.55, 0], [0.4, 0.2], [0.6, 0.42], [0.42, 0.62], [0.62, 0.82], [0.55, 1]], [[0.6, 0.42], [0.82, 0.52]], [[0.4, 0.2], [0.2, 0.32]]],
  [[[0.42, 0.62], [0.2, 0.7], [0.12, 0.88]], [[0.82, 0.52], [0.94, 0.74]], [[0.2, 0.32], [0.08, 0.26]], [[0.62, 0.82], [0.8, 0.94]]],
  [[[0.2, 0.32], [0.28, 0.5], [0.2, 0.7]], [[0.82, 0.52], [0.72, 0.7], [0.62, 0.82]], [[0.4, 0.2], [0.66, 0.16], [0.88, 0.24], [0.82, 0.52]]],
];

export function paintCracks(): HTMLCanvasElement {
  const c = document.createElement('canvas'), ctx = c.getContext('2d')!;
  (c.width = CRACKS.w * CRACKS.stages), (c.height = CRACKS.h);
  for (let stage = 0; stage < CRACKS.stages; stage++) for (const right of [false, true]) {
    const at = ([u, v]: Point): Point => [stage * CRACKS.w + (right ? 32 + 31 * u : 31 * u), 15 + (right ? 16 * (1 - u) : 16 * u) + 33 * v];
    const line = (points: Point[], colour: string, dx: number, thick: number) => {
      ctx.fillStyle = colour;
      points.slice(1).forEach((to, i) => {
        const a = at(points[i]), b = at(to), n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])));
        for (let k = 0; k <= n; k++) ctx.fillRect(Math.round(a[0] + (b[0] - a[0]) * k / n) + dx, Math.round(a[1] + (b[1] - a[1]) * k / n), thick, 1);
      });
    };
    const lines = LINES.slice(0, stage + 1).flat();
    for (const l of lines) line(l, EDGE, l === LINES[0][0] ? 2 : 1, 1);
    for (const l of lines) line(l, INK, 0, l === LINES[0][0] ? 2 : 1);
  }
  return c;
}

/** Stones on the ground where a wall stood, 56 × 28. */
export function paintRubble(): HTMLCanvasElement {
  const c = document.createElement('canvas'), ctx = c.getContext('2d')!;
  (c.width = 56), (c.height = 28);
  for (const [x, y, w, h] of [[6, 13, 8, 5], [17, 6, 6, 4], [16, 19, 9, 6], [29, 21, 5, 3], [38, 16, 9, 6], [35, 5, 7, 4], [27, 12, 4, 3], [47, 11, 4, 3]]) {
    (ctx.fillStyle = INK), ctx.fillRect(x, y + 1, w, h - 1), ctx.fillRect(x + 1, y, w - 2, h + 1);
    (ctx.fillStyle = '#4b5a64'), ctx.fillRect(x + 1, y + 1, w - 2, h - 1);
    (ctx.fillStyle = '#8a9896'), ctx.fillRect(x + 1, y + 1, w - 3, 1);
  }
  return c;
}

/** The treat chest, shut and open. It stands on the middle of its bottom edge. */
export const CHEST = { w: 40, h: 38 };
export function paintChest(): HTMLCanvasElement {
  const c = document.createElement('canvas'), ctx: Ctx = c.getContext('2d', { willReadFrequently: true })!;
  (c.width = CHEST.w * 2), (c.height = CHEST.h);
  const r = (colour: string, x: number, y: number, w: number, h: number) => { ctx.fillStyle = colour; ctx.fillRect(x, y, w, h); };
  const fish = (x: number, y: number) => ['..###...#', '.#####.##', '#o#######', '.#####.##', '..###...#'].forEach((row, j) => [...row].forEach((p, i) => p !== '.' && r(p === 'o' ? '#241520' : '#f2a846', x + i, y + j, 1, 1)));
  const box = (x: number) => {
    r('#241520', x + 3, 18, 34, 19), r('#7a4a2c', x + 4, 19, 32, 17), r('#93603a', x + 4, 19, 32, 2);
    for (const y of [25, 31]) r('#5c3520', x + 4, y, 32, 1);
    for (const at of [4, 31]) r('#c9922e', x + at, 19, 5, 17), r('#f0c04e', x + at, 19, 2, 17);
    r('#241520', x + 13, 23, 14, 11), r('#f0c04e', x + 14, 24, 12, 9), r('#3a2230', x + 15, 25, 11, 7), fish(x + 16, 26);
  };
  // Shut: a rounded lid.
  r('#241520', 3, 8, 34, 11), r('#241520', 5, 6, 30, 2);
  r('#8a5633', 4, 9, 32, 9), r('#a8703f', 6, 7, 28, 4), r('#c08a52', 8, 7, 24, 1);
  for (const at of [4, 31]) r('#c9922e', at, 9, 5, 9), r('#f0c04e', at, 9, 2, 9);
  r('#241520', 4, 18, 32, 1);
  box(0);
  // Open: the lid tipped back, light coming out.
  const o = CHEST.w;
  r('#241520', o + 4, 1, 32, 12), r('#5c3520', o + 5, 2, 30, 10), r('#8a5633', o + 5, 2, 30, 2);
  for (const at of [5, 31]) r('#c9922e', o + at, 2, 4, 10);
  r('#241520', o + 3, 12, 34, 8), r('#ffe9a0', o + 5, 13, 30, 5), r('#fffbe0', o + 10, 14, 20, 3);
  box(o);
  return c;
}
