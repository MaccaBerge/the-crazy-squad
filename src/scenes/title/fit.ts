/** The title's painting (public/assets/title/poster.webp), in its own px. */
export const IMG = { w: 1536, h: 1024, horizon: 705 };

/**
 * Where the painting goes on a W × H screen (screen px): all of it, as big as fits, in the middle; black bars fill
 * the rest (top and bottom on a tall window, the sides on a wide one). Returns its scale and its rectangle.
 */
export function posterFit(W: number, H: number) {
  const sc = Math.min(W / IMG.w, H / IMG.h), w = Math.round(IMG.w * sc), h = Math.round(IMG.h * sc);
  return { sc, x: Math.floor((W - w) / 2), y: Math.floor((H - h) / 2), w, h };
}
