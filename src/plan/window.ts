// The game plan's window: every episode with its levels and cutscenes, what the player learns and when, and the notes. The same handlers
// serve the plan beside an open level, in Level settings. What the plan is lies in shelf.ts, and the cutscene maker in maker.ts.
// It is loaded when it is first opened, so the editor starts as fast as without it.

import { cardsOf, CUT_STAGES, EPISODE_COLOURS, SQUAD, readPlan, type Card, type Episode, type Learn, type Note, type Page } from '../../server/plan';
import { MoreMenu, type Row } from '../editor/chrome';
import { esc } from '../editor/html';
import { ago, SIZES } from '../editor/levelMenu';
import { download } from '../editor/store';
import { newId } from '../project/sync';
import * as ask from './ask';
import type { PlanFiles } from './files';
import * as FILM from './film';
import { dropLift, liftable, lifting, type Box, type Drag } from './lift';
import { makerOf } from './maker';
import type { PlanShelf } from './shelf';
import './plan.css';

/** A level that has been made. `id`: what it is called in the folders. `word`: how far it is. `aside`: it needs no place in the plan. */
export interface Made { id: string; name: string; word: string; by?: string; at?: number; aside: boolean }
/** What the window needs from the editor. */
export interface Host {
  shelf: PlanShelf; files: PlanFiles; me(): string; levels(): Made[]; /** Where its picture is, or '' until it is there. */ pic(id: string): string;
  open(id: string): void; make(name: string, size: number): string; /** The plan is not as it was. */ changed(): void; closed(): void;
}
/** Where you are in the window. `on` false: beside a level. */
interface Place { on: boolean; view: 'road' | 'learn'; at?: string; film?: string; find: string; filter: string; sel?: string; began?: Place; x: number; y: number; folded: string[]; lines: Record<string, number>; trail?: Place[] }
type Noted = { id: string; name?: string; notes?: Note[] };
type Kept = Card | Episode;

const svg = FILM.icon;
const I = {
  map: svg('<path d="M9 5 3.5 7.5v12L9 17l6 2.5 5.5-2.5V5L15 7.5zM9 5v12M15 7.5v12"/>'),
  dots: '<svg viewBox="0 0 24 24"><path d="M5 12h.1M12 12h.1M19 12h.1" stroke-width="3"/></svg>', x: svg('<path d="m6 6 12 12M18 6 6 18"/>'), chev: svg('<path d="m9 6 6 6-6 6"/>'), plus: svg('<path d="M12 5v14M5 12h14"/>'),
  film: svg('<path d="M4 5h16v14H4zM8 5v14M16 5v14M4 9.5h4M4 14.5h4M16 9.5h4M16 14.5h4"/>'), send: svg('<path d="M12 19V5M6 11l6-6 6 6"/>'), note: svg('<path d="M5 4h14v11l-5 5H5zM14 20v-5h5"/>'), land: svg('<path d="M3 17l5-3 4 2.5L21 11v5l-9 5-9-4zM12 10V3M9 6l3-3 3 3"/>'),
  pics: svg('<path d="M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4"/><circle cx="15.5" cy="9" r="1.5"/>'), sound: svg('<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>'), clock: svg('<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>'),
};
const STATE: Record<string, string> = { Building: '#ffd75e', Ready: '#6d9bff', 'To change': '#f0915a', Approved: '#3fc1c0', Sent: '#86c95f', 'In the game': '#86c95f', Written: '#ffd75e', Drawn: '#6d9bff' };
const STAGES = [['no', 'Not started'], ['works', 'Being made'], ['done', 'In the game']] as const;
const calm = matchMedia('(prefers-reduced-motion:reduce)'), LINE_KEY = 'crazy-squad/plan-line';
const lineWas = () => { try { return localStorage.getItem(LINE_KEY) ?? ''; } catch { return ''; } };

const MARKUP = `
  <header>
    <button id="gp-shut" class="tiny" aria-label="Back to the level"><svg viewBox="0 0 24 24"><path d="m14 6-6 6 6 6"/></svg></button>
    <span id="gp-steps" role="group" aria-label="Other episodes" hidden><button id="gp-before" class="tiny" data-a="step"><svg viewBox="0 0 24 24"><path d="m6 15 6-6 6 6"/></svg></button><button id="gp-next" class="tiny" data-a="step"><svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></button></span>
    <h2 id="gp-title">Game plan</h2>
    <button id="gp-epmenu" class="tiny" aria-haspopup="menu" aria-label="More">${I.dots}</button>
    <div class="seg" id="gp-looks" role="group" aria-label="What to look at"><button data-view="road" title="Every episode, with its levels and cutscenes">Episodes</button><button data-view="learn" title="What the player learns, and when">Reveals</button></div>
    <span class="grow"></span>
    <div class="seg" id="gp-ways" role="group" aria-label="How the line runs" hidden><button data-way="rows" title="Back and forth" aria-label="Back and forth"><svg viewBox="0 0 24 24"><path d="M4 6h13a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h13"/></svg></button><button data-way="side" title="One line, sideways" aria-label="One line, sideways"><svg viewBox="0 0 24 24"><path d="M3 12h17M15 7l5 5-5 5"/></svg></button><button data-way="down" title="One line, down" aria-label="One line, down"><svg viewBox="0 0 24 24"><path d="M12 3v17M7 15l5 5 5-5"/></svg></button></div>
    <button id="gp-undo" class="tiny" data-a="undo" aria-label="Undo"><svg viewBox="0 0 24 24"><path d="M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3"/></svg></button>
    <button id="gp-redo" class="tiny" data-a="redo" aria-label="Redo"><svg viewBox="0 0 24 24"><path d="m16 5 4 4-4 4M20 9H10a5 5 0 0 0 0 10h3"/></svg></button>
    <label id="gp-findbox"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/></svg><input id="gp-q" type="search" placeholder="Find in the plan" aria-label="Find in the plan" autocomplete="off" spellcheck="false"><button class="tiny" data-a="every" aria-label="Clear" title="Clear">${I.x}</button></label>
    <button id="gp-notes" class="word" data-a="notes" title="Everything left to do, and the latest notes">${I.note}<span>Notes</span></button>
  </header>
  <div id="gp-mid">
    <div id="gp-sum"><span id="gp-total"></span><div id="gp-stages" role="group" aria-label="Show only"></div></div>
    <div id="gp-board" tabindex="-1"></div>
    <div id="gp-tray"></div>
  </div>
  <aside id="gp-card" aria-label="Details"></aside>
  <div id="gp-film" hidden>
    <div id="gp-stage"><div class="page"></div></div>
    <div id="gp-line"><div id="gp-reel" role="group" aria-label="The pages"></div><button class="thumb new" data-a="fadd">${I.plus}Add…</button></div>
    <aside id="gp-fset" aria-label="This page"></aside>
    <input id="gp-ffile" type="file" accept="image/*" hidden>
  </div>
  <button id="gp-fplay" class="wide go" data-a="fplay" hidden><svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z"/></svg>Play</button>
  <input id="gp-pfile" type="file" accept=".json,application/json" hidden>
  <div id="gp-toast" class="box" role="status" hidden></div>
  <div id="gp-player" role="dialog" aria-modal="true" tabindex="-1" hidden></div>`;

