import type * as Phaser from 'phaser';
import type { CharacterDef } from '../characters/types';
import { FRAME } from './placeholders';

/** `feet`: empty rows under the feet of the down-facing still. */
export type AnimsFile = { frameWidth: number; feet?: number; anims: Record<string, { frames: number[]; frameRate: number }> };

/** Every sheet the characters use, with its frame size: their own, and any bigger attack sheet. */
const sheets = (defs: CharacterDef[]) =>
  defs.flatMap((d) => [...(d.sprite ? [{ key: d.sprite, size: FRAME }] : []), ...(d.attackSprite ? [d.attackSprite] : [])]);

/** Loads the sheet and animation list for every character that has real art (built by `npm run art`). */
export function preloadSprites(scene: Phaser.Scene, defs: CharacterDef[]) {
  for (const { key, size } of sheets(defs)) {
    scene.load.spritesheet(key, `assets/sprites/${key}.png`, { frameWidth: size, frameHeight: size });
    scene.load.json(`${key}-anims`, `assets/sprites/${key}.anims.json`);
  }
}

/** Creates animations keyed `${sprite}/${anim}`, e.g. `christian/walk-side` (art blueprint §4). */
export function createAnims(scene: Phaser.Scene, defs: CharacterDef[]) {
  for (const { key: sprite, size } of sheets(defs)) {
    const { anims, frameWidth } = scene.cache.json.get(`${sprite}-anims`) as AnimsFile;
    if (frameWidth !== size) console.error(`${sprite}: the sheet's frames are ${frameWidth} px, the character says ${size}`);
    for (const [name, a] of Object.entries(anims)) {
      const key = `${sprite}/${name}`;
      if (scene.anims.exists(key)) continue;
      scene.anims.create({ key, frames: scene.anims.generateFrameNumbers(sprite, { frames: a.frames }), frameRate: a.frameRate, repeat: -1 });
    }
  }
}
