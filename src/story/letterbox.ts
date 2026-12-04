import type * as Phaser from 'phaser';

const BAR = 16, MS = 200; // cutscene blueprint §6

/**
 * Cinema bars slide in top and bottom and the HUD slides down out of view while a cutscene plays. Drawn in the HUD
 * scene, which never zooms, so slow-mo and dev zoom can't push them off screen. Returns the function that slides them back.
 * shortcut: a window resize mid-cutscene leaves the bars at the old size.
 */
export function letterbox(hud: Phaser.Scene) {
  const { width: w, height: h } = hud.scale;
  const hudParts = [...hud.children.list] as (Phaser.GameObjects.GameObject & { y: number })[];
  const top = hud.add.rectangle(0, -BAR, w, BAR, 0x1d1a24).setOrigin(0);
  const bottom = hud.add.rectangle(0, h, w, BAR, 0x1d1a24).setOrigin(0);
  const help = document.getElementById('help'); // the dev key list sits over the top bar
  const slide = (on: boolean, onComplete?: () => void) => {
    hud.tweens.add({ targets: top, y: on ? 0 : -BAR, duration: MS });
    hud.tweens.add({ targets: bottom, y: on ? h - BAR : h, duration: MS });
    hud.tweens.add({ targets: hudParts, y: on ? `+=${h / 2}` : `-=${h / 2}`, duration: MS, onComplete });
    help?.style.setProperty('visibility', on ? 'hidden' : '');
  };
  slide(true);
  return () => slide(false, () => (top.destroy(), bottom.destroy()));
}
