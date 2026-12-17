import * as Phaser from 'phaser';
import { LEVELS } from '../levels';
import { loadSave, newSave, writeSave } from '../save/storage';
import { playMusic } from '../audio/sound';
import { PadReader } from '../input/gamepad';
import { text } from '../ui/font';
import { fadeTo, menu, type MenuItem } from '../ui/menu';
import { nativeView } from '../view';
import { SquadTitle } from './title/squadTitle';

/**
 * Title (game flow blueprint §2): the squad line-up (title/squadTitle.ts), "Press any key" (which also lets
 * the browser play sound later), then Continue / New game / Settings / Credits.
 */
let lastPick = ''; // label of the main menu item picked last

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('title');
  }

  /** `menu`: straight to the menu (coming back from Credits or the pause menu), no "Press any key". */
  create(data?: { menu?: boolean }) {
    this.cameras.main.setBackgroundColor(0x0c0716).fadeIn(200);
    playMusic(this); // a level's track stops on the way back here
    nativeView(this.game, true); // before drawing: the painting shows sharp
    const squad = (this.squad = new SquadTitle(this, !!data?.menu));
    // A character card covers the title: the menu goes while it's open and comes back after (next tick, so the
    // press that shut the card doesn't also pick in it).
    squad.onCard = (open) => {
      if (!this.inMenu) return;
      if (open) this.current?.destroy();
      else this.time.delayedCall(0, () => this.mainMenu());
    };
    const update = (_: number, dt: number) => squad.update(Math.min(dt, 100) / 1000);
    this.events.on(Phaser.Scenes.Events.UPDATE, update);
    const resize = () => this.scene.restart({ menu: this.inMenu }); // the layout is worked out for one screen size
    this.scale.once(Phaser.Scale.Events.RESIZE, resize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(Phaser.Scenes.Events.UPDATE, update);
      this.scale.off(Phaser.Scale.Events.RESIZE, resize);
      nativeView(this.game, false); // other screens get the normal view back
    });
    // Left / right move the focus between the four, in "Press any key" and in the menu alike.
    this.input.keyboard!.on('keydown', (e: KeyboardEvent) => FOCUS_KEYS[e.code] && squad.move(FOCUS_KEYS[e.code]));
    this.inMenu = !!data?.menu;
    if (data?.menu) return this.mainMenu();
    const prompt = text(this, squad.menuX, squad.menuY, 'Press any key').setDepth(squad.textDepth).setVisible(false);
    const blink = this.time.addEvent({ delay: 500, loop: true, callback: () => prompt.setVisible(!squad.introRunning && !prompt.visible) });
    const pad = new PadReader();
    const anyButton = () => {
      const pressed = [...pad.read().pressed].filter((b) => !['Left', 'Right', 'StickLeft', 'StickRight'].includes(b));
      if (pressed.length && !squad.cardBusy) start();
    };
    const start = (e?: KeyboardEvent | Phaser.Input.Pointer) => {
      if (e instanceof KeyboardEvent && FOCUS_KEYS[e.code]) return; // those move the focus
      if (squad.cardBusy) return; // a click on one of the four opens their card instead, and any press shuts it
      if (squad.introRunning) return squad.skipIntro(); // the first press only skips the intro
      this.input.keyboard!.off('keydown', start), this.input.off('pointerdown', start), this.events.off(Phaser.Scenes.Events.UPDATE, anyButton);
      blink.remove(), prompt.destroy();
      this.time.delayedCall(0, () => this.mainMenu()); // next tick, so this press doesn't also pick an item
    };
    this.input.keyboard!.on('keydown', start);
    this.input.on('pointerdown', start);
    this.events.on(Phaser.Scenes.Events.UPDATE, anyButton);
  }

  private squad!: SquadTitle;
  private inMenu = false;
  private current?: { destroy: () => void }; // the list on screen, so a card can take it away

  private mainMenu() {
    this.inMenu = true;
    const save = loadSave();
    const m = (this.current = this.list([
      ...(save ? [{ label: 'Continue', pick: () => fadeTo(this, 'levels') }] : []),
      // New game over real progress asks first: it can't be undone.
      { label: 'New game', pick: () => (save && Object.keys(save.completed).length ? (m.destroy(), this.confirmNew()) : this.newGame()) },
      { label: 'Settings', pick: () => (this.scene.pause(), this.scene.launch('settings', { from: 'title' })) },
      { label: 'Credits', pick: () => fadeTo(this, 'credits') },
    ]));
  }

  private confirmNew() {
    const q = text(this, this.squad.menuX, this.squad.menuY, 'Erase saved progress?', { color: 0xe3723c }).setDepth(this.squad.textDepth);
    const back = () => (q.destroy(), m.destroy(), this.mainMenu());
    const m = this.list([{ label: 'No', pick: back }, { label: 'Yes, erase', pick: () => this.newGame() }], back, 14);
    this.current = { destroy: () => (q.destroy(), m.destroy()) };
  }

  /** The cursor comes back to the item picked last (Credits, Settings), not the top. */
  private list(items: MenuItem[], back?: () => void, below = 0) {
    const remembered = items.map((it) => ({ ...it, pick: () => ((lastPick = String(it.label)), it.pick()) }));
    return menu(this, this.squad.menuX, this.squad.menuY + below, remembered, back, Math.max(0, items.findIndex((it) => it.label === lastPick)), this.squad.textDepth);
  }

  private newGame() {
    const save = newSave(LEVELS[0].id);
    writeSave(save); // if storage is blocked the game still plays, it just won't remember
    fadeTo(this, 'level', { level: LEVELS[0].id });
  }
}

const FOCUS_KEYS: Record<string, -1 | 1> = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
