// What the level menu and Share show: the levels in their folders, and a level's way into the game. Only text in and text out; main.ts knows the levels and does the work.

import { SAVE_FILE } from './store';
import { PATH, STEPS, type Stage } from './review';
import { CTRL, esc } from './html';
import type { Colour, Folder, Folders } from '../../server/folders';

export const FOLDER = '<svg class="mark" viewBox="0 0 24 24"><path d="M3.5 7a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/></svg>';
const CHEVRON = '<svg class="chev" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>', FIND = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/></svg>';
const SEVERAL = '<svg viewBox="0 0 24 24"><path d="m3.5 7 2 2 3.5-4M3.5 16l2 2 3.5-4M13 7h7.5M13 16h7.5"/></svg>';
const DOTS = '<svg viewBox="0 0 24 24"><path d="M5 12h.1M12 12h.1M19 12h.1" stroke-width="3"/></svg>', BACK = '<svg viewBox="0 0 24 24"><path d="M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3"/></svg>', FILE = '<svg viewBox="0 0 24 24"><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14"/></svg>', PERSON = '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M5 20c1-4 4-5 7-5s6 1 7 5"/></svg>';

export interface LevelRow {
  i: number; /** What it is called in the folders. */ id: string; name: string; /** Where it is on its way, or who has it. */ word: string; shared: boolean;
  /** Who changed it last, in the shared project, and when. */ by?: string; at?: number;
  /** How many new features it could have and doesn't. */ fresh?: number;
}
/** What the menu shows of an episode of the game plan. It is a folder there too, and the plan says which levels are in it. */
export interface EpisodeRow { id: string; name: string; ink: string; /** Its number, or P. */ tag: string; /** How many levels are planned. */ of: number; /** The levels that are made, in order, with their numbers. */ levels: Map<string, string> }
export interface MenuShows {
  rows: LevelRow[]; /** The episodes come first, as a level is shown in the first folder that has it. */ folders: Folders; episodes: ReadonlyMap<string, EpisodeRow>; /** Folders that are folded in. */ shut: ReadonlySet<string>; /** What is looked for. */ query: string; now: number;
  open: number; signedIn: boolean; /** May put levels in the shared project. */ mayShare: boolean;
  /** The id of the level or folder that gets a name. */ naming?: string; /** A new level gets its size, for this folder ('': for none). */ sizing?: string;
  /** The levels that are chosen, by id, while several can be. */ picks?: ReadonlySet<string>;
  said: string; /** What was said can be taken back. */ undo: boolean;
  /** Levels of the game that are not in the list, by file. */ inGame: string[];
  away: { id: string; name: string }[]; mayBring: boolean; unread: string[];
  /** What this editor could not read, in the backup. */ lost: { name: string; when: string }[];
  /** Folded parts that are open. */ unfolded: ReadonlySet<string>;
}
/** How big a new level can be, in tiles across. */
export const SIZES: readonly (readonly [number, string])[] = [[16, 'Tiny'], [32, 'Medium'], [48, 'Large'], [64, 'Huge'], [96, 'Giant'], [128, 'Enormous'], [256, 'Gigantic'], [512, 'Colossal']];
export const INKS: Record<Colour, string> = { green: '#86c95f', blue: '#7ba4ff', teal: '#45c4c2', orange: '#f0915a', pink: '#e58acb', yellow: '#ffd75e' };
/** The dot beside where a level is on its way. */
const DOT: Record<string, string> = { Ready: INKS.yellow, 'To change': INKS.orange, Approved: INKS.blue, Sent: INKS.green, 'In the game': INKS.green };
export const fileName = (f: string) => f.replace(/-/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase());


