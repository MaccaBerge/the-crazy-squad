// Undo and redo in the art library's window. No screen, so it has tests. It looks at everything that can be changed there
// before and after each thing that is done, and keeps only what became different. artDialog.ts puts it back.

import { cardText, type Card } from '../library/card';
import type { Back, New } from './library';

/** Everything that can be undone. */
export interface Snap {
  inbox: Map<string, Back>;
  /** What is changed on those in the library, and not saved. */
  edits: Map<string, Card>;
  shelf: Map<string, Card>;
  /** The change that waits for those that are chosen. */
  bulk: string;
}
export type Change<T> = readonly [id: string, was: T | undefined, is: T | undefined];
/** Where in the window it was done, so that undo leads there. */
export interface Place { tab: 'new' | 'library'; at?: string; chosen?: ReadonlySet<string> }
export interface Step {
  inbox: Change<Back>[];
  edits: Change<Card>[];
  shelf: Change<Card>[];
  bulk?: readonly [was: string, is: string];
  /** The older drawings that new ones took the place of. */
  pictures: ReadonlyMap<string, Uint8Array<ArrayBuffer>>;
  from: Place;
  to: Place;
}

export const waits = (n: New): Back => ({ stem: n.stem, folder: n.folder, sure: n.sure, seen: n.seen, png: n.png, pixels: n.pixels, mark: n.mark, text: JSON.stringify(n.draft) });
/** The same asset, whatever its number of changes. */
export const alike = (a?: Card, b?: Card) => a === b || (!!a && !!b && cardText({ ...a, rev: 0 }) === cardText({ ...b, rev: 0 }));
const still = (a?: Back, b?: Back) => a === b || (!!a && !!b && a.text === b.text && a.png === b.png && !!a.sure === !!b.sure && `${a.seen ?? ''}` === `${b.seen ?? ''}`);

function between<T>(was: Map<string, T>, is: Map<string, T>, same: (a?: T, b?: T) => boolean): Change<T>[] {
  return [...new Set([...was.keys(), ...is.keys()])].filter((k) => !same(was.get(k), is.get(k))).map((k) => [k, was.get(k), is.get(k)]);
}
const MOST = 100;

export class ArtHistory {
  private base: Snap;
  private readonly past: Step[] = [];
  private future: Step[] = [];
  constructor(private readonly look: () => Snap) { this.base = look(); }

  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }

  /** Something was done: what became different is one step. */
  mark(from: Place, to: Place, pictures: Step['pictures'] = new Map()) {
    const was = this.base, is = (this.base = this.look());
    const step: Step = { inbox: between(was.inbox, is.inbox, still), edits: between(was.edits, is.edits, alike), shelf: between(was.shelf, is.shelf, alike), bulk: was.bulk === is.bulk ? undefined : [was.bulk, is.bulk], pictures, from, to };
    if (!step.inbox.length && !step.edits.length && !step.shelf.length && !step.bulk) return;
    this.past.push(step), (this.future = []);
    if (this.past.length > MOST) this.past.shift();
  }
  /** Something changed that nobody did here, such as art that came in. It is no step of its own, nor a part of the next. */
  sync() { this.base = this.look(); }

  peek = (way: 'undo' | 'redo') => (way === 'undo' ? this.past : this.future).at(-1);
  /** The next step can't be taken any more. Those behind it may still be. */
  forget(way: 'undo' | 'redo') { (way === 'undo' ? this.past : this.future).pop(); }
  take(way: 'undo' | 'redo'): Step | undefined {
    const step = (way === 'undo' ? this.past : this.future).pop();
    if (step) (way === 'undo' ? this.future : this.past).push(step);
    return step;
  }
  /** What came back to the inbox can have a new key there. */
  rename(keys: ReadonlyMap<string, string>) {
    const key = (k: string) => keys.get(k) ?? k, place = (p: Place): Place => ({ ...p, at: p.at && key(p.at), chosen: p.chosen && new Set([...p.chosen].map(key)) });
    for (const s of [...this.past, ...this.future]) (s.inbox = s.inbox.map(([k, a, b]) => [key(k), a, b])), (s.from = place(s.from)), (s.to = place(s.to));
  }
}
