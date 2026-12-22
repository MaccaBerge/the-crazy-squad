import * as Phaser from 'phaser';
import { text } from '../ui/font';
import { menu } from '../ui/menu';
import { uiView } from '../view';
import type { LevelScene } from './LevelScene';

/** Pause (game flow blueprint §7): runs over the paused level and HUD. Esc or P again resumes. */
export class PauseScene extends Phaser.Scene {
  constructor() {
    super('pause');
  }

  create() {
    const [w, h] = uiView(this), level = this.scene.get('level') as LevelScene;
    this.add.rectangle(0, 0, w, h, 0x1d1a24, 0.75).setOrigin(0);
    text(this, w / 2, h * 0.25, 'Paused', { scale: 2, color: 0xf0bc66 });
    const resume = () => (this.scene.stop(), this.scene.resume('level'), this.scene.resume('hud'));
    menu(this, w / 2, h * 0.4, [
      { label: 'Resume', pick: resume },
      { label: level.hasCheckpoint ? 'Back to checkpoint' : 'Restart level', pick: () => (this.scene.stop(), level.restartRun()) },
      { label: 'Settings', pick: () => (this.scene.pause(), this.scene.launch('settings', { from: 'pause' })) },
      { label: 'Quit to title', pick: () => (this.scene.stop('hud'), this.scene.stop('level'), this.scene.start('title', { menu: true })) },
    ], resume);
    this.input.keyboard!.on('keydown-P', resume);
    // The controls, so a friend picking up the game can learn them here.
    const controls = level.isometric
      ? ['WASD move   Shift sprint   1-4 swap', 'J attack  E ability  L guard  F use', 'Pad: stick move   LT sprint', 'A attack  X ability  Y guard  LB/RB swap']
      : ['WASD move   Shift sprint   J attack', 'E ability  F use  1-4 swap  Esc pause', 'Pad: stick move  LT sprint  A attack', 'X ability  B use  LB/RB swap  Start pause'];
    controls.forEach((l, i) => text(this, w / 2, h * 0.66 + i * 10 + (i > 1 ? 4 : 0), l, { color: 0x8a7f8f }));
  }
}
