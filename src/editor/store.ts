// Where levels live. Everything is kept in this browser as you work; a level can be saved as
// a file from every editor. The dev server can also write it straight into the game, and the Mac app has its own (desktop.ts).

import { fromIsoLevel, newPainterly, readLevel, writeLevel, writeSteps, type Level, type LevelFile } from '../world/levelFile';
import { readStamp, writeStamp, type Stamp } from './area';
import { isoRun } from '../world/isoRun';
import { finish, type Slices } from '../slices';
import type { Tag } from '../project/sync';
import { herePacker, type Packer } from '../project/packer';
import { bytesOf, letters, unpack } from '../../server/pack.ts';
import { isoTestLevel } from '../world/isoTestLevel';

export const slug = (name: string) => name.normalize('NFKD').replace(/ø/gi, 'o').replace(/æ/gi, 'ae').replace(/[^\w\s-]/g, '').trim().toLowerCase().replace(/[\s_-]+/g, '-') || 'level';

/** One line per row of terrain and per thing, so a changed level is easy to read in a diff. */
export function levelText(l: Level): string {
  const { things, ...rest } = writeLevel(l);
  const body = JSON.stringify({ ...rest, things: '@' }, null, 2);
  return body.replace('"@"', things.length ? `[\n${things.map((t) => '    ' + JSON.stringify(t)).join(',\n')}\n  ]` : '[]') + '\n';
}

