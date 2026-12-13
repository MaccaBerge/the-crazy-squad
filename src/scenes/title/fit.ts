/** The title's painting (public/assets/title/poster.webp), in its own px. */
export const IMG = { w: 1536, h: 1024, horizon: 705 };
const KEEP = { x0: 90, x1: 1480, y0: 45 }; // always on screen: all four, and Shadowpaw's face

/**
 * Where the painting goes on a W × H screen (screen px): at its own size, unless the screen is bigger (scaled up to
 * cover it) or too narrow for all four (scaled down, as far as covering allows). Always covers: no bars.
 */
export function posterFit(W: number, H: number) {
  const cover = Math.max(W / IMG.w, H / IMG.h), fit = W / (KEEP.x1 - KEEP.x0);
  const sc = Math.min(Math.max(1, cover), Math.max(cover, fit));
  const ox = Math.round(Math.min(0, Math.max(W - IMG.w * sc, W / 2 - ((KEEP.x0 + KEEP.x1) / 2) * sc)));
  const oy = -Math.round(Math.min(IMG.h * sc - H, KEEP.y0 * sc)); // spare height comes off the top first: more water for the menu
  return { sc, ox, oy };
}
