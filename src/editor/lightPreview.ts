// Shows a level's light on the editor's canvas: the sky's colour, the pools round the lamps and the glow of the flames,
// with the numbers the game uses (lighting.ts, valleyClock.ts). Shadows, sunbeams and mist are left to Play.

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { project, STEP, tileAt } from '../world/iso';
import type { Level } from '../world/levelFile';
import { flicker, isLight, lampPower, LIGHTS, phaseAt, WARM } from '../world/lighting';
import { skyAt } from '../world/valleyClock';

const COARSE = 4; // the light map is this much smaller than the view: light has no sharp edges
const channels = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const css = (c: number[], a = 1) => `rgba(${c.join()},${a})`;
const map = document.createElement('canvas');

/** A soft round pool, squashed to lie on the ground when `squash` is 0.5. */
function pool(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, squash: number, colour: number[], strength: number) {
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  for (let i = 0; i <= 8; i++) { const near = 1 - i / 8; g.addColorStop(i / 8, css(colour, strength * near * near * (3 - 2 * near))); }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, squash);
  ctx.fillStyle = g;
  ctx.fillRect(-r, -r, 2 * r, 2 * r);
  ctx.restore();
}

export function drawLight(ctx: CanvasRenderingContext2D, l: Level, origin: Vec, scale: number, seconds: number) {
  const { width, height } = ctx.canvas, sky = skyAt(phaseAt(l.light.time)), power = lampPower(sky);
  const lamps = l.things.flatMap((t, i) => {
    if (!isLight(t.kind)) return [];
    const p = project((t.x + 0.5) * TILE, (t.y + 0.5) * TILE, (tileAt(l.grid, t.x, t.y)?.h ?? 0) * STEP);
    return [{ ...LIGHTS[t.kind], x: origin.x + p.x * scale, y: origin.y + p.y * scale, live: power * flicker(seconds, i) }];
  });
  map.width = Math.ceil(width / COARSE);
  map.height = Math.ceil(height / COARSE);
  const light = map.getContext('2d')!, tint = channels(sky.tint);
  light.fillStyle = css(tint);
  light.fillRect(0, 0, map.width, map.height);
  light.globalCompositeOperation = 'lighter';
  const more = channels(WARM).map((c, i) => Math.max(0, c - tint[i]));
  for (const p of lamps) pool(light, p.x / COARSE, p.y / COARSE, p.reach * scale / COARSE, 0.5, more, Math.min(1, p.live));

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(map, 0, 0, map.width * COARSE, map.height * COARSE);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = css(channels(sky.haze), sky.veil);
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = 'lighter';
  for (const p of lamps) pool(ctx, p.x, p.y - p.height * scale, p.glow * scale, 1, [255, 150, 60], 0.4 * p.live);
  ctx.restore();
}
