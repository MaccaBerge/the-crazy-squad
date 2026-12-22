// Pickups (game flow blueprint §9, combat blueprint §7): `Pickup` objects on the Entities layer, property `kind`.
// treat: a cat treat, the hidden collectible; found ones are saved per level when you finish it.
// heal: a dog treat; heals the active squad member and is gone.
// shortcut: drawn in code as small pixel icons; swap for real art when there is some.
import type * as Phaser from 'phaser';

export const PICKUP_KINDS = ['treat', 'heal'] as const;
export type PickupKind = (typeof PICKUP_KINDS)[number];
export const isPickupKind = (k: unknown): k is PickupKind => PICKUP_KINDS.includes(k as PickupKind);
export const HEAL = 20; // hp a dog treat gives back
export const REACH = 10; // px from the active character's feet

// '#' body, 'o' detail; a dark outline is added round the shape.
const ICONS: Record<PickupKind, { rows: string[]; body: string; detail: string }> = {
  treat: { rows: ['..###...#', '.#####.##', '#o#######', '.#####.##', '..###...#'], body: '#f2a846', detail: '#241520' }, // a fish
  heal: { rows: ['##.....##', '#########', '.#######.', '#########', '##.....##'], body: '#f1e0c6', detail: '#f1e0c6' }, // a bone
};

export const pickupTexture = (k: PickupKind) => `pickup-${k}`;

/** A pickup's icon with its dark outline, on a canvas of its own. */
export function paintPickup(k: PickupKind): HTMLCanvasElement {
  const { rows, body, detail } = ICONS[k], canvas = document.createElement('canvas');
  const w = canvas.width = rows[0].length + 2, h = canvas.height = rows.length + 2, ctx = canvas.getContext('2d')!;
  const at = (x: number, y: number) => rows[y - 1]?.[x - 1] ?? '.';
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = at(x, y), edge = c === '.' && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => at(x + dx, y + dy) !== '.');
      if (c === '.' && !edge) continue;
      ctx.fillStyle = c === '#' ? body : c === 'o' ? detail : '#241520';
      ctx.fillRect(x, y, 1, 1);
    }
  return canvas;
}

/** Makes the pickup textures once per game. */
export function makePickupTextures(scene: Phaser.Scene) {
  for (const k of PICKUP_KINDS) if (!scene.textures.exists(pickupTexture(k))) scene.textures.addCanvas(pickupTexture(k), paintPickup(k));
}

type TiledObject = { id: number; type?: string; properties?: { name: string; value: unknown }[] };
type TiledMapData = { layers: { name: string; objects?: TiledObject[] }[] };

/** The cat treats on a map (from the Tiled JSON), by object id: what a level's "found 2/3" counts. */
export const treatIds = (map: TiledMapData) =>
  (map.layers.find((l) => l.name === 'Entities')?.objects ?? [])
    .filter((o) => o.type === 'Pickup' && o.properties?.find((p) => p.name === 'kind')?.value === 'treat')
    .map((o) => String(o.id));
