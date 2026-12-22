// Shows a level's light on the editor's canvas: the sky's colour, the pools round the lamps and the glow of the flames,
// with the numbers the game uses (lighting.ts, valleyClock.ts), and the sunbeams placed in it. Shadows and mist are left to Play.

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { project, STEP, tileAt } from '../world/iso';
import type { Level } from '../world/levelFile';
import { beamLight } from '../world/canopy';
import { steadyCloud } from '../world/levelWeather';
import { flicker, glowShares, isLight, lampNumbers, lampPower, moodSky, phaseAt, underCloud } from '../world/lighting';
import { shadowAt } from '../world/valleyClock';
import { paintRay, rayLean } from '../world/valleyLight';

const COARSE = 4; // the light map is this much smaller than the view: light has no sharp edges
const channels = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const css = (c: number[], a = 1) => `rgba(${c.join()},${a})`;
const map = document.createElement('canvas');
const ray = document.createElement('canvas');
const moonRay = document.createElement('canvas');
for (const [c, moon] of [[ray, false], [moonRay, true]] as const) (c.width = 96), (c.height = 320), paintRay(c.getContext('2d')!, moon);
const OPEN = new Float32Array(33).fill(1); // nothing stands in the sun's way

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
  const { width, height } = ctx.canvas, phase = phaseAt(l.light.time), sky = moodSky(l.light, phase), power = lampPower(sky, l.light), cloud = steadyCloud(l.weather.rain);
  const spot = (t: Vec) => { const p = project((t.x + 0.5) * TILE, (t.y + 0.5) * TILE, (tileAt(l.grid, t.x, t.y)?.h ?? 0) * STEP); return { x: origin.x + p.x * scale, y: origin.y + p.y * scale }; };
  const lamps = l.things.flatMap((t, i) => {
    if (!isLight(t.kind)) return [];
    const n = lampNumbers({ kind: t.kind, look: t.lamp });
    return [{ ...n, ...spot(t), live: power * n.bright * (n.steady ? 1 : flicker(seconds, i)) }];
  });
  map.width = Math.ceil(width / COARSE);
  map.height = Math.ceil(height / COARSE);
  const light = map.getContext('2d')!, tint = channels(underCloud(sky.tint, cloud, sky.night));
  light.fillStyle = css(tint);
  light.fillRect(0, 0, map.width, map.height);
  for (const p of lamps) pool(light, p.x / COARSE, p.y / COARSE, p.reach * scale / COARSE, 0.5, channels(p.on), Math.min(1, p.live));

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(map, 0, 0, map.width * COARSE, map.height * COARSE);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = css(channels(sky.haze), sky.veil);
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = 'lighter';
  const share = glowShares(lamps.map((p) => ({ x: p.x, y: p.y - p.height * scale })), (n) => lamps[n].glow * scale, false);
  lamps.forEach((p, n) => pool(ctx, p.x, p.y - p.height * scale, p.glow * scale, 1, channels(p.air), share[n] * Math.min(1, 0.4 * p.live)));
  const sun = shadowAt(phase), beam = Math.min(1, l.light.beams / 100 * beamLight(sky, OPEN, sun, l.look === 'twilight') * 0.85 * (1 - 0.94 * cloud));
  ctx.globalAlpha = beam;
  if (beam > 0.01) for (const t of l.things) if (t.kind === 'sunbeam') {
    const p = spot(t);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(rayLean(sun.angle));
    ctx.drawImage(l.look === 'twilight' ? moonRay : ray, -24 * scale, -160 * scale, 48 * scale, 160 * scale);
    ctx.restore();
  }
  ctx.restore();
}
