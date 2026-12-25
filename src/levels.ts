// The levels, in route order (game flow blueprint §3). Adding a level = a Tiled map or a level file, plus one entry here.
// Level files that have no entry are still playable: level select lists them after the route.
import { usedIn } from './library/pictures';
import { readLevel, type Level } from './world/levelFile';

export type LevelDef = {
  id: string;
  name: string;
  music?: string; // a track in src/audio/sounds/music/, looping while the level plays. Goes before the one in the level's file
} & (
  | { map: string; file?: undefined } // map key: public/assets/maps/<map>.tmj
  | { file: string; map?: undefined } // from the level editor: public/assets/levels/<file>.json
);

export const LEVELS: LevelDef[] = [
  { id: 'twilight-crossing', file: 'twilight-crossing', name: 'Twilight Crossing' }, // New game starts here
  { id: 'backyard', map: 'backyard', name: 'The Backyard' },
  { id: 'logging-yard', map: 'logging-yard', name: 'Logging Yard' },
  { id: 'test', map: 'test', name: 'Test Yard' }, // last, not gone: taking an id away drops it from saves
];

const files = Object.fromEntries(
  Object.entries(import.meta.glob<unknown>('/public/assets/levels/*.json', { eager: true, import: 'default' }))
    .map(([path, data]) => [path.match(/([^/]+)\.json$/)![1], data]),
);

/** The assets from the library that these levels have. */
export const LIBRARY_USED = usedIn(Object.values(files));

/** A fresh copy of the level in public/assets/levels/<file>.json. Throws, in plain words, when it isn't there or is broken. */
export function levelFile(file: string): Level {
  if (!Object.hasOwn(files, file)) throw new Error(`There is no level file called ${file}.`);
  return readLevel(files[file]);
}

/** Levels from the editor that have no place on the route. They are always open and unlock nothing. */
export function offRoute(names: string[], route: LevelDef[], read: (file: string) => Level): LevelDef[] {
  return names.filter((file) => !route.some((l) => l.file === file)).flatMap((file) => {
    try {
      return [{ id: `made:${file}`, file, name: read(file).name }];
    } catch (e) {
      console.error(`public/assets/levels/${file}.json is left out: ${(e as Error).message}`);
      return [];
    }
  });
}
export const MADE = offRoute(Object.keys(files), LEVELS, levelFile);

export const levelById = (id: string) => [...LEVELS, ...MADE].find((l) => l.id === id);

/** The level that finishing this one unlocks. */
export function nextLevel(l: LevelDef): LevelDef | undefined {
  const i = LEVELS.indexOf(l);
  return i < 0 ? undefined : LEVELS[i + 1];
}
