import * as Phaser from 'phaser';
import { text } from '../ui/font';
import { PadReader } from '../input/gamepad';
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
    text(this, w / 2, h * 0.42, 'Made by');
    // Who made it, each with what the squad calls them (the name the game shows for their character).
    ["Marcus 'Macca'", "Christian 'Wrightern'"].forEach((line, i) => text(this, w / 2, h * 0.42 + 16 + i * 12, line));
    text(this, w / 2, h * 0.8, 'Press any key', { color: 0x8a7f8f });
    const back = () => fadeTo(this, 'title', { menu: true });
    const pad = new PadReader();
    this.time.delayedCall(300, () => {
      pad.settle();
      this.input.keyboard!.once('keydown', back);
      this.input.once('pointerdown', back);
      this.events.on(Phaser.Scenes.Events.UPDATE, () => pad.read().pressed.size && back());
    });
  }
}
