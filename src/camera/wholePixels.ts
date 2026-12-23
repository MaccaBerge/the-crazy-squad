import * as Phaser from 'phaser';

/** The scroll nearest to `scroll` that puts the world on whole px of the game's picture. `middle`: half the camera's size, which it zooms around. */
export const wholeScroll = (scroll: number, zoom: number, middle: number) => {
  const edge = middle - (scroll + middle) * zoom; // where the world's 0 lands in the picture
  return (middle - Math.round(edge)) / zoom - middle;
};

const ZOOMS = [0.25, 0.5, 1, 2, 3, 4, 5, 6];

/** The next zoom in or out, up to `most`. From 1 up they are whole: at a size like 1.1 some pixels are drawn wider than others. */
export const nextZoom = (zoom: number, step: 1 | -1, most: number) =>
  step > 0 ? Math.min(most, ZOOMS.find((z) => z > zoom + 1e-6) ?? most) : ZOOMS.filter((z) => z < zoom - 1e-6).pop() ?? ZOOMS[0];

/**
 * Draws the camera at whole px while it moves as smoothly as before. Between two px, a picture drawn at another size than
 * its own (all isometric art, at two px for each world px) gets some of its pixels stretched and others squeezed.
 * The place in between is kept for the next frame, so a slow pan doesn't stall. Whoever sets the scroll wins.
 */
export function wholePixels(cam: Phaser.Cameras.Scene2D.Camera) {
  const c = cam as unknown as { preRender(): void; matrix: Matrix; matrixCombined: Matrix }, native = Phaser.Cameras.Scene2D.Camera.prototype as unknown as { preRender(): void };
  let drawn = { x: NaN, y: NaN }, exact = { x: 0, y: 0 };
  c.preRender = () => {
    if (cam.scrollX === drawn.x) cam.scrollX = exact.x;
    if (cam.scrollY === drawn.y) cam.scrollY = exact.y;
    native.preRender.call(cam);
    exact = { x: cam.scrollX, y: cam.scrollY };
    drawn = { x: wholeScroll(exact.x, cam.zoomX, cam.width * cam.originX), y: wholeScroll(exact.y, cam.zoomY, cam.height * cam.originY) };
    const dx = exact.x - drawn.x, dy = exact.y - drawn.y;
    cam.setScroll(drawn.x, drawn.y);
    cam.worldView.x -= dx;
    cam.worldView.y -= dy;
    for (const m of [c.matrix, c.matrixCombined]) m.translate(dx, dy);
  };
}
type Matrix = Phaser.GameObjects.Components.TransformMatrix;
