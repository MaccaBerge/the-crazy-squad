// Where levels live. Everything is kept in this browser as you work; a finished level becomes a file, written straight
// into the game when the editor runs from the dev server, downloaded otherwise. The Mac app has its own (desktop.ts).

import { fromIsoLevel, newPainterly, readLevel, writeLevel, type Level, type LevelFile } from '../world/levelFile';
import { readStamp, writeStamp, type Stamp } from './area';
import { isoRun } from '../world/isoRun';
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

export interface LevelStore {
  /** The levels being worked on, the areas saved to use again, and beside each level what ties it to the shared project. */
  onPacked?: () => void;
  load(): { levels: Level[]; open: number; stamps: Stamp[]; tags: (Tag | undefined)[] };
  save(levels: Level[], open: number, stamps: Stamp[], tags?: (Tag | undefined)[]): void;
  /** Hands over a finished level. Resolves to where it went, in words. */
  deliver(l: Level): Promise<string>;
  readonly deliverLabel: string;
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
  private textOf(l: Level, open: boolean): string {
    const text = (open ? undefined : this.texts.get(l)) ?? JSON.stringify(writeLevel(l));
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

  save(levels: Level[], open: number, stamps: Stamp[], tags: (Tag | undefined)[] = []) {
    const all = levels.map((l, i) => this.textOf(l, i === open)).join();
    this.storage.setItem(KEY, `{"levels":[${all}],${JSON.stringify({ open, ...(stamps.length ? { stamps: stamps.map(writeStamp) } : {}), ...(tags.some(Boolean) ? { shared: levels.map((_, i) => tags[i] ?? null) } : {}) }).slice(1)}`);
  }

  get deliverLabel(): string { return this.inGame ? 'Save into the game' : 'Download level file'; }

  async deliver(l: Level) {
    const name = `${slug(l.name)}.json`, text = levelText(l);
    if (this.inGame) {
      const res = await fetch(`/__levels/${name}`, { method: 'PUT', body: text, headers: { 'Content-Type': 'application/json' } });
      if (!res.ok) throw new Error(await res.text() || 'The game folder could not be written.');
      return `Saved as public/assets/levels/${name}.`;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    return `Downloaded ${name}.`;
  }
}
