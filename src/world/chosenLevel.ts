// Which isometric level ?map=iso plays: &level=<name> loads public/assets/levels/<name>.json, &level=draft the one open
// in the level editor, and without it the built-in test level.
import type * as Phaser from 'phaser';
import { DRAFT_KEY } from './draft';
import type { IsoLevel } from './isoTestLevel';
import { readLevel, toIsoLevel } from './levelFile';
import { look } from './look';

const KEY = 'iso-level';
const wanted = new URLSearchParams(location.search).get('level');

/** Queues the level, then calls `ready` once its art set is known. */
export function preloadLevel(scene: Phaser.Scene, ready: () => void) {
  if (!wanted) return ready();
  const chosen = () => { if (scene.cache.json.get(KEY)?.look === 'summer') look.palette = 'summer'; ready(); };
  if (wanted === 'draft') {
    try { scene.cache.json.add(KEY, JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null')); } catch { /* chosenLevel reports it */ }
    return chosen();
  }
  if (!/^[\w-]+$/.test(wanted)) return ready();
  scene.load.once(`filecomplete-json-${KEY}`, chosen);
  scene.load.once('loaderror', (f: { key: string }) => f.key === KEY && ready());
  scene.load.json(KEY, `assets/levels/${wanted}.json`);
}

/** A fresh copy each time: the game changes the level while it is played. */
export function chosenLevel(scene: Phaser.Scene): IsoLevel | undefined {
  if (!wanted) return;
  try {
    return toIsoLevel(readLevel(scene.cache.json.get(KEY)));
  } catch (e) {
    console.error(`?level=${wanted}: ${(e as Error).message} Playing the test level instead.`);
  }
}