/** Saves the level as a file, wherever the person wants it. The same in every editor, signed in or not. */
export const SAVE_FILE = 'Save a copy as a file';
export function saveFile(l: Level): string {
  const name = `${slug(l.name)}.json`;
  download(new Blob([levelText(l)], { type: 'application/json' }), name);
  return `The copy is called ${name}.`; // the app asks where to put it, a browser may not, and neither tells the page
}
export function download(file: Blob, name: string) {
  const a = document.createElement('a');
  (a.href = URL.createObjectURL(file)), (a.download = name), a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

export interface OtherPlace {
  name: string; about: string; button: string;
  /** Resolves to where it went, in words. */
  save(l: Level): Promise<string>;
}
export interface LevelStore {
  /** The levels being worked on, the areas saved to use again, and beside each level what ties it to the shared project. */
  onPacked?: () => void;
  load(): { levels: Level[]; open: number; stamps: Stamp[]; tags: (Tag | undefined)[] };
  save(levels: Level[], open: number, stamps: Stamp[], tags?: (Tag | undefined)[]): void;
  /** The same a little at a time. Nothing is kept until the last of it, and the levels must not change meanwhile. */
  saving(levels: Level[], open: number, stamps: Stamp[], tags?: (Tag | undefined)[]): Slices<void>;
  /** One more place this editor can put a level, for Settings. */
  readonly other?: OtherPlace;
  /** The text of a level file the person picks. Without it, the browser's own file chooser is used. */
  pick?(): Promise<string | undefined>;
}

const files = import.meta.glob<unknown>('/public/assets/levels/*.json', { import: 'default' });
/** The levels that come with the game, by file name. */
export const GAME_LEVELS = Object.keys(files).map((path) => path.match(/([^/]+)\.json$/)![1]);
export const gameLevel = async (file: string): Promise<Level> => {
  if (!GAME_LEVELS.includes(file)) throw new Error(`There is no level file called ${file}.`);
  return readLevel(await files[`/public/assets/levels/${file}.json`]());
};

const KEY = 'crazy-squad/editor';
/** A level that isn't open is kept packed. The open one is written as it is, so its last change is safe at once. */
interface PackedFile { packed: string }
const SHORT = 4000; // letters: below this there is little to win

export const sampleLevel = () => { const l = isoTestLevel(); return fromIsoLevel(l, isoRun(l.grid)); };

export class BrowserStore implements LevelStore {
  pick?: LevelStore['pick'];
  /** A level was packed: saving once more takes less room. */
  onPacked?: () => void;

  constructor(private readonly inGame: boolean, private readonly storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage, private readonly packer: Packer = herePacker) {}

  load() {
    const saved = this.storage.getItem(KEY);
    if (saved) {
      const data = JSON.parse(saved) as { levels: (LevelFile | PackedFile)[]; open: number; stamps?: LevelFile[]; shared?: (Tag | null)[] };
      const read = <F, T>(files: F[], how: (f: F) => T) => files.flatMap((f) => { try { return [how(f)]; } catch (e) { console.error('Skipped something saved:', e); return []; } });
      const both = read(data.levels, (f) => ({ level: this.opened(f), tag: data.shared?.[data.levels.indexOf(f)] ?? undefined })), levels = both.map((b) => b.level), stamps = read(data.stamps ?? [], readStamp);
      if (levels.length < data.levels.length || stamps.length < (data.stamps?.length ?? 0)) this.storage.setItem(`${KEY}/backup`, saved); // never lose what couldn't be read
      if (levels.length) return { levels, open: Math.max(0, Math.min(levels.length - 1, data.open | 0)), stamps, tags: both.map((b) => b.tag) };
    }
    return { levels: [newPainterly('My first level'), sampleLevel()], open: 0, stamps: [], tags: [undefined, undefined] };
  }

  /** Reads a saved level, and remembers its packed form: it need not be packed again until it changes. */
  private opened(f: LevelFile | PackedFile): Level {
    if (!f || !('packed' in f)) return readLevel(f);
    const l = readLevel(JSON.parse(unpack(bytesOf(f.packed))));
    this.texts.set(l, JSON.stringify({ packed: f.packed }));
    return l;
  }

  private readonly texts = new WeakMap<Level, string>();
  /** Only the open level changes, so the others keep the text they had. */
  private *textOf(l: Level, open: boolean): Slices<string> {
    const text = (open ? undefined : this.texts.get(l)) ?? JSON.stringify(yield* writeSteps(l));
    if (open) this.texts.delete(l); else if (!this.texts.has(l)) this.texts.set(l, text), void this.shrink(l, text);
    return text;
  }
  private async shrink(l: Level, text: string) {
    if (text.length < SHORT) return;
    try {
      const packed = letters(await this.packer.pack(text));
      if (this.texts.get(l) === text) this.texts.set(l, JSON.stringify({ packed })), this.onPacked?.(); // unless it was opened meanwhile
    } catch (e) { console.warn('A level is saved as it is:', e); }
  }

  save(levels: Level[], open: number, stamps: Stamp[], tags: (Tag | undefined)[] = []) { finish(this.saving(levels, open, stamps, tags)); }
  *saving(levels: Level[], open: number, stamps: Stamp[], tags: (Tag | undefined)[] = []): Slices<void> {
    const texts: string[] = [];
    for (const [i, l] of levels.entries()) texts.push(yield* this.textOf(l, i === open)), yield;
    const all = texts.join();
    this.storage.setItem(KEY, `{"levels":[${all}],${JSON.stringify({ open, ...(stamps.length ? { stamps: stamps.map(writeStamp) } : {}), ...(tags.some(Boolean) ? { shared: levels.map((_, i) => tags[i] ?? null) } : {}) }).slice(1)}`);
  }

  get other(): OtherPlace | undefined {
    return this.inGame ? { name: 'The game on this computer', about: 'Writes the open level into public/assets/levels', button: 'Save into the game', save: intoGame } : undefined;
  }
}

async function intoGame(l: Level) {
  const name = `${slug(l.name)}.json`, res = await fetch(`/__levels/${name}`, { method: 'PUT', body: levelText(l), headers: { 'Content-Type': 'application/json' } });
  if (!res.ok) throw new Error(await res.text() || 'The game folder could not be written.');
  return `Saved as public/assets/levels/${name}.`;
}
