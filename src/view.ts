import type * as Phaser from 'phaser';

// Each game pixel covers a whole number of screen pixels (in-between sizes draw pixels unevenly wide).
// The shorter side shows at least VIEW px of the world, the longer side more, so any screen shape fills.
const VIEW = 240;
let need: [number, number] = [0, 0];

/** Game width, height and CSS zoom for this window: the biggest whole-number scale that still shows `need`. */
export function viewSize(): [number, number, number] {
  const dpr = devicePixelRatio, W = innerWidth * dpr, H = innerHeight * dpr;
  const s = Math.max(1, Math.floor(Math.min(Math.min(W, H) / VIEW, need[0] ? W / need[0] : Infinity, need[1] ? H / need[1] : Infinity)));
  return [Math.floor(W / s), Math.floor(H / s), s / dpr];
}

/** Applies the view size now. */
export function fitView(game: Phaser.Game) {
  const [w, h, z] = viewSize();
  if (game.scale.width !== w || game.scale.height !== h) game.scale.setGameSize(w, h);
  if (game.scale.zoom !== z) game.scale.setZoom(z);
}

/**
 * A screen that must show at least `w` × `h` game pixels (the title's art): zooms out by whole steps until it fits.
 * `needView(game)` goes back to the normal view.
 */
export function needView(game: Phaser.Game, w = 0, h = 0) {
  need = [w, h];
  fitView(game);
}
