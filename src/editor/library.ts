// The asset library as the editor works with it: what waits in the inbox, what is in the library, and the way from one to the
// other. The window for it is artDialog.ts. The checks are the same as those outside the app (library/picture.ts).

import { FLORA } from '../world/painterly/pack';
import { cardText, isLib, libId, readCard, type Card } from '../library/card';
import { decode, encode, parcelsOf, type Parcel } from '../library/intake';
import { isAhead, keep, keptAll, unwait, use, useMine, wait, waitingAll, type Seen, type Waiting } from '../library/mine';
import { boundsOf, gist, guess, inspect, markOf, matchColours, type Other, type Pixels, type Remark, unseen } from '../library/picture';
import { pictureOf } from '../library/pictures';
import { zip } from '../library/zip';
import type { ArtFolder } from './desktop';

export interface New {
  key: string;
  stem: string;
  folder?: string; // where it is in the inbox folder, when it lies there
  raw?: Uint8Array<ArrayBuffer>; // the picture as it came
  png?: Uint8Array<ArrayBuffer>;
  pixels?: Pixels;
  mark?: string; // what the picture looks like, to tell when one comes twice
  came: string; // the description as it came, or nothing
  /** The description as it is now, with everything filled in as far as it is known. */
  draft: Record<string, unknown>;
  broken?: string; // a description that can't be read at all
  card?: Card; // only when the description is right
  remarks: Remark[];
  sure?: boolean; // whoever builds has seen that it takes the place of an older one
  seen?: string[]; // remarks that were dismissed (gist)
  hidden?: number; // how many of them there are now
}
/** One of the inbox as it was, to put it back. */
export type Back = Pick<New, 'stem' | 'folder' | 'sure' | 'seen' | 'png' | 'pixels' | 'mark'> & { text: string };
/** Whether it waits for someone to say that it takes the place of an older one. */
export const asksSame = (n: New) => n.remarks.some((r) => r.fix === 'same');
export const ready = (n: New) => !!n.card && !n.remarks.some((r) => r.stops);

const bytesOf = async (url: string) => { const r = await fetch(url); if (!r.ok) throw new Error('Its picture could not be found.'); return new Uint8Array(await r.arrayBuffer()); };

export class Library {
  inbox: New[] = [];
  /** The name of the art folder, in the Mac app. */
  folder?: string;
  private others: Other[] = [];
  private readonly known = new Map<string, { url: string; mark: string; mirrored: string }>();
  private busy?: Promise<void>;
  private again = false;
  /** How many the last look put away, as the library has them already. */
  had = 0;

  /** `changed`: the inbox or the library is not what it was. */
  constructor(private readonly changed: () => void, private readonly art?: ArtFolder) {}

  /** What is in the library now, by name. */
  get shelf(): Card[] { return [...FLORA.values()].flatMap((a) => (isLib(a.id) && a.card && !a.card.id.startsWith(TRYING) ? [a.card] : [])).sort((a, b) => a.name.localeCompare(b.name)); }
  /** Not in the game yet: only on this computer. */
  get ahead(): Card[] { return this.shelf.filter(isAhead); }
  cardOf = (id: string) => FLORA.get(libId(id))?.card;

  async start() {
    if (this.art) {
      this.folder = await this.art.folder().catch(() => undefined);
      this.art.watch(() => void this.look());
      if (this.folder) await this.fromFolder();
    }
    await this.look();
  }
  async choose() {
    this.folder = (await this.art?.choose()) ?? this.folder;
    if (this.folder) await this.fromFolder(), await this.look();
  }
  get canChoose() { return !!this.art; }
  /** The library folder may know more than this browser does, such as after a new app was installed. */
  private async fromFolder() {
    const mine = new Map((await keptAll()).map((k) => [k.id, readCard(JSON.parse(k.text)).card?.rev ?? 0]));
    let found = false;
    for (const p of await this.art!.read('library')) {
      let data: unknown;
      try { data = JSON.parse(p.text ?? ''); } catch { continue; }
      const { card } = readCard(data);
      if (card && p.png && card.id === p.stem && isAhead(card) && card.rev > (mine.get(card.id) ?? 0)) await keep({ id: card.id, text: p.text!, png: p.png }), (found = true);
    }
    if (found) await useMine();
  }

