// The shared project's pages in Settings (People, and This Mac with signing in), and its two small windows: a level's older versions,
// and what to change in one. It shows and asks. The service decides (server/project.ts), and src/project/sync.ts keeps the levels the same.

import type { Access, Invite, Kept, Me, Person } from '../../server/access';
import { asked, type Link } from '../project/link';
import type { Shared } from '../project/sync';
import type { Hub } from './github';
import type { OtherPlace } from './store';
import { esc } from './html';

const CROSS = '<svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg>';
/** The switches for a person. Which levels they may change comes before them. */
const SWITCHES: [Exclude<keyof Access, 'levels'>, string][] = [['create', 'Make new levels'], ['restore', 'Go back to older versions'], ['away', 'Put levels away'], ['approve', 'Approve levels'], ['art', 'Approve new art']];
/** What a person may do, in one line. */
export function summary(a: Access): string {
  const does = [a.levels === 'all' ? 'changes every level' : a.levels.length ? `changes ${a.levels.length === 1 ? '1 level' : `${a.levels.length} levels`}` : 'looks at the levels', a.create && 'makes new ones', a.approve && 'approves levels', a.art && 'approves art'].filter(Boolean) as string[], last = does.pop()!;
  return (does.length ? `${does.join(', ')} and ${last}` : last).replace(/^./, (c) => c.toUpperCase());
}

/** The code in what someone pasted: the whole invite link, or only the code. */
export function codeIn(text: string): string {
  const code = text.match(/\b[A-Z0-9]{4}(?:-[A-Z0-9]{4}){3}\b/i)?.[0];
  if (!code && text.includes('/')) throw new Error('This link is not complete. Copy all of it, or ask for a new one.');
  return code ?? text;
}

