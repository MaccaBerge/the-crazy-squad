// Secrets on screen in the game: cracked walls and false cliffs built from the level's own cliff art, rubble, and the
// treat chest. Trees that hide a path are ordinary trees, which IsoView plants. How they behave is secrets.ts.

import type * as Phaser from 'phaser';
import type { Vec } from '../movement';
import { TILE } from './constants';
import { STEP, surfaceZ, tileAt, type IsoGrid } from './iso';
import type { IsoSnow } from './isoSnow';
import { sheet } from './look';
import { CHEST, CRACKS, paintChest, paintCracks, paintRubble } from './secretArt';
import type { SecretSpot } from './secrets';
import { shadowReceiver, type ShadowReceiver } from './terrainShadows';
import { tileTop } from './tileLook';

type Image = Phaser.GameObjects.Image;
interface Stage {
  scene: Phaser.Scene;
  grid: IsoGrid;
  at(x: number, y: number, z: number): Vec;
  depthOf(x: number, y: number, z: number): number;
  floorDepth(tx: number, ty: number): number;
  snow?: IsoSnow;
  casters: Map<Image | Phaser.GameObjects.Sprite, number>;
}

function textures(scene: Phaser.Scene) {
  if (scene.textures.exists('secret-cracks')) return;
  const cracks = scene.textures.addCanvas('secret-cracks', paintCracks())!, chest = scene.textures.addCanvas('secret-chest', paintChest())!;
  for (let i = 0; i < CRACKS.stages; i++) cracks.add(i, 0, i * CRACKS.w, 0, CRACKS.w, CRACKS.h);
  for (let i = 0; i < 2; i++) chest.add(i, 0, i * CHEST.w, 0, CHEST.w, CHEST.h);
  scene.textures.addCanvas('secret-rubble', paintRubble());
}

/** A cracked wall or a false cliff. `parts` fade together; the shadow of a tree or a dog falls on `receivers`. */
export function addBlock({ scene, grid, at, depthOf, floorDepth, snow }: Stage, s: SecretSpot) {
  textures(scene);
  const { tx, ty } = s, h = tileAt(grid, tx, ty)!.h, cx = (tx + 0.5) * TILE, cy = (ty + 0.5) * TILE, top = h + s.rise!;
  const parts: Image[] = [], cracks: Image[] = [], receivers: ShadowReceiver[] = [];
  const add = (key: string, frame: number, p: Vec, depth: number, z: number) => { const img = scene.add.image(p.x, p.y, key, frame).setScale(0.5).setOrigin(0.5, 0).setDepth(depth).setState(z); parts.push(img); return img; };
  for (let k = h; k < top; k++) {
    const z = (k + 1) * STEP, p = at(tx * TILE, ty * TILE, z), depth = depthOf(cx, cy, k * STEP), cap = k === top - 1;
    if (cap) add(sheet('iso-ground'), 0, p, depth, z);
    const lies = cap && tileTop(grid, tx, ty).sheet !== 'banks' && snow?.cover(tx, ty, p.x, p.y, depth + 3e-8);
    if (lies) parts.push(lies.setState(z));
    const face = add('ledge', (tx * 3 + ty * 5 + k) % 4, p, depth + 1e-9, z);
    if (cap) snow?.wear(face, 'ledge', tx, ty);
    receivers.push(shadowReceiver(face, z, cap, true, true));
    if (s.kind === 'wall') cracks.push(add('secret-cracks', 0, p, depth + 4e-8, z));
  }
  const floor = at(cx, cy, h * STEP);
  const rubble = s.kind === 'wall' ? scene.add.image(floor.x, floor.y, 'secret-rubble').setScale(0.5).setDepth(floorDepth(tx, ty) + 4e-8).setState(h * STEP).setVisible(false) : undefined;
  return {
    parts, receivers,
    crack(stage: number) { for (const c of cracks) c.setFrame(stage); },
    fall() { for (const p of parts) p.setVisible(false).setAlpha(0); rubble?.setVisible(true); },
  };
}
export type Block = ReturnType<typeof addBlock>;

export function addChest({ scene, grid, at, depthOf, casters }: Stage, s: SecretSpot) {
  textures(scene);
  const x = (s.tx + 0.5) * TILE, y = (s.ty + 0.5) * TILE, z = surfaceZ(grid, x, y), p = at(x, y, z);
  const img = scene.add.image(p.x, p.y + 4, 'secret-chest', 0).setScale(0.5).setOrigin(0.5, 1).setDepth(depthOf(x, y, z + 0.5)).setState(z);
  casters.set(img, z);
  return img;
}
