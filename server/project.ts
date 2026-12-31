// The shared project: who is in it, what each may do, and the levels with their older versions. Every rule is checked here,
// since an app on someone's Mac can be changed. It knows nothing of Cloudflare: worker.ts and local.mjs give it a database.

import { FULL, mayEdit, readAccess, START, type Access, type ArtListed, type Invite, type Kept, type Listed, type Me, type News, type Person, type Report, type Reports, type Review, type Role, type LevelBody, type Sent } from './access.ts';
import { noFolders, readStep, stepped, type Folders } from './folders.ts';
import { bytesOf, letters, packedLength, unpack } from './pack.ts';

type Value = string | number | null | Uint8Array;
type Row = Record<string, any>;
export interface Db {
  run(sql: string, ...values: Value[]): Row[];
  /** All of it, or nothing. */
  together<T>(work: () => T): T;
}
export interface Setup {
  /** The GitHub account of the admin, and the GitHub App the editor signs in with. Without both, nobody can be admin. */
  adminId?: number; githubApp?: number;
  now?: () => number;
  fetch?: typeof fetch;
}

const MINUTE = 60_000, DAY = 24 * 60 * MINUTE;
export const INVITE_LASTS = 7 * DAY;
/** Someone who has not been heard from this long no longer holds a level. The editor asks every 15 seconds. */
export const HOLDS = MINUTE;
/** Changes by one person within this time are one older version. */
export const ONE_SITTING = 10 * MINUTE;
/** `BIGGEST`: letters of a level that comes as text, and bytes of one that comes packed. A row can hold 2 million. */
const BIGGEST = 1_000_000, MOST_LEVELS = 1000, BIGGEST_PICTURE = 900_000, MOST_ART = 5000, LONGEST_NOTE = 1000, MOST_STEPS = 6000, MOST_FILES = 1000, MOST_REPORTS = 2000, LONGEST_REPORT = 4000;
/** Letters of base64 in a picture or a sound for the plan: 1.3 MB of file. */
export const BIGGEST_FILE = 1_800_000;

const TABLES = [
  'CREATE TABLE IF NOT EXISTS people (id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, access TEXT NOT NULL, joined INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS macs (id TEXT PRIMARY KEY, person TEXT NOT NULL, key TEXT NOT NULL UNIQUE, name TEXT NOT NULL, seen INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS invites (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, access TEXT NOT NULL, until INTEGER NOT NULL)',
  // `text` here and in `versions` is a packed level (pack.ts), as bytes. Those from before that are text, and stay so until they change.
  // `mac` wrote the newest version, and `since` is the version before that Mac began: nobody else has written after it.
  'CREATE TABLE IF NOT EXISTS levels (id TEXT PRIMARY KEY, name TEXT NOT NULL, version INTEGER NOT NULL, text TEXT NOT NULL, by TEXT NOT NULL, at INTEGER NOT NULL, mac TEXT, since INTEGER NOT NULL, away INTEGER NOT NULL DEFAULT 0, holder TEXT, held INTEGER NOT NULL DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS versions (level TEXT NOT NULL, version INTEGER NOT NULL, name TEXT NOT NULL, text TEXT NOT NULL, by TEXT NOT NULL, began INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (level, version))',
  // New things get tables of their own: the ones above are out there with levels in them.
  'CREATE TABLE IF NOT EXISTS reviews (level TEXT PRIMARY KEY, state TEXT NOT NULL, version INTEGER NOT NULL, note TEXT NOT NULL, by TEXT NOT NULL, at INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS sent (level TEXT PRIMARY KEY, version INTEGER NOT NULL, file TEXT NOT NULL, number INTEGER, at INTEGER NOT NULL)',
  // `turn` goes up with every change, so the highest one says whether anything is new. The picture is base64.
  'CREATE TABLE IF NOT EXISTS art (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, text TEXT NOT NULL, png TEXT NOT NULL, sum TEXT NOT NULL, by TEXT NOT NULL, at INTEGER NOT NULL, turn INTEGER NOT NULL)',
  // An invite that lets someone who is in the project already back in, as the same person.
  'CREATE TABLE IF NOT EXISTS again (invite TEXT PRIMARY KEY, person TEXT NOT NULL)',
  // One row: all the folders, as JSON (folders.ts).
  'CREATE TABLE IF NOT EXISTS folders (id INTEGER PRIMARY KEY, text TEXT NOT NULL, turn INTEGER NOT NULL)',
  // One row: the game plan, as JSON (plan.ts). And the pictures and sounds in it that came from a computer: base64, and never changed.
  'CREATE TABLE IF NOT EXISTS plan (id INTEGER PRIMARY KEY, text TEXT NOT NULL, turn INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS planfiles (id TEXT PRIMARY KEY, type TEXT NOT NULL, data TEXT NOT NULL, by TEXT NOT NULL, at INTEGER NOT NULL)',
  // Bugs and ideas. `moved`: who changed it last. `turn` goes up with every change, as for art. One that was removed stays as an empty row, `answer` 'gone', so that it does.
  'CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, kind TEXT NOT NULL, text TEXT NOT NULL, place TEXT NOT NULL, person TEXT NOT NULL, by TEXT NOT NULL, at INTEGER NOT NULL, answer TEXT NOT NULL, note TEXT NOT NULL, moved TEXT NOT NULL, turn INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS reportpictures (report TEXT PRIMARY KEY, data TEXT NOT NULL)',
];

