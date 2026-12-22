// Rain and snow over the editor's canvas while the Weather tool is picked, drawn by the game's own rain.ts and snowfall.ts.
// Weather that comes and goes is left to Play.

import type { Vec } from '../movement';
import type { Level } from '../world/levelFile';
import { steadyRain, windOf } from '../world/levelWeather';
import { shower } from '../world/rain';
import { hasSnow } from '../world/snow';
import { snowfall } from '../world/snowfall';

const rain = shower([]), snow = snowfall();
type Pen = Parameters<typeof rain>[0];
let last = 0, corner: Vec = { x: 0, y: 0 };

/** `origin` and `scale`: where the level is on the canvas, as for everything else. */
export function drawWeather(ctx: CanvasRenderingContext2D, l: Level, origin: Vec, scale: number, seconds: number) {
  const amount = steadyRain(l.weather.rain);
  if (!amount) return;
  const view = { x: -origin.x / scale, y: -origin.y / scale, width: ctx.canvas.width / scale, height: ctx.canvas.height / scale };
  const { windBase, windGust, windDir } = windOf(l.weather), wind = (windBase + windGust / 2) * Math.cos(windDir * Math.PI / 180);
  // The two calls that rain and snow make of Phaser's pen.
  const pen = {
    fillStyle(c: number, a: number) { ctx.fillStyle = `rgba(${c >> 16},${(c >> 8) & 255},${c & 255},${a})`; return pen; },
    fillRect(x: number, y: number, w: number, h: number) { ctx.fillRect(origin.x + x * scale, origin.y + y * scale, w * scale, h * scale); return pen; },
  };
  const dt = Math.max(0, Math.min(0.2, seconds - last));
  (hasSnow(l.grid) ? snow : rain)(pen as unknown as Pen, view as Parameters<typeof rain>[1], amount, wind, dt, view.x - corner.x, view.y - corner.y);
  (last = seconds), (corner = view);
}
