// Keeps the levels on this Mac and in the shared project the same. It works offline: a level remembers which version it was
// made from, and is sent when the project can be reached. No screen and no Level here, only text, so it is tested against
// the real service (server/together.test.mjs).

import type { Listed, Me, News } from '../../server/access.ts';
import { asked, Refused, type Link } from './link.ts';

/** What ties a level here to one in the shared project. A level without one is only on this Mac. */
export interface Tag { id: string; /** The version it was made from. 0: not in the project yet. */ version: number; /** Changed here since then. */ changed?: boolean }

/** The levels in the editor. They are counted as the editor counts them. */
export interface Shelf {
  /** Beside each level, its tag. The editor adds and removes both together. */
  tags: (Tag | undefined)[];
  open(): number;
  read(i: number): { name: string; text: string };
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

export type State = 'out' | 'offline' | 'on';
const newId = () => crypto.randomUUID();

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

  constructor(private readonly link: Link, private readonly shelf: Shelf) {}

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

  /** The level that is open was changed here. */
  touched() { const t = this.tag(); if (t) t.changed = true; }
  /** Puts a level that is only here in the shared project. */
  share(i: number) { if (!this.shelf.tags[i]) this.shelf.tags[i] = { id: newId(), version: 0, changed: true }; }

  signedInAs(me: Me) { (this.me = me), (this.state = 'offline'); }
  signedOut(news = '') { (this.state = 'out'), (this.me = undefined), (this.list = []), (this.holds = this.asked = undefined), (this.news = news); }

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
      this.state = 'on';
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
    (this.me = news.me), (this.list = news.levels), (this.asked = open), (this.holds = news.yours ? open : undefined);
  }

  private at(t: Tag) { return this.shelf.tags.indexOf(t); }

  private async send(t: Tag) {
    const i = this.at(t);
    if (i < 0 || (i === this.shelf.open() && this.shelf.busy())) return;
    const { name, text } = this.shelf.read(i);
    try {
      const { version } = await asked<{ version: number }>(this.link.ask('PUT', `levels/${t.id}`, { base: Math.max(0, t.version), name, text }));
      t.version = version;
      const j = this.at(t);
      if (j < 0) return;
      const now = this.shelf.read(j);
      t.changed = now.text !== text || now.name !== name || undefined; // changed again while it was on its way
      if (!t.changed) delete t.changed;
      if (!this.list.some((l) => l.id === t.id)) this.again = true; // it is in the list now
    } catch (e) {
      if (!(e instanceof Refused)) throw e;
      if (e.status === 404 && t.version) { t.version = 0; this.again = true; } // the project was begun anew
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
    this.news = refused ? `You can't change “${name}” any more. What you had changed is in “${copy}”, on this Mac.` : `“${name}” was changed by someone else too. Your version is in “${copy}”.`;
    this.again = true;
  }

  private async fetch() {
    const { shelf } = this, unread: string[] = [];
    for (const l of this.list) {
      const t = shelf.tags.find((k) => k?.id === l.id), i = t ? this.at(t) : -1;
      if (t && (t.changed || (i === shelf.open() && shelf.busy()))) continue;
      if (l.away) { if (t) shelf.remove(i); continue; }
      if (t && t.version >= l.version) continue;
      const got = await asked<{ version: number; text: string }>(this.link.ask('GET', `levels/${l.id}`));
      const now = t ? this.at(t) : -1;
      if (t && (now < 0 || t.changed || (now === shelf.open() && shelf.busy()))) continue; // something happened here meanwhile
      try {
        if (t) shelf.write(now, got.text), (t.version = got.version);
        else shelf.add(got.text, { id: l.id, version: got.version });
      } catch (e) { console.warn(`“${l.name}” can't be read:`, e); unread.push(l.name); }
    }
    this.unread = unread;
  }

  // ---------- what a person asks for ----------
  /** Asks for something that changes the project, and brings the result here. */
  async do<T>(method: string, path: string, body?: object): Promise<T> { const v = await asked<T>(this.link.ask(method, path, body)); await this.now(); return v; }
  get<T>(path: string): Promise<T> { return asked<T>(this.link.ask('GET', path)); }
  /** Goes back to an older version. What is new here is sent first, so it is among the older versions too. */
  async restore(id: string, version: number) {
    await this.now();
    const t = this.shelf.tags.find((k) => k?.id === id);
    if (t?.changed) throw new Refused(0, 'Your last changes are not sent yet. Try again when you are online.');
    await this.do('POST', `levels/${id}/restore`, { version });
  }
}
