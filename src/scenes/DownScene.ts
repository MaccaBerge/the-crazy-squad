import * as Phaser from 'phaser';
import { text } from '../ui/font';
import { menu } from '../ui/menu';
import { uiView } from '../view';
import type { LevelScene } from './LevelScene';

/** Squad down (game flow blueprint §4): all four are out. Over the paused level: try again, or leave. */
export class DownScene extends Phaser.Scene {
  constructor() {
    super('down');
  }

  create() {
    const [w, h] = uiView(this), level = this.scene.get('level') as LevelScene;
    this.add.rectangle(0, 0, w, h, 0x1d1a24, 0.8).setOrigin(0);
    this.cameras.main.fadeIn(300);
    text(this, w / 2, h * 0.3, 'Squad down', { scale: 2, color: 0xe3723c });
    const leave = (key: string, data?: object) => (this.scene.stop('hud'), this.scene.stop('level'), this.scene.start(key, data));
    menu(this, w / 2, h * 0.48, [
      { label: level.hasCheckpoint ? 'Back to checkpoint' : 'Try again', pick: () => (this.scene.stop(), level.restartRun()) },
      ...(level.inLevel ? [{ label: 'Level select', pick: () => leave('levels') }] : []), // not on a bare ?map= dev map
      { label: 'Quit to title', pick: () => leave('title', { menu: true }) },
    ]);
  }
}
