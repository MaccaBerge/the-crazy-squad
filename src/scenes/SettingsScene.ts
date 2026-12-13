import * as Phaser from 'phaser';
import { sfx, updateMusicVolume } from '../audio/sound';
import { settings, SHAKES, writeSettings } from '../save/storage';
import { text } from '../ui/font';
import { menu } from '../ui/menu';
import { uiView } from '../view';

/** Settings (game flow blueprint §2), over whichever screen opened it: that one waits, paused, until Back. */
export class SettingsScene extends Phaser.Scene {
  constructor() {
    super('settings');
  }

  create(data: { from: string }) {
    const [w, h] = uiView(this); // over the title's sharp view, zoomed to the usual size
    this.add.rectangle(0, 0, w, h, 0x1d1a24).setOrigin(0);
    text(this, w / 2, h * 0.3, 'Settings', { scale: 2, color: 0xf0bc66 });
    const shake = (dir: -1 | 1) => {
      settings.shake = SHAKES[(SHAKES.indexOf(settings.shake) + dir + SHAKES.length) % SHAKES.length];
      writeSettings(settings);
      m.redraw();
    };
    // Volumes step 0–10; picking steps up and wraps round, so a mouse alone can set them too.
    // Left / right stop at the ends, so one press too many can't jump from full to silent.
    const volume = (key: 'music' | 'sfx', wrap = false) => (dir: -1 | 1) => {
      settings[key] = wrap ? (settings[key] + dir + 11) % 11 : Phaser.Math.Clamp(settings[key] + dir, 0, 10);
      writeSettings(settings);
      if (key === 'music') updateMusicVolume();
      else sfx(this, 'ui-pick'); // a sample at the new level
      m.redraw();
    };
    const back = () => (this.scene.stop(), this.scene.resume(data.from));
    const m = menu(this, w / 2, h * 0.45, [
      { label: () => `Music: ${settings.music}`, pick: () => volume('music', true)(1), change: volume('music') },
      { label: () => `Effects: ${settings.sfx}`, pick: () => volume('sfx', true)(1), change: volume('sfx') },
      { label: () => `Screen shake: ${settings.shake}`, pick: () => shake(1), change: shake },
      { label: 'Back', pick: back },
    ], back);
  }
}