class No extends Error { readonly status: number; readonly held: boolean; constructor(status: number, message: string, held = false) { super(message); (this.status = status), (this.held = held); } }
const no = (status: number, message: string): never => { throw new No(status, message); };

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((n) => n.toString(16).padStart(2, '0')).join('');
/** Keys and codes are kept only as this, so a copy of the database lets nobody in. */
const sealed = async (secret: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret)));
const LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // 32 of them, none that look alike
const newCode = () => [...crypto.getRandomValues(new Uint8Array(16))].map((n) => LETTERS[n % 32]).join('').replace(/(.{4})(?=.)/g, '$1-');
const newKey = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const tidyCode = (s: unknown) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/(.{4})(?=.)/g, '$1-');
const nameOf = (v: unknown, otherwise = '') => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 60) : '') || otherwise;
/** Something written, which may have more than one line. */
const wordsOf = (v: unknown, most: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim().slice(0, most) : '');

interface Caller extends Me { mac: string }

export class Project {
  private readonly now: () => number;
  private readonly db: Db;
  private readonly setup: Setup;
  constructor(db: Db, setup: Setup) { // no shorthand here: Node runs this file as it is, and can't read it
    (this.db = db), (this.setup = setup);
    this.now = setup.now ?? Date.now;
    for (const t of TABLES) db.run(t);
  }

  async handle(req: Request): Promise<Response> {
    try {
      return Response.json(await this.answer(req) ?? {}, { headers: { 'Cache-Control': 'no-store' } });
    } catch (e) {
      if (e instanceof No) return Response.json({ error: e.message, ...(e.held ? { held: true } : {}) }, { status: e.status });
      console.error(e);
      return Response.json({ error: 'The shared project had a problem.' }, { status: 500 });
    }
  }

  private async answer(req: Request): Promise<unknown> {
    const { method } = req, [, what, id, more, which] = new URL(req.url).pathname.split('/'), ask = `${method} ${[what, id && ':id', more].filter(Boolean).join('/')}`;
    const body = method === 'GET' || method === 'DELETE' ? {} : await read(req);
    if (ask === 'POST join') return this.join(body);
    if (ask === 'POST admin') return this.admin(body);
    const me = await this.caller(req);
    switch (ask) {
      case 'POST sync': return this.sync(me, body);
      case 'POST leave': return this.signOut(me.mac);
      case 'GET levels/:id': return asText(this.level(id)); // for editors from before levels were packed
      case 'PUT levels/:id': return this.db.together(() => this.write(me, id, body));
      case 'GET levels/:id/versions': return which ? asText(this.version(id, which)) : this.versions(id);
      case 'GET levels/:id/packed': return asKept(which ? this.version(id, which) : this.level(id));
      case 'POST levels/:id/restore': return this.db.together(() => this.restore(me, id, body));
      case 'POST levels/:id/away': return this.away(me, id, body);
      case 'POST levels/:id/review': return this.db.together(() => this.review(me, id, body));
      case 'GET folders': return this.folders();
      case 'POST folders': return this.db.together(() => this.tidy(body));
      case 'GET plan': return this.plan();
      case 'PUT plan': return this.db.together(() => this.writePlan(body));
      case 'GET planfiles': return this.db.run('SELECT id FROM planfiles').map((f) => f.id);
      case 'GET planfiles/:id': return this.db.run('SELECT type, data FROM planfiles WHERE id = ?', id)[0] ?? no(404, 'That file is not in the shared project.');
      case 'PUT planfiles/:id': return this.addFile(me, id, body);
      case 'GET art': return this.db.run('SELECT id, rev, sum FROM art ORDER BY id') as ArtListed[];
      case 'GET art/:id': return this.db.run('SELECT id, rev, text, png FROM art WHERE id = ?', id)[0] ?? no(404, 'That art is not in the shared project.');
      case 'PUT art/:id': return this.addArt(me, id, body);
      case 'GET reports': return this.reports(me);
      case 'PUT reports/:id': return this.db.together(() => this.report(me, id, body));
      case 'GET reports/:id/picture': return this.db.run('SELECT data FROM reportpictures WHERE report = ?', id)[0] ?? no(404, 'That picture is not in the shared project.');
      case 'DELETE reports/:id': return this.db.together(() => this.dropReport(me, id));
    }
    if (me.role !== 'admin') no(403, 'Only the admin can do that.');
    switch (ask) {
      case 'GET people': return this.people(me);
      case 'POST invites': return this.invite(body);
      case 'DELETE invites/:id': return this.db.together(() => this.uninvite(id));
      case 'PUT people/:id': return this.change(id, body);
      case 'DELETE people/:id': return this.db.together(() => this.remove(id));
      case 'DELETE macs/:id': return this.signOut(id);
      case 'POST levels/:id/sent': return this.sent(id, body);
      case 'POST reports/:id/answer': return this.db.together(() => this.answerReport(me, id, body));
    }
    return no(404, 'The shared project doesn\'t know that. The editor may need an update.');
  }

