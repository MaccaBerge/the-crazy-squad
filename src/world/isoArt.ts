import type * as Phaser from 'phaser';

// Placeholder isometric pieces drawn in code, pixel by pixel (no anti-aliased edges), until the PixelLab isometric kit
// exists. Every piece is 32 px wide; its top diamond's north corner is at (16, 0).
//   top:<ground>   a flat 32×16 diamond (level-0 ground)
//   block:<ground> one height step: the top diamond plus its south (left, lit) and east (right, shaded) cliff faces
//   ramp:N, ramp:W stairs rising toward north (up-right on screen) or west (up-left)
//   fall:0, fall:1 a waterfall over a block's south face, two frames

type RGB = [number, number, number];
const hex = (c: number): RGB => [(c >> 16) & 255, (c >> 8) & 255, c & 255];

/** Ground looks: two tones each, mixed in a fixed dither so tiles join without seams. */
const GROUND: Record<string, [number, number]> = {
  grass: [0x5da83c, 0x4f9733],
  sand: [0xe3c47d, 0xd4b26a],
  path: [0xc79a63, 0xb88a55],
  water: [0x3f9fc6, 0x3790b8],
  rock: [0x9d948a, 0x8c8379],
  bridge: [0xa8743f, 0x8f5f31],
  stairs: [0xc2a27c, 0xa88a66],
};
const CLIFF_LIT = [0xc77446, 0xb8663f], CLIFF_SHADE = [0x8f4a2f, 0x7f4129]; // rust sandstone
const LIP = 0x3f7f2a; // the grass that hangs over a cliff's top edge

const hash = (x: number, y: number) => ((x * 73856093) ^ (y * 19349663)) >>> 0;
const tone = (pair: readonly number[], x: number, y: number) => pair[hash(x, y) % 5 === 0 ? 1 : 0];

function canvas(scene: Phaser.Scene, key: string, w: number, h: number, paint: (x: number, y: number) => number | undefined) {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h)!;
  const ctx = tex.getContext();
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = paint(x, y);
    if (c === undefined) continue;
    img.data.set([...hex(c), 255], (y * w + x) * 4);
  }
  ctx.putImageData(img, 0, 0);
  tex.refresh();
}

// Pixel-centre tests for the 2:1 shapes, in a 32-wide piece.
const inTop = (x: number, y: number) => Math.abs(x + 0.5 - 16) / 2 + Math.abs(y + 0.5 - 8) <= 8;
const inLeft = (x: number, y: number) => x < 16 && y + 0.5 >= 8 + (x + 0.5) / 2 && y + 0.5 <= 24 + (x + 0.5) / 2;
const inRight = (x: number, y: number) => x >= 16 && y + 0.5 >= 16 - (x + 0.5 - 16) / 2 && y + 0.5 <= 32 - (x + 0.5 - 16) / 2;

/** Even-odd point-in-polygon. */
function inPoly(poly: number[][], x: number, y: number) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function topColor(ground: string, x: number, y: number) {
  return tone(GROUND[ground] ?? GROUND.grass, x, y);
}

/** Makes every placeholder piece. Call once from create(). */
export function makeIsoArt(scene: Phaser.Scene) {
  for (const ground of Object.keys(GROUND)) {
    canvas(scene, `top:${ground}`, 32, 16, (x, y) => (inTop(x, y) ? topColor(ground, x, y) : undefined));
    canvas(scene, `block:${ground}`, 32, 32, (x, y) => {
      if (inTop(x, y)) return topColor(ground, x, y);
      const lip = ground === 'grass' ? (x < 16 ? y - (8 + (x + 0.5) / 2) : y - (16 - (x + 0.5 - 16) / 2)) < 2.5 : false;
      if (inLeft(x, y)) return lip ? LIP : tone(CLIFF_LIT, x, y >> 1);
      if (inRight(x, y)) return lip ? LIP : tone(CLIFF_SHADE, x, y >> 1);
      return undefined;
    });
  }
  // Stairs: the sloped surface is split into four treads by lines parallel to the high edge; one side shows.
  const stairs = (key: string, surface: number[][], side: number[][], along: (x: number, y: number) => number, sideTone: readonly number[]) =>
    canvas(scene, key, 32, 32, (x, y) => {
      const px = x + 0.5, py = y + 0.5;
      if (inPoly(surface, px, py)) return (along(px, py) * 4) % 1 < 0.3 ? 0x8a7258 : tone(GROUND.stairs, x, y);
      return inPoly(side, px, py) ? tone(sideTone, x, y >> 1) : undefined;
    });
  // Rising north: high edge N–E, low edge W–S, the east side a triangle.
  stairs('ramp:N', [[16, 0], [32, 8], [16, 32], [0, 24]], [[32, 8], [32, 24], [16, 32]], (x, y) => (y - x / 2 + 8) / 32, CLIFF_SHADE);
  // Rising west: high edge N–W, low edge S–E, the south side a triangle.
  stairs('ramp:W', [[16, 0], [32, 24], [16, 32], [0, 8]], [[0, 8], [16, 32], [0, 24]], (x, y) => (y + x / 2 - 8) / 32, CLIFF_LIT);
  // A waterfall over a block's south face: light streaks that slide down between the two frames.
  for (const f of [0, 1]) canvas(scene, `fall:${f}`, 32, 32, (x, y) => {
    if (!inLeft(x, y)) return undefined;
    const run = (y - Math.floor(x / 2) + f * 3 + (hash(x, 0) % 7)) % 7;
    return run < 2 ? 0xd7f1fb : x % 3 === 0 ? 0x5fb6d9 : 0x7cc6e3;
  });
}