const day = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }), clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
export function when(at: number, now = Date.now()): string {
  const d = new Date(at), n = new Date(now), days = Math.round((new Date(n).setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
  return now - at < 90_000 && now >= at ? 'just now' : `${days === 0 ? 'today' : days === 1 ? 'yesterday' : day.format(d)} at ${clock.format(d)}`;
}

export interface ProjectHooks {
  /** Opens an older version as a level of its own. */
  copy(text: string, name: string): void;
  /** Someone signed in or out. */
  changed(entered: boolean): void;
  closed(): void;
  /** There is a shared project to be in. */ joinable(): boolean;
  /** Opens Settings on one of the pages here. */ page(id: 'people' | 'mac'): void;
  /** The art folder: its name, or none yet. Undefined: this computer can't have one. */ folder(): { name?: string } | undefined;
  choose(): Promise<void>;
  /** One more place this editor can put the open level. */ other?: OtherPlace;
  saveThere(): Promise<string>;
}
type View = 'people' | 'mac' | 'versions' | 'notes';

export class ProjectDialog {
  private view: View = 'people';
  private level?: { id: string; name: string };
  private kept?: Kept[];
  private people?: { people: Person[]; invites: Invite[] };
  private made?: { name: string; link: string; until: number; person?: string };
  private said = '';
  private code = '';
  private note = ''; // what to change, as it is being written
  private sure = ''; // what the next click on a button really does
  private readonly unfolded = new Set<string>(); // people whose switches show
  private busy = false;
  private wants = false; // signing in to GitHub, to be admin here

  /** `pages`: where People and This Mac are drawn, in Settings. */
  constructor(private readonly root: HTMLDialogElement, private readonly pages: Record<'people' | 'mac', HTMLElement>, private readonly shared: Shared, private readonly link: Link | undefined, private readonly on: ProjectHooks, private readonly hub?: Hub) {
    hub?.listen((said) => { if (this.wants && hub.who && !hub.code) (this.wants = false), void this.act('admin', ''); else if (said) (this.wants = false), (this.said = said); this.draw(); });
    root.innerHTML = `<header><h2 id="projecttitle"></h2><button class="tiny" data-do="close" aria-label="Close" title="Close">${CROSS}</button></header>`;
    const inside = document.createElement('div');
    inside.className = 'page', root.append(inside);
    for (const box of [inside, pages.people, pages.mac]) box.innerHTML = `${box === inside ? '' : `<h2>${box === pages.people ? 'People' : 'This Mac'}</h2>`}<p role="status"></p><div class="project"></div>`;
    for (const place of [root, pages.people, pages.mac]) {
      place.addEventListener('click', (e) => {
        if (e.target === root) return root.close();
        const b = (e.target as Element).closest<HTMLElement>('[data-do]');
        if (b) void this.act(b.dataset.do!, b.dataset.v ?? '', b.dataset.w ?? '');
      });
      place.addEventListener('submit', (e) => { e.preventDefault(); const f = e.target as HTMLFormElement; void this.act(f.dataset.form!, f.querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea')!.value); });
    }
    root.addEventListener('close', () => { (this.sure = ''), on.closed(); });
  }
  get open() { return this.root.open; }
  private get box(): HTMLElement { return this.view === 'people' || this.view === 'mac' ? this.pages[this.view] : this.root.querySelector('.page')!; }

  /** A page in Settings came in sight. */
  page(view: 'people' | 'mac') { (this.view = view), (this.said = this.sure = ''), (this.made = undefined), this.draw(), void this.load(); }
  /** Settings closed. */
  left() { (this.made = undefined), (this.sure = ''); }
  versions(level: { id: string; name: string }) { (this.view = 'versions'), (this.level = level), (this.kept = undefined), (this.said = this.sure = ''), this.root.showModal(), this.draw(), void this.load(); }
  /** To write what to change in a level. */
  ask(level: { id: string; name: string }, note = '') {
    (this.view = 'notes'), (this.level = level), (this.note = note), (this.said = this.sure = ''), this.root.showModal(), this.draw();
    this.box.querySelector('textarea')!.focus();
  }
  /** An invite link was opened. */
  invited(code: string) {
    if (!this.shared.signedIn) this.code = code;
    this.on.page('mac');
    if (this.shared.signedIn) (this.said = 'You are in the shared project already.'), this.draw(); else this.box.querySelector<HTMLElement>('.go')?.focus();
  }
  /** Something in the project changed behind it. A field someone types in is left alone. */
  refresh() { if (this.view !== 'notes' && !(document.activeElement instanceof HTMLInputElement && this.box.contains(document.activeElement))) this.draw(); }

  private async load() {
    const { shared } = this;
    if (this.view === 'notes' || this.view === 'mac') return this.draw();
    try {
      if (this.view === 'versions') this.kept = await shared.get<Kept[]>(`levels/${this.level!.id}/versions`);
      else if (shared.me?.role === 'admin') this.people = await shared.get('people');
    } catch (e) { this.said = (e as Error).message; }
    this.draw();
  }

  private async act(what: string, v: string, w = '') {
    const { shared, hub, link } = this;
    if (what === 'close') return this.root.close();
    if (what === 'mac') return this.on.page('mac');
    if (what === 'who') return this.unfolded.delete(v) || this.unfolded.add(v), this.draw();
    if (this.busy) return;
    if (['remove', 'out', 'signout', 'restore'].includes(what) && this.sure !== what + v) return (this.sure = what + v), this.draw();
    (this.sure = ''), (this.said = ''), (this.busy = true);
    try {
      if (what === 'join') (this.code = v), await this.enter(link!.join((this.code = codeIn(v))));
      if (what === 'admin') {
        if (hub && !hub.who) (this.wants = true), await hub.connect();
        else await this.enter(link!.admin());
      }
      if (what === 'connect') await hub!.connect();
      if (what === 'code') await navigator.clipboard.writeText(hub!.code!), (this.said = 'Copied.');
      if (what === 'stop') (this.wants = false), await hub?.cancel();
      if (what === 'disconnect') await hub!.disconnect(), (this.said = 'Disconnected on this Mac.');
      if (what === 'folder') await this.on.choose();
      if (what === 'other') this.said = await this.on.saveThere();
      if (what === 'signout') await link!.leave(), shared.signedOut(), (this.people = undefined), this.on.changed(false);
      if (what === 'notes') { this.note = v; if (!v.trim()) throw new Error('Write what to change.'); await shared.review(this.level!.id, 'changes', v.trim()); return this.root.close(); }
      if (what === 'invite' && v.trim()) await this.invite(v.trim());
      if (what === 'again') await this.invite(this.people!.people.find((p) => p.id === v)!.name, v);
      if (what === 'copylink') await navigator.clipboard.writeText(this.made!.link), (this.said = 'The link is copied.');
      if (what === 'uninvite') await shared.do('DELETE', `invites/${v}`), (this.made = undefined);
      if (what === 'out') await shared.do('DELETE', `macs/${v}`);
      if (what === 'remove') await shared.do('DELETE', `people/${v}`), (this.made = undefined);
      if (what === 'may') await this.may(v, w);
      if (what === 'restore') await shared.restore(this.level!.id, +v), (this.said = 'That version is back. The one before it is in the list.');
      if (what === 'copy') { const old = await shared.older(this.level!.id, +v), k = this.kept!.find((x) => x.version === +v)!; this.on.copy(old, k.name); return this.root.close(); }
    } catch (e) { this.said = (e as Error).message; } finally { this.busy = false; }
    await this.load();
    if (what === 'again') this.box.querySelector('.last')?.scrollIntoView({ block: 'nearest' });
  }
  private async enter(answer: ReturnType<Link['join']>) {
    const { me } = await asked<{ me: Me }>(answer);
    this.shared.signedInAs(me), (this.code = '');
    await this.shared.now();
    this.said = `Welcome, ${me.name}.`;
    this.on.changed(true);
  }
  /** `person`: someone who is in the project already, and gets back in as who they were. */
  private async invite(name: string, person?: string) {
    const { code, until } = await this.shared.do<{ code: string; until: number }>('POST', 'invites', person ? { person } : { name });
    this.made = { name, link: `${await this.link!.address()}/join#${code}`, until, person };
  }
  /** One switch for one person. */
  private async may(person: string, what: string) {
    const p = this.people!.people.find((k) => k.id === person)!, a = { ...p.access }, all = this.shared.list.filter((l) => !l.away).map((l) => l.id);
    if (what === 'all') a.levels = a.levels === 'all' ? [] : 'all';
    else if (what.startsWith('level:')) { const id = what.slice(6), now = a.levels === 'all' ? all : a.levels; a.levels = now.includes(id) ? now.filter((k) => k !== id) : [...now, id]; }
    else { const key = what as (typeof SWITCHES)[number][0]; a[key] = !a[key]; }
    await this.shared.do('PUT', `people/${person}`, { access: a });
  }

  // ---------- what it shows ----------
  private draw() {
    const { box, shared, view } = this, small = view === 'versions' || view === 'notes';
    if (small ? !this.root.open : box.hidden) return;
    const inside = box.querySelector('.project')!, { scrollTop } = box, held = (document.activeElement as HTMLElement | null)?.dataset;
    if (small) this.root.querySelector('h2')!.textContent = view === 'versions' ? `Older versions of ${this.level!.name}` : `What to change in ${this.level!.name}`;
    box.querySelector('p')!.textContent = this.said || (shared.state === 'offline' ? 'The shared project can\'t be reached now. You can go on building: your changes are sent later.' : '');
    inside.innerHTML = view === 'versions' ? this.older() : view === 'notes' ? this.notes() : view === 'people' ? this.peoplePage() : this.macPage();
    box.scrollTop = scrollTop;
    if (held?.do) [...inside.querySelectorAll<HTMLElement>('[data-do]')].find((b) => b.dataset.do === held.do && b.dataset.v === held.v && b.dataset.w === held.w)?.focus();
  }
  private button = (what: string, v: string, name: string, sure = '') => `<button class="wide${sure && ['remove', 'signout'].includes(what) ? ' danger' : ''}" data-do="${what}" data-v="${esc(v)}">${sure && this.sure === what + v ? sure : name}</button>`;
  private toggle = (person: string, what: string, name: string, on: boolean) => `<button class="switch" role="switch" aria-checked="${on}" data-do="may" data-v="${person}" data-w="${esc(what)}"><span>${esc(name)}</span><b></b></button>`;
  private line = (name: string, about: string, buttons = '') => `<div class="line"><span>${name}<small>${about}</small></span>${buttons}</div>`;

  private macPage(): string {
    const { shared, hub, on } = this, { me } = shared, folder = on.folder();
    const code = hub?.code ? `<section class="last"><p>Type this code on GitHub, and approve:</p><b class="artcode">${esc(hub.code)}</b><div class="row">${this.button('code', '', 'Copy the code')}${this.button('stop', '', 'Cancel')}</div></section>` : '';
    return `${on.joinable() && !me ? `<section><h3>Join the shared project</h3><form data-form="join"><div class="row"><input id="invitecode" aria-label="Your invite link or code" value="${esc(this.code)}" placeholder="Paste your invite link" autocomplete="off" spellcheck="false"><button class="wide go">Join</button></div></form><p>Levels are then the same on every Mac, and older versions are kept.</p></section>` : ''}${code}
      <div class="lines">${me ? this.line('Shared project', `Signed in as ${esc(me.name)}${me.role === 'admin' ? ', the admin' : ''}`, this.button('signout', '', 'Sign out', me.role === 'admin' ? 'Really? Your levels stay here' : 'Really? You need a new link to get back in')) : on.joinable() && !this.code && !hub?.code && (!hub || hub.ready) ? this.line('Are you the admin?', 'Sign in with GitHub instead of a code', this.button('admin', '', 'Sign in as the admin')) : ''}
      ${hub?.ready && !hub.code ? this.line('GitHub', hub.who ? `Connected as ${esc(hub.who)}. Art and levels go into the game from here` : 'Connect once, and art and levels can go into the game from here', hub.who ? this.button('disconnect', '', 'Disconnect') : this.button('connect', '', 'Connect')) : ''}
      ${folder ? this.line('Art folder', folder.name ? `“${esc(folder.name)}”. New art in its inbox shows up by itself` : 'Choose one, and new art in its inbox shows up by itself', this.button('folder', '', folder.name ? 'Change' : 'Choose')) : ''}
      ${on.other ? this.line(on.other.name, on.other.about, this.button('other', '', on.other.button)) : ''}</div>`;
  }
  private peoplePage(): string {
    const { me } = this.shared;
    if (!me) return `<p>Sign in to the shared project first.</p><div class="row">${this.button('mac', '', 'Sign in')}</div>`;
    if (me.role !== 'admin') return `<div class="lines">${this.line(esc(me.name), summary(me.access))}</div><p>The admin decides who may do what.</p>`;
    if (!this.people) return '<p>Looking them up…</p>';
    const { people, invites } = this.people, levels = this.shared.list.filter((l) => !l.away);
    const made = this.made && `<section class="last"><p>Send this link to ${esc(this.made.name)}. It works once, until ${day.format(this.made.until)}.</p><p class="link">${esc(this.made.link)}</p>${this.button('copylink', '', 'Copy the link')}</section>`;
    return `<form data-form="invite"><div class="row"><input aria-label="Name of someone new" placeholder="Name of someone new" maxlength="40" autocomplete="off"><button class="wide">Invite</button></div></form>
      ${made && !this.made!.person ? made : ''}
      <div class="lines">${people.map((p) => {
        const admin = p.role === 'admin', on = this.unfolded.has(p.id), here = p.macs.some((m) => m.here), others = p.macs.filter((m) => !m.here), more = !admin || others.length;
        return this.line(esc(p.name), admin ? `Admin${here ? ', on this Mac' : ''}` : `${p.macs.length ? '' : 'Signed out. '}${summary(p.access)}`, more ? `<button class="wide" data-do="who" data-v="${p.id}" aria-expanded="${on}">${on ? 'Close' : 'Change'}</button>` : '')
          + (on && more ? `<div class="person">${admin ? '' : `${this.toggle(p.id, 'all', 'Change every level', p.access.levels === 'all')}
            ${p.access.levels === 'all' ? '' : `<div class="chosen">${levels.map((l) => this.toggle(p.id, `level:${l.id}`, l.name, (p.access.levels as string[]).includes(l.id))).join('') || '<p>There are no levels yet.</p>'}</div>`}
            ${SWITCHES.map(([k, name]) => this.toggle(p.id, k, name, p.access[k])).join('')}`}
            ${p.macs.map((m) => this.line(esc(m.name), m.here ? 'This Mac' : `Last here ${when(m.seen)}`, m.here ? '' : this.button('out', m.id, 'Sign out', admin ? 'Really?' : 'Really? They need a new link to get back in'))).join('')}
            ${admin ? '' : this.line(p.macs.length ? 'Another Mac' : 'Not signed in on any Mac', 'A new link signs them in, with the same access', this.button('again', p.id, 'Invite again'))}
            ${made && this.made!.person === p.id ? made : ''}
            ${admin ? '' : `<div class="row">${this.button('remove', p.id, `Remove ${esc(p.name)}`, 'Really remove? Their levels stay')}</div>`}</div>` : '');
      }).join('')}${invites.map((i) => this.line(esc(i.name), `${i.person ? 'Invited again' : 'Invited'}, until ${day.format(i.until)}`, this.button('uninvite', i.id, 'Cancel'))).join('')}</div>`;
  }

  private notes = () => `<form data-form="notes"><textarea aria-label="What to change" rows="5" maxlength="1000">${esc(this.note)}</textarea><button class="wide go">Send</button></form>`;
  private older(): string {
    const { kept } = this, may = this.shared.me?.access.restore && this.shared.list.find((l) => l.id === this.level!.id)?.mayEdit;
    if (!kept) return '<p>Looking them up…</p>';
    return `<div class="lines">${kept.map((k, i) => this.line(esc(when(k.at)), `${esc(k.by)}${i ? '' : ', the newest'}`, this.button('copy', `${k.version}`, 'Open a copy') + (i && may ? this.button('restore', `${k.version}`, 'Go back to this', 'Really go back?') : ''))).join('')}</div>`;
  }
}
