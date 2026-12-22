// The insides of buildings on screen in the game: floors, walls and furniture, and the light in them. What a room is made
// of is worked out in rooms.ts, which the level editor shares.

import type * as Phaser from 'phaser';
import type { Vec } from '../movement';
import { TILE } from './constants';
import type { IsoGrid } from './iso';
import { addLight, lampLight, tintLit, type Lit } from './lamps';
import type { Lamp, LampLook, LightKind } from './lighting';
import { FRAMES, furnitureFrame, halves, lies, hangs, ROOM_LIGHT, shell, sizeOf, type Frame, type RoomSpot, type Shell } from './rooms';

type Image = Phaser.GameObjects.Image;
interface Stage { scene: Phaser.Scene; at(x: number, y: number, z?: number): Vec; depthOf(x: number, y: number, z: number): number }
/** The flat parts lie in the band under everyone, as level ground does. */
const FLAT = { skirt: 0.05, floor: 0.1, shade: 0.4 };
export const FIRE = { x: 0.5, y: 1.15 }; // where a fireplace's light comes from, in tiles from its corner

export function addRooms({ scene, at, depthOf }: Stage, grid: IsoGrid, rooms: readonly RoomSpot[], lights: { kind: LightKind; tx: number; ty: number; look?: Partial<LampLook> }[]) {
  const tall: { parts: Image[]; x: number; y: number }[] = [], pictures = new Map<Image, RoomSpot>(), flames: Image[] = [], lamps: (Lamp & { room: RoomSpot })[] = [];
  if (!rooms.length) return { tall, flames, light: () => {} };
  const texture = scene.textures.get('rooms');
  /** `from`, `to`: the slice of the picture to show, in its own px. */
  const add = (room: RoomSpot, frame: Frame, tx: number, ty: number, flip: boolean, depth: number, from = 0, to = FRAMES[frame].w) => {
    const f = FRAMES[frame], w = to - from, ax = f.ax - from, name = w < f.w ? `${frame}:${from}` : frame, p = at(tx * TILE, ty * TILE);
    if (!texture.has(name)) texture.add(name, 0, f.x + from, f.y, w, f.h);
    const img = scene.add.image(p.x, p.y, 'rooms', name).setScale(0.5).setFlipX(flip).setOrigin((flip ? w - ax : ax) / w, f.ay / f.h).setDepth(depth).setState(0);
    pictures.set(img, room);
    return img;
  };
  for (const r of rooms) {
    // The pattern of the boards begins at the room's own corner, as in the editor.
    const own: IsoGrid = { w: r.w, h: r.h, tiles: Array.from({ length: r.w * r.h }, (_, i) => grid.tiles[(r.y + Math.floor(i / r.w)) * grid.w + r.x + (i % r.w)]) };
    const wallDepth = (x: number, y: number) => depthOf((x + 0.5) * TILE, (y + 0.5) * TILE, -1);
    shell(own, r.look).forEach((s: Shell, i) => add(r, s.frame, s.x + r.x, s.y + r.y, !!s.flip, s.layer === 'wall' ? wallDepth(s.x + r.x, s.y + r.y) + i * 1e-13 : FLAT[s.layer]));
    for (const t of r.furniture) {
      const { frame, flip } = furnitureFrame(t);
      if (lies(t.kind)) { add(r, frame, t.x, t.y, flip, t.kind === 'mat' ? 0.62 : 0.6); continue; }
      if (hangs(t.kind)) { add(r, frame, t.x, t.y, flip, wallDepth(t.x, t.y) + 1e-9); continue; }
      const [w, h] = sizeOf(t);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) add(r, 'shade', t.x + x, t.y + y, false, 0.5);
      const parts = halves(t).map((c) => add(r, frame, t.x, t.y, flip, depthOf((t.x + c.dx + 0.5) * TILE, (t.y + c.dy + 0.5) * TILE, 0), c.from, c.to));
      if (FRAMES[frame].ay > 70) tall.push({ parts, x: (t.x + w - 0.5) * TILE, y: (t.y + h - 0.5) * TILE });
      if (t.kind === 'fireplace') { const [fx, fy] = t.flip ? [FIRE.y, FIRE.x] : [FIRE.x, FIRE.y]; lamps.push({ ...at((t.x + fx) * TILE, (t.y + fy) * TILE), z: 0, kind: 'campfire', room: r }); }
    }
  }
  for (const l of lights) {
    const x = (l.tx + 0.5) * TILE, y = (l.ty + 0.5) * TILE, p = at(x, y), room = rooms.find((r) => l.tx >= r.x && l.tx < r.x + r.w)!;
    const { body, flame } = addLight(scene, l.kind, p, depthOf(x, y, 0), 0, l.look?.colour);
    pictures.set(body, room), flames.push(flame()), lamps.push({ ...p, z: 0, kind: l.kind, look: l.look, room });
  }
  const tint = (img: Image) => ROOM_LIGHT[pictures.get(img)!.light].tint;
  const lamplight = rooms.map((r) => { const own = lamps.filter((l) => l.room === r); return { r, own, light: lampLight(scene, own, [...pictures].filter(([, room]) => room === r).map(([img]) => img)) }; });
  for (const img of pictures.keys()) img.setTint(tint(img));
  let next = 0;
  /** Lets the lamps burn. `all`: every room, not only what is in view. */
  const light = (t: number, all: boolean) => {
    if (!all && t < next) return;
    next = t + 0.08;
    const paint = (l: Lit, strength: number) => tintLit(l, tint(l.img), strength, (c) => c);
    for (const { r, light: l } of lamplight) l.update(t, ROOM_LIGHT[r.light].lamps, paint, all);
  };
  light(0, true);
  return { tall, flames, light };
}