  /** Reads the inbox again. One at a time: a new look waits for the one that is going on. */
  look(): Promise<void> {
    if (this.busy) return (this.again = true), this.busy;
    return (this.busy = (async () => { do (this.again = false), await this.read(); while (this.again); })().finally(() => { this.busy = undefined; }));
  }
  private async read() {
    const saved = (await waitingAll().catch(() => [])).sort((a, b) => a.at - b.at), there = this.folder ? await this.art!.read('inbox').catch(() => []) : [], old = new Map(this.inbox.map((n) => [n.key, n])), next: (New | Promise<New>)[] = [], gone: string[] = [];
    await this.marks();
    for (const p of there) {
      const key = `folder:${p.name}`, note = saved.find((w) => w.key === key), was = old.get(key);
      if (was && was.came === (p.text ?? '') && same(was.raw, p.png)) next.push(was);
      else { const known = note && note.was === (p.text ?? '') ? note : { text: p.text, seen: undefined }; next.push(this.open({ key, stem: p.stem, png: p.png, folder: p.name, came: p.text ?? '' }, known.text, known.seen)); }
    }
    for (const w of saved) {
      if (w.key.startsWith('folder:')) { if (this.folder && !there.some((p) => `folder:${p.name}` === w.key)) gone.push(w.key); continue; }
      next.push(old.get(w.key) ?? this.open({ key: w.key, stem: w.stem, png: w.png, came: w.text ?? '' }, w.text, w.seen));
    }
    if (gone.length) await unwait(...gone);
    // A picture the library has under the same id is a copy that was left over, such as in the folder after its ZIP was dragged in.
    const all = await Promise.all(next), known = all.filter((n) => { const o = this.others.find((o) => o.id === n.draft.id); return !!n.mark && o?.mark === n.mark && !this.cardOf(o.id)?.retired; });
    await this.away(known), (this.had = known.length);
    this.inbox = all.filter((n) => !known.includes(n)).sort((a, b) => a.stem.localeCompare(b.stem));
    for (const n of this.inbox) this.check(n);
    this.changed();
  }
  private async open(n: Pick<New, 'key' | 'stem' | 'png' | 'folder' | 'came'>, text?: string, seen?: Seen): Promise<New> {
    const pixels = n.png && (await decode(n.png)), made: New = { ...n, raw: n.png, pixels, mark: pixels && markOf(pixels), draft: {}, remarks: [] };
    if (text !== undefined) try { const d = JSON.parse(text); if (d && typeof d === 'object' && !Array.isArray(d)) made.draft = d; else made.broken = text; } catch { made.broken = text; }
    if (seen && seen.mark === made.mark) made.seen = seen.notes; // another picture is looked at from the start
    if (pixels && (text === undefined || made.broken !== undefined)) made.draft = guessed(n.stem, pixels);
    return made;
  }
  /** What the pictures in the library look like, to tell when one comes twice. */
  private async marks() {
    this.others = await Promise.all(this.shelf.map(async ({ id, name }) => {
      const url = pictureOf(libId(id)), known = this.known.get(id);
      if (known?.url === url) return { id, name, ...known };
      const px = await bytesOf(url).then(decode).catch(() => undefined), it = { url, mark: px ? markOf(px) : '', mirrored: px ? markOf(px, true) : '' };
      this.known.set(id, it);
      return { id, name, ...it };
    }));
  }

