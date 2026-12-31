// Keeps the levels on this Mac and in the shared project the same. It works offline: a level remembers which version it was
// made from, and is sent when the project can be reached. No screen and no Level here, only text, so it is tested against
// the real service (server/together.test.mjs).

import type { ArtListed, LevelBody, Listed, Me, News, Report, Reports, Review } from '../../server/access.ts';
import { noFolders, stepped, stepsTo, type Folders, type FolderStep } from '../../server/folders.ts';
import type { Plan } from '../../server/plan.ts';
import { bytesOf as bytes, letters } from '../../server/pack.ts';
import type { PlanShelf } from '../plan/shelf.ts';
import { asked, Refused, type Link } from './link.ts';
import { herePacker, type Packer } from './packer.ts';

/** What ties a level here to one in the shared project. A level without one is only on this Mac. */
export interface Tag { id: string; /** The version it was made from. 0: not in the project yet. */ version: number; /** Changed here since then. */ changed?: boolean }

/** The folders as this Mac has them: `base` as the project last had them, and the steps taken here since. Without a project, only steps. */
export interface Tidied { base: Folders; turn: number; steps: FolderStep[] }
const MANY = 300;
export class FolderShelf {
  private shown?: Folders;
  constructor(public kept: Tidied = { base: noFolders(), turn: 0, steps: [] }) {}
  get now(): Folders { return (this.shown ??= stepped(this.kept.base, this.kept.steps)); }
  take(...steps: FolderStep[]) {
    const { base, turn } = this.kept, all = [...this.kept.steps, ...steps];
    this.shown = stepped(this.now, steps);
    this.kept = { base, turn, steps: !turn && !base.list.length && !base.loose.length && all.length > MANY ? stepsTo(this.shown) : all }; // nobody to send them to: they don't pile up
  }
  /** The project has these now, `sent` of the steps from here among them. */
  came(base: Folders, turn: number, sent: readonly FolderStep[] = []) { const gone = new Set(sent); this.kept = { base, turn, steps: this.kept.steps.filter((s) => !gone.has(s)) }, (this.shown = undefined); }
}

/** The levels in the editor. They are counted as the editor counts them. */
export interface Shelf {
  /** Beside each level, its tag. The editor adds and removes both together. */
  tags: (Tag | undefined)[];
  /** What a level that is only here is called in the folders. It keeps that name when it is shared. */
  idOf?(i: number): string;
  folders?: FolderShelf;
  plan?: PlanShelf;
  /** Sends the pictures and sounds in the plan that the project doesn't have. */
  planFiles?(p: Plan, ask: <T>(method: string, path: string, body?: object) => Promise<T>): Promise<void>;
  open(): number;
  read(i: number): { name: string; text: string };
  /** The same without holding up the page: a gigantic level takes a while. Undefined when it was taken away meanwhile. */
  readSlowly?(i: number): Promise<{ name: string; text: string } | undefined>;
  /** Puts another version in place. Throws if this editor can't read it. */
  write(i: number, text: string): void;
  /** Adds one at the end. Throws if this editor can't read it. */
  add(text: string, tag: Tag | undefined, name?: string): void;
  remove(i: number): void;
  /** In the middle of a stroke or a game: the open level is left alone until later. */
  busy(): boolean;
  /** Something is to be saved and shown. */
  changed(): void;
}

/** The art library here, as far as sharing it goes. */
export interface ArtShelf {
  /** What is approved here and not in the game yet. */
  mine(): Promise<{ id: string; rev: number; text: string; png: Uint8Array }[]>;
  /** The newest version there is here, the game's own counted too. 0: none. */
  rev(id: string): number;
  /** Takes it into the library. Throws if this editor can't read it. */
  take(id: string, text: string, png: Uint8Array<ArrayBuffer>): Promise<void>;
  /** Some came. */
  changed(): void;
}

