import type * as Phaser from 'phaser';

const BLOCK = 128; // screen px per side
const SWAY = 24; // px a picture may lean out of its bounds, and the camera may run ahead in one frame

/**
 * Keeps pictures that stand still off the display list while they are out of view. Phaser sorts and tests everything on
 * that list each frame, so a forest would cost as much where nobody looks. Returns what to call every frame.
 */
export function onlyInView(scene: Phaser.Scene, pictures: readonly Phaser.GameObjects.Image[]) {
  const blocks = new Map<string, { left: number; top: number; right: number; bottom: number; shown: boolean; pictures: Phaser.GameObjects.Image[] }>();
  for (const p of pictures) {
    const { left, top, right, bottom } = p.getBounds(), key = `${Math.floor(p.x / BLOCK)},${Math.floor(p.y / BLOCK)}`, b = blocks.get(key);
    if (!b) blocks.set(key, { left, top, right, bottom, shown: true, pictures: [p] });
    else (b.left = Math.min(b.left, left)), (b.top = Math.min(b.top, top)), (b.right = Math.max(b.right, right)), (b.bottom = Math.max(b.bottom, bottom)), b.pictures.push(p);
  }
  return () => {
    const v = scene.cameras.main.worldView;
    if (!v.width) return; // before the first frame
    for (const b of blocks.values()) {
      const near = b.right > v.left - SWAY && b.left < v.right + SWAY && b.bottom > v.top - SWAY && b.top < v.bottom + SWAY;
      if (near === b.shown) continue;
      b.shown = near;
      for (const p of b.pictures) if (near) p.addToDisplayList(); else p.removeFromDisplayList();
    }
  };
}
