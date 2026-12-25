// What the level menu and Share show. Only text in and text out; main.ts knows the levels and does the work.

import { SAVE_FILE } from './store';
import { PATH, STEPS, type Stage } from './review';
import { esc } from './html';

const DOTS = '<svg viewBox="0 0 24 24"><path d="M5 12h.1M12 12h.1M19 12h.1" stroke-width="3"/></svg>', BACK = '<svg viewBox="0 0 24 24"><path d="M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3"/></svg>', FILE = '<svg viewBox="0 0 24 24"><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14"/></svg>', PERSON = '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M5 20c1-4 4-5 7-5s6 1 7 5"/></svg>';

export interface LevelRow { i: number; name: string; /** Where it is on its way, or who has it. */ word: string; shared: boolean }
export interface MenuShows {
  rows: LevelRow[]; open: number; signedIn: boolean; /** May put levels in the shared project. */ mayShare: boolean;
  renaming: boolean; sizing: boolean; said: string;
  /** Levels of the game that are not in the list, by file. */ inGame: string[];
  away: { id: string; name: string }[]; mayBring: boolean; unread: string[];
  /** What this editor could not read, in the backup. */ lost: { name: string; when: string }[];
  /** Folded parts that are open. */ unfolded: ReadonlySet<string>;
}
export const fileName = (f: string) => f.replace(/-/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase());

export function levelMenu(s: MenuShows): string {
  const row = (r: LevelRow) => {
    const now = r.i === s.open, word = r.word ? `<i>${esc(r.word)}</i>` : '';
    if (now && s.renaming) return `<div class="line"><input id="lname" aria-label="Level name" maxlength="40" value="${esc(r.name)}"><button class="wide" data-m="named">Done</button></div>`;
    return `<div class="line"><button class="lv" data-m="open" data-v="${r.i}" aria-current="${now}"><span>${esc(r.name)}</span>${word}</button>${s.signedIn && !r.shared && s.mayShare ? `<button class="wide small" data-m="share" data-v="${r.i}">Share</button>` : ''}${now ? `<button class="tiny" data-m="more" aria-label="More for this level" title="More for this level" aria-haspopup="true" aria-expanded="false">${DOTS}</button>` : ''}</div>`;
  };
  const part = (title: string, rows: LevelRow[], more = '') => (rows.length ? `<section><h3>${title}</h3><div class="list">${rows.map(row).join('')}</div>${more}</section>` : '');
  const fold = (id: string, title: string, list: string[]) => (list.length ? `<details data-fold="${id}"${s.unfolded.has(id) ? ' open' : ''}><summary>${title}<i>${list.length}</i></summary><div class="list">${list.join('')}</div></details>` : '');
  const own = s.rows.filter((r) => !r.shared), folds = fold('game', 'Levels in the game', s.inGame.map((f) => `<button class="lv" data-m="game" data-v="${f}"><span>${fileName(f)}</span></button>`)) + fold('away', 'Put away', s.away.map((l) => `<div class="line"><span class="lv">${esc(l.name)}</span>${s.mayBring ? `<button class="wide small" data-m="bring" data-v="${l.id}">Bring back</button>` : ''}</div>`)) + fold('lost', 'Could not be opened', s.lost.map((l, i) => `<button class="lv" data-m="lost" data-v="${i}" title="Save the backup as a file"><span>${esc(l.name)}</span><i>${esc(l.when)}</i></button>`));
  return `${s.signedIn ? part('Shared levels', s.rows.filter((r) => r.shared)) + part('Only on this Mac', own, own.length > 1 && s.mayShare ? '<button class="wide" data-m="shareall">Share all of them</button>' : '') : part('Your levels', s.rows)}
    ${s.unread.length ? `<p>${s.unread.map(esc).join(', ')}: made with a newer editor. Update to open ${s.unread.length === 1 ? 'it' : 'them'}.</p>` : ''}
    ${folds ? `<div class="folds">${folds}</div>` : ''}
    <p id="said" role="status">${esc(s.said)}</p>
    ${s.sizing ? `<section><h3>How big?</h3><div class="seg wrap" role="group" aria-label="Size">${[[16, 'Tiny'], [32, 'Medium'], [48, 'Large'], [64, 'Huge'], [96, 'Giant'], [128, 'Enormous'], [256, 'Gigantic'], [512, 'Colossal']].map(([n, name]) => `<button data-m="new" data-v="${n}" title="${n} × ${n} tiles">${name}</button>`).join('')}</div><p>It can be made bigger later.</p></section>` : ''}
    <div class="row"><button class="wide" data-m="sizes" aria-pressed="${s.sizing}">New level</button><button class="wide" data-m="openmore" aria-haspopup="true" aria-expanded="false">Open…</button></div>`;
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