export type State = 'out' | 'offline' | 'on';
export const newId = () => crypto.randomUUID();
/** As the service counts it (addArt). */
const sumOf = async (text: string, png: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${text}\n${png}`)))].map((n) => n.toString(16).padStart(2, '0')).join('');
/** A few at a time: there can be a hundred pictures. */
async function each<T>(list: readonly T[], work: (v: T) => Promise<void>) { const left = [...list]; await Promise.all([1, 2, 3, 4].map(async () => { for (let v = left.shift(); v !== undefined; v = left.shift()) await work(v); })); }

export class Shared {
  state: State = 'out';
  me?: Me;
  list: Listed[] = [];
  /** Levels made with a newer editor, by name. */
  unread: string[] = [];
  /** What happened that the person should know, until it is read. */
  news = '';
  private holds?: string; // the level that is ours to change, as the project last said
  private asked?: string; // the level it was asked about
  private taking = false;
  private running?: Promise<void>;
  private again = false;
  /** The art on its way, beside the levels: they don't wait for a hundred pictures. */
  arts?: Promise<void>;
  private packs = false; // the service takes packed levels
  private turn?: number;
  private tidied?: number; // the project's number for its folders
  private planned?: number; // and for its game plan
  private reported?: number; // and for its bugs and ideas
  /** The bugs and ideas, once they are here. */
  reports?: Reports;
  private artAt = ''; // the project's number for its art and whether this person may add to it, when it was last the same here
  private readonly strange = new Set<string>(); // art this editor can't read, or the project won't have

  constructor(private readonly link: Link, private readonly shelf: Shelf, private readonly art?: ArtShelf, private readonly packer: Packer = herePacker) {}

  get signedIn() { return this.state !== 'out'; }
  tag(i = this.shelf.open()) { return this.shelf.tags[i]; }
  listed(i = this.shelf.open()) { const id = this.tag(i)?.id; return this.list.find((l) => l.id === id); }

  /** Why the open level can't be changed now: someone else has it, or it is not this person's to change. */
  get closed(): { who?: string } | undefined {
    const t = this.tag(), l = this.listed();
    if (!this.signedIn || !t || !l) return;
    if (!l.mayEdit) return {};
    if (this.state === 'on' && l.editing && this.holds !== t.id) return { who: l.editing };
  }

  /** Who a change made here waits for: they have the level open, so it is sent when they are out of it. */
  waitsFor(i = this.shelf.open()): string | undefined { return this.state === 'on' && this.tag(i)?.changed ? this.listed(i)?.editing : undefined; }

  /** The level that is open was changed here. */
  touched() { const t = this.tag(); if (t) t.changed = true; }
  /** Puts a level that is only here in the shared project. */
  share(i: number) { if (!this.shelf.tags[i]) this.shelf.tags[i] = { id: this.shelf.idOf?.(i) ?? newId(), version: 0, changed: true }; }

  /** Whether this person may add to the library. Alone, or with a service from before this, anyone may. */
  get mayArt() { return this.me?.access.art !== false; }
  /** Art was approved here. */
  approvedArt() { this.artAt = ''; return this.now(); }

  signedInAs(me: Me) { (this.me = me), (this.state = 'offline'); }
  signedOut(news = '') { (this.state = 'out'), (this.me = undefined), (this.list = []), (this.reports = undefined), (this.holds = this.asked = undefined), (this.artAt = ''), (this.news = news); }

  /** Changes the open level even if someone else has it. */
  take() { this.taking = true; return this.now(); }

  /** Sends what is new here and fetches what is new there. Asked for while it runs, it runs once more after. */
  now(): Promise<void> {
    if (this.running) { this.again = true; return this.running; }
    return this.running = (async () => {
      do { this.again = false; await this.round(); } while (this.again && this.state === 'on');
    })().finally(() => { this.running = undefined; });
  }

  private async round() {
    if (this.state === 'out') return;
    try {
      await this.hold(); // first, so that a level that was free is ours before its changes are sent
      for (const t of [...this.shelf.tags]) if (t?.changed) await this.send(t);
      await this.fetch();
      await this.tidy();
      await this.plan();
      if (this.reported !== undefined && this.reported !== this.reports?.turn) try { this.reports = await this.get<Reports>('reports'); } catch (e) { console.warn('The bugs and ideas did not come:', e); } // a service from before them has none
      this.state = 'on';
      this.shareArt();
    } catch (e) {
      if (!(e instanceof Refused)) throw e;
      if (e.status === 401) this.signedOut('This Mac is signed out of the shared project. Your levels are still here.');
      else { this.state = 'offline'; if (e.status) console.warn(`The shared project: ${e.message}`); }
    }
    this.shelf.changed();
  }

  private async hold() {
    const open = this.tag()?.id, take = this.taking;
    this.taking = false;
    const news = await asked<News>(this.link.ask('POST', 'sync', { open, ...(take ? { take } : {}) }));
    (this.me = news.me), (this.list = news.levels), (this.turn = news.art), (this.tidied = news.folders), (this.planned = news.plan), (this.reported = news.reports), (this.packs = news.packs === true), (this.asked = open), (this.holds = news.yours ? open : undefined);
  }

  /** A level on its way: packed, if the service takes it so. */
  private async body(text: string): Promise<LevelBody> {
    if (this.packs) try { return { packed: letters(await this.packer.pack(text)) }; } catch (e) { console.warn('A level was sent as it is:', e); }
    return { text };
  }
  private textOf = async (l: LevelBody) => ('packed' in l ? this.packer.unpack(bytes(l.packed)) : l.text);
  /** An older version of a level. */
  async older(id: string, version: number) { return this.textOf(await this.get<LevelBody>(this.packs ? `levels/${id}/packed/${version}` : `levels/${id}/versions/${version}`)); }

  private at(t: Tag) { return this.shelf.tags.indexOf(t); }

  private async read(i: number) { return this.shelf.readSlowly ? this.shelf.readSlowly(i) : this.shelf.read(i); }
  private async send(t: Tag) {
    const i = this.at(t);
    if (i < 0 || (i === this.shelf.open() && this.shelf.busy())) return;
    const l = this.listed(i);
    if (l?.editing && l.mayEdit && l.version === t.version) return; // open elsewhere and not changed there: it waits, and isn't packed every time for nothing
    const was = await this.read(i);
    if (!was || this.at(t) < 0) return;
    const { name, text } = was;
    try {
      const { version } = await asked<{ version: number }>(this.link.ask('PUT', `levels/${t.id}`, { base: Math.max(0, t.version), name, ...await this.body(text) }));
      t.version = version;
      const j = this.at(t), now = j < 0 ? undefined : await this.read(j);
      if (!now) return;
      t.changed = now.text !== text || now.name !== name || undefined; // changed again while it was on its way
      if (!t.changed) delete t.changed;
      if (!this.list.some((l) => l.id === t.id)) this.again = true; // it is in the list now
    } catch (e) {
      if (!(e instanceof Refused)) throw e;
      if (e.status === 404 && t.version) { t.version = 0; this.again = true; } // the project was begun anew
      else if (e.held) return; // opened elsewhere a moment ago
      else if (e.status === 409 || e.status === 403) this.part(t, e.status === 403);
      else if (e.status === 413 || e.status === 400) this.news = `“${name}” was not sent. ${e.message}`;
      else throw e;
    }
  }

  /** What was made here can't go in: it becomes a level of its own, and the shared one comes back as it is there. Nothing is mixed or lost. */
  private part(t: Tag, refused: boolean) {
    const i = this.at(t);
    if (i < 0) return;
    const { name, text } = this.shelf.read(i), share = !refused && !!this.me?.access.create, copy = `${name.slice(0, 40 - 8)} (${refused ? 'mine' : 'copy'})`.slice(0, 40);
    if (t.version === 0 && refused) { this.shelf.tags[i] = undefined; this.news = `“${name}” is only on this Mac. You can't make new levels in the shared project.`; return; }
    this.shelf.add(text, share ? { id: newId(), version: 0, changed: true } : undefined, copy);
    delete t.changed;
    t.version = -1; // whatever is there is newer
    this.news = refused ? `You can't change “${name}” any more. What you had changed is in “${copy}”, on this Mac.` : `“${name}” was ${this.list.find((l) => l.id === t.id)?.away ? 'put away' : 'changed by someone else too'}. Your version is in “${copy}”.`;
    this.again = true;
  }

  private async fetch() {
    const { shelf } = this, unread: string[] = [];
    for (const l of this.list) {
      const t = shelf.tags.find((k) => k?.id === l.id), i = t ? this.at(t) : -1;
      if (t && (t.changed || (i === shelf.open() && shelf.busy()))) continue;
      if (l.away) { if (t) shelf.remove(i); continue; }
      if (t && t.version >= l.version) continue;
      const got = await asked<{ version: number } & LevelBody>(this.link.ask('GET', `levels/${l.id}${this.packs ? '/packed' : ''}`));
      let text: string;
      try { text = await this.textOf(got); } catch (e) { console.warn(`“${l.name}” can't be unpacked:`, e); unread.push(l.name); continue; }
      const now = t ? this.at(t) : -1;
      if (t && (now < 0 || t.changed || (now === shelf.open() && shelf.busy()))) continue; // something happened here meanwhile
      try {
        if (t) shelf.write(now, text), (t.version = got.version);
        else shelf.add(text, { id: l.id, version: got.version });
      } catch (e) { console.warn(`“${l.name}” can't be read:`, e); unread.push(l.name); }
    }
    this.unread = unread;
  }

  /** The folders: the steps taken here go out, and what others did comes in. A service from before folders has none. */
  private async tidy() {
    const f = this.shelf.folders, sent = f?.kept.steps;
    if (!f || this.tidied === undefined || (!sent!.length && this.tidied === f.kept.turn)) return;
    const { folders, turn } = await asked<{ folders: Folders; turn: number }>(sent!.length ? this.link.ask('POST', 'folders', { steps: sent }) : this.link.ask('GET', 'folders'));
    f.came(folders, turn, sent);
  }

  /** The game plan: what was done here goes out, on top of what others did. A service from before it has none. */
  private async plan() {
    const p = this.shelf.plan;
    if (!p || p.newer || this.planned === undefined) return;
    for (let n = 0; n < 5; n++) { // someone else can be quicker, but not every time
      if (this.planned !== p.turn) {
        if (p.busy()) return;
        const { text, turn } = await this.get<{ text: string; turn: number }>('plan');
        p.take(text, turn), (this.planned = turn);
      }
      if (p.newer || !p.changed) return;
      const text = JSON.stringify(p.now);
      await this.shelf.planFiles?.(p.now, (method, path, body) => asked(this.link.ask(method, path, body)));
      try {
        const { turn } = await asked<{ turn: number }>(this.link.ask('PUT', 'plan', { base: p.turn, text }));
        return p.sent(text, turn), void (this.planned = turn);
      } catch (e) {
        if (!(e instanceof Refused) || ![400, 409, 413].includes(e.status)) throw e;
        if (e.status !== 409) return void (this.news = `The game plan was not sent. ${e.message}`);
        this.planned = -1;
      }
    }
  }

  // ---------- approved art ----------
  private shareArt() {
    const { art, turn } = this, at = `${turn} ${this.mayArt}`;
    if (!art || turn === undefined || at === this.artAt || this.arts) return;
    this.artAt = at;
    this.arts = this.swapArt(art).catch((e) => { this.artAt = ''; console.warn('The art was not shared:', (e as Error).message); }).finally(() => { this.arts = undefined; }); // later, then
  }
  private async swapArt(art: ArtShelf) {
    const there = new Map((await this.get<ArtListed[]>('art')).map((a) => [a.id, a])), mine = new Map((await art.mine()).map((m) => [m.id, m]));
    if (this.mayArt) await each([...mine.values()].filter((m) => m.rev > (there.get(m.id)?.rev ?? 0) && !this.strange.has(`mine ${m.id} ${m.rev}`)), async (m) => {
      try { await asked(this.link.ask('PUT', `art/${m.id}`, { text: m.text, png: letters(m.png) })); } catch (e) {
        if (!(e instanceof Refused) || ![400, 409, 413].includes(e.status)) throw e;
        this.strange.add(`mine ${m.id} ${m.rev}`), console.warn(`“${m.id}” was not shared: ${e.message}`);
      }
    });
    let came = 0;
    await each([...there.values()], async (a) => {
      const here = art.rev(a.id), m = mine.get(a.id);
      if (this.strange.has(`${a.id} ${a.rev}`) || a.rev < here || (a.rev === here && (!m || m.rev !== a.rev || await sumOf(m.text, letters(m.png)) === a.sum))) return;
      const { text, png } = await this.get<{ text: string; png: string }>(`art/${a.id}`);
      try { await art.take(a.id, text, bytes(png)), came++; } catch (e) { this.strange.add(`${a.id} ${a.rev}`), console.warn(`The art “${a.id}” can't be read:`, e); }
    });
    if (came) art.changed();
  }

  // ---------- what a person asks for ----------
  /** Says something about a level, on its way into the game: about the version that is here, and only if it is the newest. */
  async review(id: string, state: Review['state'] | 'none', note?: string) {
    const find = () => this.shelf.tags.find((k) => k?.id === id), seen = find()?.version, mine = find()?.changed;
    await this.now();
    const t = find();
    this.mustWait(t);
    if (this.state !== 'on' || !t || t.changed) throw new Refused(0, 'The shared project can\'t be reached. Try again when you are online.');
    if (state === 'approved' && !mine && t.version !== seen) throw new Refused(409, 'The level has changed since you looked at it. Have another look.');
    try { await this.do('POST', `levels/${id}/review`, { state, version: t.version, ...(note ? { note } : {}) }); } catch (e) { await this.now(); throw e; }
  }
  private mustWait(t?: Tag) {
    const who = t && this.waitsFor(this.at(t));
    if (who) throw new Refused(409, `${who} has this level open, so your last changes are not sent yet. Take over, or wait until they are out of it.`, true);
  }
  /** The bugs and ideas somebody else wrote or answered, that this person hasn't seen: those after `seen`. */
  newReports(seen: number): Report[] { return (this.reports?.reports ?? []).filter((r) => r.news && r.turn > seen); }
  /** Asks for something that changes the project, and brings the result here. */
  async do<T>(method: string, path: string, body?: object): Promise<T> { const v = await asked<T>(this.link.ask(method, path, body)); await this.now(); return v; }
  get<T>(path: string): Promise<T> { return asked<T>(this.link.ask('GET', path)); }
  /** Goes back to an older version. What is new here is sent first, so it is among the older versions too. */
  async restore(id: string, version: number) {
    await this.now();
    const t = this.shelf.tags.find((k) => k?.id === id);
    this.mustWait(t);
    if (t?.changed) throw new Refused(0, 'Your last changes are not sent yet. Try again when you are online.');
    await this.do('POST', `levels/${id}/restore`, { version });
  }
}
