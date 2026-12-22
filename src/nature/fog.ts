import * as Phaser from 'phaser';
import { DEPTH } from '../world/constants';
import type { Weather } from './weather';

// Drifting fog banks (Fawndell reference, world-art-style.md): big soft shapes that float low over the level and slide
// downwind. They belong to the world, not the screen, so walking moves you through them. The fog is drawn at half
// the game's resolution and scaled up with nearest filtering, so its soft edges still show pixel steps like the art.

const SCALE = 2; // game pixels per fog pixel
const BANK = { x: 220, y: 120 }; // px: rough size of one bank, wider than tall like fog lying on the ground
const DRIFT = 8; // px/s the banks slide downwind in still air, more with wind
const MAX_ALPHA = 0.5; // the thickest fog still lets the ground show through
const CLEAR_R = 36; // px: the fog thins around the player so you never lose them in it
const CLEAR_MIN = 0.25; // share of the fog left right on the player

/** Deterministic 0–1 value at integer lattice point (i, j). */
function lattice(i: number, j: number) {
  let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const smooth = (k: number) => k * k * (3 - 2 * k);

/** Smooth value noise, 0–1. */
function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), fx = smooth(x - i), fy = smooth(y - j);
  const a = lattice(i, j), b = lattice(i + 1, j), c = lattice(i, j + 1), d = lattice(i + 1, j + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/** How thick the fog is at world point (x, y) at time t: 0 (clear) to MAX_ALPHA. */
export function fogAt(x: number, y: number, t: number, w: Pick<Weather, 'fog' | 'windDir' | 'windBase'>) {
  if (w.fog <= 0) return 0;
  const dir = (w.windDir * Math.PI) / 180, speed = DRIFT * (1 + 3 * w.windBase);
  const u = (x - Math.cos(dir) * speed * t) / BANK.x, v = (y - Math.sin(dir) * speed * t) / BANK.y;
  const n = 0.65 * noise(u, v) + 0.35 * noise(u * 2.3 + 17, v * 2.3 + t * 0.02); // banks, and slow curls inside them
  const k = Math.max(0, Math.min(1, (n - (0.7 - 0.25 * w.fog)) / 0.25)); // more fog: more of the land is covered
  return smooth(k) * MAX_ALPHA * Math.min(1, 0.4 + w.fog);
}

export class Fog {
  private image: Phaser.GameObjects.Image;
  private tex: Phaser.Textures.CanvasTexture;
  private data: ImageData;

  constructor(private scene: Phaser.Scene) {
    const cam = scene.cameras.main;
    const w = Math.ceil(cam.width / SCALE) + 2, h = Math.ceil(cam.height / SCALE) + 2;
    if (scene.textures.exists('fog')) scene.textures.remove('fog'); // left over from before a level restart
    this.tex = scene.textures.createCanvas('fog', w, h)!;
    this.data = this.tex.getContext().createImageData(w, h);
    this.image = scene.add.image(0, 0, 'fog').setOrigin(0).setScale(SCALE).setDepth(DEPTH.Roofs - 1).setVisible(false);
  }

  /** Redraws the fog over the camera's view; `player` (feet) is where it thins out. */
  update(t: number, weather: Weather, player: { x: number; y: number }) {
    if (weather.fog <= 0) return void this.image.setVisible(false);
    const view = this.scene.cameras.main.worldView;
    // Snap to the fog grid, so the pixels stay put in the world instead of swimming as the camera moves.
    const ox = Math.floor(view.x / SCALE) * SCALE, oy = Math.floor(view.y / SCALE) * SCALE;
    const { width: w, height: h, data: px } = this.data;
    const r = (weather.fogColor >> 16) & 255, g = (weather.fogColor >> 8) & 255, b = weather.fogColor & 255;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const wx = ox + i * SCALE, wy = oy + j * SCALE;
      const d = Math.hypot(wx - player.x, (wy - player.y + 12) * 1.3) / CLEAR_R; // centred on the body, not the feet
      const a = fogAt(wx, wy, t, weather) * (d >= 1 ? 1 : CLEAR_MIN + (1 - CLEAR_MIN) * smooth(d));
      const o = (j * w + i) * 4;
      px[o] = r; px[o + 1] = g; px[o + 2] = b;
      px[o + 3] = Math.min(255, Math.round(a * 16) * 16); // steps of 1/16, like a ramp of shades, not a smooth gradient
    }
    this.tex.getContext().putImageData(this.data, 0, 0);
    this.tex.refresh();
    this.image.setPosition(ox, oy).setVisible(true);
  }
}
