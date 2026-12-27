// Lines, dots and handles over the level. Each has a dark edge, so it shows on any land.

import type { Vec } from '../movement';

const DARK = '#241520', GOLD = '#ffd75e';

export function lineOver(ctx: CanvasRenderingContext2D, p: Path2D, colour: string, width: number, dpr: number, dash: readonly number[] = []) {
  (ctx.lineJoin = ctx.lineCap = 'round'), ctx.setLineDash(dash.map((d) => d * dpr));
  for (const [c, w] of [[DARK, width + 2], [colour, width]] as const) (ctx.strokeStyle = c), (ctx.lineWidth = w * dpr), ctx.stroke(p);
  ctx.setLineDash([]), (ctx.lineJoin = 'miter'), (ctx.lineCap = 'butt');
}
export function dotAt(ctx: CanvasRenderingContext2D, { x, y }: Vec, r: number, colour: string, dpr: number) {
  for (const [c, by] of [[DARK, r + 1.5], [colour, r]] as const) ctx.beginPath(), ctx.arc(x, y, by * dpr, 0, 7), (ctx.fillStyle = c), ctx.fill();
}
/** The handle that moves something as a whole. */
export function crossOver(ctx: CanvasRenderingContext2D, { x, y }: Vec, r: number, lit: boolean, dpr: number) {
  const d = (dpr * r) / 20;
  ctx.beginPath(), ctx.arc(x, y, 20 * d, 0, 7), (ctx.fillStyle = lit ? GOLD : '#272829e6'), ctx.fill();
  (ctx.strokeStyle = lit ? DARK : '#fff'), (ctx.lineWidth = 2 * d), (ctx.lineCap = 'round'), ctx.beginPath();
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const t = (u: number, v: number) => [x + (a * u - b * v) * d, y + (b * u + a * v) * d] as const; ctx.moveTo(x, y), ctx.lineTo(...t(11, 0)), ctx.moveTo(...t(7.5, 3.5)), ctx.lineTo(...t(11, 0)), ctx.lineTo(...t(7.5, -3.5)); }
  ctx.stroke(), (ctx.lineCap = 'butt');
}
