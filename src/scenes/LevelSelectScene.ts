import * as Phaser from 'phaser';
import { type LevelDef, levelFile, LEVELS, MADE } from '../levels';
import { loadSave } from '../save/storage';
import { text } from '../ui/font';
import { fadeTo, menu } from '../ui/menu';
import { clock } from './CompleteScene';
import { denseView } from '../view';
import { toIsoLevel } from '../world/levelFile';
import { treatIds } from '../world/pickups';

/**
 * Level select (game flow blueprint §2): every level in route order, with its best time, or locked until the one
 * before is done. Levels from the editor that have no place on the route follow, always open. shortcut: a list, not the route map yet; draw the map when there's art for it.
 */
export class LevelSelectScene extends Phaser.Scene {
  constructor() {
    super('levels');
  }

  private treats(l: LevelDef) {
    if (l.map) return treatIds(this.cache.tilemap.get(l.map).data);
    return toIsoLevel(levelFile(l.file!)).run!.pickups.filter((p) => p.kind === 'treat').map((p) => String(p.id));
  }

  create() {
    denseView(this.game, false); // coming from an isometric level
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
      ...[...LEVELS, ...MADE].map((l, i) => {
        // The first is always open, even when storage is blocked. So is every level off the route.
        const onRoute = i < LEVELS.length, open = i === 0 || !onRoute || save?.unlocked.includes(l.id), best = save?.completed[l.id]?.bestTime;
        const treats = this.treats(l), total = treats.length, got = save?.completed[l.id]?.collectibles.filter((id) => treats.includes(id)).length ?? 0;
        const name = l.name.length > 24 ? `${l.name.slice(0, 22).trim()}..` : l.name; // the longest that fits a small window
        const label = `${onRoute ? `${i + 1}. ` : ''}${name}${open ? (best !== undefined ? ` ${clock(best)}` : '') + (total ? (got === total ? '  Every treat' : `  Treats ${got}/${total}`) : '') : ': locked'}`;
        return { label, ...(open && total && got === total ? { color: 0xf2a846 } : {}), pick: () => (open ? fadeTo(this, 'level', { level: l.id }) : locked()) };
      }),
      { label: 'Back', pick: back },
    ], back, furthest, 10, Math.floor((h * 0.72 - h * 0.38) / 12));
  }
}