  // ---------- who is asking ----------
  private async caller(req: Request): Promise<Caller> {
    const key = req.headers.get('Authorization')?.match(/^Bearer ([0-9a-f]{64})$/)?.[1];
    const row = key && this.db.run('SELECT p.*, m.id AS mac, m.seen FROM macs m JOIN people p ON p.id = m.person WHERE m.key = ?', await sealed(key))[0];
    if (!row) return no(401, 'This Mac is not signed in to the shared project.');
    if (this.now() - row.seen > MINUTE) this.db.run('UPDATE macs SET seen = ? WHERE id = ?', this.now(), row.mac);
    return { id: row.id, name: row.name, role: row.role, access: accessOf(row), mac: row.mac };
  }

  private async signIn(person: string, mac: unknown) {
    const key = newKey(), hash = await sealed(key);
    this.db.run('INSERT INTO macs (id, person, key, name, seen) VALUES (?, ?, ?, ?, ?)', crypto.randomUUID(), person, hash, nameOf(mac, 'A Mac'), this.now());
    const p = this.db.run('SELECT * FROM people WHERE id = ?', person)[0];
    return { key, me: { id: p.id, name: p.name, role: p.role, access: accessOf(p) } satisfies Me };
  }

  /** A code works once. Two people with the same link: the second is told it is used. */
  private async join(body: Row) {
    const code = await sealed(tidyCode(body.code));
    const person = this.db.together(() => {
      const [invite] = this.db.run('DELETE FROM invites WHERE code = ? RETURNING *', code);
      if (!invite) return;
      const [again] = this.db.run('DELETE FROM again WHERE invite = ? RETURNING person', invite.id);
      if (invite.until < this.now()) return;
      if (again) return again.person as string;
      const id = crypto.randomUUID();
      this.db.run('INSERT INTO people (id, name, role, access, joined) VALUES (?, ?, ?, ?, ?)', id, invite.name, 'builder', invite.access, this.now());
      return id;
    });
    return person ? this.signIn(person, body.mac) : no(403, 'This invite is used or too old. Ask for a new one.');
  }

