import * as Phaser from 'phaser';
import { text } from '../ui/font';
import { menu } from '../ui/menu';
import { uiView } from '../view';
import type { LevelScene } from './LevelScene';

type Result = { name: string; level?: string; next?: string; time: number; best?: number; saved: boolean; treats?: [number, number]; secrets?: [number, number] }; // found, on the map. Treats count over all runs, secrets in this one
/** m:ss.t, rounded to tenths first so 119.97 s shows 2:00.0, not 1:60.0. */
export const clock = (s: number) => {
  const t = Math.round(s * 10) / 10, m = Math.floor(t / 60);
  return `${m}:${(t - m * 60).toFixed(1).padStart(4, '0')}`;
};

/** Level complete (game flow blueprint §2): the time, then on to the next level, again, or back to level select. */
export class CompleteScene extends Phaser.Scene {
  constructor() {
    super('complete');
  }

  create(r: Result) {
    const [w, h] = uiView(this), level = this.scene.get('level') as LevelScene;
    this.add.rectangle(0, 0, w, h, 0x1d1a24, 0.85).setOrigin(0);
    text(this, w / 2, h * 0.25, 'Level complete', { scale: 2, color: 0xf0bc66 });
    text(this, w / 2, h * 0.36, r.name);
    text(this, w / 2, h * 0.44, [`Time ${clock(r.time)}`, ...(r.treats ? [`Treats ${r.treats.join('/')}`] : []), ...(r.secrets ? [`Secrets ${r.secrets.join('/')}`] : [])].join('   '));
    if (!r.saved) text(this, w / 2, h * 0.5, 'Progress could not be saved', { color: 0xe3723c });
    else if (r.best !== undefined) text(this, w / 2, h * 0.5, r.best < r.time ? `Best ${clock(r.best)}` : 'New best!', { color: r.best < r.time ? 0x8a7f8f : 0xf0bc66 });
    if (r.treats && r.treats[0] === r.treats[1]) text(this, w / 2, h * 0.56, 'Every treat found!', { color: 0xf2a846 });
    const go = (data: { level?: string }) => (this.scene.stop(), level.restartRun(data));
    menu(this, w / 2, h * 0.62, [
      ...(r.next ? [{ label: 'Next level', pick: () => go({ level: r.next }) }] : []),
      { label: 'Play again', pick: () => go(r.level ? { level: r.level } : {}) },
      { label: 'Level select', pick: () => (this.scene.stop('hud'), this.scene.stop('level'), this.scene.start('levels')) },
    ]);
  }
}
