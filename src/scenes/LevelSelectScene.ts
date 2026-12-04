import * as Phaser from 'phaser';
import { LEVELS } from '../levels';
import { loadSave } from '../save/storage';
import { text } from '../ui/font';
import { fadeTo, menu } from '../ui/menu';
import { clock } from './CompleteScene';
import { treatIds } from '../world/pickups';

/**
 * Level select (game flow blueprint §2): every level in route order, with its best time, or locked until the one
 * before is done. shortcut: a list, not the route map yet; draw the map when there's art for it.
 */
export class LevelSelectScene extends Phaser.Scene {
  constructor() {
    super('levels');
  }

  create() {
    const { width: w, height: h } = this.scale, save = loadSave();
    this.cameras.main.setBackgroundColor(0x1d1a24).fadeIn(200);
    text(this, w / 2, h * 0.2, 'Levels', { scale: 2, color: 0xf0bc66 });
    const back = () => fadeTo(this, 'title', { menu: true });
    const locked = () => {
      const note = text(this, w / 2, h * 0.8, 'Finish the level before it first', { color: 0xe3723c });
      this.tweens.add({ targets: note, alpha: 0, delay: 900, duration: 300, onComplete: () => note.destroy() });
    };
    const furthest = LEVELS.reduce((n, l, i) => (save?.unlocked.includes(l.id) ? i : n), 0); // the cursor starts on where you are
    menu(this, w / 2, h * 0.38, [
      ...LEVELS.map((l, i) => {
        // The first is always open, even when storage is blocked.
        const open = i === 0 || save?.unlocked.includes(l.id), best = save?.completed[l.id]?.bestTime;
        const total = treatIds(this.cache.tilemap.get(l.map).data).length, got = save?.completed[l.id]?.collectibles.length ?? 0;
        const label = `${i + 1}. ${l.name}${open ? (best !== undefined ? ` ${clock(best)}` : '') + (total ? `  Treats ${got}/${total}` : '') : ': locked'}`;
        return { label, pick: () => (open ? fadeTo(this, 'level', { level: l.id }) : locked()) };
      }),
      { label: 'Back', pick: back },
    ], back, furthest);
  }
}