  /** GitHub says who it is. The token is used for that and forgotten. It has to come from our own GitHub App: another app's token is not a sign-in here. */
  private async admin(body: Row) {
    const { adminId, githubApp } = this.setup;
    if (!adminId || !githubApp) no(503, 'The shared project is not set up for an admin yet.');
    if (typeof body.token !== 'string' || !/^[\w.-]{20,1000}$/.test(body.token)) no(400, 'The GitHub sign-in is missing.');
    const ask = async (path: string) => {
      let res: Response;
      try { res = await (this.setup.fetch ?? fetch)(`https://api.github.com${path}`, { headers: { Authorization: `Bearer ${body.token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'crazy-squad-editor' } }); } catch { return no(502, 'GitHub doesn\'t answer. Try again in a moment.'); }
      if (res.status >= 500) no(502, 'GitHub doesn\'t answer. Try again in a moment.');
      return res.ok ? (res.json() as Promise<Row>) : no(403, 'GitHub doesn\'t accept this sign-in. Sign in to GitHub again.');
    };
    const [user, apps] = await Promise.all([ask('/user'), ask('/user/installations?per_page=100')]);
    if (user.id !== adminId) no(403, `You are on GitHub as ${nameOf(user.login, 'someone else')}, and that is not the admin.`);
    if (!apps.installations?.some((i: Row) => i.app_id === githubApp)) no(403, 'The Crazy Squad Editor app is not installed on the game\'s repository on GitHub yet. Install it there, then try again.');
    const name = nameOf(user.name, nameOf(user.login, 'Admin'));
    this.db.run("INSERT INTO people (id, name, role, access, joined) VALUES ('admin', ?, 'admin', ?, ?) ON CONFLICT (id) DO NOTHING", name, JSON.stringify(FULL), this.now());
    return this.signIn('admin', body.mac);
  }

  private signOut(mac: string) {
    this.db.run('UPDATE levels SET holder = NULL WHERE holder = ?', mac);
    this.db.run('DELETE FROM macs WHERE id = ?', mac);
  }

  // ---------- levels ----------
  private row(id: string): Row { return this.db.run('SELECT * FROM levels WHERE id = ?', id)[0] ?? no(404, 'That level is not in the shared project.'); }
  /** The name of whoever else is changing the level now. */
  private editing(l: Row, mac: string): string | undefined {
    if (!l.holder || l.holder === mac || this.now() - l.held > HOLDS) return;
    return this.db.run('SELECT p.name FROM macs m JOIN people p ON p.id = m.person WHERE m.id = ?', l.holder)[0]?.name;
  }

  /** What is new, and holding the level that is open. `take`: also when someone else has it. */
  private sync(me: Caller, body: Row): News {
    const { open, take } = body;
    let yours = false;
    this.db.together(() => {
      this.db.run('UPDATE levels SET holder = NULL WHERE holder = ? AND id IS NOT ?', me.mac, typeof open === 'string' ? open : null);
      const l = typeof open === 'string' ? this.db.run('SELECT * FROM levels WHERE id = ?', open)[0] : undefined;
      if (!l || l.away || !mayEdit(me.access, l.id) || (this.editing(l, me.mac) && take !== true)) return;
      yours = true;
      this.db.run('UPDATE levels SET holder = ?, held = ? WHERE id = ?', me.mac, this.now(), l.id);
    });
    const reviews = this.each('reviews'), sent = this.each('sent');
    const levels = this.db.run('SELECT id, name, version, by, at, away, holder, held FROM levels ORDER BY name COLLATE NOCASE, id').map((l): Listed => {
      const editing = this.editing(l, me.mac), r = reviews.get(l.id), s = sent.get(l.id);
      return { id: l.id, name: l.name, version: l.version, by: l.by, at: l.at, away: !!l.away, mayEdit: mayEdit(me.access, l.id), ...(editing ? { editing } : {}),
        ...(r ? { review: { state: r.state, version: r.version, by: r.by, at: r.at, ...(r.note ? { note: r.note } : {}) } satisfies Review } : {}),
        ...(s ? { sent: { version: s.version, file: s.file, at: s.at, ...(s.number ? { number: s.number } : {}) } satisfies Sent } : {}) };
    });
    const { mac: _, ...known } = me;
    return { me: known, levels, yours, packs: true, art: this.db.run('SELECT max(turn) AS n FROM art')[0].n ?? 0, folders: this.db.run('SELECT turn FROM folders')[0]?.turn ?? 0, plan: this.db.run('SELECT turn FROM plan')[0]?.turn ?? 0, reports: this.reportTurn() };
  }

  /** Everyone in the project may tidy: it changes no level, and nothing is lost by it. */
  private tidy({ steps }: Row) {
    if (!Array.isArray(steps) || steps.length > MOST_STEPS) no(400, 'The shared project didn\'t understand that.');
    const was = this.folders(), now = { turn: was.turn + 1, folders: stepped(was.folders, (steps as unknown[]).flatMap((s) => readStep(s) ?? [])) };
    this.db.run('INSERT OR REPLACE INTO folders (id, text, turn) VALUES (1, ?, ?)', JSON.stringify(now.folders), now.turn);
    return now;
  }
  private folders(): { turn: number; folders: Folders } {
    const [f] = this.db.run('SELECT text, turn FROM folders');
    return f ? { turn: f.turn, folders: JSON.parse(f.text) } : { turn: 0, folders: noFolders() };
  }

  // ---------- the game plan ----------
  /** `text` '': nobody has planned anything yet. */
  private plan(): { turn: number; text: string } { return (this.db.run('SELECT turn, text FROM plan')[0] as { turn: number; text: string } | undefined) ?? { turn: 0, text: '' }; }
  /** Everyone in the project may plan. It has to be made from the newest one: the editor puts two together, and tries again. */
  private writePlan({ base, text }: Row) {
    let ok = false;
    try { const p = JSON.parse(text); ok = typeof p.format === 'number' && Array.isArray(p.eps); } catch { /* below */ }
    if (typeof text !== 'string' || !ok) return no(400, 'That is not a game plan.');
    if (text.length > BIGGEST) no(413, 'The game plan is too big for the shared project.');
    const { turn } = this.plan();
    if (base !== turn) no(409, 'Someone else has changed the game plan.');
    this.db.run('INSERT OR REPLACE INTO plan (id, text, turn) VALUES (1, ?, ?)', text, turn + 1);
    return { turn: turn + 1 };
  }
  /** Its id is made from what is in it, so there is nothing to change later. */
  private async addFile(me: Caller, id: string, { type, data }: Row) {
    if (typeof type !== 'string' || !/^(image\/(webp|jpeg|png)|audio\/[\w.+-]{1,40})$/.test(type) || typeof data !== 'string' || !/^[\w+/]+={0,2}$/.test(data)) return no(400, 'That is not a picture or a sound.');
    if (data.length > BIGGEST_FILE) no(413, 'The file is too big for the shared project.');
    if (id !== (await sealed(data)).slice(0, 40)) no(400, 'The file changed on its way.');
    this.db.together(() => {
      if (this.db.run('SELECT id FROM planfiles WHERE id = ?', id).length) return;
      if (this.db.run('SELECT count(*) AS n FROM planfiles')[0].n >= MOST_FILES) no(413, 'The shared project is full.');
      this.db.run('INSERT INTO planfiles (id, type, data, by, at) VALUES (?, ?, ?, ?, ?)', id, type, data, me.name, this.now());
    });
  }

  private each(table: 'reviews' | 'sent') { return new Map(this.db.run(`SELECT * FROM ${table}`).map((r) => [r.level as string, r])); }

  private level(id: string) { const { name, version, text, by, at } = this.row(id); return { name, version, text, by, at }; }

  /** Takes a change if it was made on the newest version. `base`: the version it was made on, 0 for a new level. */
  private write(me: Caller, id: string, body: Row) {
    const { base } = body, name = nameOf(body.name, 'Untitled'), text = levelIn(body);
    if (!/^[a-z0-9-]{8,40}$/.test(id) || !Number.isSafeInteger(base) || base < 0) no(400, 'That is not a level.');
    const l = this.db.run('SELECT * FROM levels WHERE id = ?', id)[0];
    if (!l) {
      if (base !== 0) no(404, 'That level is not in the shared project.');
      if (!me.access.create) no(403, 'You can\'t make new levels in the shared project.');
      if (this.db.run('SELECT count(*) AS n FROM levels')[0].n >= MOST_LEVELS) no(413, 'The shared project is full.');
      this.db.run('INSERT INTO levels (id, name, version, text, by, at, mac, since) VALUES (?, ?, 1, ?, ?, ?, ?, 0)', id, name, text, me.name, this.now(), me.mac);
      if (me.access.levels !== 'all') this.setAccess(me.id, { ...me.access, levels: [...me.access.levels, id] }); // whoever makes a level may go on with it
      this.keep(id, 1, name, text, me.name);
      return { version: 1 };
    }
    if (!mayEdit(me.access, id)) no(403, 'You can\'t change this level.');
    if (same(l.text, text) && l.name === name) return { version: l.version };
    if (l.away) no(409, 'This level is put away.');
    // An answer can get lost on the way: what this same Mac wrote last is not someone else's change.
    if (base !== l.version && !(l.mac === me.mac && base >= l.since && base < l.version)) no(409, 'Someone else has changed this level.');
    if (this.editing(l, me.mac)) throw new No(409, 'Someone else has this level open.', true); // nothing is changed there: the editor keeps the change, and sends it later
    return this.next(l, name, text, me.name, me.mac);
  }

  private next(l: Row, name: string, text: Level, by: string, mac: string | null, apart = false) {
    const version = l.version + 1;
    this.db.run('UPDATE levels SET name = ?, version = ?, text = ?, by = ?, at = ?, mac = ?, since = ? WHERE id = ?', name, version, text, by, this.now(), mac, mac && l.mac === mac ? l.since : l.version, l.id);
    this.keep(l.id, version, name, text, by, apart);
    this.db.run("DELETE FROM reviews WHERE level = ? AND state = 'approved'", l.id); // that was another version
    return { version };
  }

  /** One older version per sitting, or a day of building would be hundreds. */
  private keep(level: string, version: number, name: string, text: Level, by: string, apart = false) {
    const last = this.db.run('SELECT version, by, began FROM versions WHERE level = ? ORDER BY version DESC LIMIT 1', level)[0], now = this.now();
    if (!apart && last && last.by === by && last.version > 0 && now - last.began < ONE_SITTING) this.db.run('UPDATE versions SET version = ?, name = ?, text = ?, at = ? WHERE level = ? AND version = ?', version, name, text, now, level, last.version);
    else this.db.run('INSERT INTO versions (level, version, name, text, by, began, at) VALUES (?, ?, ?, ?, ?, ?, ?)', level, version, name, text, by, apart ? 0 : now, now); // 0: the next change starts a version of its own
  }

  private versions(id: string): Kept[] { this.row(id); return this.db.run('SELECT version, name, by, at FROM versions WHERE level = ? ORDER BY version DESC LIMIT 200', id) as Kept[]; }
  private version(id: string, n: string) { return this.db.run('SELECT version, name, text, by, at FROM versions WHERE level = ? AND version = ?', id, Number(n) || 0)[0] ?? no(404, 'That version is not there any more.'); }

  /** An older version becomes the newest one. The one it replaces stays in the list. */
  private restore(me: Caller, id: string, body: Row) {
    const l = this.row(id);
    if (!me.access.restore || !mayEdit(me.access, id)) no(403, 'You can\'t go back to older versions of this level.');
    if (l.away) no(409, 'This level is put away.');
    if (this.editing(l, me.mac)) no(409, 'Someone else is changing this level.');
    const old = this.version(id, String(body.version));
    return this.next(l, old.name, old.text, me.name, null, true);
  }

  private away(me: Caller, id: string, body: Row) {
    const l = this.row(id);
    if (!me.access.away || !mayEdit(me.access, id)) no(403, 'You can\'t put levels away.');
    if (body.away === true && this.editing(l, me.mac)) no(409, 'Someone else is changing this level.');
    this.db.run('UPDATE levels SET away = ?, holder = NULL WHERE id = ?', body.away === true ? 1 : 0, id);
  }

  // ---------- into the game ----------
  /** Says that a level is ready, what to change in it, or that it is approved. `none` takes it back. */
  private review(me: Caller, id: string, body: Row) {
    const l = this.row(id), { state, version } = body, note = wordsOf(body.note, LONGEST_NOTE);
    if (!['ready', 'changes', 'approved', 'none'].includes(state)) no(400, 'The shared project didn\'t understand that.');
    const was = this.db.run('SELECT state FROM reviews WHERE level = ?', id)[0]?.state, own = mayEdit(me.access, id);
    if (state === 'ready' ? !own : state === 'none' ? !me.access.approve && !(own && was === 'ready') : !me.access.approve) no(403, state === 'ready' ? 'You can\'t change this level.' : 'You can\'t approve levels.');
    if (l.away) no(409, 'This level is put away.');
    if (state === 'none') return void this.db.run('DELETE FROM reviews WHERE level = ?', id);
    if (version !== l.version) no(409, 'The level has changed since you looked at it. Have another look.');
    if (state === 'changes' && !note) no(400, 'Write what to change.');
    this.db.run('INSERT OR REPLACE INTO reviews (level, state, version, note, by, at) VALUES (?, ?, ?, ?, ?, ?)', id, state, version, state === 'changes' ? note : '', me.name, this.now());
  }
  /** The admin's editor sent it to GitHub. */
  private sent(id: string, body: Row) {
    const l = this.row(id), { version, file, number } = body;
    if (!Number.isSafeInteger(version) || version < 1 || version > l.version || typeof file !== 'string' || !/^[\w-]{1,80}$/.test(file) || (number !== undefined && !Number.isSafeInteger(number))) no(400, 'The shared project didn\'t understand that.');
    this.db.run('INSERT OR REPLACE INTO sent (level, version, file, number, at) VALUES (?, ?, ?, ?, ?)', id, version, file, number ?? null, this.now());
  }

  /** Approved art, as its two files. The higher number wins, and the first of two with the same. The editors check the art itself. */
  private async addArt(me: Caller, id: string, body: Row) {
    const { text, png } = body;
    if (!me.access.art) no(403, 'You can\'t approve art.');
    let rev: unknown;
    try { const card = JSON.parse(text); if (card.id === id) rev = card.rev; } catch { /* below */ }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || id.length > 48 || typeof text !== 'string' || text.length > 20_000 || !Number.isSafeInteger(rev) || (rev as number) < 1 || typeof png !== 'string' || !/^iVBORw0KGgo[\w+/]*={0,2}$/.test(png)) return no(400, 'That is not art for the library.');
    if (png.length > BIGGEST_PICTURE) no(413, 'The picture is too big for the shared project.');
    const sum = await sealed(`${text}\n${png}`), n = rev as number;
    this.db.together(() => {
      const old = this.db.run('SELECT rev, sum FROM art WHERE id = ?', id)[0];
      if (old && old.sum === sum) return;
      if (old && old.rev >= n) no(409, 'The shared project has a newer version of it.');
      if (!old && this.db.run('SELECT count(*) AS n FROM art')[0].n >= MOST_ART) no(413, 'The shared project is full.');
      this.db.run('INSERT OR REPLACE INTO art (id, rev, text, png, sum, by, at, turn) VALUES (?, ?, ?, ?, ?, ?, ?, (SELECT coalesce(max(turn), 0) + 1 FROM art))', id, n, text, png, sum, me.name, this.now());
    });
    return {};
  }

  // ---------- bugs and ideas ----------
  private reportTurn(): number { return this.db.run('SELECT max(turn) AS n FROM reports')[0].n ?? 0; }
  private reports(me: Caller): Reports {
    const pictures = new Set(this.db.run('SELECT report FROM reportpictures').map((p) => p.report));
    return { turn: this.reportTurn(), reports: this.db.run("SELECT * FROM reports WHERE answer <> 'gone' ORDER BY at DESC, id").map((r): Report => ({
      id: r.id, kind: r.kind, text: r.text, where: r.place, picture: pictures.has(r.id), by: r.by, at: r.at, mine: r.person === me.id, answer: r.answer, note: r.note, turn: r.turn, news: r.moved !== me.id && (r.person === me.id || me.role === 'admin'),
    })) };
  }
  /** Everyone in the project may write one. The editor makes the id, so one that is sent again because the answer got lost is there once. */
  private report(me: Caller, id: string, { kind, text, where, picture }: Row) {
    const said = wordsOf(text, LONGEST_REPORT);
    if (!/^[a-z0-9-]{8,40}$/.test(id) || !['bug', 'flaw', 'idea'].includes(kind)) no(400, 'The shared project didn\'t understand that.');
    if (!said) no(400, 'Write what it is about.');
    if (picture !== undefined && (typeof picture !== 'string' || !/^[\w+/]+={0,2}$/.test(picture))) no(400, 'That is not a picture.');
    if (picture?.length > BIGGEST_PICTURE) no(413, 'The picture is too big for the shared project.');
    const old = this.db.run('SELECT person FROM reports WHERE id = ?', id)[0];
    if (old) return old.person === me.id ? {} : no(409, 'That is there already.');
    if (this.db.run("SELECT count(*) AS n FROM reports WHERE answer <> 'gone'")[0].n >= MOST_REPORTS) no(413, 'The shared project is full.');
    this.db.run("INSERT INTO reports (id, kind, text, place, person, by, at, answer, note, moved, turn) VALUES (?, ?, ?, ?, ?, ?, ?, 'new', '', ?, ?)", id, kind, said, wordsOf(where, 200), me.id, me.name, this.now(), me.id, this.reportTurn() + 1);
    if (picture) this.db.run('INSERT INTO reportpictures (report, data) VALUES (?, ?)', id, picture);
  }
  private oneReport(id: string): Row { return this.db.run("SELECT * FROM reports WHERE id = ? AND answer <> 'gone'", id)[0] ?? no(404, 'That is not there any more.'); }
  private answerReport(me: Caller, id: string, { answer, note }: Row) {
    const was = this.oneReport(id), said = note === undefined ? was.note : wordsOf(note, LONGEST_NOTE);
    if (!['new', 'planned', 'done', 'no'].includes(answer)) no(400, 'The shared project didn\'t understand that.');
    if (answer !== was.answer || said !== was.note) this.db.run('UPDATE reports SET answer = ?, note = ?, moved = ?, turn = ? WHERE id = ?', answer, said, me.id, this.reportTurn() + 1, id);
  }
  private dropReport(me: Caller, id: string) {
    if (this.oneReport(id).person !== me.id && me.role !== 'admin') no(403, 'Only the admin, or who wrote it, can remove it.');
    this.db.run("UPDATE reports SET answer = 'gone', text = '', place = '', note = '', turn = ? WHERE id = ?", this.reportTurn() + 1, id);
    this.db.run('DELETE FROM reportpictures WHERE report = ?', id);
  }

  // ---------- the admin's page ----------
  private people(me: Caller): { people: Person[]; invites: Invite[] } {
    const macs = this.db.run('SELECT id, person, name, seen FROM macs ORDER BY seen DESC');
    return {
      people: this.db.run('SELECT * FROM people ORDER BY joined, id').map((p) => ({ id: p.id, name: p.name, role: p.role as Role, access: accessOf(p), macs: macs.filter((m) => m.person === p.id).map((m) => ({ id: m.id, name: m.name, seen: m.seen, here: m.id === me.mac })) })),
      invites: this.db.run('SELECT i.id, i.name, i.until, a.person FROM invites i LEFT JOIN again a ON a.invite = i.id WHERE i.until > ? ORDER BY i.until', this.now()) as Invite[],
    };
  }

  /** `person`: someone who is in the project already. They come back as who they were, with the access they have by then. */
  private async invite(body: Row) {
    const code = newCode(), hash = await sealed(code), id = crypto.randomUUID(), until = this.now() + INVITE_LASTS;
    this.db.together(() => {
      const p = body.person === undefined ? undefined : this.builder(String(body.person));
      this.db.run('DELETE FROM again WHERE invite IN (SELECT id FROM invites WHERE until <= ?)', this.now());
      this.db.run('DELETE FROM invites WHERE until <= ?', this.now());
      this.db.run('INSERT INTO invites (id, code, name, access, until) VALUES (?, ?, ?, ?, ?)', id, hash, p?.name ?? (nameOf(body.name) || no(400, 'Who is the invite for?')), p?.access ?? JSON.stringify(body.access === undefined ? START : readAccess(body.access)), until);
      if (p) this.db.run('INSERT INTO again (invite, person) VALUES (?, ?)', id, p.id);
    });
    return { id, code, until };
  }
  private uninvite(id: string) {
    this.db.run('DELETE FROM invites WHERE id = ?', id);
    this.db.run('DELETE FROM again WHERE invite = ?', id);
  }

  private setAccess(id: string, access: Access) { this.db.run('UPDATE people SET access = ? WHERE id = ?', JSON.stringify(access), id); }
  private builder(id: string) { return this.db.run("SELECT * FROM people WHERE id = ? AND role = 'builder'", id)[0] ?? no(404, 'That person is not in the project, or is the admin.'); }
  private change(id: string, body: Row) {
    const p = this.builder(id), access = readAccess(body.access);
    this.setAccess(p.id, access);
    // A level they may no longer change is free at once.
    for (const l of this.db.run('SELECT l.id FROM levels l JOIN macs m ON m.id = l.holder WHERE m.person = ?', id)) if (!mayEdit(access, l.id)) this.db.run('UPDATE levels SET holder = NULL WHERE id = ?', l.id);
  }
  private remove(id: string) {
    this.builder(id);
    for (const m of this.db.run('SELECT id FROM macs WHERE person = ?', id)) this.signOut(m.id);
    for (const a of this.db.run('SELECT invite FROM again WHERE person = ?', id)) this.uninvite(a.invite); // or a link would bring them back
    this.db.run('DELETE FROM people WHERE id = ?', id);
  }
}

/** A level as it is in the database: packed, or the text of one from before that. */
type Level = string | Uint8Array;
/** What was sent. That a packed one unpacks is up to the editor, which tries it before it sends. */
function levelIn({ packed, text }: Row): Level {
  if (packed === undefined) {
    if (typeof text !== 'string') no(400, 'That is not a level.');
    if (text.length > BIGGEST) no(413, 'The level is too big for the shared project.');
    try { if (typeof JSON.parse(text)?.format !== 'number') throw 0; } catch { no(400, 'That is not a level.'); }
    return text;
  }
  let bytes: Uint8Array | undefined;
  try { bytes = bytesOf(packed); } catch { /* below */ }
  if (!bytes || packedLength(bytes) === undefined) return no(400, 'That is not a level.');
  return bytes.length > BIGGEST ? no(413, 'The level is too big for the shared project.') : bytes;
}
const same = (a: Level, b: Level) => a === b || (typeof a !== 'string' && typeof b !== 'string' && a.length === b.length && a.every((v, i) => v === b[i]));
const asText = ({ text, ...l }: Row) => ({ ...l, text: typeof text === 'string' ? text : unpack(text) });
const asKept = ({ text, ...l }: Row) => ({ ...l, ...(typeof text === 'string' ? { text } : { packed: letters(text) }) satisfies LevelBody });

const accessOf = (p: Row): Access => (p.role === 'admin' ? FULL : readAccess(JSON.parse(p.access)));

async function read(req: Request): Promise<Row> {
  if (Number(req.headers.get('Content-Length') ?? 0) > 2 * BIGGEST) no(413, 'That is too big for the shared project.');
  const text = await req.text();
  if (text.length > 2 * BIGGEST) no(413, 'That is too big for the shared project.');
  try { const v = text ? JSON.parse(text) : {}; if (typeof v === 'object' && v && !Array.isArray(v)) return v; } catch { /* below */ }
  return no(400, 'The shared project didn\'t understand that.');
}