  /** Looks at one again. */
  check(n: New) {
    const id = typeof n.draft.id === 'string' ? n.draft.id : n.stem, waiting = this.inbox.filter((o) => o !== n && o.pixels && this.inbox.indexOf(o) < this.inbox.indexOf(n)).map((o): Other => ({ id: `${o.key}`, name: String(o.draft.name ?? o.stem), mark: o.mark! }));
    const { card, remarks } = inspect(id, JSON.stringify(n.draft), n.pixels, [...this.others, ...waiting]);
    (n.card = card), (n.remarks = remarks);
    if (!n.draft.group) n.remarks = n.remarks.map((r) => (r.text.startsWith('"group"') ? { ...r, text: 'Choose what kind of thing it is.' } : r));
    if (n.came && id !== n.stem) n.remarks.push({ text: `The files were called “${n.stem.slice(0, 48)}”. In the library they get the id as their name.`, stops: false });
    if (n.broken !== undefined) n.remarks.push({ text: 'Its description could not be read, so this one is a guess. Look it over.', stops: false });
    if (this.inbox.some((o) => o !== n && o.draft.id === id)) n.remarks.push({ text: 'Another one in the inbox has the same id.', stops: true });
    const { of } = n.draft;
    if (typeof of === 'string' && !this.cardOf(of) && !this.inbox.some((o) => o.draft.id === of)) n.remarks.push({ text: `It says that it is another look of “${of.slice(0, 48)}”, which is not here. Until that comes, it is an asset of its own.`, stops: false });
    const { back } = n.draft, front = typeof back === 'string' ? this.cardOf(back) ?? this.inbox.find((o) => o.draft.id === back)?.card : undefined;
    if (typeof back === 'string' && !front && !this.inbox.some((o) => o.draft.id === back)) n.remarks.push({ text: `It says that it shows “${back.slice(0, 48)}” from behind, which is not here. Until that comes, it is an asset of its own.`, stops: false });
    if (front?.back) n.remarks.push({ text: `“${front.name}” is itself seen from behind. "back" must name the one seen from the front.`, stops: true });
    if (front && card && front.blocks.join() !== card.blocks.join()) n.remarks.push({ text: `It blocks ${card.blocks.join(' × ')} tiles, and “${front.name}” blocks ${front.blocks.join(' × ')}. Seen from behind it stands on the same ground.`, stops: false });
    const then = (n.draft.action as { then?: unknown } | undefined)?.then;
    if (typeof then === 'string' && !this.cardOf(then) && !this.inbox.some((o) => o.draft.id === then)) n.remarks.push({ text: `It says that it turns into “${then.slice(0, 48)}”, which is not here. Until that comes, it turns into nothing.`, stops: false });
    const there = this.cardOf(id);
    if (there && !n.sure) n.remarks.push({ text: `“${there.name}” in the library has this id. Say below if this is a new drawing of it.`, stops: true, fix: 'same' });
    const left = unseen(n.remarks, n.seen);
    (n.hidden = n.remarks.length - left.length), (n.remarks = left);
  }
  /** What there is to look at was seen, and is fine: all of it, or one remark. `back` shows it again. */
  async dismiss(list: readonly New[], { one, back = false }: { one?: string; back?: boolean } = {}) {
    for (const n of list) n.seen = back ? undefined : [...new Set([...(n.seen ?? []), ...n.remarks.filter((r) => !r.stops && (one === undefined || r.text === one)).map(gist)])];
    for (const n of list) this.check(n);
    if (list.length) await wait(...list.map((n) => this.note(n)));
  }

