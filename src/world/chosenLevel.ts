// Which isometric level ?map=iso plays: &level=<name> is public/assets/levels/<name>.json, &level=draft the one open in the
// level editor, and without it the built-in test level.
import { levelFile } from '../levels';
import { DRAFT_KEY } from './draft';
import type { IsoLevel } from './isoTestLevel';
import { readLevel, toIsoLevel } from './levelFile';

/** The level that is open in the editor, as a file. */
export const draftFile = (): unknown => { try { return JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null'); } catch { return null; } };

/** A fresh copy each time: the game changes the level while it is played. */
export function chosenLevel(wanted = new URLSearchParams(location.search).get('level')): IsoLevel | undefined {
  if (!wanted) return;
  try {
    return toIsoLevel(wanted === 'draft' ? readLevel(draftFile()) : levelFile(wanted));
  } catch (e) {
    console.error(`?level=${wanted}: ${(e as Error).message} Playing the test level instead.`);
  }
}
