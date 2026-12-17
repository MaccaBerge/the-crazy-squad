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

/**
 * What the title opens with. From other screens only `menu`; the rest carries the title's state across the restart a
 * window resize makes: `quick` skips the intro, `confirm` reopens "Erase saved progress?", `at` puts the cursor back,
 * `focus` and `card` bring back the one in focus and their card.
 */
type TitleData = { menu?: boolean; quick?: boolean; confirm?: boolean; at?: number; focus?: number; card?: boolean };

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('title');
  }

  /** `menu`: straight to the menu (coming back from Credits or the pause menu), no "Press any key". */
  create(data?: TitleData) {
    this.cameras.main.setBackgroundColor(0x0c0716).fadeIn(200);
    playMusic(this); // a level's track stops on the way back here
    nativeView(this.game, true); // before drawing: the painting shows sharp
    const squad = (this.squad = new SquadTitle(this, !!data?.menu || !!data?.quick));
    // A character card covers the title: the menu goes while it's open and comes back after, as it was (the erase
    // question too, the cursor where it was), next tick, so the press that shut the card doesn't also pick in it.
    squad.onCard = (open) => {
      if (!this.inMenu) return;
      if (open) return this.current?.destroy();
      const [confirm, at] = [this.confirming, this.current?.at?.()];
      this.time.delayedCall(0, () => (confirm ? this.confirmNew(at) : this.mainMenu(at)));
    };
    const update = (_: number, dt: number) => squad.update(Math.min(dt, 100) / 1000);
    this.events.on(Phaser.Scenes.Events.UPDATE, update);
    // The layout is worked out for one screen size, so a new one restarts the title, just as it was. Not while it's
    // fading out to another screen (that one lays itself out), and with Settings open over it only once they shut:
    // a paused title that restarts comes back running under them.
    let restarting = false;
    const restart = () => {
      if (restarting) return;
      restarting = true;
      this.scene.restart({ quick: true, menu: this.inMenu, confirm: this.confirming, at: this.current?.at?.(), focus: squad.focus, card: squad.cardOpen } satisfies TitleData);
    };
    const resize = () => {
      const fade = this.cameras.main.fadeEffect;
      if (fade.isRunning && fade.direction) return; // fading out: leaving
      if (!this.scene.isPaused()) restart();
      else if (!this.events.listeners(Phaser.Scenes.Events.RESUME).includes(restart)) this.events.once(Phaser.Scenes.Events.RESUME, restart);
    };
    this.scale.on(Phaser.Scale.Events.RESIZE, resize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(Phaser.Scenes.Events.UPDATE, update);
      this.scale.off(Phaser.Scale.Events.RESIZE, resize);
      this.events.off(Phaser.Scenes.Events.RESUME, restart);
      nativeView(this.game, false); // other screens get the normal view back
    });
    // Left / right move the focus between the four, in "Press any key" and in the menu alike.
    this.input.keyboard!.on('keydown', (e: KeyboardEvent) => FOCUS_KEYS[e.code] && squad.move(FOCUS_KEYS[e.code]));
    this.inMenu = !!data?.menu;
    this.confirming = false;
    if (data?.menu) {
      if (data.confirm) this.confirmNew(data.at);
      else this.mainMenu(data.at);
      squad.restore(data.focus ?? -1, !!data.card); // after the menu: an open card takes it away
      return;
    }
    squad.restore(data?.focus ?? -1, !!data?.card);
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
  private confirming = false; // "Erase saved progress?" is up
  private current?: { destroy: () => void; at?: () => number }; // the list on screen, so a card can take it away

  /** `at`: where the cursor starts, when the title comes back from a resize; otherwise on the item picked last. */
  private mainMenu(at?: number) {
    this.inMenu = true;
    this.confirming = false;
    const save = loadSave();
    const m = (this.current = this.list([
      ...(save ? [{ label: 'Continue', pick: () => fadeTo(this, 'levels') }] : []),
      // New game over real progress asks first: it can't be undone.
      { label: 'New game', pick: () => (save && Object.keys(save.completed).length ? (m.destroy(), this.confirmNew()) : this.newGame()) },
      { label: 'Settings', pick: () => (this.scene.pause(), this.scene.launch('settings', { from: 'title' })) },
      { label: 'Credits', pick: () => fadeTo(this, 'credits') },
    ], undefined, 0, at));
  }

  private confirmNew(at?: number) {
    this.confirming = true;
    const q = text(this, this.squad.menuX, this.squad.menuY, 'Erase saved progress?', { color: 0xe3723c }).setDepth(this.squad.textDepth);
    const back = () => (q.destroy(), m.destroy(), this.mainMenu());
    const m = this.list([{ label: 'No', pick: back }, { label: 'Yes, erase', pick: () => this.newGame() }], back, 14, at);
    this.current = { destroy: () => (q.destroy(), m.destroy()), at: m.at };
  }

  /** The cursor comes back to the item picked last (Credits, Settings), not the top. */
  private list(items: MenuItem[], back?: () => void, below = 0, at?: number) {
    const remembered = items.map((it) => ({ ...it, pick: () => ((lastPick = String(it.label)), it.pick()) }));
    const start = at !== undefined && at < items.length ? at : Math.max(0, items.findIndex((it) => it.label === lastPick));
    return menu(this, this.squad.menuX, this.squad.menuY + below, remembered, back, start, this.squad.textDepth);
  }

  private newGame() {
    const save = newSave(LEVELS[0].id);
    writeSave(save); // if storage is blocked the game still plays, it just won't remember
    fadeTo(this, 'level', { level: LEVELS[0].id });
  }
}

const FOCUS_KEYS: Record<string, -1 | 1> = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
