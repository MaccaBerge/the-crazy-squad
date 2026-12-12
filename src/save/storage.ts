// Progress and settings in localStorage (game flow blueprint §5): versioned from day one, a backup of the last good
// save, and every read and write guarded, so a blocked or broken storage only means the game doesn't remember.
import { LEVELS, levelById } from '../levels';

export type SaveV1 = {
  version: 1;
  completed: Record<string, { bestTime: number; collectibles: string[] }>;
  unlocked: string[];
  story: Record<string, true>; // story moments already seen
  playTime: number;
};
export type Shake = 'full' | 'reduced' | 'off';
export type SettingsV1 = { version: 1; shake: Shake; music: number; sfx: number }; // volumes in 0–10 steps

const SAVE = 'crazy-squad/save', BACKUP = 'crazy-squad/save.bak', SETTINGS = 'crazy-squad/settings';
export const SHAKES: Shake[] = ['full', 'reduced', 'off'];
export const defaultSettings = (): SettingsV1 => ({ version: 1, shake: 'full', music: 7, sfx: 8 });
export const newSave = (first: string): SaveV1 => ({ version: 1, completed: {}, unlocked: [first], story: {}, playTime: 0 });

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const store = (): Store | undefined => {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined; // blocked (some private windows)
  }
};

const read = (s: Store | undefined, key: string): unknown => {
  try {
    const raw = s?.getItem(key);
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
};

/** Older save shapes upgrade here, one step per version (v1 → v2 → …). Only v1 exists so far. */
function migrate(data: unknown): unknown {
  return data;
}

/** The save if it has the v1 shape, with levels that no longer exist dropped; otherwise undefined. */
export function validate(data: unknown): SaveV1 | undefined {
  const d = data as Partial<SaveV1> | undefined;
  if (!d || d.version !== 1 || !Array.isArray(d.unlocked) || typeof d.completed !== 'object' || !d.completed) return undefined;
  const known = (id: string) => !!levelById(id);
  return {
    version: 1,
    completed: Object.fromEntries(Object.entries(d.completed).filter(([id]) => known(id))),
    // Plus the level after each completed one: saves from before a level was added didn't unlock it.
    unlocked: [...new Set([...d.unlocked.filter((id) => typeof id === 'string' && known(id)), ...LEVELS.filter((_, i) => i > 0 && LEVELS[i - 1].id in d.completed!).map((l) => l.id)])],
    story: typeof d.story === 'object' && d.story ? d.story : {},
    playTime: typeof d.playTime === 'number' ? d.playTime : 0,
  };
}

/** The saved progress, falling back to the backup if the main save is broken; undefined if there's none. */
export function loadSave(s = store()): SaveV1 | undefined {
  return validate(migrate(read(s, SAVE))) ?? validate(migrate(read(s, BACKUP)));
}

/**
 * Progress after finishing level `id` in `time` s: best time kept, `next` unlocked, collectibles `found` added, the time added to play time.
 * Returns the best time. shortcut: play time only counts finished runs; count quit runs too if it's ever shown.
 */
export function completeLevel(save: SaveV1, id: string, time: number, next?: string, found: string[] = []) {
  const old = save.completed[id];
  const best = Math.min(time, old?.bestTime ?? Infinity);
  save.completed[id] = { bestTime: best, collectibles: [...new Set([...(old?.collectibles ?? []), ...found])] }; // found in any finished run
  if (next && !save.unlocked.includes(next)) save.unlocked.push(next);
  save.playTime += time;
  return best;
}

/** Writes progress, keeping the previous save as the backup. Returns false if storage refused it. */
export function writeSave(save: SaveV1, s = store()) {
  try {
    const old = read(s, SAVE);
    if (validate(migrate(old))) s!.setItem(BACKUP, JSON.stringify(old)); // never back up a broken save over a good backup
    s!.setItem(SAVE, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

export function loadSettings(s = store()): SettingsV1 {
  const d = read(s, SETTINGS) as Partial<SettingsV1> | undefined, def = defaultSettings();
  if (d?.version !== 1) return def;
  // Each setting on its own: one bad or missing value (saved before volumes existed) doesn't reset the others.
  const vol = (v: unknown, or: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 10 ? (v as number) : or);
  return { version: 1, shake: SHAKES.includes(d.shake as Shake) ? (d.shake as Shake) : def.shake, music: vol(d.music, def.music), sfx: vol(d.sfx, def.sfx) };
}

export function writeSettings(settings: SettingsV1, s = store()) {
  try {
    s!.setItem(SETTINGS, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}

/** The settings in use, loaded once at start and changed by the Settings screen. */
export const settings = loadSettings();
