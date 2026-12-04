import * as Phaser from 'phaser';
import { SQUAD } from '../characters';
import { LEVELS } from '../levels';
import { loadSave, newSave, writeSave } from '../save/storage';
import { playMusic } from '../audio/sound';
import { PadReader } from '../input/gamepad';
import { text } from '../ui/font';
import { fadeTo, menu, type MenuItem } from '../ui/menu';

/**
 * Title (game flow blueprint §2): the squad, "Press any key" (which also lets the browser play sound later),
 * then Continue / New game / Settings / Credits.
 */
let lastPick = ''; // label of the main menu item picked last

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('title');
  }

  /** `menu`: straight to the menu (coming back from Credits or the pause menu), no "Press any key". */
  create(data?: { menu?: boolean }) {
    const { width: w, height: h } = this.scale;
    this.cameras.main.setBackgroundColor(0x1d1a24).fadeIn(200);
    playMusic(this); // a level's track stops on the way back here
    const title = 'The Crazy Squad', fit = Math.floor((w - 16) / (title.length * 6)); // 6 px per letter: 3× where it fits
    text(this, w / 2, h * 0.22, title, { scale: Math.max(1, Math.min(3, fit)), color: 0xf0bc66 });
    SQUAD.forEach((c, i) => c.sprite && this.add.sprite(w / 2 + (i - 1.5) * 28, h * 0.5, c.sprite).setOrigin(0.5, 1).play(`${c.sprite}/idle-down`));
    if (data?.menu) return this.mainMenu();
    const prompt = text(this, w / 2, h * 0.68, 'Press any key');
    const blink = this.time.addEvent({ delay: 500, loop: true, callback: () => prompt.setVisible(!prompt.visible) });
    const pad = new PadReader();
    const anyButton = () => pad.read().pressed.size && start();
    const start = () => {
      this.input.keyboard!.off('keydown', start), this.input.off('pointerdown', start), this.events.off(Phaser.Scenes.Events.UPDATE, anyButton);
      blink.remove(), prompt.destroy();
      this.time.delayedCall(0, () => this.mainMenu()); // next tick, so this press doesn't also pick an item
    };
    this.input.keyboard!.on('keydown', start);
    this.input.on('pointerdown', start);
    this.events.on(Phaser.Scenes.Events.UPDATE, anyButton);
  }

  private mainMenu() {
    const save = loadSave();
    const m = this.list([
      ...(save ? [{ label: 'Continue', pick: () => fadeTo(this, 'levels') }] : []),
      // New game over real progress asks first: it can't be undone.
      { label: 'New game', pick: () => (save && Object.keys(save.completed).length ? (m.destroy(), this.confirmNew()) : this.newGame()) },
      { label: 'Settings', pick: () => (this.scene.pause(), this.scene.launch('settings', { from: 'title' })) },
      { label: 'Credits', pick: () => fadeTo(this, 'credits') },
    ]);
  }

  private confirmNew() {
    const q = text(this, this.scale.width / 2, this.scale.height * 0.6, 'Erase saved progress?', { color: 0xe3723c });
    const back = () => (q.destroy(), m.destroy(), this.mainMenu());
    const m = this.list([{ label: 'No', pick: back }, { label: 'Yes, erase', pick: () => this.newGame() }], back);
  }

  /** The cursor comes back to the item picked last (Credits, Settings), not the top. */
  private list(items: MenuItem[], back?: () => void) {
    const remembered = items.map((it) => ({ ...it, pick: () => ((lastPick = String(it.label)), it.pick()) }));
    return menu(this, this.scale.width / 2, this.scale.height * 0.68, remembered, back, Math.max(0, items.findIndex((it) => it.label === lastPick)));
  }

  private newGame() {
    const save = newSave(LEVELS[0].id);
    writeSave(save); // if storage is blocked the game still plays, it just won't remember
    fadeTo(this, 'level', { level: LEVELS[0].id });
  }
}
