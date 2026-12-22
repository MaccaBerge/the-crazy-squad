import type * as Phaser from 'phaser';

// Each game pixel covers a whole number of screen pixels (in-between sizes draw pixels unevenly wide).
// The shorter side shows at least VIEW px of the world, the longer side more, so any screen shape fills.
const VIEW = 240;
let native = false, dense = false;

/** Game width, height and CSS zoom for this window: the biggest whole-number scale that still shows VIEW px. */
export function viewSize(): [number, number, number] {
  const dpr = devicePixelRatio, W = innerWidth * dpr, H = innerHeight * dpr;
  const s = native ? Math.max(1, Math.floor(dpr)) : Math.max(1, Math.floor(Math.min(W, H) / VIEW));
  // Preserve both art samples per world pixel on an isometric level.
  const samples = !native && dense ? 2 : 1;
  return [samples*Math.floor(W / s), samples*Math.floor(H / s), s / (samples*dpr)];
}

/** Applies the view size now. */
export function fitView(game: Phaser.Game) {
  const [w, h, z] = viewSize();
  if (game.scale.width !== w || game.scale.height !== h) game.scale.setGameSize(w, h);
  if (game.scale.zoom !== z) game.scale.setZoom(z);
}

/**
 * The sharp view, for the title's painting: one game px per CSS px (a whole number of screen px), so a picture
 * shows at its own size. `nativeView(game, false)` goes back to the normal view.
 */
export function nativeView(game: Phaser.Game, on: boolean) {
  native = on;
  dense = false; // whoever comes here has left the level
  fitView(game);
}

/** The isometric levels' view: two game px per world pixel, as their art is drawn at twice the detail. */
export function denseView(game: Phaser.Game, on: boolean) {
  dense = on;
  fitView(game);
}

/** How much bigger to draw things that belong to the screen, so they keep their usual size in the view in use. */
export const uiScale = () => (!native && dense ? 2 : 1);

/**
 * For a scene drawn in the sharp or the isometric view: zooms its camera by a whole number so text and effects keep their usual
 * chunky size, and returns the width and height to lay out in. In the normal view, just the view's size. `size`: the
 * camera's own size in screen px, when it's smaller than the screen (the title's poster between black bars).
 */
export function uiView(scene: Phaser.Scene, size?: [number, number]): [number, number] {
  const [width, height] = size ?? [scene.scale.width, scene.scale.height];
  if (!native && !dense) return [width, height];
  const k = !native ? uiScale() : Math.max(2, Math.round(Math.min(width / 480, height / 290)));
  scene.cameras.main.setOrigin(0).setZoom(k);
  return [width / k, height / k];
}