  /** Changes something in the description. */
  async set(n: New, change: Record<string, unknown>) {
    if (typeof change.id === 'string' && change.id !== n.draft.id) n.sure = false;
    for (const [k, v] of Object.entries(change)) if (v === undefined) delete n.draft[k]; else n.draft[k] = v;
    for (const o of this.inbox) this.check(o);
    await this.save(n);
  }
  /** Changes many. They are looked at once, when all are changed. */
  async setAll(list: readonly (readonly [New, Record<string, unknown>])[]) {
    for (const [n, change] of list) for (const [k, v] of Object.entries(change)) if (v === undefined) delete n.draft[k]; else n.draft[k] = v;
    for (const o of this.inbox) this.check(o);
    await wait(...list.map(([n]) => this.note(n)));
  }
  private async save(n: New) { await wait(this.note(n)); }
  private note(n: New): Waiting {
    const text = JSON.stringify(n.draft, null, 2), seen = n.seen?.length ? { mark: n.mark, notes: n.seen } : undefined;
    return n.folder !== undefined ? { key: n.key, stem: n.stem, text, seen, was: n.came, at: 0 } : { key: n.key, stem: n.stem, text, seen, png: n.png, at: +n.key.split(':')[1] || 0 };
  }
  /** Gives every pixel the nearest of the 64 colours. */
  async recolour(n: New) {
    if (!n.pixels) return;
    (n.pixels = matchColours(n.pixels)), (n.mark = markOf(n.pixels)), (n.png = await encode(n.pixels));
    this.check(n);
    if (n.folder === undefined) await this.save(n);
  }

