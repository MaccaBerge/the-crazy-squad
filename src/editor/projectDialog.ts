// The shared project's window: joining it, who may do what, levels that were put away, and a level's older versions.
// It shows and asks. The service decides (server/project.ts), and src/project/sync.ts keeps the levels the same.

import type { Access, Invite, Kept, Me, Person } from '../../server/access';
import { asked, type Link } from '../project/link';
import type { Shared } from '../project/sync';
import type { Desktop } from './desktop';
import { Hub } from './github';

const esc = (s: unknown) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const CROSS = '<svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg>';
/** The switches on the People page. Which levels someone may change comes before them. */
const SWITCHES: [Exclude<keyof Access, 'levels'>, string][] = [['create', 'Make new levels'], ['restore', 'Go back to older versions'], ['away', 'Put levels away'], ['approve', 'Approve levels'], ['art', 'Approve new art']];

const day = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }), clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
export function when(at: number, now = Date.now()): string {
  const d = new Date(at), n = new Date(now), days = Math.round((new Date(n).setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
  return now - at < 90_000 && now >= at ? 'just now' : `${days === 0 ? 'today' : days === 1 ? 'yesterday' : day.format(d)} at ${clock.format(d)}`;
}

export interface ProjectHooks {
  /** Levels that are only on this Mac, by their place in the list. */
  locals(): { i: number; name: string }[];
  share(i: number): void;
  /** Opens an older version as a level of its own. */
  copy(text: string, name: string): void;
  /** Someone signed in or out. */
  changed(entered: boolean): void;
  closed(): void;
}

export class ProjectDialog {
  private view: 'home' | 'versions' | 'notes' = 'home';
  private level?: { id: string; name: string };
  private kept?: Kept[];
  private people?: { people: Person[]; invites: Invite[] };
  private made?: { name: string; link: string; until: number };
  private said = '';
  private code = '';
  private note = ''; // what to change, as it is being written
  private sure = ''; // what the next click on a button really does
  private busy = false;
  private wants = false; // signing in to GitHub, to be admin here
  private readonly hub?: Hub;

  constructor(private readonly root: HTMLDialogElement, private readonly shared: Shared, private readonly link: Link, private readonly on: ProjectHooks, github?: Desktop['github']) {
    if (github) this.hub = new Hub(github, (said) => { if (this.wants && this.hub?.who && !this.hub.code) (this.wants = false), void this.act('admin', ''); else if (this.wants && said) (this.wants = false), (this.said = said); this.draw(); });
    root.innerHTML = `<header class="bar"><h2 id="projecttitle"></h2><button class="tiny" data-do="close" aria-label="Close" title="Close">${CROSS}</button></header><p role="status"></p><div class="project"></div>`;
    root.addEventListener('click', (e) => {
      if (e.target === root) return root.close();
      const b = (e.target as Element).closest<HTMLElement>('[data-do]');
      if (b) void this.act(b.dataset.do!, b.dataset.v ?? '', b.dataset.w ?? '');
    });
    root.addEventListener('submit', (e) => { e.preventDefault(); const f = e.target as HTMLFormElement; void this.act(f.dataset.form!, f.querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea')!.value); });
    root.addEventListener('close', () => { (this.made = undefined), (this.sure = ''), on.closed(); });
  }
  get open() { return this.root.open; }

  show(level?: { id: string; name: string }) {
    (this.view = level ? 'versions' : 'home'), (this.level = level), (this.kept = undefined), (this.said = this.sure = '');
    if (!this.root.open) this.root.showModal();
    this.draw();
    void this.load();
  }
  /** To write what to change in a level. */
  ask(level: { id: string; name: string }, note = '') {
    (this.view = 'notes'), (this.level = level), (this.note = note), (this.said = this.sure = '');
    if (!this.root.open) this.root.showModal();
    this.draw();
    this.root.querySelector('textarea')!.focus();
  }
  /** An invite link was opened. */
  invited(code: string) {
    if (this.shared.signedIn) return this.show(), (this.said = 'You are in the shared project already.'), this.draw();
    this.code = code;
    this.show();
    this.root.querySelector<HTMLElement>('.go')?.focus();
  }
  /** Something in the project changed behind it. A field someone types in is left alone. */
  refresh() { if (this.root.open && this.view !== 'notes' && !(document.activeElement instanceof HTMLInputElement && this.root.contains(document.activeElement))) this.draw(); }

  private async load() {
    const { shared } = this;
    if (this.view === 'notes') return this.draw();
    try {
      if (this.level) this.kept = await shared.get<Kept[]>(`levels/${this.level.id}/versions`);
      else if (shared.me?.role === 'admin') this.people = await shared.get('people');
    } catch (e) { this.said = (e as Error).message; }
    this.draw();
  }

  private async act(what: string, v: string, w = '') {
    const { shared } = this;
    if (what === 'close') return this.root.close();
    if (this.busy) return;
    if (['remove', 'out', 'signout', 'restore'].includes(what) && this.sure !== what + v) return (this.sure = what + v), this.draw();
    (this.sure = ''), (this.said = ''), (this.busy = true);
    try {
      if (what === 'join') await this.enter(this.link.join((this.code = v)));
      if (what === 'admin') {
        if (this.hub && !this.hub.who) (this.wants = true), await this.hub.connect();
        else await this.enter(this.link.admin());
      }
      if (what === 'stop') (this.wants = false), await this.hub?.cancel();
      if (what === 'signout') await this.link.leave(), shared.signedOut(), (this.people = undefined), this.on.changed(false);
      if (what === 'notes') { this.note = v; if (!v.trim()) throw new Error('Write what to change.'); await shared.review(this.level!.id, 'changes', v.trim()); return this.root.close(); }
      if (what === 'share') this.on.share(+v), await shared.now();
      if (what === 'shareall') { for (const l of this.on.locals()) this.on.share(l.i); await shared.now(); }
      if (what === 'back') await shared.do('POST', `levels/${v}/away`, { away: false });
      if (what === 'invite' && v.trim()) { const { code, until } = await shared.do<{ code: string; until: number }>('POST', 'invites', { name: v }); this.made = { name: v.trim(), link: `${await this.link.address()}/join#${code}`, until }; }
      if (what === 'copylink') await navigator.clipboard.writeText(this.made!.link), (this.said = 'The link is copied.');
      if (what === 'uninvite') await shared.do('DELETE', `invites/${v}`), (this.made = undefined);
      if (what === 'out') await shared.do('DELETE', `macs/${v}`);
      if (what === 'remove') await shared.do('DELETE', `people/${v}`);
      if (what === 'may') await this.may(v, w);
      if (what === 'restore') await shared.restore(this.level!.id, +v), (this.said = 'That version is back. The one before it is in the list.');
      if (what === 'copy') { const old = await shared.get<{ text: string }>(`levels/${this.level!.id}/versions/${v}`), k = this.kept!.find((x) => x.version === +v)!; this.on.copy(old.text, k.name); return this.root.close(); }
    } catch (e) { this.said = (e as Error).message; } finally { this.busy = false; }
    await this.load();
  }
  private async enter(answer: ReturnType<Link['join']>) {
    const { me } = await asked<{ me: Me }>(answer);
    this.shared.signedInAs(me), (this.code = '');
    await this.shared.now();
    this.said = `Welcome, ${me.name}.`;
    this.on.changed(true);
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
    if (!this.root.open) return;
    const box = this.root.querySelector('.project')!, { scrollTop } = this.root, held = (document.activeElement as HTMLElement | null)?.dataset, { shared } = this;
    this.root.querySelector('h2')!.textContent = this.view === 'versions' ? `Older versions of ${this.level!.name}` : this.view === 'notes' ? `What to change in ${this.level!.name}` : 'Shared project';
    this.root.querySelector('p')!.textContent = this.said || (shared.state === 'offline' ? 'The shared project can\'t be reached now. You can go on building: your changes are sent later.' : '');
    box.innerHTML = this.view === 'versions' ? this.versions() : this.view === 'notes' ? this.notes() : shared.signedIn ? this.home() : this.door();
    this.root.scrollTop = scrollTop;
    if (held?.do) [...box.querySelectorAll<HTMLElement>('[data-do]')].find((b) => b.dataset.do === held.do && b.dataset.v === held.v && b.dataset.w === held.w)?.focus();
  }
  private button = (what: string, v: string, name: string, sure = '', more = '') => `<button class="wide${sure ? ' danger' : ''}" data-do="${what}" data-v="${esc(v)}" ${more}>${sure && this.sure === what + v ? sure : name}</button>`;
  private toggle = (person: string, what: string, name: string, on: boolean) => `<button class="switch" role="switch" aria-checked="${on}" data-do="may" data-v="${person}" data-w="${esc(what)}"><span>${esc(name)}</span><b></b></button>`;

  private door(): string {
    const { hub } = this;
    return `<form data-form="join"><label for="invitecode">Your invite code</label><div class="row"><input id="invitecode" value="${esc(this.code)}" placeholder="ABCD-EFGH-JKLM-NPQR" autocomplete="off" spellcheck="false" maxlength="24"><button class="wide go">Join</button></div></form>
      <p>With the shared project, levels are the same on every Mac, and older versions are kept.</p>
      ${this.code ? '' : hub?.code ? `<section><h3>Type this code on GitHub</h3><p class="artcode">${esc(hub.code)}</p>${this.button('stop', '', 'Cancel')}</section>` : hub && !hub.ready ? '' : `<section>${this.button('admin', '', 'Sign in as the admin, with GitHub')}</section>`}`;
  }

  private home(): string {
    const { shared, people } = this, me = shared.me!, admin = me.role === 'admin', locals = this.on.locals(), away = shared.list.filter((l) => l.away);
    return `<p>You are signed in as <strong>${esc(me.name)}</strong>${admin ? ', the admin' : ''}.</p>
      ${locals.length && me.access.create ? `<section><h3>Only on this Mac</h3>${locals.map((l) => `<div class="line"><span>${esc(l.name)}</span>${this.button('share', `${l.i}`, 'Share')}</div>`).join('')}${locals.length > 1 ? this.button('shareall', '', 'Share all of them') : ''}</section>` : ''}
      ${admin && people ? this.peoplePage() : ''}
      ${away.length ? `<section><h3>Put away</h3>${away.map((l) => `<div class="line"><span>${esc(l.name)}</span>${me.access.away ? this.button('back', l.id, 'Bring back') : ''}</div>`).join('')}</section>` : ''}
      <section>${this.button('signout', '', 'Sign out on this Mac', 'Really sign out? Your levels stay on this Mac')}</section>`;
  }
  private peoplePage(): string {
    const { people, invites } = this.people!, levels = this.shared.list.filter((l) => !l.away);
    return `<section><h3>Invite someone</h3><form data-form="invite"><div class="row"><input aria-label="Name" placeholder="Name" maxlength="40" autocomplete="off"><button class="wide">Make a link</button></div></form>
      ${this.made ? `<div class="last"><p>Send this link to ${esc(this.made.name)}. It works once, until ${day.format(this.made.until)}.</p><p class="link">${esc(this.made.link)}</p>${this.button('copylink', '', 'Copy the link')}</div>` : ''}
      ${invites.map((i) => `<div class="line"><span>${esc(i.name)} <i>invited, until ${day.format(i.until)}</i></span>${this.button('uninvite', i.id, 'Cancel')}</div>`).join('')}</section>
      ${people.map((p) => `<section><h3>${esc(p.name)}${p.role === 'admin' ? ' (admin)' : ''}</h3>
        ${p.role === 'admin' ? '' : `${this.toggle(p.id, 'all', 'Change every level', p.access.levels === 'all')}
        ${p.access.levels === 'all' ? '' : `<div class="chosen">${levels.map((l) => this.toggle(p.id, `level:${l.id}`, l.name, p.access.levels.includes(l.id))).join('') || '<p>There are no levels yet.</p>'}</div>`}
        ${SWITCHES.map(([k, name]) => this.toggle(p.id, k, name, p.access[k])).join('')}`}
        ${p.macs.map((m) => `<div class="line"><span>${esc(m.name)} <i>${m.here ? 'this Mac' : `last here ${when(m.seen)}`}</i></span>${m.here ? '' : this.button('out', m.id, 'Sign out', 'Really?')}</div>`).join('')}
        ${p.role === 'admin' ? '' : this.button('remove', p.id, `Remove ${esc(p.name)}`, 'Really remove? Their levels stay')}</section>`).join('')}`;
  }

  private notes = () => `<form data-form="notes"><textarea aria-label="What to change" rows="5" maxlength="1000">${esc(this.note)}</textarea><button class="wide go">Send</button></form>`;
  private versions(): string {
    const { kept } = this, may = this.shared.me?.access.restore && this.shared.list.find((l) => l.id === this.level!.id)?.mayEdit;
    if (!kept) return '<p>Looking them up…</p>';
    return kept.map((k, i) => `<div class="line"><span>${esc(when(k.at))} <i>${esc(k.by)}${i ? '' : ', newest'}</i></span>${this.button('copy', `${k.version}`, 'Open a copy')}${i && may ? this.button('restore', `${k.version}`, 'Go back to this', 'Really go back?', '') : ''}</div>`).join('');
  }
}
