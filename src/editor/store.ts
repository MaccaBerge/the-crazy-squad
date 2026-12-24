// Where levels live. Everything is kept in this browser as you work; a finished level becomes a file, written straight
// into the game when the editor runs from the dev server, downloaded otherwise. The Mac app has its own (desktop.ts).

import { fromIsoLevel, newPainterly, readLevel, writeLevel, type Level, type LevelFile } from '../world/levelFile';
import { readStamp, writeStamp, type Stamp } from './area';
import { isoRun } from '../world/isoRun';
import type { Tag } from '../project/sync';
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

export const sampleLevel = () => { const l = isoTestLevel(); return fromIsoLevel(l, isoRun(l.grid)); };

export class BrowserStore implements LevelStore {
  pick?: LevelStore['pick'];

  constructor(private readonly inGame: boolean, private readonly storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage) {}

  load() {
    const saved = this.storage.getItem(KEY);
    if (saved) {
      const data = JSON.parse(saved) as { levels: LevelFile[]; open: number; stamps?: LevelFile[]; shared?: (Tag | null)[] };
      const read = <T>(files: LevelFile[], how: (f: LevelFile) => T) => files.flatMap((f) => { try { return [how(f)]; } catch (e) { console.error('Skipped something saved:', e); return []; } });
      const both = read(data.levels, (f) => ({ level: readLevel(f), tag: data.shared?.[data.levels.indexOf(f)] ?? undefined })), levels = both.map((b) => b.level), stamps = read(data.stamps ?? [], readStamp);
      if (levels.length < data.levels.length || stamps.length < (data.stamps?.length ?? 0)) this.storage.setItem(`${KEY}/backup`, saved); // never lose what couldn't be read
      if (levels.length) return { levels, open: Math.max(0, Math.min(levels.length - 1, data.open | 0)), stamps, tags: both.map((b) => b.tag) };
    }
    return { levels: [newPainterly('My first level'), sampleLevel()], open: 0, stamps: [], tags: [undefined, undefined] };
  }

  private readonly texts = new WeakMap<Level, string>();
  /** Only the open level changes, so the others keep the text they had. */
  private textOf(l: Level, open: boolean): string {
    const text = (open ? undefined : this.texts.get(l)) ?? JSON.stringify(writeLevel(l));
    if (open) this.texts.delete(l); else this.texts.set(l, text);
    return text;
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
