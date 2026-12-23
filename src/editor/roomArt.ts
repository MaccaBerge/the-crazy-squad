// The inside of a building on the editor's canvas, from the same pieces as in the game (rooms.ts, roomsView.ts): the
// shell, the furniture, and the light in the room.

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { project, sortKey } from '../world/iso';
import type { Level, Thing } from '../world/levelFile';
import { cornerOf } from '../world/offGrid';
import { flicker, isLight, lampNumbers, LAMP_COLOURS, LIGHTS } from '../world/lighting';
import { FIRE, FRAMES, furnitureFrame, halves, hangs, isFurniture, lies, ROOM_LIGHT, shell, sizeOf, type Frame, type Shell } from '../world/rooms';
import type { Art } from './art';
import type { Item } from './picture';

const FLAT: Record<Exclude<Shell['layer'], 'wall'>, number> = { skirt: -4e6, floor: -3e6, shade: -2e6 };
const SHADE = -1.9e6, RUG = -1.8e6, MAT = -1.7e6;

function piece(art: Art, frame: Frame, x: number, y: number, flip: boolean, depth: number, thing?: Thing, from = 0, to = FRAMES[frame].w): Item {
  const f = FRAMES[frame], cut = art.room(frame);
  return { cut: { ...cut, x: cut.x + from, w: to - from }, ...project(x * TILE, y * TILE), ox: f.ax - from, oy: f.ay, scale: 0.5, depth, flip, thing };
}
const onWall = (x: number, y: number) => sortKey((x + 0.5) * TILE, (y + 0.5) * TILE, -1);

export const shellItems = (l: Level, art: Art): Item[] =>
  shell(l.grid, l.room!.look).map((s, i) => piece(art, s.frame, s.x, s.y, !!s.flip, s.layer === 'wall' ? onWall(s.x, s.y) + i * 1e-6 : FLAT[s.layer]));

export function furnitureItems(art: Art, t: Thing): Item[] {
  const { frame, flip } = furnitureFrame(t);
  if (lies(t.kind)) return [piece(art, frame, t.x, t.y, flip, t.kind === 'mat' ? MAT : RUG, t)];
  if (hangs(t.kind)) return [piece(art, frame, t.x, t.y, flip, onWall(t.x, t.y) + 0.01, t)];
  const [w, h] = sizeOf(t);
  return [
    ...Array.from({ length: w * h }, (_, i) => ({ ...piece(art, 'shade', t.x + (i % w), t.y + Math.floor(i / w), false, SHADE), alpha: 1, thing: t })),
    ...halves(t).map((c) => piece(art, frame, t.x, t.y, flip, sortKey((t.x + c.dx + 0.5) * TILE, (t.y + c.dy + 0.5) * TILE, 0), t, c.from, c.to)),
  ];
}

/** A little floor, for a button. */
export function roomFloor(art: Art, look: string, there: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas'), ctx = c.getContext('2d')!;
  (c.width = 64), (c.height = 48);
  if (!there) {
    (ctx.strokeStyle = '#8f8d88'), (ctx.lineWidth = 2), ctx.setLineDash([5, 4]);
    ctx.beginPath(), ctx.moveTo(32, 6), ctx.lineTo(62, 22), ctx.lineTo(32, 38), ctx.lineTo(2, 22), ctx.closePath(), ctx.stroke();
    return c;
  }
  const put = (frame: Frame, flip = false) => { const { img, x, y, w, h } = art.room(frame), f = FRAMES[frame]; ctx.save(), ctx.translate(32, 2), ctx.scale(flip ? -1 : 1, 1), ctx.drawImage(img, x, y, w, h, -f.ax, -f.ay, w, h), ctx.restore(); };
  put(`${look}-floor-0` as Frame), put(`${look}-skirt-south` as Frame), put(`${look}-skirt-east` as Frame, true);
  return c;
}

const channels = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const map = document.createElement('canvas'), COARSE = 4;

/** The light in a room over what is drawn: how dark it is, and the pools round its lamps and fireplaces. */
export function drawRoomLight(ctx: CanvasRenderingContext2D, l: Level, origin: Vec, scale: number, seconds: number) {
  const { width, height } = ctx.canvas, { tint, lamps: power } = ROOM_LIGHT[l.room!.light];
  const spots = l.things.flatMap((t, i) => {
    if (!isLight(t.kind) && t.kind !== 'fireplace') return [];
    const [dx, dy] = t.kind !== 'fireplace' ? [0.5, 0.5] : t.flip ? [FIRE.y, FIRE.x] : [FIRE.x, FIRE.y], c = cornerOf(t), p = project((c.x + dx) * TILE, (c.y + dy) * TILE);
    const n = isLight(t.kind) ? lampNumbers({ kind: t.kind, look: t.lamp }) : { ...LIGHTS.campfire, bright: 1, steady: false, ...LAMP_COLOURS.amber };
    return [{ x: origin.x + p.x * scale, y: origin.y + p.y * scale, ...n, live: Math.min(1, power * n.bright * (n.steady ? 1 : flicker(seconds, i))) }];
  });
  const pool = (c: CanvasRenderingContext2D, x: number, y: number, r: number, squash: number, colour: number, strength: number) => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    for (let i = 0; i <= 8; i++) { const near = 1 - i / 8; g.addColorStop(i / 8, `rgba(${channels(colour).join()},${strength * near * near * (3 - 2 * near)})`); }
    c.save(), c.translate(x, y), c.scale(1, squash), (c.fillStyle = g), c.fillRect(-r, -r, 2 * r, 2 * r), c.restore();
  };
  (map.width = Math.ceil(width / COARSE)), (map.height = Math.ceil(height / COARSE));
  const light = map.getContext('2d')!;
  (light.fillStyle = `rgb(${channels(tint).join()})`), light.fillRect(0, 0, map.width, map.height);
  for (const p of spots) pool(light, p.x / COARSE, p.y / COARSE, p.reach * scale / COARSE, 0.6, p.on, p.live);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(map, 0, 0, map.width * COARSE, map.height * COARSE);
  ctx.globalCompositeOperation = 'lighter';
  for (const p of spots) pool(ctx, p.x, p.y - p.height * scale, p.glow * scale, 1, p.air, 0.4 * p.live);
  ctx.restore();
}
