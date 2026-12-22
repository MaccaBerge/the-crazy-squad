import * as Phaser from 'phaser';
import { createAnims, preloadSprites } from '../art/sprites';
import { SQUAD } from '../characters';
import { preloadDogs } from '../dogs/dogs';
import { LEVELS } from '../levels';
import { preloadTrees } from '../nature/trees';
import { preloadSounds } from '../audio/sound';
import { makeFont } from '../ui/font';
import { makePickupTextures } from '../world/pickups';
import { preloadMap } from '../world/loadMap';
import { preloadTitle } from './title/squadTitle';
import { preloadLevel } from '../world/chosenLevel';
import { look } from '../world/look';
import { valleyArt } from '../world/valleyNature';

/** Dev: ?map=backyard skips the title and plays that map straight away. */
export const DEV_MAP = new URLSearchParams(location.search).get('map');
/** Dev: ?map=iso plays the isometric test level, built from code (docs/isometric-blueprint.md). */
const ISO = DEV_MAP === 'iso';

/** Loads the shared assets with a progress bar, then shows the title (game flow blueprint §2). */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('preload');
  }

  preload() {
    if (ISO) {
      this.load.image('cabin-room', 'assets/iso/cabin-room.png');
      this.load.image('valley-cabin', 'assets/iso/cabin.png');
      for (const name of valleyArt) this.load.image('nature:'+name, 'assets/iso/'+name+'.png');
      preloadLevel(this, () => {
        const summer = look.palette === 'summer';
        this.load.spritesheet('banks', summer ? 'assets/iso/summer-banks.png' : 'assets/iso/banks.png', { frameWidth: 64, frameHeight: 32 });
        this.load.spritesheet('iso-ground', summer ? 'assets/iso/summer-meadow.png' : 'assets/iso/pixellab.png', { frameWidth: 64, frameHeight: 32 });
      });
      this.load.spritesheet('crossing', 'assets/iso/crossing.png', { frameWidth: 64, frameHeight: 64 });
      this.load.spritesheet('ledge', 'assets/iso/ledge.png', { frameWidth: 64, frameHeight: 64 });
    }
    const { width, height } = this.scale;
    this.add.rectangle(width / 2, height / 2, 82, 6, 0x3a3340);
    const bar = this.add.rectangle(width / 2 - 40, height / 2, 0, 4, 0xf0bc66).setOrigin(0, 0.5);
    this.load.on(Phaser.Loader.Events.PROGRESS, (p: number) => bar.setSize(80 * p, 4));
    // shortcut: every level's map loads up front; load per level once there are many.
    for (const map of new Set([...LEVELS.map((l) => l.map), ...(DEV_MAP && !ISO ? [DEV_MAP] : [])])) preloadMap(this, map);
    preloadSprites(this, SQUAD);
    preloadDogs(this);
    preloadTrees(this);
    preloadSounds(this);
    preloadTitle(this);
  }

  create() {
    makeFont(this);
    makePickupTextures(this);
    createAnims(this, SQUAD);
    if (ISO) return this.scene.start('level', { map: 'iso' });
    const dev = DEV_MAP && this.cache.tilemap.exists(DEV_MAP);
    if (DEV_MAP && !dev) console.warn(`?map=${DEV_MAP}: no such map in public/assets/maps, showing the title instead`);
    this.scene.start(dev ? 'level' : 'title', dev ? { map: DEV_MAP } : undefined);
  }
}