export type PlanWindow = ReturnType<typeof planWindow>;
export function planWindow(root: HTMLDialogElement, host: Host) {
  root.innerHTML = MARKUP, FILM.useFiles((ref) => host.files.url(ref));
  const { shelf } = host, menu = new MoreMenu(), $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(`gp-${id}`) as T;
  let side: HTMLElement | undefined, beside = ''; // the plan beside an open level: where it is drawn, and for which level
  /** The plan, and where you are in it. */
  const s = {
    get eps() { return shelf.now.eps; }, get threads() { return shelf.now.threads; }, get lays() { return shelf.now.lays; }, get on() { return root.open; },
    view: 'road' as Place['view'], at: undefined as string | undefined, film: undefined as string | undefined, find: '', filter: '', sel: undefined as string | undefined, began: undefined as Place | undefined, trail: [] as Place[], line: lineWas(),
  };
  let was: Place | undefined; // how the window was left
  const LIST: Place = { on: true, view: 'road', find: '', filter: '', x: 0, y: 0, folded: [], lines: {} }; // the list of episodes, from the top

  // ---------- asking the plan ----------
  let levels = new Map<string, Made>();
  const look = () => { levels = new Map(host.levels().map((l) => [l.id, l])); };
  const id = newId, all = () => cardsOf(shelf.now), item = (i?: string) => (i ? all().find((k) => k.id === i) : undefined), epOf = (i: string) => ask.epOf(shelf.now, i)!, ep = (i?: string) => (i ? s.eps.find((e) => e.id === i) : undefined);
  /** The level a card is connected to, if it is here. It may be on another Mac only, or put away. */
  const lev = (k?: Card) => (k?.lv ? levels.get(k.lv) : undefined), thread = (i: string) => s.threads.find((t) => t.id === i)!, planned = (lv: string) => ask.planned(shelf.now, lv);
  const epNo = (e: Episode) => ask.epNo(shelf.now, e), epName = (e: Episode) => ask.epName(shelf.now, e), epFull = (e: Episode) => ask.epFull(shelf.now, e), no = (k: Card) => ask.levelNo(shelf.now, k);
  const img = (l: Made | undefined, more = '') => { if (!l) return ''; const src = host.pic(l.id); return `<img data-level="${l.id}"${src ? ` src="${src}"` : ''} alt="" decoding="sync"${more}>`; }, when = (at: number) => ago(at, Date.now());
  const state = (k: Card) => (k.t === 'cut' ? k.st : lev(k)?.word ?? 'Not started');
  const stage = (k: Card) => ({ 'Not started': 'no', Idea: 'no', 'In the game': 'done' })[state(k) as string] ?? 'works';
  /** Where a cutscene is, by the levels around it. */
  const where = (k: Card) => {
    const e = epOf(k.id), i = e.items.indexOf(k), b = e.items.slice(0, i).findLast((x) => x.t === 'level'), a = e.items.slice(i).find((x) => x.t === 'level'), next1 = all().slice(all().indexOf(k)).find((x) => x.t === 'level');
    return a && b ? `Between ${no(b)} and ${no(a)}` : a ? `Before ${no(a)}` : b ? `After ${no(b)}` : next1 ? `Before ${no(next1)}` : 'No levels around it';
  };
  const hit = (k: Card) => (!s.filter || stage(k) === s.filter) && (!s.find.trim() || [k.name, k.what, k.where, ...k.who, ...k.learn.map((l) => `${l.text} ${thread(l.th).name}`), ...k.notes.map((n) => n.text), lev(k)?.name ?? '', ...(k.pages ?? []).flatMap((p) => p.shots.flatMap((x) => [x.shows, ...x.words.map((w) => w.text)]))].join(' ').toLowerCase().includes(s.find.trim().toLowerCase()));
  const only = () => s.filter || s.find.trim(); // looking for something: show just that
  const results = () => s.view === 'road' && !ep(s.at) && only(); // a page of its own
  const left = (k: Kept) => k.notes.filter((n) => n.todo && !n.done).length;
  const many = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const st = (name: string) => `<span class="st${STATE[name] || !['Not started', 'Idea'].includes(name) ? '' : ' no'}" style="--s:${STATE[name] ?? STATE.Building}">${esc(name)}</span>`;
  const face = (p: string) => `<span class="face">${SQUAD.includes(p) ? `<img src="${FILM.url(`card-${p.toLowerCase()}`)}" alt="">` : esc(p.split(' ').map((w) => w[0]).join('').slice(0, 2))}</span>`;
  const count = (list: Card[]) => [...STAGES].reverse().map(([g, n]) => [list.filter((k) => stage(k) === g).length, n.toLowerCase()] as const).filter(([n]) => n).map(([n, w]) => `${n} ${w}`).join(', ') || 'Nothing planned yet';
  const kinds = (list: Card[]) => { const n = list.filter((k) => k.t === 'level').length; return [n && many(n, 'level'), list.length - n && many(list.length - n, 'cutscene')].filter(Boolean).join(', ') || 'Empty'; };
// How far an episode has come: a box for each level and cutscene, the finished ones first.
  const meter = (list: Card[]) => `<span class="meter" role="img" aria-label="${count(list)}" title="${count(list)}">${['done', 'works', 'no'].flatMap((g) => list.filter((k) => stage(k) === g).map(() => `<i class="${g}"></i>`)).join('') || '<i></i>'}</span>`;

// ---------- the roadmap ----------
  /** The rest of what is planned, on the big cards of the lines sideways and down: a label and a short line for each thing, always in this order. */
  const deep = (k: Card) => {
    const say = (t: string, list: string[]) => (list.length ? `<span class="fact"><small>${t}</small><span title="${esc(list.join('\n'))}">${esc(list[0])}</span>${list.length > 1 ? `<small>+${list.length - 1}</small>` : ''}</span>` : ''), told = (g: boolean) => k.learn.filter((x) => (x.k === 'clue') === g).map((x) => x.text);
    return `<span class="deep"><span>${say('Where', [k.where].filter(Boolean))}${say('Who', [crowd(k.who)].filter(Boolean))}</span><span>${say('Clue', told(true))}${say('Reveal', told(false))}${say('To do', k.notes.filter((n) => n.todo && !n.done).map((n) => n.text))}${say('Note', k.notes.filter((n) => !n.todo).map((n) => n.text).reverse())}</span></span>`;
  };
  function cardOf(k: Card) {
    const tall = way() !== 'rows';
    const n = left(k), l = lev(k), going = stage(k) !== 'no';
    const count = n && !tall, foot = going || count ? `<span class="foot">${going ? st(state(k)) : ''}${count ? `<i>${n} to do</i>` : ''}</span>` : '';
    const top = k.t === 'level' ? `<span class="shot">${l ? img(l) : tall ? '<i>No level yet</i>' : ''}<b>${no(k)}</b></span>` : tall && k.pages?.length ? `<span class="film has">${FILM.mini(k.pages[0])}</span>` : `<span class="film">${I.film}</span>`;
    return `<button class="it ${k.t}${l ? ' has' : ''}" data-a="sel" data-v="${k.id}" data-it="${k.id}" aria-pressed="${s.sel === k.id}" title="${k.t === 'level' ? `Level ${no(k)}` : 'Cutscene'}, ${state(k).toLowerCase()}">${top}<span class="txt"><strong>${esc(k.name)}</strong>${k.what ? `<small class="what">${esc(k.what)}</small>` : ''}${tall ? deep(k) : ''}${foot}</span></button>`;
  }
  // An episode in the list. The whole row opens its screen.
  function epRow(e: Episode) {
    const n = left(e) + e.items.reduce((a, k) => a + left(k), 0);
    return `<section class="ep" data-ep="${e.id}" data-sel="${s.sel === e.id}" style="--c:${e.c}"><button class="nm" data-a="open" data-v="${e.id}"><i class="tag">${epNo(e)}</i><span class="who1"><b>${esc(e.name)}</b><small>${esc([e.place, e.goal].filter(Boolean).join(' · ')) || 'Nothing written yet'}</small></span><span class="far">${meter(e.items)}<small>${kinds(e.items)}${n ? `, ${n} to do` : ''}</small></span>${I.chev}</button></section>`;
  }
  // The timeline of an episode, on its own screen and in what is found: back and forth in rows, or as one line sideways or down. Everybody picks for themselves.
  const way = () => (s.line === 'rows' || s.line === 'down' ? s.line : 'side'); // sideways until somebody picks another
  function flow(e: Episode) {
    const list = only() ? e.items.filter(hit) : e.items, plus = only() ? '' : `<span class="pair add"><button class="last1" data-a="add" data-v="${e.id}" data-at="${e.items.length}" aria-label="Add to ${esc(e.name)}" title="Add a level or a cutscene">${I.plus}${list.length ? '' : '<span>Add a level or a cutscene</span>'}</button></span>`;
    return `<div class="flow ${way()}">${list.map((k, i) => { const then = list[i + 1]; return `<span class="pair ${k.t}">${cardOf(k)}${!then ? (plus && '<span class="gap"></span>') : only() ? '<span class="gap"></span>' : `<button class="gap" data-a="add" data-v="${e.id}" data-at="${i + 1}" aria-label="Add something between ${esc(k.name)} and ${esc(then.name)}" title="Add a level or a cutscene here"><span>${I.plus}</span></button>`}</span>`; }).join('') + plus}</div>`;
  }
  /** Nobody has planned anything: how to begin. */
  const nothingYet = () => `<div class="none"><h2>Plan the whole game here</h2><p>An episode holds its levels and the cutscenes before, between and after them, in order.</p><button class="wide go" data-a="newep">New episode</button><button class="wide" data-a="openplan">Open a plan file…</button></div>`;
  function epScreen(e: Episode) {
    if (only() && !e.items.some(hit)) return '';
    return `<section class="ep one" data-ep="${e.id}">${flow(e)}</section>`;
  }
  /** Every other row runs back the other way, like the path in a board game, so the line goes straight down at the end of a row. */
  const moved = new WeakMap<Element, number>();
  function wire(flow: HTMLElement) {
    const AIR = 8, GAP = 32, W = flow.clientWidth - GAP, down = flow.matches('.down');
    let path = '', row = -1, last: number | undefined;
    const list = [...flow.querySelectorAll<HTMLElement>('.pair')].map((p) => { const card = p.firstElementChild as HTMLElement; return { p, x: p.offsetLeft - (moved.get(p) ?? 0), y: p.offsetTop, w: p.offsetWidth, h: down ? card.offsetHeight : p.offsetHeight, c: card.offsetWidth, back: false, left: 0 }; });
    for (const k of list) { if (last === undefined || k.y > last) row++; last = k.y; k.back = row % 2 === 1 && !down; k.left = k.back ? W - k.x - k.c : k.x; } // left: where its card starts
    list.forEach((a, i) => {
      const b = list[i + 1], turn = !!b && b.y > a.y, end = a.back ? a.left - (a.w - a.c) : a.left; // what stands after a card is on its left when the row runs back
      const by = end - a.x; moved.set(a.p, by); a.p.style.left = by ? `${by}px` : ''; a.p.classList.toggle('back', a.back); a.p.classList.toggle('turn', turn && !down); if (!b) return;
      // whole pixels, so every line is as sharp as the next
      if (!turn) { const y = Math.round(a.y + a.h / 2), x0 = Math.round(a.back ? a.left - AIR : a.left + a.c + AIR), x1 = Math.round(a.back ? b.left + b.c + AIR : b.left - AIR); path += `M${x0} ${y}H${x1}`; return; }
      const x = Math.round((Math.max(a.left, b.left) + Math.min(a.left + a.c, b.left + b.c)) / 2), to = Math.round(b.y - AIR);
      a.p.style.setProperty('--mid', `${x - end}px`); // where its "+" stands
      path += `M${x} ${Math.round(a.y + a.h + AIR)}V${to}`;
    });
    let line = flow.querySelector('.wire'); if (!path) return line?.remove();
    if (!line) { flow.insertAdjacentHTML('beforeend', '<svg class="wire" aria-hidden="true"><path/></svg>'); line = flow.lastElementChild!; }
    const p = line.firstElementChild!; if (p.getAttribute('d') === path) return;
    if (lifting() && !calm.matches) line.animate([{ opacity: 0 }, { opacity: 1 }], 260); // the cards glide first
    p.setAttribute('d', path);
  }
  const wires = () => { $('board').querySelectorAll<HTMLElement>('.flow').forEach(wire); $('board').querySelectorAll('.deep').forEach((k) => k.classList.toggle('cut', k.scrollHeight > k.clientHeight + 1)); };
  new ResizeObserver(wires).observe($('board')); // the rows change with the window and the panel
  // What Find and the progress buttons bring up, from every episode. Sideways each episode has a line that scrolls on its own.
  const folded = new Set<string>(); // for this search only
  const found = () => s.eps.filter((e) => e.items.some(hit)).map((e) => `<section class="ep res" data-ep="${e.id}" style="--c:${e.c}"><div class="rhead"><button class="nm" data-a="rfold" data-v="${e.id}" aria-expanded="${!folded.has(e.id)}" title="${folded.has(e.id) ? 'Unfold' : 'Fold'}">${I.chev}<i class="tag">${epNo(e)}</i><b>${esc(e.name)}</b><small>${kinds(e.items.filter(hit))}</small></button><button class="word" data-a="open" data-v="${e.id}" title="Open ${esc(e.name)}">Open</button></div>${folded.has(e.id) ? '' : way() === 'side' ? `<div class="lane">${flow(e)}</div>` : flow(e)}</section>`).join('');
// ---------- what the player learns ----------
  function learnGrid() {
    if (!s.threads.length) return '';
    const order = all();
    const top = `<div class="hd"></div>${s.eps.map((e) => `<div class="hd">${esc(epName(e))}</div>`).join('')}`;
    const rows = s.threads.map((t) => {
      const got = order.flatMap((k) => k.learn.filter((l) => l.th === t.id).map((l) => ({ k, l }))), first = got.findIndex((g) => g.l.k === 'shown'), clues = got.filter((g) => g.l.k === 'clue').length;
      const warn = !got.length ? 'Not in the plan yet' : first < 0 ? 'Never revealed' : first === 0 && !clues ? 'No clue before it' : got.slice(first + 1).some((g) => g.l.k === 'clue') ? 'A clue comes too late' : '';
      if (only() && !got.some((g) => hit(g.k))) return '';
      return `<div class="th">${renaming === t.id ? `<input id="gp-thname" data-v="${t.id}" aria-label="Name of the thread" maxlength="80" value="${esc(t.name)}">` : `<button class="thname" data-a="thmore" data-v="${t.id}" aria-haspopup="menu" title="Rename or remove">${esc(t.name)}</button>`}${warn ? `<small class="warn">${warn}</small>` : ''}</div>${s.eps.map((e) => `<div>${got.filter((g) => e.items.includes(g.k) && (!only() || hit(g.k))).map(({ k, l }) => `<button class="hint ${l.k === 'shown' ? 'shown' : ''}" data-a="sel" data-v="${k.id}" aria-pressed="${s.sel === k.id}"><b>${l.k === 'shown' ? 'Reveal' : 'Clue'}</b>${esc(l.text)}<small>${k.t === 'level' ? no(k) + ' ' : ''}${esc(k.name)}</small></button>`).join('')}</div>`).join('')}`;
    }).join('');
    if (!rows) return '';
    return `<div id="gp-grid" style="grid-template-columns:168px repeat(${s.eps.length},minmax(120px,1fr))">${top}${rows}</div>`;
  }
  // Drawing again must not lose your place on the keyboard.
  const mark = (e: HTMLElement) => e.id || ['a', 'v', 'at', 'i', 'c', 'k', 'it'].map((k) => e.dataset[k]).join();
  function fill(box: HTMLElement, html: string) {
    const a = document.activeElement as HTMLInputElement, was = a !== (box as HTMLElement) && box.contains(a) && mark(a), from = was && a.matches('textarea,input:not([type=range])') ? [a.selectionStart, a.selectionEnd] : undefined;
    box.innerHTML = html;
    if (!was) return;
    const e = [...box.querySelectorAll<HTMLInputElement>('button,input,textarea,select')].find((e) => mark(e) === was);
    e?.focus({ preventScroll: true });
    if (from && e) e.setSelectionRange(from[0], from[1]);
  }
  const looked = () => `${s.filter} ${s.find}`;
  let lanes = ''; // what was looked for when the lines were last drawn
  let held: string | undefined; // what was picked last keeps its height on the screen when the panel comes or goes
  /** While its panel is written in, only the card that is picked is drawn again. */
  function drawPicked() {
    const k = item(s.sel), at = k && s.view === 'road' ? $('board').querySelector(`[data-it="${k.id}"]`) : undefined;
    if (!at) return drawBoard();
    const { offsetHeight: was } = at.parentElement!, now = document.createRange().createContextualFragment(cardOf(k!)).firstElementChild as HTMLElement;
    at.replaceWith(now); if (now.parentElement!.offsetHeight !== was) drawBoard(); // the line goes another way
  }
  function drawBoard() {
    $('board').classList.remove('in', 'out', 'fade'); if (item(s.sel)) held = s.sel;
    // something new has no height to keep yet, so the card before it keeps its own
    const b = $('board'), near = item(held) && epOf(held!).items; if (near && !b.querySelector(`[data-it="${held}"]`)) held = near[near.findIndex((k) => k.id === held) - 1]?.id ?? near[1]?.id;
    const one = s.view === 'road' ? ep(s.at) : undefined, y = b.scrollTop, x = b.scrollLeft, find = () => (held ? b.querySelector(`[data-it="${held}"]`) : undefined), was = find()?.getBoundingClientRect().top, list = one ? one.items : all();
    root.classList.toggle('whole', !s.sel); root.classList.toggle('one', !!one);
    const what = looked(); if (what !== lanes) folded.clear();
    const html = s.view !== 'road' ? learnGrid() : one ? epScreen(one) : only() ? found() : !s.eps.length ? nothingYet() : s.eps.map(epRow).join('') + `<button class="newep" data-a="newep">${I.plus}New episode</button>`;
    const along = what === lanes ? new Map([...b.querySelectorAll('.lane')].map((k) => [k.parentElement!.dataset.ep!, k.scrollLeft])) : new Map<string, number>(); lanes = what;
    fill(b, html || (s.view === 'learn' && !only() ? '<div class="none"><h2>No clues or reveals yet</h2><p>Add them to a level or a cutscene, and see here when the player learns what.</p></div>' : `<div class="none"><h2>Nothing found</h2><p>${s.find.trim() ? `No ${s.view === 'learn' && !s.at ? 'clue or reveal' : 'level, cutscene or note'} has “${esc(s.find.trim())}”.` : 'Nothing is at this stage yet.'}</p><button class="wide" data-a="every">Show everything</button></div>`));
    b.scrollTop = y; b.scrollLeft = x; for (const k of b.querySelectorAll('.lane')) k.scrollLeft = along.get(k.parentElement!.dataset.ep!) ?? 0; wires();
    if (s.view === 'road' && way() === 'side' && s.sel) { const c = b.querySelector(`[data-it="${s.sel}"]`), k = c?.getBoundingClientRect(), r = b.getBoundingClientRect(); if (c && k) (c.closest('.lane') ?? b).scrollLeft += k.right > r.right ? k.right + 20 - r.right : k.left < r.left ? k.left - 20 - r.left : 0; }
    const now = find()?.getBoundingClientRect().top; if (was !== undefined && now !== undefined) b.scrollTop += now - was;

    for (const v of $('looks').children as HTMLCollectionOf<HTMLElement>) v.setAttribute('aria-pressed', String(v.dataset.view === s.view));
    $('title').innerHTML = one ? `<i class="tag" style="--c:${one.c}">${epNo(one)}</i><span>${esc(one.name)}</span>` : 'Game plan'; $('epmenu').hidden = s.view !== 'road' || (!one && !!only()); $('epmenu').dataset.a = one ? 'epmore' : 'planmore'; $('epmenu').dataset.v = one?.id ?? ''; $('epmenu').ariaLabel = one ? 'More for this episode' : 'More for the game plan'; $('looks').hidden = !!one; $('ways').hidden = !b.querySelector('.flow,.res'); for (const v of $('ways').children as HTMLCollectionOf<HTMLElement>) v.setAttribute('aria-pressed', String(v.dataset.way === way()));
    // the episodes before and after this one, always in the same place
    $('steps').hidden = !one; for (const [name, way, word] of [['before', -1, 'Previous'], ['next', 1, 'Next']] as const) { const e = one && s.eps[s.eps.indexOf(one) + way], b = $(name); b.setAttribute('aria-disabled', String(!e)); b.dataset.v = e?.id ?? ''; b.title = b.ariaLabel = e ? `${word}: ${e.name}` : way < 0 ? 'This is the first' : 'This is the last'; }
    $('shut').title = $('shut').ariaLabel = item(s.film) ? `Back to ${results() ? 'what you found' : s.view === 'learn' ? 'Reveals' : one ? one.name : 'the plan'}` : one ? nameOf(from1()) : results() ? nameOf(s.began) : 'Back to the level';
    $('total').innerHTML = only() ? `${list.filter((k) => hit(k) && (s.view === 'road' || k.learn.length)).length} found` : one ? esc([one.place, one.goal].filter(Boolean).join(' · ')) : s.view === 'road' ? kinds(list) : ['clue', 'shown'].map((k) => many(list.flatMap((x) => x.learn).filter((l) => l.k === k).length, k === 'clue' ? 'clue' : 'reveal')).join(', ');
    $('total').title = one ? $('total').textContent : ''; // all of it, when there is no room
    $('stages').innerHTML = STAGES.map(([g, n]) => `<button data-stage="${g}" aria-pressed="${s.filter === g}" title="${s.filter === g ? 'Show everything' : 'Show only these'}"><i class="${g}"></i>${list.filter((k) => stage(k) === g).length} ${n.toLowerCase()}</button>`).join('');
    for (const [i, l, n] of [['undo', shelf.past, 'Undo'], ['redo', shelf.next, 'Redo']] as const) { const b = $<HTMLButtonElement>(i); b.disabled = !l.length; b.title = b.ariaLabel = l.length ? `${n} ${l.at(-1)!.name}` : n; }
    $('q').parentElement!.classList.toggle('on', !!s.find);
    $('notes').setAttribute('aria-pressed', String(s.sel === 'notes'));
    const used = new Set(all().map((k) => k.lv)), free = [...levels.values()].filter((l) => !used.has(l.id) && !l.aside);
    $('tray').hidden = !free.length || !s.eps.length || s.view !== 'road';
    $('tray').innerHTML = `<span>Not in the plan yet</span><div class="loose">${free.map((l) => `<button class="lv1" data-lv="${l.id}" data-a="place" data-v="${l.id}" title="Drag it into the plan, or click to pick a place">${img(l)}${esc(l.name)}</button>`).join('')}</div>`;
    maker.draw();
  }

// ---------- the panel ----------
  // To-dos and notes are two lists you write straight into: a line is changed where it stands, and the last line is always empty and ready for a new one.
  const ticked = new Set<string>(), opened = new Set<string>(); // what was ticked while this card is open stays where it is; done from before is folded
  const settle = () => { ticked.clear(); opened.clear(); };
  const box1 = (n: Note, i: number, id: string) => `<button class="tick" data-a="tick" data-v="${id}" data-i="${i}" aria-pressed="${!!n.done}" aria-label="Done: ${esc(n.text)}"></button>`;
  const noteRow = (n: Note, i: number, k: Noted, at: string) => `<div class="note${n.done ? ' done' : ''}" data-i="${i}">${n.todo ? box1(n, i, k.id) : ''}<div><textarea id="gp-${at}-${i}" class="plain" rows="1" data-note="${k.id}" data-i="${i}" aria-label="${n.todo ? 'To-do' : 'Note'}"${n.todo ? ` title="${esc(n.by)}, ${when(n.at)}"` : ''}>${esc(n.text)}</textarea>${n.todo ? '' : `<small>${esc(n.by)}, ${when(n.at)}</small>`}</div><button class="tiny" data-a="unnote" data-v="${k.id}" data-i="${i}" aria-label="Remove this ${n.todo ? 'to-do' : 'note'}" title="Remove">${I.x}</button></div>`;
  const writeRow = (k: Noted, at: string, todo = false) => { const key = `${k.id}${todo ? '|todo' : ''}`; return `<form class="note write" data-for="${k.id}" data-key="${key}">${todo ? '<i class="tick" aria-hidden="true"></i>' : ''}<div><textarea id="gp-${at}" class="plain" rows="1" placeholder="Add a ${todo ? 'to-do' : 'note'}" aria-label="Add a ${todo ? 'to-do' : 'note'}">${esc(drafts[key] ?? '')}</textarea></div><button class="tiny" aria-label="Add" title="Add">${I.send}</button></form>`; };
  function noteLists(k: Noted, at: string) {
    const list = (k.notes ?? []).map((n, i) => ({ n, i })), row = (x: { n: Note; i: number }) => noteRow(x.n, x.i, k, at), todos = list.filter((x) => x.n.todo), old = todos.filter((x) => x.n.done && !ticked.has(x.n.id)), open = opened.has(k.id);
    return `<section class="nlist"><h3>To do</h3>${todos.filter((x) => !old.includes(x)).map(row).join('')}${writeRow(k, `${at}-todo`, true)}${old.length ? `<button class="lv olds" data-a="olds" data-v="${k.id}" aria-expanded="${open}">${old.length} done${I.chev}</button>${open ? old.map(row).join('') : ''}` : ''}</section><section class="nlist"><h3>Notes</h3>${list.filter((x) => !x.n.todo).map(row).join('')}${writeRow(k, at)}</section>`;
  }
  const drafts: Record<string, string> = {};
  let adding: { th: string; k: Learn['k']; text: string; name: string } | undefined, person = false, renaming = ''; // a clue, a person and a story thread that are being written
  const row = (label: string, what: string) => `<div class="prop"><span>${label}</span>${what}</div>`;
  const where1 = (k: Kept) => row('Where', `<textarea id="gp-f-where" class="plain" rows="1" data-f="${'items' in k ? 'place' : 'where'}" aria-label="Where it happens" placeholder="Not decided">${esc('items' in k ? k.place : k.where)}</textarea>`);
  const text1 = (text: string, f: string, hint: string) => `<textarea id="gp-f-${f}" class="plain" data-f="${f}" placeholder="${hint}" aria-label="${hint}">${esc(text)}</textarea>`;
  const head = (name: string, menu = '', v = '') => `<div class="top"><span${name === 'Notes' ? ' class="big"' : ''}>${name}</span>${menu ? `<button class="tiny" data-a="${menu}" data-v="${v}" aria-label="More">${I.dots}</button>` : ''}<button class="tiny" data-a="none" aria-label="Close">${I.x}</button></div>`;
  const title1 = (k: Kept) => `<input id="gp-name" class="plain" data-f="name" aria-label="Name" value="${esc(k.name)}">`;
  const crowd = (who: string[]) => (SQUAD.every((p) => who.includes(p)) ? ['The squad', ...who.filter((p) => !SQUAD.includes(p))] : who).join(', ');
  function notesCard() {
    const cuts = all().filter((k) => k.pages), art = cuts.flatMap(maker.missing), pages = cuts.flatMap((k) => k.pages!.map((p, i) => ({ id: p.id, name: `${k.name}, page ${i + 1}`, notes: p.notes ?? [] })));
    const every: (Noted & { name: string; notes: Note[] })[] = [...s.eps, ...all(), ...pages], todo = every.flatMap((x) => x.notes.map((n, i) => ({ n, i, x })).filter(({ n }) => n.todo && (!n.done || ticked.has(n.id))));
    const news = every.flatMap((x) => x.notes.map((n, i) => ({ n, i, x })).filter(({ n }) => !n.todo)).sort((a, b) => b.n.at - a.n.at).slice(0, 8);
    return `${head('Notes')}<div class="body">${todo.length ? `<section><h3>To do</h3>${todo.map(({ n, i, x }) => `<div class="note${n.done ? ' done' : ''}">${box1(n, i, x.id)}<button class="to" data-a="goto" data-v="${x.id}" data-i="${i}"><span>${esc(n.text)}</span><small>${esc(x.name)}</small></button></div>`).join('')}</section>` : ''}${art.length ? `<section><h3>Pictures to draw</h3>${art.map((m) => `<div class="note"><button class="to" data-a="fgoto" data-v="${m.k.id}|${m.p.id}|${m.i}">${esc(m.x.shows) || 'Not described yet'}<small>${esc(m.k.name)}, ${m.where.toLowerCase()}</small></button></div>`).join('')}<button class="wide" data-a="copyart">Copy the list</button></section>` : ''}${news.length ? `<section><h3>Latest notes</h3>${news.map(({ n, i, x }) => `<div class="note"><button class="to" data-a="goto" data-v="${x.id}" data-i="${i}">${esc(n.text)}<small>${esc(n.by)} on ${esc(x.name)}, ${when(n.at)}</small></button></div>`).join('')}</section>` : ''}${todo.length + news.length + art.length ? '' : '<p>No notes yet. Pick a level or a cutscene to write one.</p>'}</div>`;
  }
  const epCard = (e: Episode) => `${head(e.intro ? 'Before the first level' : esc(epName(e)))}<div class="body">${title1(e)}${text1(e.goal, 'goal', 'What does the squad want?')}<div class="props">${where1(e)}${row('Colour', `<div class="cols">${EPISODE_COLOURS.map(([n, c]) => `<button data-a="colour" data-v="${e.id}" data-c="${c}" style="--c:${c}" title="${n}" aria-label="${n}" aria-pressed="${c === e.c}"></button>`).join('')}</div>`)}</div>${noteLists(e, 'write')}</div>`;
  function levelBox(k: Card) {
    const l = lev(k);
    if (!l) return `<div class="row"><button class="wide go" data-a="make" data-v="${k.id}">Make level</button><button class="wide" data-a="connect" data-v="${k.id}">Connect level…</button></div>`;
    return `<div class="lvbox">${img(l)}<div><span><b>${esc(l.name)}</b><small>${st(l.word)}${l.by && l.at ? ` · ${esc(l.by)}, ${when(l.at)}` : ''}</small></span><button class="wide go" data-a="openlv" data-v="${l.id}">Open</button></div></div>`;
  }
  const filmBox = (k: Card) => (k.pages?.length ? `<div class="lvbox">${FILM.mini(k.pages[0])}<div><span><small>${maker.say(k)}</small></span><button class="wide go" data-a="film" data-v="${k.id}">Open</button></div></div>` : `<div class="row"><button class="wide go" data-a="film" data-v="${k.id}">Make cutscene</button></div>`);
  function itemCard(k: Card) {
    const lv = k.t === 'level';
    const learn = k.learn.map((l, i) => `<div class="learn" title="${esc(thread(l.th).name)}"><span class="kind ${l.k}">${l.k === 'clue' ? 'Clue' : 'Reveal'}</span><span>${esc(l.text)}</span><button class="tiny" data-a="unlearn" data-v="${k.id}" data-i="${i}" aria-label="Remove" title="Remove">${I.x}</button></div>`).join('');
    const form = adding ? `<div class="newlearn"><select id="gp-l-th" aria-label="Story thread">${s.threads.map((t) => `<option value="${t.id}"${t.id === adding!.th ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}<option value="+"${adding.th === '+' ? ' selected' : ''}>A new thread…</option></select>${adding.th === '+' ? `<input id="gp-l-new" placeholder="Name it, like “Who was behind it”" aria-label="Name of the thread" value="${esc(adding.name)}">` : ''}<div class="seg"><button data-a="lkind" data-k="clue" aria-pressed="${adding.k === 'clue'}">Clue</button><button data-a="lkind" data-k="shown" aria-pressed="${adding.k === 'shown'}">Reveal</button></div><input id="gp-l-text" placeholder="What the player sees or hears" aria-label="What the player sees or hears" value="${esc(adding.text)}"><div class="row"><button class="wide go" data-a="learnok" data-v="${k.id}">Add</button><button class="wide" data-a="learnno">Cancel</button></div></div>` : `<button class="val soft" data-a="learnadd">Add a clue or reveal</button>`;
    return `${head(lv ? `Level ${no(k)}` : `Cutscene, ${where(k)[0].toLowerCase() + where(k).slice(1)}`, 'itmore', k.id)}<div class="body">${title1(k)}${lv ? levelBox(k) : filmBox(k)}${text1(k.what, 'what', 'What happens?')}<div class="props">${lv ? '' : row('Progress', `<select id="gp-f-st" class="plain" data-f="st" aria-label="How far it has come">${CUT_STAGES.map((c) => `<option${c === k.st ? ' selected' : ''}>${c}</option>`).join('')}</select>`)}${where1(k)}${row('Who', person ? `<div class="row newwho"><input id="gp-newwho" placeholder="Name" aria-label="Name of the person" maxlength="40"><button class="wide" data-a="personok" data-v="${k.id}">Add</button></div>` : `<button class="val${k.who.length ? '' : ' soft'}" data-a="who" data-v="${k.id}">${esc(crowd(k.who)) || 'Nobody yet'}</button>`)}${row('Reveals', `<div>${learn}${form}</div>`)}</div>${noteLists(k, 'write')}</div>`;
  }
  function drawCard(keep = false) {
    const y = keep ? $('card').querySelector('.body')?.scrollTop ?? 0 : 0, e = ep(s.sel), k = item(s.sel);
    if (s.sel && !e && !k && s.sel !== 'notes') s.sel = undefined;
    fill($('card'), e ? epCard(e) : k ? itemCard(k) : s.sel ? notesCard() : '');
    if (s.sel) $('card').querySelector('.body')!.scrollTop = y;
  }

  /** How many of these it now lies after. A neighbour steps aside when half of it is covered. */
  const above = (d: Drag, list: HTMLElement[]) => { const h = d.box.height / 2, near = list.some((k) => k.parentElement === d.item.parentElement); return list.filter((k) => d.at(k).midy < d.y + (!near ? 0 : d.item.compareDocumentPosition(k) & 2 ? -h : h)).length; };
  /** The one nearest to a height, and the one it is in if there is one. */
  const nearest = (d: Drag, list: HTMLElement[], y: number) => list.reduce<{ k: HTMLElement; f: number } | undefined>((a, k) => { const r = d.at(k), f = Math.max(0, r.top - y, y - r.bottom); return !a || f < a.f ? { k, f } : a; }, undefined)?.k;
  const unmark = () => root.querySelectorAll('.into,.join').forEach((k) => k.classList.remove('into', 'join'));
  const others = (d: Drag, box: Element, sel: string) => [...box.querySelectorAll<HTMLElement>(sel)].filter((k) => k !== d.item && !k.closest('.lift'));

// ---------- the plan beside an open level ----------
  function drawSide() {
    if (!side?.isConnected) return;
    const k = planned(beside), l = levels.get(beside);
    fill(side, k ? `<div class="sidetop"><h3>${no(k)} ${esc(k.name)}</h3><button class="tiny" data-a="show" data-v="${k.id}" aria-label="Show in the game plan" title="Show in the game plan">${I.map}</button></div>${k.what ? `<p class="say">${esc(k.what)}</p>` : ''}${k.learn.map((x) => `<div class="learn"><span class="kind ${x.k}">${x.k === 'clue' ? 'Clue' : 'Reveal'}</span><span>${esc(x.text)}</span></div>`).join('')}${noteLists(k, 'write2')}`
      : `<section><h3>Not in the game plan</h3><p>Connect it to a level you have planned, and what should happen in it shows here while you build.</p>${l && s.eps.length ? `<button class="wide" data-a="place" data-v="${beside}">Connect to the plan…</button>` : '<button class="wide" data-a="openall">Open the game plan</button>'}</section>`);
  }
  const draw = (keep = true) => { look(); drawSide(); if (!s.on) return; drawCard(keep); drawBoard(); if (!$('toast').hidden) clear(); };

// ---------- changing, and taking it back ----------
  const touched = () => host.changed();
  function back(step: 'undo' | 'redo') {
    const old = structuredClone(s.eps);
    if (!shelf[step]()) return;
    (adding = undefined), ($('toast').hidden = true);
    const i = changedIn(old, s.eps), at = i ? ask.epOf(shelf.now, i) : undefined; // show where it happened
    if (s.at && (!ep(s.at) || at)) s.at = at?.id;
    if (!s.at) s.trail = [];
    if (!item(s.film)?.pages?.length) s.film = undefined;
    touched(), draw();
    if (i && s.view === 'road') bring(i);
  }
  /** The first card or episode that is not as it was. */
  function changedIn(a: Episode[], b: Episode[]) {
    const flat = (l: Episode[]) => l.flatMap((e) => [{ id: e.id, v: JSON.stringify({ ...e, items: 0 }) }, ...e.items.map((k) => ({ id: k.id, v: JSON.stringify(k) }))]), A = flat(a), B = flat(b), old = new Map(A.map((x) => [x.id, x.v]));
    const other = B.find((x) => old.get(x.id) !== x.v);
    if (other) return other.id;
    const i = B.findIndex((x, n) => x.id !== A[n]?.id);
    if (i >= 0) return B[i + 1]?.id === A[i]?.id ? B[i].id : A[i]?.id ?? B[i].id;
  }
  function change(text: string, how: () => void, keep = true, name = 'the last change') { shelf.begin(name), how(), touched(), draw(keep); if (text) say(text, true); else $('toast').hidden = true; }
  /** The message keeps to the middle of what is free beside the level menu, or beside the panel. */
  function clear() {
    const t = $('toast'), box = (i: Element) => (i.checkVisibility() ? i.getBoundingClientRect() : undefined), c = box($('card')), w = t.offsetWidth + 24, r = c && c.left >= w ? c.left : innerWidth, f = box($('stage').firstElementChild!); // over the page while a cutscene is made, so the row of pages is free
    t.style.setProperty('--mid', `${f ? Math.max(w / 2, (f.left + f.right) / 2) : r / 2}px`); t.style.setProperty('--low', f ? `${innerHeight - f.bottom + 12}px` : '80px');
  }
  addEventListener('resize', () => $('toast').hidden || clear());
  let hiding = 0;
  function say(text: string, undo = false) {
    if (!s.on) return;
    clearTimeout(hiding); $('toast').innerHTML = `<span>${esc(text)}</span>${undo ? '<button class="wide" data-a="undo">Undo</button>' : ''}<button class="tiny" data-a="hush" aria-label="Close">${I.x}</button>`; $('toast').hidden = false; clear();
    const wait = () => { hiding = window.setTimeout(() => ($('toast').matches(':hover,:focus-within') ? wait() : ($('toast').hidden = true)), 6000); }; wait(); // stays while you are on it
  }
  const bring = (i: string) => requestAnimationFrame(() => ($('board').querySelector(`[data-it="${i}"]`) ?? $('board').querySelector(`[data-ep="${ep(i)?.id ?? ask.epOf(shelf.now, i)?.id}"]`))?.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' }));
  // The two screens of the roadmap: the list of episodes, and one episode.
  const push = (way: 'in' | 'out' | 'fade') => { const b = item(s.film) ? $('film') : $('board'); b.classList.remove('in', 'out', 'fade'); void b.offsetWidth; b.classList.add(way); };
  // Where you are. The arrow at the top left always goes back to where you came from.
  const place = (): Place => { const b = $('board'); return { on: s.on, view: s.view, at: s.at, film: s.film, find: s.find, filter: s.filter, sel: s.sel, began: s.began, x: b.scrollLeft, y: b.scrollTop, folded: [...folded], lines: Object.fromEntries([...b.querySelectorAll('.lane')].map((k) => [k.parentElement!.dataset.ep!, k.scrollLeft])) }; };
  function go(p: Place) {
    (s.view = p.view), (s.at = ep(p.at)?.id), (s.film = p.film), (s.find = p.find), (s.filter = p.filter), (s.sel = p.sel), (s.began = p.began);
    if (s.sel !== 'notes' && !item(s.sel) && !ep(s.sel)) s.sel = undefined;
    $<HTMLInputElement>('q').value = s.find; held = adding = undefined; folded.clear(); for (const k of p.folded) folded.add(k); lanes = looked();
    draw(false); const b = $('board'); b.scrollTop = p.y; b.scrollLeft = p.x; for (const k of b.querySelectorAll('.lane')) k.scrollLeft = p.lines[k.parentElement!.dataset.ep!] ?? 0;
  }
  const stay = () => { s.trail = s.trail.filter((p) => p.on); }; // gone on in the plan: the arrow no longer closes it
  function enter(i: string, was: Place | null = place()) { // `was` is where the arrow goes back to, nothing when it stays as it is
    const same = s.view === 'road' && s.at === i, here = same && !only(); if (was?.on !== false) stay(); if (was && (!same || !was.on)) s.trail = [...s.trail, { ...was, sel: ep(was.sel) ? undefined : was.sel }].slice(-20);
    s.view = 'road'; s.at = i; s.filter = ''; s.find = $<HTMLInputElement>('q').value = ''; s.began = undefined; if (!ep(i)!.items.some((k) => k.id === s.sel) && s.sel !== 'notes') s.sel = undefined;
    if (!here) { $('board').scrollTop = $('board').scrollLeft = 0; held = undefined; } // already there: stay where you are
  }
  const from1 = () => s.trail.findLast((p) => !p.on || !p.at || p.view !== 'road' || ep(p.at)); // an episode that is gone is passed by
  function leave() {
    const was = s.at, p = from1() ?? LIST; s.trail = s.trail.slice(0, Math.max(0, s.trail.indexOf(p)));
    if (!p.on) { root.close(); return keys && side?.querySelector<HTMLElement>('[data-a=show]')?.focus({ preventScroll: true }); }
    go(p); push('out'); const row = $('board').querySelector<HTMLElement>(`[data-ep="${was}"] :is(.nm[data-a=open],[data-a=open])`); if (!only()) row?.scrollIntoView({ block: 'nearest' }); if (keys) (row ?? $('board')).focus({ preventScroll: true });
  }
  const nameOf = (p?: Place) => (!p?.on && p ? 'Back to the level' : p?.view === 'learn' ? 'Back to Reveals' : p && (p.filter || p.find.trim()) && !p.at ? 'Back to what you found' : ep(p?.at) ? `Back to ${ep(p!.at)!.name}` : 'All episodes');
  function seek(how: () => void) { // looks for something, or stops looking and is back where it began
    stay(); const was = place(), on = only(), text = s.find.trim(); how(); if (only() && !on) s.began = was; const began = s.began;
    if (s.view === 'road' && s.find.trim() && s.at) { s.at = undefined; $('board').scrollTop = $('board').scrollLeft = 0; }
    if (s.view === 'road' && !s.find.trim() && text) s.at = ep(began?.at)?.id;
    if (only() || !on) return draw();
    s.began = undefined; const gone = s.view === 'road' && !!item(s.sel) && epOf(s.sel!).id !== s.at; if (gone) s.sel = undefined; draw(!gone);
    if (began && began.view === s.view) { $('board').scrollTop = began.y; $('board').scrollLeft = began.x; }
  }
  function select(i?: string) { s.sel = i; adding = undefined; person = false; settle(); draw(false); }
  function put(i: string, to: Episode, at: number) { // moves a card to place `at` in an episode
    const from = epOf(i), was = from.items.findIndex((k) => k.id === i), k = from.items[was];
    if (from === to && (at === was || at === was + 1)) return;
    change(from === to ? `${k.name} has a new place` : `${k.name} is now in ${epName(to)}`, () => { from.items.splice(was, 1); to.items.splice(from === to && at > was ? at - 1 : at, 0, k); if (from !== to && s.sel === i) s.sel = undefined; }, true, 'move');
    bring(i);
  }
  const naming = () => { const n = $<HTMLInputElement>('name'); n.focus({ preventScroll: true }), n.select(); };
  function add(e: Episode, at: number, t: Card['t'], lv?: string) { const k = ask.freshCard(t, lv && levels.get(lv)!.name, lv); change(lv ? `${k.name} is in the plan` : '', () => { e.items.splice(at, 0, k); if (!s.on) return; s.sel = k.id; adding = undefined; enter(e.id); }, false, t === 'level' ? 'new level' : 'new cutscene'); if (s.on) bring(k.id); if (!lv) naming(); }
  function join(k: Card, lv: string) { const l = levels.get(lv)!, was = planned(lv); if (was === k) return; change(`${l.name} is connected to ${k.name}`, () => { if (was) was.lv = null; k.lv = lv; if (!s.on || s.sel === k.id) return; s.sel = k.id; if (s.view === 'road') enter(epOf(k.id).id); }, true, 'connect'); }
  function moveEp(e: Episode, at: number) { const was = s.eps.indexOf(e); if (at === was || at === was + 1) return; change(`${e.name} has a new place`, () => { s.eps.splice(was, 1); s.eps.splice(at > was ? at - 1 : at, 0, e); }, true, 'move'); }


// ---------- the "…" menus ----------
  let keys = false, spot: { x: number; y: number } | undefined; // keys: the last thing used was the keyboard. spot: where a right-click was, the same menu as "…" opens there
  addEventListener('keydown', (e) => { if (!['Meta', 'Shift', 'Control', 'Alt'].includes(e.key)) keys = true; }, true), addEventListener('pointerdown', () => { keys = false; }, true);
  const more = (b: HTMLElement, rows: Row[]) => void menu.show(b, rows, spot);
  $('board').addEventListener('contextmenu', (e) => {
    const t = e.target as Element, it = t.closest<HTMLElement>('[data-it]'), h = t.closest<HTMLElement>('.nm'), on = it ?? h;
    if (!on) return;
    e.preventDefault(), dropLift();
    const r = on.getBoundingClientRect();
    (spot = { x: e.clientX || r.left + 16, y: e.clientY || r.top + 16 }), it ? DO.itmore(it.dataset.it!, it) : DO.epmore(h!.dataset.v!, h!);
  });
  const connected = (k: Card): Row => ({ name: 'Disconnect level', run: () => change(`${lev(k)?.name ?? 'The level'} is not in the plan now. The level itself is still there.`, () => { k.lv = null; }, true, 'disconnect') });
  let scrolled = 0; // how far the list of people is scrolled
  const DO: Record<string, (v: string, b: HTMLElement) => unknown> = {
    rfold: (v) => { // the name stays where it was on the screen, or at the top when it hung there
      const b = $('board'), at = () => b.querySelector(`.res[data-ep="${v}"] .rhead`)!.getBoundingClientRect().top, was = at(); folded.has(v) ? folded.delete(v) : folded.add(v); held = undefined; drawBoard(); b.scrollTop += at() - was;
      const box = b.querySelector(`.res[data-ep="${v}"]`)!, over = b.getBoundingClientRect().top - box.getBoundingClientRect().top; if (over > 0 && folded.has(v)) b.scrollTop -= over;
    },
    open: (v) => { const was = place(); if (!s.on) root.showModal(); enter(v, was); draw(false); push('in'); if (keys) $('board').querySelector<HTMLElement>('[data-it],.last1')?.focus({ preventScroll: true }); },
    step: (v, b) => { if (!v) return; enter(v, null); draw(false); push(b.id === 'gp-next' ? 'in' : 'out'); },
    every: () => seek(() => { s.filter = ''; s.find = $<HTMLInputElement>('q').value = ''; }),
    sel: (v) => { const was = s.sel; select(was === v && s.view === 'road' ? undefined : v); }, none: () => { const was = s.sel; select(); if (keys) $('board').querySelector<HTMLElement>(`[data-it="${was}"]`)?.focus({ preventScroll: true }); }, notes: () => select(s.sel === 'notes' ? undefined : 'notes'), goto: (v, b) => { const { i } = b.dataset; if (i !== undefined) setTimeout(() => { const n = root.querySelector(`:is(#gp-card,#gp-fset) .note[data-i="${i}"]`); n?.scrollIntoView({ block: 'center' }); n?.classList.add('here'); }); const p = pageOf(v); if (p) return DO.fgoto(`${p.k.id}|${v}|`, b); enter((ep(v) ?? epOf(v)).id); select(v); bring(v); },
    olds: (v) => { opened.has(v) ? opened.delete(v) : opened.add(v); drawSide(); if (!s.on) return; drawCard(true); if (item(s.film)) maker.draw(); },
    hush: () => { clearTimeout(hiding); $('toast').hidden = true; if (keys) $('board').focus({ preventScroll: true }); },
    copyart: () => copy(all().filter((k) => k.pages)),
    redo: () => back('redo'), undo: () => back('undo'),
    add: (v, b) => more(b, [{ name: 'Level', icon: I.land, run: () => add(ep(v)!, +b.dataset.at!, 'level') }, { name: 'Cutscene', icon: I.film, run: () => add(ep(v)!, +b.dataset.at!, 'cut') }]),
    newep: () => { const e: Episode = { id: id(), name: 'New episode', place: '', goal: '', c: (EPISODE_COLOURS.find((c) => !s.eps.some((e) => e.c === c[1])) ?? EPISODE_COLOURS[s.eps.length % 6])[1], notes: [], items: [] }; change('', () => { s.eps.push(e); s.sel = e.id; s.at = s.began = undefined; s.trail = []; }, false, 'new episode'); bring(e.id); naming(); },
    colour: (v, b) => change('', () => { ep(v)!.c = b.dataset.c!; }, true, 'colour'),
    epmore: (v, b) => { const e = ep(v)!, i = s.eps.indexOf(e); more(b, [...(s.at === v ? [] : [{ name: 'Open', run: () => DO.open(v, b) }]), { name: 'Name, place and notes', run: () => { select(v); naming(); } }, ...(i ? [{ name: 'Move up', run: () => moveEp(e, i - 1) }] : []), ...(i < s.eps.length - 1 ? [{ name: 'Move down', run: () => moveEp(e, i + 2) }] : []), { name: 'Remove episode', apart: true, danger: true, run: () => change(`${e.name} is gone. Levels you have made are still there.`, () => { s.eps.splice(i, 1); s.sel = s.at = s.began = undefined; s.filter = ''; s.trail = []; }, true, 'remove') }]); },
    itmore: (v, b) => { const k = item(v)!, e = epOf(v), i = e.items.indexOf(k); more(b, [...(i ? [{ name: 'Move earlier', run: () => put(v, e, i - 1) }] : []), ...(i < e.items.length - 1 ? [{ name: 'Move later', run: () => put(v, e, i + 2) }] : []), ...(s.eps.length > 1 ? [{ name: 'Move to another episode', more: true, run: () => more(b, s.eps.filter((x) => x !== e).map((x) => ({ name: epFull(x), run: () => put(v, x, x.items.length) }))) }] : []), { name: 'Make a copy', run: () => { const c: Card = { ...structuredClone(k), ...(k.pages && { pages: structuredClone(k.pages).map((p) => ({ ...p, id: id(), notes: [] })) }), id: id(), name: `${k.name} (copy)`, lv: null, notes: [] }; change(`Made a copy of ${k.name}`, () => { e.items.splice(i + 1, 0, c); s.sel = c.id; }, true, 'copy'); bring(c.id); } }, ...(lev(k) ? [{ name: 'Connect another level', more: true, run: () => DO.connect(v, b) }, connected(k)] : []), { name: 'Remove from the plan', apart: true, danger: true, run: () => change(k.lv ? `${k.name} is out of the plan. The level itself is still there.` : `${k.name} is out of the plan`, () => { e.items.splice(i, 1); s.sel = undefined; }, true, 'remove') }]); },
    make: (v, b) => { const k = item(v)!; more(b, [{ name: 'How big?', head: true }, ...SIZES.map(([n, name]) => ({ name, keys: `${n} × ${n}`, run: () => { const lv = host.make(k.name, n); look(), change(`${k.name} is made. Open it when you want to build.`, () => { k.lv = lv; }, true, 'connect'); } }))]); },
    connect: (v, b) => { const k = item(v)!, made = [...levels.values()], free = made.filter((l) => !planned(l.id)), used = made.filter((l) => planned(l.id) && l.id !== k.lv); more(b, [...(free.length ? [{ name: 'Not in the plan', head: true }, ...free.map((l) => ({ name: l.name, icon: img(l), run: () => join(k, l.id) }))] : []), ...(used.length ? [{ name: 'Move it from another place', head: true }, ...used.map((l) => ({ name: `${l.name} (${no(planned(l.id)!)})`, icon: img(l), run: () => join(k, l.id) }))] : []), ...(lev(k) ? [{ ...connected(k), apart: true }] : [])]); },
    place: (v, b) => { const free = all().filter((k) => k.t === 'level' && !lev(k)); more(b, [...(free.length ? [{ name: `Connect ${levels.get(v)!.name} to`, head: true }, ...free.map((k) => ({ name: `${no(k)} ${k.name}`, run: () => join(k, v) }))] : []), { name: free.length ? 'Or as a new level in' : 'As a new level in', head: true, apart: !!free.length }, ...s.eps.map((e) => ({ name: epFull(e), run: () => add(e, e.items.length, 'level', v) }))]); },
    openlv: (v) => { close(), root.close(), host.open(v); }, openall: () => open(), show: (v) => { const was = place(); if (!s.on) root.showModal(); enter(epOf(v).id, was), select(v), bring(v); },
    tick: (v, b) => change('', () => { const n = noted(v)!.notes![+b.dataset.i!]; n.done = !n.done; if (n.done) ticked.add(n.id); }, true, 'tick'), unnote: (v, b) => change(noted(v)!.notes![+b.dataset.i!].todo ? 'The to-do is gone' : 'The note is gone', () => { noted(v)!.notes!.splice(+b.dataset.i!, 1); }, true, 'remove note'),
    who: (v, b) => {
      const k = item(v)!, people = [...new Set([...SQUAD, ...shelf.now.people, ...k.who])];
      more(b, [...people.map((p, i) => ({ name: p, icon: face(p), on: k.who.includes(p), run: () => { // stays open, to pick several
        const y = scrolled;
        change('', () => { const k = item(v)!; k.who = k.who.includes(p) ? k.who.filter((x) => x !== p) : [...k.who, p]; }, true, 'who is in it');
        DO.who(v, $('card').querySelector<HTMLElement>('[data-a=who]')!);
        menu.box!.scrollTop = y;
        if (keys) setTimeout(() => menu.box?.querySelectorAll<HTMLElement>('button')[i].focus({ preventScroll: true }));
      } })), { name: 'Someone else…', icon: I.plus, apart: true, run: () => { person = true, drawCard(true), $('newwho').focus(); } }]);
      scrolled = 0;
      if (menu.box) menu.box.onscroll = (e) => { scrolled = (e.target as Element).scrollTop; };
    },
    personok: (v) => { const name = $<HTMLInputElement>('newwho').value.trim(); person = false; if (!name) return drawCard(true); change('', () => { const k = item(v)!, { people } = shelf.now; if (![...SQUAD, ...people].includes(name)) people.push(name); if (!k.who.includes(name)) k.who.push(name); }, true, 'who is in it'); },
    thmore: (v, b) => { const t = thread(v), n = all().reduce((a, k) => a + k.learn.filter((l) => l.th === v).length, 0); more(b, [{ name: 'Rename', run: () => { renaming = v, drawBoard(), $('thname').focus(), $<HTMLInputElement>('thname').select(); } }, { name: 'Remove', apart: true, danger: true, run: () => change(`${t.name} is gone${n ? `, with ${n === 1 ? 'one clue or reveal' : `${n} clues and reveals`}` : ''}`, () => { s.threads.splice(s.threads.indexOf(t), 1); for (const k of all()) k.learn = k.learn.filter((l) => l.th !== v); }, true, 'remove') }]); },
    planmore: (_, b) => more(b, [...(s.eps.length ? [{ name: 'Save a copy as a file', run: () => { download(new Blob([JSON.stringify(shelf.now, undefined, 1)], { type: 'application/json' }), 'game-plan.json'), say('The copy is called game-plan.json'); } }] : []), ...(s.eps.length ? [{ name: 'Add from a plan file…', run: () => DO.openplan('add', b) }] : []), { name: 'Open a plan file…', ...(s.eps.length ? { sure: 'Really? It takes this one\'s place' } : {}), run: () => DO.openplan('', b) }]),
    openplan: (v) => { const f = $<HTMLInputElement>('pfile'); (f.value = ''), (f.dataset.how = v ?? ''), f.click(); },
    learnadd: () => { adding = { th: s.threads[0]?.id ?? '+', k: 'clue', text: '', name: '' }; drawCard(true); $('l-th').scrollIntoView({ block: 'nearest' }); $('l-th').focus(); }, learnno: () => { adding = undefined; drawCard(true); }, lkind: (_, b) => { adding!.k = b.dataset.k as Learn['k']; drawCard(true); },
    learnok: (v) => { const a = adding!, isNew = a.th === '+', name = a.name.trim(), text = a.text.trim(); if (isNew && !name) return $('l-new').focus(); if (!text) return $('l-text').focus(); adding = undefined; change('Added. See it under Reveals.', () => { let th = a.th; if (isNew) { th = id(); s.threads.push({ id: th, name }); } item(v)!.learn.push({ id: id(), th, k: a.k, text }); }, true, a.k === 'clue' ? 'new clue' : 'new reveal'); }, unlearn: (v, b) => change('Removed', () => { item(v)!.learn.splice(+b.dataset.i!, 1); }, true, 'remove'),
  };

// ---------- making a cutscene (maker.js) ----------
  const pageOf = (i: string): { k: Card; p: Page } | undefined => { for (const k of all()) { const p = k.pages?.find((x) => x.id === i); if (p) return { k, p }; } }, noted = (v: string): Noted | undefined => item(v) ?? ep(v) ?? pageOf(v)?.p; // what a note can be written on
  /** What stands before and after a cutscene in the plan. A level has a picture and a name, everything else is black. */
  const near = (k: Card) => { const e = all(), i = e.indexOf(k), one = (x?: Card): FILM.Edge | undefined => (x?.t === 'level' ? { name: x.name, no: no(x), ...(lev(x) ? { level: x.lv!, pic: host.pic(x.lv!) } : {}) } : undefined); return { before: one(e[i - 1]), after: one(e[i + 1]) }; };
  /** The pictures that are missing, as a list to paste to whoever draws them. */
  function artList(cuts: Card[]) {
    const got = cuts.map((k) => [k, maker.missing(k)] as const).filter(([, l]) => l.length);
    return `Pictures to draw for the cutscenes (${got.reduce((n, [, l]) => n + l.length, 0)})\n${got.map(([k, l]) => `\n${epName(epOf(k.id))}, ${k.name} (${where(k)[0].toLowerCase() + where(k).slice(1)})\n${k.what ? `What happens: ${k.what}\n` : ''}${k.who.length ? `Who is in it: ${k.who.join(', ')}\n` : ''}${l.map((m, i) => `${i + 1}. ${m.where} (${m.form}${m.x.back ? ', with nothing behind it' : ''}): ${m.x.shows || 'not described yet'}${m.x.words.filter((w) => w.text).map((w) => `\n   Text on it: ${w.who ? `${w.who}: ` : ''}“${w.text}”`).join('')}`).join('\n')}`).join('\n')}\n`;
  }
  async function copy(cuts: Card[]) {
    const ok = await navigator.clipboard.writeText(artList(cuts)).then(() => true, () => false);
    say(ok ? 'The list is copied. Paste it to ChatGPT, or wherever you want it.' : 'The list could not be copied here');
  }
  const maker = makerOf({ $, root, cut: () => item(s.film), item, id, near, copy: (cuts) => void copy(cuts), notes: noteLists, settle, lays: () => s.lays, people: () => [...new Set([...SQUAD, ...shelf.now.people])], icons: I, fill, more, say, change, begin: (name) => shelf.begin(name), touched, open: (v) => { s.film = v; }, redraw: (way) => { touched(), draw(); if (way) push(way); }, picture: (f) => host.files.picture(f), sound: (f) => host.files.sound(f) });
  Object.assign(DO, maker.DO);

// ---------- clicks, typing, keys ----------
  const target = (e: Event) => e.target as HTMLInputElement;
  $('board').addEventListener('click', (e) => { if (!target(e).closest('button') && s.sel) select(); });
  $('ways').addEventListener('click', (e) => {
    const v = target(e).closest<HTMLElement>('[data-way]')?.dataset.way; if (!v || v === way()) return;
    // the card you were looking at stays in sight
    const b = $('board'), r = b.getBoundingClientRect(), near = item(s.sel) ? s.sel : [...b.querySelectorAll<HTMLElement>('.it')].find((k) => { const q = k.getBoundingClientRect(); return q.bottom > r.top + 60 && q.right > r.left + 60; })?.dataset.it, first = b.querySelector<HTMLElement>('.it')?.dataset.it === near;
    s.line = v; try { localStorage.setItem(LINE_KEY, v); } catch { /* until it is closed */ } draw(false); b.scrollTop = b.scrollLeft = 0; if (!first) b.querySelector(`[data-it="${near}"]`)?.scrollIntoView({ block: 'center', inline: 'center' }); push('fade');
  });
  // a mouse wheel only turns up and down, and in the sideways line that goes along it
  $('board').addEventListener('wheel', (e) => { const b = $('board'); if (e.deltaX || e.shiftKey || e.ctrlKey || b.scrollHeight > b.clientHeight + 1 || !b.querySelector('.flow.side')) return; e.preventDefault(); (target(e).closest('.lane') ?? b).scrollLeft += e.deltaY; }, { passive: false });
  $('looks').addEventListener('click', (e) => { const v = target(e).dataset.view as Place['view'] | undefined; if (v) { s.view = v; s.at = s.began = undefined; s.trail = []; if (v === 'road' && s.sel !== 'notes') s.sel = undefined; $('board').scrollTop = 0; draw(); } });
  $('stages').addEventListener('click', (e) => { const g = target(e).closest('button')?.dataset.stage; if (g) { seek(() => { s.filter = s.filter === g ? '' : g; }); } });
  const close = () => { FILM.stopFilm(), FILM.hush(); if (!s.on) return; s.trail = s.trail.filter((p) => p.on); settle(); was = { ...place(), trail: s.trail }; }; // the plan opens again as you left it
  const shut = () => { close(), root.close(); };
  root.addEventListener('close', () => { menu.close(), dropLift(), drawSide(), host.closed(); });
  root.addEventListener('cancel', (e) => e.preventDefault()); // Esc leads back a step at a time, below
  /** Opens it as it was left. */
  function open() { if (s.on) return; const p = was ?? LIST; look(), root.showModal(), (s.trail = p.trail ?? []), go(p), $('board').focus({ preventScroll: true }); }
  $('shut').addEventListener('click', () => (item(s.film) ? (s.film = undefined, draw(), push('out')) : s.view === 'road' && ep(s.at) ? leave() : results() ? (DO.every('', $('board')), push('out')) : shut()));
  $('board').addEventListener('scroll', () => $('mid').classList.toggle('under', $('board').scrollTop > 0));
  $('q').addEventListener('input', () => { seek(() => { s.find = $<HTMLInputElement>('q').value; }); });
  $('pfile').addEventListener('change', async (e) => {
    const file = target(e).files?.[0];
    if (!file) return;
    try { const o = JSON.parse(await file.text()), p = readPlan(o), add = $('pfile').dataset.how === 'add'; if (add) shelf.add(p, o.was && readPlan(o.was)); else shelf.replace(p); (s.sel = s.at = s.began = s.film = undefined), (s.trail = []), touched(), draw(false), say(add ? 'Added. What you had written is still there' : `The plan is open, with ${many(p.eps.length, 'episode')}`, true); } catch (err) { say(err instanceof SyntaxError ? 'That file is not a game plan.' : (err as Error).message); }
  });

  /** Waits until a click that ends the writing has done its work, so the button under the pointer is not drawn anew. */
  let pressed = false, typedAt = 0;
  for (const [e, v] of [['pointerdown', true], ['pointerup', false], ['pointercancel', false]] as const) addEventListener(e, () => { pressed = v; }, true);
  const after = (how: () => void) => { if (pressed) addEventListener('pointerup', () => setTimeout(how), { once: true }); else setTimeout(how); };
  /** Adds what stands in an empty line. Leaving the line does the same as Enter, so nothing that is written gets lost. */
  function write(box: HTMLElement, stay = true) {
    const v = box.dataset.for!, key = box.dataset.key!, { id: at } = box.querySelector('textarea')!, text = (drafts[key] ?? '').trim(), todo = key !== v, k = noted(v);
    delete drafts[key];
    if (text && k) shelf.begin(todo ? 'new to-do' : 'new note'), (k.notes ??= []).push({ id: id(), by: host.me(), at: Date.now(), text, ...(todo ? { todo: true, done: false } : {}) }), touched(), draw();
    if (!stay) return;
    if (!text) return (document.activeElement as HTMLElement).blur();
    const next = document.getElementById(at);
    next?.focus({ preventScroll: true }), next?.scrollIntoView({ block: 'nearest' });
  }
  const renamed = () => { const n = $<HTMLInputElement>('thname'), name = n?.value.trim(), t = thread(renaming); renaming = ''; if (t && name && name !== t.name) change('', () => { t.name = name; }, true, 'name'); else drawBoard(); };
  /** The window, and the plan beside a level: what is pressed and written in either does the same. */
  function serve(on: HTMLElement) {
    let visit = false; // one visit to a field is one undo
    on.addEventListener('click', (e) => {
      const b = target(e).closest<HTMLElement>('[data-a]');
      if (!b) return;
      if (b.dataset.a !== 'itmore' && b.dataset.a !== 'epmore') spot = undefined;
      else if (e.isTrusted) spot = undefined;
      DO[b.dataset.a!](b.dataset.v ?? '', b);
    });
    on.addEventListener('focusin', () => { visit = true; });
    on.addEventListener('input', (e) => {
      const t = target(e), { f, g, note } = t.dataset, w = t.closest<HTMLElement>('.write');
      typedAt = Date.now();
      if (w) drafts[w.dataset.key!] = t.value;
      if (adding && t.id === 'gp-l-text') adding.text = t.value;
      if (adding && t.id === 'gp-l-new') adding.name = t.value;
      if (adding && t.id === 'gp-l-th') (adding.th = t.value), drawCard(true), $(t.value === '+' ? 'l-new' : 'l-th').focus();
      if (!f && !g && !note) return;
      if (visit) shelf.begin('typing'), (visit = false);
      if (g) return maker.type(t), touched();
      if (note) { noted(note)!.notes![+t.dataset.i!].text = t.value; if (t.closest('#gp-card')) drawPicked(), drawSide(); return touched(); }
      Object.assign(item(s.sel) ?? ep(s.sel)!, { [f!]: t.value }), touched(), drawPicked(), drawSide();
    });
    on.addEventListener('focusout', (e) => {
      const t = target(e), w = t.closest<HTMLElement>('.write'), { note, i } = t.dataset;
      if (w) after(() => { if (drafts[w.dataset.key!]?.trim() && document.activeElement?.id !== t.id) write(w, false); });
      if (note && !t.value.trim()) after(() => { const l = noted(note)?.notes; if (l?.[+i!] && !l[+i!].text.trim()) l.splice(+i!, 1), touched(), draw(), say('The line is gone', true); }); // emptied is the same as removed
      if (t.id === 'gp-thname') after(() => { if (renaming) renamed(); });
      if (t.id === 'gp-newwho') after(() => { if (person && document.activeElement?.id !== t.id) DO.personok(s.sel!, t); });
    });
    on.addEventListener('pointerdown', (e) => { if (target(e).closest('.write .tiny')) e.preventDefault(); });
    on.addEventListener('submit', (e) => { e.preventDefault(), write(target(e).closest<HTMLElement>('.write')!); });
    on.addEventListener('keydown', (e) => {
      const t = target(e), typing = t.matches('input,textarea,select'), mod = e.metaKey || e.ctrlKey, enter = e.key === 'Enter' && !e.shiftKey, inside = s.on;
      if (inside) e.stopPropagation(); // the editor behind it hears nothing
      if (t.closest('.write') && t.matches('textarea') && enter) return e.preventDefault(), write(t.closest<HTMLElement>('.write')!);
      if ((t.dataset.note || t.id === 'gp-f-where' || t.id === 'gp-name') && enter) return e.preventDefault(), t.blur();
      if (t.id === 'gp-l-text' && enter) return e.preventDefault(), DO.learnok(s.sel!, t);
      if (t.id === 'gp-newwho' && enter) return e.preventDefault(), DO.personok(s.sel!, t);
      if (t.id === 'gp-thname' && enter) return e.preventDefault(), renamed();
      if (!inside) return;
      if (mod && e.key.toLowerCase() === 'f') return e.preventDefault(), seekOut();
      if (mod && e.key === '[' && !typing) return e.preventDefault(), $('shut').click();
      if (mod && e.key.toLowerCase() === 'z' && !typing) return e.preventDefault(), back(e.shiftKey ? 'redo' : 'undo');
      if ((t.dataset.it || t.matches('.nm')) && e.key.startsWith('Arrow')) { // from card to card
        const r = t.getBoundingClientRect(), l = [...$('board').querySelectorAll<HTMLElement>(':is([data-it],.nm)')], by = ({ ArrowLeft: -1, ArrowRight: 1 }[e.key] ?? 0) * (t.closest('.back') ? -1 : 1), down = e.key === 'ArrowDown';
        const far = (q: DOMRect) => Math.abs(q.top - r.top) * 9 + Math.abs(q.left - r.left), to = by ? l[l.indexOf(t) + by] : l.map((c) => [c, c.getBoundingClientRect()] as const).filter(([, q]) => (down ? q.top > r.top + 8 : q.top < r.top - 8)).sort(([, p], [, q]) => far(p) - far(q))[0]?.[0];
        return e.preventDefault(), to?.focus({ preventScroll: true }), to?.scrollIntoView({ block: 'nearest' });
      }
      if (item(s.film) && !t.closest('#gp-toast') && maker.key(e, typing)) return;
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (t.closest('#gp-toast')) return DO.hush('', t);
      if (renaming) return (renaming = ''), drawBoard();
      if (person) return (person = false), drawCard(true);
      if (adding) return DO.learnno('', t);
      if (t.id === 'gp-q' && s.find) return DO.every('', t);
      if (typing) return t.blur();
      if (s.sel && !item(s.film)) return DO.none('', t);
      $('shut').click();
    });
  }
  serve(root);
  $('card').addEventListener('change', (e) => { const t = target(e); if (t.dataset.f === 'name' && !t.value.trim()) (item(s.sel) ?? ep(s.sel)!).name = t.value = 'No name', touched(), drawBoard(); });
  /** What the search field in the bar is for. */
  function seekOut() { if (!item(s.film)) $('q').focus(), $<HTMLInputElement>('q').select(); }

// ---------- dragging cards, episodes, and levels from the tray ----------
  /** What stands after each card follows the place and not the card: "+" is always last. */
  function tails(flow: HTMLElement) { const plus = flow.querySelector('.add'), list = [...flow.querySelectorAll('.pair:not(.add)')], gaps = [...flow.querySelectorAll('.gap')], n = plus ? list.length : Math.max(0, list.length - 1); list.slice(0, n).forEach((p, i) => p.append(gaps[i] ?? Object.assign(document.createElement('span'), { className: 'gap' }))); gaps.slice(n).forEach((g) => g.remove()); if (plus) flow.append(plus); wire(flow); }
  interface Lifted extends Drag { pair: HTMLElement; next?: string; go?(): void }
  liftable<Lifted>(root, {
    slides: '#gp-board .ep:not(.one,.res),#gp-board .pair', stops: '#gp-board .ep,#gp-board .it', scroller: () => $('board'),
    pick(e) {
      const t = target(e), it = t.closest<HTMLElement>('[data-it]'), lv = t.closest<HTMLElement>('[data-lv]'), h = only() ? undefined : t.closest<HTMLElement>('.nm');
      return it ? { item: it, kind: 'it', id: it.dataset.it!, look: it.closest('.flow')!.className.replace('flow', '') + (it.closest('.res') ? ' found' : ''), lock: !!it.closest('.flow.down') } : lv ? { item: lv, kind: 'lv', id: lv.dataset.lv! } : h ? { item: h.closest<HTMLElement>('.ep')!, grip: h, kind: 'ep', id: h.dataset.v!, lock: true } : null;
    },
    start(d) {
      menu.close();
      if (d.kind === 'lv') { d.pair = document.createElement('span'); d.pair.className = 'pair level'; d.pair.innerHTML = '<span class="it level slot"></span>'; d.clean = () => { unmark(); d.pair.remove(); }; d.back = d.clean; return; }
      d.pair = d.kind === 'it' ? d.item.closest<HTMLElement>('.pair')! : d.item; const p = d.pair.parentElement!, n = d.pair.nextElementSibling;
      d.back = () => { p.insertBefore(d.pair, n); if (d.kind === 'it') tails(p); };
    },
    home(d) { if (d.kind === 'lv') return 'none'; const box = d.kind === 'ep' ? $('board') : d.item.closest<HTMLElement>('.ep')!; d.i0 = [...box.querySelectorAll(d.kind === 'ep' ? '.ep' : '.it')].indexOf(d.item); return `${d.kind === 'ep' ? '' : box.dataset.ep}:${d.i0}`; },
    aim(d) {
      const lv = d.kind === 'lv', r = $('board').getBoundingClientRect(), out = { key: d.home, how: () => d.back?.() };
      if (d.px < r.left - 60 || d.px > r.right + 60 || d.py < r.top - 60 || d.py > r.bottom + (lv ? 0 : 60)) return out;
      if (d.kind === 'ep') { const list = others(d, $('board'), '.ep'), i = above(d, list); return { key: `:${i}`, how: () => { d.next = list[i]?.dataset.ep; list[i] ? list[i].before(d.item) : list.at(-1)?.after(d.item); } }; }
      const x = lv ? d.px : d.x, y = lv ? d.py : d.y, box = nearest(d, [...$('board').querySelectorAll<HTMLElement>('.ep')].filter((k) => !k.matches('.res') || k.querySelector('.flow')), y); if (!box) return out;
      const e = ep(box.dataset.ep)!, flow = box.querySelector<HTMLElement>('.flow');
      if (!flow) return { key: `in ${e.id}`, how: () => { unmark(); box.classList.add('into'); d.go = () => add(e, e.items.length, 'level', d.id); } };
      const list = others(d, flow, '[data-it]');
      // a level from the tray can also be let go on a planned level that has none
      const on = lv && list.find((k) => { const q = d.at(k), m = item(k.dataset.it)!; return m.t === 'level' && !lev(m) && y > q.top && y < q.bottom && x > q.left + 32 && x < q.right - 32; });
      if (on) return { key: `on ${on.dataset.it}`, how: () => { unmark(); on.classList.add('join'); d.pair.classList.add('quiet'); d.go = () => join(item(on.dataset.it)!, d.id); } };
      const mine: Box | undefined = lv || !flow.contains(d.item) ? undefined : d.at(d.item), half = d.box.width / 2, tall = d.box.height / 2;
      const i = list.filter((k) => { const q = d.at(k), was = mine && d.item.compareDocumentPosition(k) & 2; if (flow.matches('.down')) return q.midy < y + (!mine ? 0 : was ? -tall : tall); if (flow.matches('.side')) return q.midx < x + (!mine ? 0 : was ? -half : half);
        const side = mine && Math.abs(mine.top - q.top) < 10 ? (d.item.compareDocumentPosition(k) & 2 ? -half : half) : 0; return q.bottom + 10 < y || (q.top - 10 <= y && (k.parentElement!.matches('.back') ? q.midx > x - side : q.midx < x + side)); }).length, next = list[i], prev = list[i - 1];
      return { key: `${e.id}:${i}`, how: () => {
        unmark(); d.pair.classList.remove('quiet'); const p = next?.closest('.pair'), was = d.pair.parentElement; p ? p.before(d.pair) : prev ? prev.closest('.pair')!.after(d.pair) : flow.prepend(d.pair); tails(flow); if (was && was !== flow) tails(was);
        const id1 = next?.dataset.it, id0 = prev?.dataset.it; d.go = () => { const at = id0 && (!id1 || i > d.i0) ? e.items.findIndex((k) => k.id === id0) + 1 : id1 ? e.items.findIndex((k) => k.id === id1) : e.items.length; lv ? add(e, at, 'level', d.id) : put(d.id, e, at); };
      } };
    },
    drop(d) { if (d.kind === 'ep') moveEp(ep(d.id)!, d.next ? s.eps.findIndex((e) => e.id === d.next) : s.eps.length); else d.go?.(); },
    land: (d) => (d.kind === 'ep' ? $('board').querySelector(`[data-ep="${d.id}"] .nm`) : d.kind === 'it' ? $('board').querySelector(`[data-it="${d.id}"]`) : $('board').querySelector(`[data-it="${planned(d.id)?.id}"]`) ?? $('tray').querySelector(`[data-lv="${d.id}"]`)),
  });

  return {
    get open() { return s.on; },
    show: open,
    /** Opens an episode, or what a card is about. */
    showEpisode(e: string) { if (ep(e)) look(), DO.open(e, root); }, showCard(k: string) { if (item(k)) look(), DO.show(k, root); },
    /** Draws the plan for a level in `at`, and keeps it right. */
    beside(at: HTMLElement, level: string) { if (side !== at) (side = at), serve(at); (beside = level), look(), drawSide(); },
    /** In the middle of something: what others did waits a little. */
    busy: () => lifting() || root.classList.contains('lifting') || Date.now() - typedAt < 3000 || !$('player').hidden,
    /** The plan or the levels are not what they were, by someone else's hand. */
    refresh() { if (s.film && !item(s.film)?.pages?.length) s.film = undefined; if (s.at && !ep(s.at)) s.at = undefined; draw(); },
    /** The picture of a level is there. */
    pictured(level: string, src: string) { for (const k of root.querySelectorAll<HTMLImageElement>(`[data-level="${level}"]`)) k.src = src; },
    /** From the menus of the Mac app. */
    do(what: 'undo' | 'redo' | 'find') { if (what === 'find') seekOut(); else back(what); },
  };
}
