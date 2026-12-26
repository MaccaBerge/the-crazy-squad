// What's new, in Settings: which version this is, when it came out, and what each one brought. The words come from notes/,
// packed beside the build (scripts/notes.mjs). At the start only build.json is read; the notes wait until someone looks.

import { when } from './projectDialog';
import type { Update } from './desktop';
import { esc } from './html';

/** /build.json. A site from before the notes has only the number. */
export interface Build { build: number; date?: string; /** The build of the newest note. */ news?: number }
export interface Note { build: number; date: string; in: 'editor' | 'game' | 'both'; kind: 'new' | 'better' | 'fixed'; title: string; text: string }
export interface AppNow { /** Something about it that has to be said. */ text?: string; /** What the button does now. */ act?: string }

const SEEN = 'crazy-squad/editor-news', FIRST = 20, MORE = 40;
const long = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }), withYear = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export function dayOf(date: string, now = Date.now()): string {
  const d = new Date(date), n = new Date(now), days = Math.round((new Date(n).setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : d.getFullYear() === n.getFullYear() ? long.format(d) : withYear.format(d);
}

/** The notes, newest first, under their days. What came after build `since` is new to this person and stands first, all of it. */
export function newsList(notes: readonly Note[], since: number, shown = FIRST, now = Date.now()): string {
  const fresh = notes.filter((n) => n.build > since), rest = notes.slice(fresh.length, Math.max(shown, fresh.length)), left = notes.length - fresh.length - rest.length;
  const days = (list: readonly Note[]) => {
    const by = new Map<string, Note[]>();
    for (const n of list) { const day = dayOf(n.date, now); by.set(day, [...(by.get(day) ?? []), n]); }
    return [...by].map(([day, all]) => `<section><h3>${day}</h3><ul>${all.map((n) => {
      const about = [n.in === 'game' && 'In the game', n.kind === 'fixed' && 'Fixed'].filter(Boolean).join(', ');
      return `<li><b>${esc(n.title)}</b>${about ? `<small>${about}</small>` : ''}<p>${esc(n.text)}</p></li>`;
    }).join('')}</ul></section>`).join('');
  };
  return `${fresh.length ? `<div class="fresh"><h2>New since you were last here</h2>${days(fresh)}</div>` : ''}${fresh.length && rest.length ? '<h2>Before that</h2>' : ''}${days(rest)}${left ? '<button class="wide" data-do="older">Show older</button>' : ''}`;
}

/** The window that says an update is here. It lies on top but takes no focus and stops nothing: someone may be painting or writing.
 * It stays with whichever window is open, or that one would cover it. */
export function offerUpdate(box: HTMLElement, go: () => void) {
  let last = '', put = false; // which update it told about, and whether it is up
  const place = () => { const on = [...document.querySelectorAll('dialog[open]')].pop() ?? document.body; if (put && box.parentElement !== on) on.append(box); };
  for (const d of document.querySelectorAll('dialog')) d.addEventListener('toggle', (e) => { if (e.target === d) place(); });
  box.addEventListener('click', (e) => {
    const what = (e.target as Element).closest<HTMLElement>('[data-do]')?.dataset.do;
    if (what === 'later') box.hidden = !(put = false);
    if (what === 'update') go();
  });
  return (now: Update) => {
    const which = now.ready || now.newApp ? `${now.ready} ${now.build}` : '';
    if (which === last) return; // it was put off, or is up already
    (last = which), (put = !!which), (box.hidden = !put);
    if (put) (box.innerHTML = offerText(now)), place();
  };
}
export function offerText({ ready, notes }: Update, now = Date.now()): string {
  const news = !ready ? '<p>It can\'t come by itself: download the app and put it in Applications, over the old one.</p>' : !notes ? '<p>What is new is shown once it is in.</p>' : notes.length ? newsList(notes, Infinity, Infinity, now) : '<p>Small things behind the scenes this time.</p>';
  return `<header><h2>${ready ? 'A new update is available' : 'A new app is available'}</h2><small>Your work is kept.</small></header><div class="news">${news}</div><footer><button class="wide" data-do="later">Later</button><button class="wide go" data-do="update">${ready ? 'Update now' : 'Get the new app'}</button></footer>`;
}

export class News {
  /** Undefined in a browser that has no build to tell about. */
  now?: Build;
  private notes?: Note[];
  private failed = false;
  private shown = FIRST;
  /** What this person had seen when the editor opened. It stays until next time, so what is new can be told apart. */
  private since = 0;
  private read = false;

  constructor(private readonly box: HTMLElement, private readonly storage: Pick<Storage, 'getItem' | 'setItem'>, private readonly on: { app(): AppNow | undefined; update(): void; /** Whether there is something unread may have changed. */ changed(): void }) {
    box.addEventListener('click', (e) => {
      const what = (e.target as Element).closest<HTMLElement>('[data-do]')?.dataset.do;
      if (what === 'update') on.update();
      if (what === 'older') (this.shown += MORE), this.draw();
      if (what === 'again') void this.load();
    });
  }
  /** Something came since this person last looked. */
  get unread() { return !this.read && (this.now?.news ?? 0) > this.since; }

  async start() {
    const now = await fetched<Build>('/build.json').catch(() => undefined);
    if (!now?.build) return;
    this.now = now;
    // Someone who never looked gets the newest only, not the whole story as news.
    this.since = Number(this.storage.getItem(SEEN)) || (now.news ?? 0) - 1;
    this.on.changed();
  }
  show() { (this.shown = FIRST), this.draw(), (this.box.scrollTop = 0), void this.load(); }
  private async load() {
    if (!this.notes) {
      this.failed = false;
      try { this.notes = await fetched<Note[]>('/notes.json'); } catch { this.failed = true; }
      this.draw();
    }
    if (!this.notes || this.read) return;
    this.read = true;
    try { this.storage.setItem(SEEN, `${this.now!.build}`); } catch { /* it is news again next time */ }
    this.on.changed();
  }
  draw() {
    const { now, notes } = this, app = this.on.app();
    const version = now ? `Build ${now.build}${now.date ? `, from ${when(Date.parse(now.date))}` : ''}` : '', about = [version, app && (app.text ?? 'It updates by itself')].filter(Boolean).join('. ');
    this.box.innerHTML = `<div class="news"><div class="lines"><div class="line"><span>Crazy Squad Editor<small>${esc(about)}</small></span>${app?.act ? `<button class="wide go" data-do="update">${esc(app.act)}</button>` : ''}</div></div>
      ${notes ? newsList(notes, this.since, this.shown) : this.failed ? '<p>What is new could not be read.</p><button class="wide" data-do="again">Try again</button>' : ''}</div>`;
  }
}
async function fetched<T>(from: string): Promise<T> { const r = await fetch(from); if (!r.ok) throw new Error(`${from}: ${r.status}`); return r.json() as Promise<T>; }
