import * as Phaser from 'phaser';
import { text } from '../ui/font';
import { menu } from '../ui/menu';
import type { LevelScene } from './LevelScene';

type Result = { name: string; level?: string; next?: string; time: number; best?: number };
const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

/** Level complete (game flow blueprint §2): the time, then on to the next level, again, or back to the title. */
export class CompleteScene extends Phaser.Scene {
  constructor() {
    super('complete');
  }

  create(r: Result) {
    const { width: w, height: h } = this.scale, level = this.scene.get('level') as LevelScene;
    this.add.rectangle(0, 0, w, h, 0x1d1a24, 0.85).setOrigin(0);
    text(this, w / 2, h * 0.25, 'Level complete', { scale: 2, color: 0xf0bc66 });
    text(this, w / 2, h * 0.36, r.name);
    text(this, w / 2, h * 0.44, `Time ${clock(r.time)}`);
    if (r.best !== undefined) text(this, w / 2, h * 0.5, r.best < r.time ? `Best ${clock(r.best)}` : 'New best!', { color: 0x8a7f8f });
    const go = (data: { level?: string }) => (this.scene.stop(), level.restartRun(data));
    menu(this, w / 2, h * 0.62, [
      ...(r.next ? [{ label: 'Next level', pick: () => go({ level: r.next }) }] : []),
      { label: 'Play again', pick: () => go(r.level ? { level: r.level } : {}) },
      { label: 'Quit to title', pick: () => (this.scene.stop('hud'), this.scene.stop('level'), this.scene.start('title', { menu: true })) },
    ]);
  }
}
