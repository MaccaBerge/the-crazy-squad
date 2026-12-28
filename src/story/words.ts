// What cutscenes write on the screen: a line of speech with who says it, and a big title. Drawn in the HUD scene, which
// never zooms, over the letterbox bars.

import type * as Phaser from 'phaser';
import { characterTexture, FRAME } from '../art/placeholders';
import { SQUAD } from '../characters';
import { lastDevice } from '../input/gamepad';
import { plain, text } from '../ui/font';
import { uiScale } from '../view';
import { speakerName } from '../world/story';

const TYPING = 45; // letters per second
const CHAR = 6, LINE = 9; // px a letter and a line take
const BOX = { w: 300, h: 50, pad: 8 };

/** Breaks text into lines of at most `cols` letters, between words where it can. */
export function wrap(str: string, cols: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (let word of str.split(/\s+/).filter(Boolean)) {
    if (line && line.length + 1 + word.length > cols) (lines.push(line), (line = ''));
    while (word.length > cols) (lines.push(word.slice(0, cols)), (word = word.slice(cols)));
    line = line ? `${line} ${word}` : word;
  }
  return line ? [...lines, line] : lines;
}

/** The text box: letters appear one by one, then it waits for the player. */
export class SpeechBox {
  private readonly root: Phaser.GameObjects.Container;
  private readonly rows: Phaser.GameObjects.BitmapText[];
  private readonly lines: string[];
  private readonly more: Phaser.GameObjects.BitmapText;
  private shown = 0;
  private t = 0;

  /** `aside`: said while the game goes on. It waits for nobody, and leaves the squad's portraits in view. */
  constructor(hud: Phaser.Scene, who: string, line: string, private readonly aside = false) {
    const k = uiScale(), { width, height } = hud.scale, w = Math.min(BOX.w, Math.floor(width / k) - 12);
    const def = SQUAD.find((c) => c.id === who), name = speakerName(who), left = name ? BOX.pad + FRAME + 6 : BOX.pad;
    this.lines = wrap(plain(line), Math.floor((w - left - BOX.pad) / CHAR));
    const top = name ? 19 : BOX.pad, h = Math.max(BOX.h, top + this.lines.length * LINE + 6);
    const put = (x: number, y: number, str: string, color?: number) => text(hud, x, y, str, { color }).setOrigin(0);
    const back = hud.add.graphics().fillStyle(0x1d1a24, 0.94).fillRect(0, 0, w, h).lineStyle(1, 0x8a7f8f).strokeRect(0.5, 0.5, w - 1, h - 1);
    this.rows = this.lines.map((_, i) => put(left, top + i * LINE, ''));
    this.more = put(w - 20, h - 9, '', 0xf0bc66);
    this.root = hud.add.container(Math.round((width - w * k) / 2), height - 16 - (h + 4 + (aside ? FRAME + 13 : 0)) * k, [back, ...this.rows, this.more]).setScale(k);
    if (!name) return;
    this.root.add(put(left, BOX.pad, name, 0xf0bc66));
    this.root.add(def ? hud.add.image(BOX.pad, Math.floor((h - FRAME) / 2), characterTexture(def)).setOrigin(0) : hud.add.image(BOX.pad, Math.floor((h - FRAME) / 2), `dog-${who}`, 2).setOrigin(0));
  }

  private get length() { return this.lines.reduce((n, l) => n + l.length, 0); }
  /** Everything is on the screen. */
  get full() { return this.shown >= this.length; }

  tick(ms: number) {
    this.t += ms;
    this.show(Math.max(this.shown, Math.floor(this.t / 1000 * TYPING)));
    this.more.setText(!this.aside && this.full && Math.floor(this.t / 400) % 2 ? (lastDevice.pad ? 'B >' : 'F >') : '');
  }

  finish() { this.show(this.length); }

  private show(n: number) {
    this.shown = Math.min(n, this.length);
    let left = this.shown;
    this.lines.forEach((l, i) => { this.rows[i].setText(l.slice(0, Math.max(0, left)).toUpperCase()); left -= l.length; });
  }

  destroy() { this.root.destroy(); }
}

/** A title in the middle of the screen that fades in and out within `ms`. Returns what takes it away early. */
export function showTitle(hud: Phaser.Scene, str: string, ms: number) {
  const { width, height } = hud.scale, k = uiScale(), line = plain(str);
  const scale = Math.max(1, Math.min(3 * k, Math.floor((width - 20 * k) / (line.length * CHAR))));
  const t = text(hud, width / 2, height * 0.24, line, { scale, color: 0xf0bc66 }).setAlpha(0);
  hud.tweens.add({ targets: t, alpha: 1, duration: 300, hold: ms - 600, yoyo: true });
  return () => { hud.tweens.killTweensOf(t); t.destroy(); };
}
