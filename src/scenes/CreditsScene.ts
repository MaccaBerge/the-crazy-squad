import * as Phaser from 'phaser';
import { text } from '../ui/font';
import { fadeTo } from '../ui/menu';

/** Credits (game flow blueprint §2). Any key or click goes back to the title. */
export class CreditsScene extends Phaser.Scene {
  constructor() {
    super('credits');
  }

  create() {
    const { width: w, height: h } = this.scale;
    this.cameras.main.setBackgroundColor(0x1d1a24).fadeIn(200);
    text(this, w / 2, h * 0.3, 'Credits', { scale: 2, color: 0xf0bc66 });
    ['Made by', 'Marcus, Kristian, Christian and Jonas'].forEach((line, i) => text(this, w / 2, h * 0.45 + i * 12, line));
    text(this, w / 2, h * 0.8, 'Press any key', { color: 0x8a7f8f });
    const back = () => fadeTo(this, 'title', { menu: true });
    this.time.delayedCall(300, () => (this.input.keyboard!.once('keydown', back), this.input.once('pointerdown', back)));
  }
}
