// The pictures of the birds on one sheet, a row for each kind and its eight poses side by side (`POSE` in birds.ts). They come
// from the art library (`lib:bird-robin` and so on).

import { BIRD_KINDS, birdArt, POSES, type BirdKind } from './birds';
import { flora } from './pack';

export const BIRD_CELL = { w: 32, h: 32, foot: [15, 23] } as const;
export const BIRD_SHEET = { w: BIRD_CELL.w * POSES, h: BIRD_CELL.h * BIRD_KINDS.length } as const;

export function paintBirds(ctx: CanvasRenderingContext2D, library: (k: BirdKind) => CanvasImageSource | undefined) {
  const { w, h, foot } = BIRD_CELL;
  BIRD_KINDS.forEach((k, row) => {
    const a = flora(birdArt(k)), img = library(k);
    if (img) for (let n = 0; n < POSES; n++) ctx.drawImage(img, n * a.w, 0, a.w, a.h, n * w + foot[0] - a.anchor[0], row * h + foot[1] - a.anchor[1], a.w, a.h);
  });
}