  /** Art that was dropped on the editor. Returns how many came in. */
  async bring(files: readonly File[]): Promise<number> {
    const parcels: Parcel[] = await parcelsOf(await Promise.all(files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })))), at = Date.now();
    if (parcels.length > 500) throw new Error('That is more than 500 at once. Bring them in smaller parts.');
    if (!parcels.length) return 0;
    // One that was put right comes again under the same name, and takes the place of the first try.
    const tried = this.inbox.filter((n) => n.folder === undefined && parcels.some((p) => p.stem === n.stem)).map((n) => n.key);
    await wait(...parcels.map((p, i) => ({ ...p, key: `in:${at + i}:${p.stem}`, at: at + i })));
    if (tried.length) await unwait(...tried);
    await this.look();
    return parcels.length;
  }
  /** Takes it out of the inbox. In the art folder it moves to "done". */
  async drop(list: readonly New[]) {
    await this.away(list);
    this.inbox = this.inbox.filter((n) => !list.includes(n));
    await this.look();
  }

  private async away(list: readonly New[]) {
    const names = list.flatMap((n) => (n.folder !== undefined ? [n.folder] : []));
    if (names.length) await this.art!.done([...new Set(names)]);
    if (list.length) await unwait(...list.map((n) => n.key));
  }

  private async put(card: Card, png: Uint8Array<ArrayBuffer>) {
    const text = cardText(card);
    if (this.folder) await this.art!.keep(card.id, text, png); // the folder first: that is where the game gets it from
    await keep({ id: card.id, text, png });
    use(card, png);
  }
  /** Puts what was taken out in the inbox again. What lay in the folder stays in "done" there. Returns the keys that are new. */
  async giveBack(list: readonly (readonly [string, Back])[]): Promise<Map<string, string>> {
    const at = Date.now(), keys = new Map(list.map(([key, w], i) => [key, w.folder === undefined ? key : `in:${at + i}:${w.stem}`]));
    await wait(...list.map(([key, w]) => ({ key: keys.get(key)!, stem: w.stem, text: w.text, seen: w.seen && { mark: w.mark, notes: w.seen }, png: w.png, at: +keys.get(key)!.split(':')[1] || at })));
    await this.look();
    for (const [key, w] of list) { const n = this.inbox.find((o) => o.key === keys.get(key)); if (n) n.sure = w.sure; }
    for (const n of this.inbox) this.check(n);
    return keys;
  }
  /** Gives those that still wait the description and the picture they had. */
  async setBack(list: readonly (readonly [string, Back])[]) {
    const done = list.flatMap(([key, w]) => { const n = this.inbox.find((o) => o.key === key); return n ? [Object.assign(n, { draft: JSON.parse(w.text), sure: w.sure, seen: w.seen, png: w.png, pixels: w.pixels, mark: w.mark }) as New] : []; });
    for (const n of this.inbox) this.check(n);
    if (done.length) await wait(...done.map((n) => this.note(n)));
  }
  /** Makes those in the library what they were. One that was not there is put away: nothing is ever deleted. */
  async restore(list: readonly { id: string; card?: Card; png?: Uint8Array<ArrayBuffer> }[]) {
    for (const { id, card, png } of list) {
      const old = this.cardOf(id);
      if (old) await this.put({ ...(card ?? { ...old, retired: true }), rev: old.rev + 1 }, png ?? await bytesOf(pictureOf(libId(id))));
    }
  }
  /** The drawings that the last ones to come in took the place of. */
  replaced = new Map<string, Uint8Array<ArrayBuffer>>();
  /** Puts them in the library. Those that aren't ready stay. */
  async add(list: readonly New[]): Promise<Card[]> {
    const done: New[] = [], cards: Card[] = [];
    this.replaced = new Map();
    for (const n of list) {
      this.check(n); // one that was added just now may have the same id or picture
      if (!ready(n)) continue;
      const card: Card = { ...n.card!, rev: (this.cardOf(n.card!.id)?.rev ?? 0) + 1, retired: false, shows: boundsOf(n.pixels!, n.card!.frame[0]) };
      if (this.cardOf(card.id)) this.replaced.set(card.id, await bytesOf(pictureOf(libId(card.id))));
      await this.put(card, n.png!);
      done.push(n), cards.push(card);
      this.others.push({ id: card.id, name: card.name, mark: markOf(n.pixels!), mirrored: markOf(n.pixels!, true) });
    }
    if (done.length) await this.drop(done);
    return cards;
  }
  /** Takes in one that was approved on another computer, as it is. */
  async take(id: string, text: string, png: Uint8Array<ArrayBuffer>) {
    const { card, wrong } = readCard(JSON.parse(text));
    if (!card || card.id !== id || !(await decode(png))) throw new Error(wrong[0] ?? 'It is not whole.');
    if (this.folder) await this.art!.keep(id, text, png);
    await keep({ id, text, png });
    use(card, png);
  }
  /** What was approved, and is not in the game yet. */
  mine = async () => (await keptAll()).flatMap(({ id, text, png }) => { const { card } = readCard(JSON.parse(text)); return card && isAhead(card) ? [{ id, rev: card.rev, text, png }] : []; });
  /** Changes one that is in the library already. Its id never changes. */
  async change(id: string, change: Partial<Card>): Promise<string | undefined> { return (await this.changeAll([[id, change]])).get(id); }
  /** Changes many. Returns what is wrong with those that could not be. */
  async changeAll(list: readonly (readonly [string, Partial<Card>])[]): Promise<Map<string, string>> {
    const no = new Map<string, string>();
    for (const [id, change] of list) {
      const old = this.cardOf(id);
      if (!old) continue;
      const { card, wrong } = readCard({ ...old, ...change, id, rev: old.rev + 1 });
      if (card) await this.put(card, await bytesOf(pictureOf(libId(id)))); else no.set(id, wrong[0]);
    }
    this.changed();
    return no;
  }
  /** An asset as its two files. */
  files = async (c: Card) => ({ text: cardText(c), png: await bytesOf(pictureOf(libId(c.id))) });
  /** What is only on this computer, as one ZIP file. */
  async pack(): Promise<Uint8Array<ArrayBuffer>> {
    return zip((await Promise.all(this.ahead.map(async (c) => [{ name: `${c.id}/${c.id}.png`, bytes: await bytesOf(pictureOf(libId(c.id))) }, { name: `${c.id}/${c.id}.json`, bytes: new TextEncoder().encode(cardText(c)) as Uint8Array<ArrayBuffer> }]))).flat());
  }
}
/** The name something has while it is only being looked at. */
export const TRYING = 'trying-it-out';
const guessed = (stem: string, p: Pixels): Record<string, unknown> => { const { rev, retired, frames, speed, sways, lies, cover, on, mirror, words, ...d } = guess(stem, p); return { ...d, group: undefined }; };
const same = (a?: Uint8Array, b?: Uint8Array) => a === b || (!!a && !!b && a.length === b.length && a.every((v, i) => v === b[i]));
