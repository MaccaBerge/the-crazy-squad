import * as Phaser from 'phaser';
import { DEPTH } from '../world/constants';

// Waterfalls (Fawndell reference): a curtain of falling water drawn by code over a cliff face, from a `Waterfall`
// rectangle on the map's Entities layer. Every pixel is a water-ramp colour: light streaks run down darker columns
// and white foam churns where the water lands. Drawn by code so it fits any cliff, any width, and never drifts off
// the palette or the pixel grid.

/** The water ramp of art/palette.mjs, dark → light (waterfall.palette.test.mjs keeps them in sync). */
export const WATER = [0x2e4c84, 0x3d7cc4, 0x5eaee8, 0x8edcf2, 0xe6faf6];
const [DEEP, MID, LIGHT, PALE, FOAM] = WATER;
const SPEED = 70; // px/s the streaks fall
const FOAM_H = 5; // px of foam at the bottom, plus a little spill past the sides
const FPS = 12; // redraws per second: smooth enough, and steps like hand-drawn frames

/** Deterministic 0–1 per integer pair. */
const hash = (a: number, b: number) => {
  let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};

/** The colour of a waterfall `w` px wide and `h` tall at pixel (x, y) at time t; undefined = see-through. */
export function fallPixel(x: number, y: number, w: number, h: number, t: number): number | undefined {
  const spill = 2;
  if (y >= h - FOAM_H) { // the foam pool: wider than the curtain, churning
    const k = (y - (h - FOAM_H)) / FOAM_H; // 0 at the top of the foam, 1 at the bottom
    const reach = spill * (1 - Math.abs(k - 0.5) * 2);
    if (x < -reach || x >= w + reach) return undefined;
    const churn = hash(x + 1000, Math.floor(t * FPS) * 7 + y);
    return churn < 0.55 - k * 0.3 ? FOAM : churn < 0.85 ? PALE : LIGHT;
  }
  if (x < 0 || x >= w) return undefined;
  if (y === 0) return FOAM; // the lip where the water tips over
  const edge = x === 0 || x === w - 1;
  const col = hash(x, 1); // each column falls at its own speed and spacing
  const period = 9 + Math.floor(col * 8), len = 2 + Math.floor(hash(x, 2) * 3);
  const streak = (((y - t * SPEED * (0.8 + col * 0.4) + col * 40) % period) + period) % period < len;
  if (edge) return streak ? LIGHT : MID;
  if (streak) return col > 0.5 ? FOAM : PALE;
  return col > 0.3 ? LIGHT : col > 0.12 ? MID : DEEP;
}

interface Fall { tex: Phaser.Textures.CanvasTexture; data: ImageData; w: number; h: number; frame: number }

export class Waterfalls {
  private falls: Fall[] = [];

  constructor(private scene: Phaser.Scene) {}

  /** One waterfall over the rectangle (x, y, w, h): y is the top of the cliff face, h down to where it lands. */
  add(id: number, x: number, y: number, w: number, h: number) {
    const key = `waterfall:${id}`, pad = 2;
    if (this.scene.textures.exists(key)) this.scene.textures.remove(key); // left over from before a level restart
    const tex = this.scene.textures.createCanvas(key, w + pad * 2, h)!;
    this.scene.add.image(x - pad, y, key).setOrigin(0).setDepth(DEPTH.Walls + 50);
    this.falls.push({ tex, data: tex.getContext().createImageData(w + pad * 2, h), w, h, frame: -1 });
  }

  update(t: number) {
    const frame = Math.floor(t * FPS);
    for (const f of this.falls) {
      if (f.frame === frame) continue;
      f.frame = frame;
      const { data: px, width } = f.data;
      for (let y = 0; y < f.h; y++) for (let i = 0; i < width; i++) {
        const c = fallPixel(i - 2, y, f.w, f.h, frame / FPS), o = (y * width + i) * 4;
        if (c === undefined) { px[o + 3] = 0; continue; }
        px[o] = (c >> 16) & 255; px[o + 1] = (c >> 8) & 255; px[o + 2] = c & 255; px[o + 3] = 255;
      }
      f.tex.getContext().putImageData(f.data, 0, 0);
      f.tex.refresh();
    }
  }
}
