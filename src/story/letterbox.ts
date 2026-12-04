import type * as Phaser from 'phaser';
import { DEPTH } from '../world/constants';

const BAR = 16, MS = 200; // cutscene blueprint §6

/**
 * Cinema bars slide in top and bottom and the HUD slides down out of view while a cutscene plays.
 * Returns the function that slides them back. shortcut: the bars ignore the dev zoom (-/+) and window resizes mid-cutscene.
 */
export function letterbox(scene: Phaser.Scene, hud: Phaser.Scene) {
  const { width: w, height: h } = scene.scale;
  const top = scene.add.rectangle(0, -BAR, w, BAR, 0x1d1a24).setOrigin(0).setScrollFactor(0).setDepth(DEPTH.ui);
  const bottom = scene.add.rectangle(0, h, w, BAR, 0x1d1a24).setOrigin(0).setScrollFactor(0).setDepth(DEPTH.ui);
  const slide = (on: boolean, onComplete?: () => void) => {
    scene.tweens.add({ targets: top, y: on ? 0 : -BAR, duration: MS });
    scene.tweens.add({ targets: bottom, y: on ? h - BAR : h, duration: MS });
    scene.tweens.add({ targets: hud.cameras.main, scrollY: on ? -h / 2 : 0, duration: MS, onComplete });
  };
  slide(true);
  return () => slide(false, () => (top.destroy(), bottom.destroy()));
}