export function ago(at: number, now: number): string {
  const m = Math.floor((now - at) / 60_000), h = Math.floor(m / 60), d = Math.floor(h / 24), some = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'} ago`;
  return m < 1 ? 'just now' : m < 60 ? some(m, 'minute') : h < 24 ? some(h, 'hour') : d < 14 ? (d === 1 ? 'yesterday' : some(d, 'day')) : new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/** The levels as the folders have them. `loose`: in none, those nobody has put in order last. */
export function sorted<T extends { id: string }>(rows: readonly T[], f: Folders): { folders: (Folder & { rows: T[] })[]; loose: T[] } {
  const all = new Map(rows.map((r) => [r.id, r])), out = (ids: string[]) => ids.flatMap((id) => { const r = all.get(id); all.delete(id); return r ? [r] : []; });
  const folders = f.list.map((k) => ({ ...k, rows: out(k.levels) }));
  return { folders, loose: [...out(f.loose), ...all.values()] };
}

/** The folders with the episodes in front. */
export const withEpisodes = (f: Folders, episodes: Iterable<EpisodeRow>): Folders => ({ ...f, list: [...[...episodes].map((e): Folder => ({ id: e.id, name: e.name, colour: 'yellow', levels: [...e.levels.keys()] })), ...f.list] });
/** What `shut` calls a folder. An episode where nothing is made yet is folded until it is opened. */
export const shutKey = (id: string, empty: boolean) => (empty ? `+${id}` : id);

/** The levels by id as they stand in the menu. Without those that are folded in or not found, if `seen`. */
export function inOrder(s: Pick<MenuShows, 'rows' | 'folders' | 'shut' | 'query'>, seen = false): string[] {
  const { folders, loose } = sorted(s.rows, s.folders), q = s.query.trim().toLowerCase();
  return [...folders, { id: '', rows: loose }].flatMap((f) => f.rows.filter((r) => !seen || (q ? r.name.toLowerCase().includes(q) : !s.shut.has(f.id))).map((r) => r.id));
}

/** The part of the menu that scrolls. Typing in the search field draws only this again. */
export function levelList(s: MenuShows): string {
  const { folders, loose } = sorted(s.rows, s.folders), q = s.query.trim().toLowerCase();
  const name = (value: string, label: string) => `<div class="line naming"><input id="lname" aria-label="${label}" maxlength="40" value="${esc(value)}"><button class="wide" data-m="named">Done</button></div>`;
  const nos = new Map([...s.episodes.values()].flatMap((e) => [...e.levels])), isShut = (f: Folder & { rows: LevelRow[] }) => { const empty = s.episodes.has(f.id) && !f.rows.length; return empty !== s.shut.has(shutKey(f.id, empty)); };
  const row = (r: LevelRow, where = '') => {
    if (r.id === s.naming) return name(r.name, 'Level name');
    const who = r.by && r.at !== undefined && !where ? ` · ${esc(r.by)}, ${ago(r.at, s.now)}` : '', small = `${where ? `${esc(where)} · ` : ''}${r.shared ? `<b style="--dot:${DOT[r.word] ?? '#8f8e8a'}">${esc(r.word)}</b>${who}` : s.signedIn ? 'Only on this Mac' : ''}`.replace(/ · $/, '');
    return `<div class="lev"${r.i === s.open ? ' data-now' : ''}${q ? '' : ` data-sort="level:${r.id}"`} data-name="${esc(r.name)}"><button class="lv" data-m="open" data-v="${r.i}" data-grab aria-current="${r.i === s.open}"${s.picks ? ` aria-pressed="${s.picks.has(r.id)}"` : ''}><i class="tick"></i><canvas data-pic="${r.i}" width="128" height="80"></canvas><span>${nos.has(r.id) ? `<i class="nr">${nos.get(r.id)}</i>` : ''}${esc(r.name)}${small && `<small>${small}</small>`}</span>${r.fresh ? `<b class="badge" title="${r.fresh === 1 ? '1 new feature isn\'t' : `${r.fresh} new features aren\'t`} in this level yet. Open it and press Update level">${r.fresh} new</b>` : ''}</button><button class="tiny" data-m="more" data-v="${r.i}" aria-label="More for ${esc(r.name)}" title="More for this level" aria-haspopup="true" aria-expanded="false">${DOTS}</button></div>`;
  };
  if (q) {
    const hits = [...folders, { name: '', rows: loose }].flatMap((f) => f.rows.filter((r) => r.name.toLowerCase().includes(q)).map((r) => row(r, f.name)));
    return hits.length ? `<div class="levs">${hits.join('')}</div>` : `<p>No level is called “${esc(s.query.trim())}”.</p>`;
  }
  const episode = (f: (typeof folders)[number], e: EpisodeRow) => `<div class="folder" style="--mark:${e.ink}" data-sort="episode:${f.id}" data-into="level:${f.id}" data-name="${esc(f.name)}"><div class="fhead"><button class="lv" data-m="fold" data-v="${f.id}" data-grab aria-expanded="${!isShut(f)}">${CHEVRON}<em class="tag">${e.tag}</em><span>${esc(f.name)}</span><i${e.of ? ` title="${f.rows.length} of ${e.of} planned ${e.of === 1 ? 'level' : 'levels'} made"` : ''}>${e.of ? `${f.rows.length} of ${e.of}` : ''}</i></button><button class="tiny" data-m="moreepisode" data-v="${f.id}" aria-label="More for ${esc(f.name)}" title="More for this episode" aria-haspopup="true" aria-expanded="false">${DOTS}</button></div>${isShut(f) ? '' : `<div class="levs">${f.rows.map((r) => row(r)).join('') || '<p>Nothing made yet. Drag a level here.</p>'}</div>`}</div>`;
  const folder = (f: (typeof folders)[number]) => s.episodes.has(f.id) ? episode(f, s.episodes.get(f.id)!) : `<div class="folder" style="--mark:${INKS[f.colour]}" data-sort="folder:${f.id}" data-into="level:${f.id}" data-name="${esc(f.name)}">${f.id === s.naming ? name(f.name, 'Folder name') : `<div class="fhead"><button class="lv" data-m="fold" data-v="${f.id}" data-grab aria-expanded="${!s.shut.has(f.id)}">${CHEVRON}${FOLDER}<span>${esc(f.name)}</span><i>${f.rows.length}</i></button><button class="tiny" data-m="morefolder" data-v="${f.id}" aria-label="More for ${esc(f.name)}" title="More for this folder" aria-haspopup="true" aria-expanded="false">${DOTS}</button></div>`}${s.shut.has(f.id) ? '' : `<div class="levs">${f.rows.map((r) => row(r)).join('') || '<p>Nothing here yet. Drag a level here.</p>'}</div>`}</div>`;
  const fold = (id: string, title: string, list: string[]) => (list.length ? `<details data-fold="${id}"${s.unfolded.has(id) ? ' open' : ''}><summary>${title}<i>${list.length}</i></summary><div class="list">${list.join('')}</div></details>` : '');
  const folds = fold('game', 'Levels in the game', s.inGame.map((f) => `<button class="lv" data-m="game" data-v="${f}"><span>${fileName(f)}</span></button>`)) + fold('away', 'Put away', s.away.map((l) => `<div class="line"><span class="lv">${esc(l.name)}</span>${s.mayBring ? `<button class="wide small" data-m="bring" data-v="${l.id}">Bring back</button>` : ''}</div>`)) + fold('lost', 'Could not be opened', s.lost.map((l, i) => `<button class="lv" data-m="lost" data-v="${i}" title="Save the backup as a file"><span>${esc(l.name)}</span><i>${esc(l.when)}</i></button>`));
  const alone = s.signedIn && s.mayShare ? s.rows.filter((r) => !r.shared).length : 0;
  const planned = s.episodes.size, own = folders.length - planned;
  return `${planned ? '<h3>In the game plan</h3>' : ''}${folders.slice(0, planned).map(folder).join('')}${planned && own ? '<h3>Not in the plan</h3>' : ''}${folders.slice(planned).map(folder).join('')}
    ${loose.length || folders.length ? `<div class="folder none" data-into="level:">${own ? '<h3>Not in a folder</h3>' : planned ? '<h3>Not in the plan</h3>' : ''}<div class="levs">${loose.map((r) => row(r)).join('') || `<p>Every level is in ${own ? 'a folder' : 'the plan'}.</p>`}</div></div>` : ''}
    ${alone ? `<div class="alone"><span>${alone === 1 ? '1 level is' : `${alone} levels are`} only on this Mac</span><button class="wide small" data-m="shareall">${alone === 1 ? 'Share it' : 'Share them'}</button></div>` : ''}
    ${s.unread.length ? `<p>${s.unread.map(esc).join(', ')}: made with a newer editor. Update to open ${s.unread.length === 1 ? 'it' : 'them'}.</p>` : ''}
    ${folds ? `<div class="folds">${folds}</div>` : ''}`;
}

/** What can be done, at the foot of the menu. */
export function menuFoot(s: MenuShows): string {
  const told = `<div class="told"><p id="said" role="status">${esc(s.said)}</p>${s.said && s.undo ? '<button class="wide small" data-m="undo">Undo</button>' : ''}</div>`;
  if (s.picks) {
    const n = s.picks.size, seen = inOrder(s, true), hidden = n - seen.filter((id) => s.picks!.has(id)).length, off = n ? '' : ' disabled';
    return `${told}<div class="told"><p role="status">${n === 1 ? '1 level' : `${n} levels`} chosen${hidden ? `<small>${hidden} not in sight</small>` : ''}</p><button class="wide small" data-m="every">${seen.length && n - hidden === seen.length ? 'Choose none' : 'Choose all'}</button><button class="wide small" data-m="several">Done</button></div>
    <div class="row"><button class="wide" data-m="movepicks" aria-haspopup="true" aria-expanded="false"${off}>Move to…</button><button class="wide" data-m="morepicks" aria-haspopup="true" aria-expanded="false"${off}>More…</button></div>`;
  }
  const size = s.sizing === undefined ? '' : `<section><h3>How big?${s.sizing ? ` It goes in ${esc(s.folders.list.find((f) => f.id === s.sizing)?.name ?? '')}.` : ''}</h3><div class="seg wrap" role="group" aria-label="Size">${SIZES.map(([n, name]) => `<button data-m="new" data-v="${n}" title="${n} × ${n} tiles">${name}</button>`).join('')}</div><p>It can be made bigger later.</p></section>`;
  return `${told}${size}
    <div class="row"><button class="wide" data-m="sizes" aria-pressed="${s.sizing !== undefined}">New level</button><button class="wide" data-m="newfolder">New folder</button><button class="wide" data-m="openmore" aria-haspopup="true" aria-expanded="false">Open…</button></div>`;
}

export function levelMenu(s: MenuShows): string {
  return `<div class="find">${FIND}<input id="lfind" type="search" placeholder="Find a level" aria-label="Find a level" autocomplete="off" spellcheck="false" value="${esc(s.query)}"><button class="tiny" data-m="several" aria-pressed="${!!s.picks}" aria-label="Choose several" title="Choose several. Or hold ${CTRL} or Shift and click them">${SEVERAL}</button></div>
    <div class="levels">${levelList(s)}</div>
    <div class="foot">${menuFoot(s)}</div>`;
}

export interface ShareShows {
  name: string;
  /** `alone`: only here. `none`: nobody has signed in here. */ state: 'shared' | 'alone' | 'none';
  /** There is a shared project to sign in to. */ joinable: boolean; mayShare: boolean;
  at: number; /** The word for where it is. */ word: string; stage?: Stage; /** A step is on its way. */ busy: boolean; /** Another level in the game has its place. */ replacing: boolean;
  others: { i: number; name: string; text: string }[];
  said: string;
}
/** What the next step is for, when nothing has been said about the level yet. */
const NEXT: Record<string, string> = { ready: 'Mark it as ready when it can be looked at.', approve: 'Approve it when it is good enough for the game.' };

export function sharePanel(s: ShareShows): string {
  const { stage } = s, steps = stage?.steps ?? [], go = steps[0] && ['ready', 'approve', 'put'].includes(steps[0]) ? steps[0] : undefined;
  const step = (k: (typeof steps)[number]) => `<button class="wide${k === go ? ' go' : ''}" data-step="${k}"${s.busy ? ' disabled' : ''}>${k === 'put' && s.replacing ? 'Really replace the one in the game?' : STEPS[k]}</button>`;
  const say = s.state === 'none' ? (s.joinable ? 'In the shared project, levels are the same on every Mac, and older versions are kept.' : 'Save it as a file, to give to someone else.') : s.state === 'alone' ? (s.mayShare ? 'Only you have this level. When it is shared, everyone in the project can see it.' : 'Only you have this level. You can\'t add levels to the shared project.') : stage?.text || NEXT[go ?? ''] || 'Everyone in the shared project can see it.';
  const file = `<button class="wide${s.state === 'none' && !s.joinable ? ' go' : ''}" data-m="file">${SAVE_FILE}</button>`;
  return `<h2>Share ${esc(s.name)}</h2>
    ${stage ? `<div class="path">${PATH.map((n, i) => `<span class="${i < s.at ? 'done' : i === s.at ? 'now' : ''}"${i === s.at ? ' aria-current="step"' : ''}>${i === s.at && i === 3 ? esc(s.word) : n}</span>`).join('')}</div>` : ''}
    <section><p class="stage">${esc(say)}</p>${steps.map(step).join('')}${s.state === 'alone' && s.mayShare ? '<button class="wide go" data-m="sharethis">Share it</button>' : ''}${s.state === 'none' && s.joinable ? '<button class="wide go" data-m="join">Join the shared project</button>' : ''}${s.state === 'shared' ? '' : file}<p id="sharesaid" role="status">${esc(s.said)}</p></section>
    ${s.others.length ? `<section><h3>${s.others.length === 1 ? 'Another level waits for you' : 'Other levels wait for you'}</h3><div class="list">${s.others.map((l) => `<button class="lv" data-m="open" data-v="${l.i}"><span>${esc(l.name)}<small>${esc(l.text)}</small></span><i>Open</i></button>`).join('')}</div></section>` : ''}
    ${s.state === 'none' ? '' : `<div class="list end">${s.state === 'shared' ? `<button class="lv" data-m="versions">${BACK}<span>Older versions</span></button><button class="lv" data-m="file">${FILE}<span>${SAVE_FILE}</span></button>` : ''}<button class="lv" data-m="people">${PERSON}<span>People and access</span></button></div>`}`;
}
