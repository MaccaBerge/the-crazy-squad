// The screen where a cutscene is made: the page in the middle, all the pages below, and what can be chosen on the right.

import { EFFECT, equal, type Card, type Effect, type Lay, type Line, type Move, type Note, type OwnLay, type Page, type Shot, type Way, type Word, type WordKind } from '../../server/plan';
import type { Row } from '../editor/chrome';
import { esc } from '../editor/html';
import * as F from './film';
import { liftable, type Drag } from './lift';

/** A place on a page without a picture: which cutscene, page, place and shot, where that is in words, and its shape. */
export interface Missing { k: Card; p: Page; i: number; x: Shot; where: string; form: string }
/** What this screen needs from the rest: the cutscene, changing it with undo, menus and notes. */
export interface Needs {
  $<T extends HTMLElement = HTMLElement>(id: string): T; root: HTMLElement;
  cut(): Card | undefined; item(id: string): Card | undefined; id(): string; near(k: Card): { before?: F.Edge; after?: F.Edge };
  copy(cuts: Card[]): void; notes(k: { id: string; notes: Note[] }, at: string): string; settle(): void; lays(): OwnLay[]; people(): string[]; icons: Record<string, string>;
  fill(box: HTMLElement, html: string): void; more(b: HTMLElement, rows: Row[]): void; say(text: string, undo?: boolean): void;
  change(text: string, how: () => void, keep: boolean, name: string): void; /** Undo takes back to here. */ begin(name: string): void; /** It was changed, but nothing is drawn. */ touched(): void;
  open(id: string): void; redraw(way?: 'in'): void; picture(f: File): Promise<string>; sound(f: File): Promise<string>;
}
/** A page as it is drawn, and what is over it. */
type Drawn = [html: string, fx?: Effect];
type P = [number, number];
export type Maker = ReturnType<typeof makerOf>;
type Did = Record<string, (v: string, b: HTMLElement) => unknown>;
const many = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function makerOf(plan: Needs) {
  const { $, icons } = plan;
  let at: string | undefined, tab: 'page' | 'pic' | 'notes' = 'page', pic = 0, shown = ''; // the page, what is shown on the right, and the picture
  let into: { what: 'picture' | 'sound'; set(v: string): void } | undefined; // where the next file goes
  const stage = () => $('stage').firstElementChild as HTMLElement;
  const cut = () => plan.cut()!, pages = () => cut().pages!, page = () => pages().find((p) => p.id === at) ?? pages()[0], shot = () => page().shots[pic], no = (p: Page) => pages().indexOf(p) + 1;
  const change = (text: string, how: () => void, t: string) => plan.change(text, how, false, t);
  const drawing = (q: [number, number][][]) => `<svg viewBox="-3 -3 106 62">${q.map((s) => `<path d="M${s.map(([x, y]) => `${x} ${y * .5625}`).join('L')}z"/>`).join('')}</svg>`;
  const seg = (what: string, list: Record<string, string>, now: string, cls = '') => `<div class="seg ${cls}">${Object.entries(list).map(([k, n]) => `<button data-a="${what}" data-v="${k}" aria-pressed="${k === now}">${n}</button>`).join('')}</div>`;
  const row = (label: string, what: string) => `<div class="prop"><span>${label}</span>${what}</div>`, val = (a: string, text: string, on: unknown, v = '') => `<button class="val${on ? '' : ' soft'}" data-a="${a}" data-v="${v}">${esc(text)}</button>`;
  const called = (key: string, list: Record<string, string>) => (key.startsWith('u:') ? key.slice(43) || 'Your own' : list[key] ?? key), art = Object.fromEntries([...F.ART, ...F.CUTS]);
  const mine = (p: Page) => (p.lines ? plan.lays().find((l) => l.lay === p.lay && equal(l.lines, p.lines)) : undefined);

  // ---------- what stands on the right ----------
  const tile = (v: string, name: string, p: Pick<Page, 'lay' | 'lines'>, on: boolean) => `<button data-a="flay" data-v="${v}" aria-pressed="${on}" aria-label="${esc(name)}" title="${esc(name)}">${drawing(F.fits(p))}</button>`;
  const pageSide = (p: Page) => {
    const n = F.fits(p).length, more = p.shots.slice(n).filter((x) => x.pic || x.back || x.shows || x.words.length).length, own = mine(p), i = pages().indexOf(p), music = F.musicAt(pages(), i - 1);
    return `<section><h3>Pictures on the page</h3><div class="lays">${Object.entries(F.LAYOUTS).map(([k, [name]]) => tile(k, name, { lay: k as Lay }, k === p.lay && !own)).join('')}${plan.lays().map((l) => tile(`own:${l.id}`, 'Your own layout', l, l === own)).join('')}</div>${n > 1 && !p.lines ? '<p>Drag the dots on the page to give the pictures another shape.</p>' : ''}${p.lines && !own ? '<button class="wide" data-a="fkeep">Keep this as a layout</button>' : ''}${more ? `<p>${more === 1 ? 'One picture has' : `${more} pictures have`} no room here. ${more === 1 ? 'It comes' : 'They come'} back with a layout that has.</p>` : ''}</section>
      ${n > 1 ? `<section><h3>They come</h3>${seg('feach', { all: 'All at once', each: 'One by one' }, p.each ? 'each' : 'all')}</section>` : ''}
      <section><h3>Goes on</h3>${seg('fgo', { click: 'At a click', self: 'By itself' }, p.after ? 'self' : 'click')}${p.after ? `<label class="slide"><span>After <b>${p.after} s</b></span><input id="f-after" type="range" min="0.5" max="10" step="0.5" data-g="after" value="${p.after}" aria-label="Seconds before it goes on"></label>` : ''}</section>
      <section><h3>Over the page</h3>${seg('ffx', F.EFFECTS, p.fx, 'wrap')}</section>
      <section><h3>Sound</h3><div class="props">${row('Music', val('fmusic', p.music ? (p.music === 'none' ? 'Stops here' : called(p.music, F.MUSIC)) : music ? `${called(music, F.MUSIC)} goes on` : 'None', p.music ?? ''))}${row('Sound', val('fsound', p.sound ? called(p.sound, F.SOUNDS) : 'None', p.sound, 'page'))}</div></section>`;
  };
  const text1 = (w: Word, n: number) => { const k = F.styleOf(w); return `<div class="say1"><div><select id="f-kind${n}" data-kind="${n}" aria-label="What kind of text">${Object.entries(F.STYLES).map(([v, name]) => `<option value="${v}"${v === k ? ' selected' : ''}>${name}</option>`).join('')}</select>${F.spoken(w) ? `<select id="f-who${n}" data-who="${n}" aria-label="Who says it"><option value="">No name</option>${plan.people().map((q) => `<option${q === w.who ? ' selected' : ''}>${esc(q)}</option>`).join('')}</select>` : ''}<button class="tiny" data-a="funtext" data-v="${n}" aria-label="Remove the text" title="Remove">${icons.x}</button></div>
      <textarea id="f-word${n}" data-g="word" data-n="${n}" rows="1" placeholder="${k === 'boom' ? 'BOOM' : 'What it says'}" aria-label="What it says">${esc(w.text)}</textarea>${k === 'boom' ? `<label class="slide"><span>Size</span><input id="f-size${n}" type="range" min="0.5" max="2.5" step="0.05" data-g="size" data-n="${n}" value="${w.size ?? 1}" aria-label="Size of the word"></label>` : `<button class="check" data-a="ftyped" data-v="${n}" role="checkbox" aria-checked="${!!w.typed}"><i class="tick" aria-pressed="${!!w.typed}"></i>Letter by letter</button>`}</div>`; };
  const picSide = (x: Shot) => `<section>${x.pic ? `<div class="lvbox"><img src="${F.url(x.pic)}" alt="" style="object-position:${x.x}% ${x.y}%${x.back ? ';object-fit:contain' : ''}"><div><span><small>Drag it on the page to choose ${x.back ? 'where it stands' : 'what shows'}</small></span><button class="wide" data-a="fpic">Change…</button></div></div>` : '<button class="wide go" data-a="fpic">Choose picture…</button>'}
      <textarea id="f-shows" data-g="shows" rows="2" placeholder="What should be drawn here?" aria-label="What the picture shows">${esc(x.shows)}</textarea>
      <div class="props">${row('Behind', val('fback', x.back ? called(x.back, art) : 'Add a background', x.back))}${row('Sound', val('fsound', x.sound ? called(x.sound, F.SOUNDS) : 'None', x.sound, 'pic'))}</div></section>
    ${x.pic ? `<section><h3>Size</h3><input id="f-zoom" type="range" min="${x.back ? .4 : 1}" max="3" step="0.02" data-g="zoom" value="${x.zoom}" aria-label="Size of the picture"></section>` : ''}
    <section><h3>Movement</h3>${seg('fmove', F.MOVES, x.move, 'wrap')}</section>
    <section><h3>Text</h3>${x.words.map(text1).join('')}<button class="wide" data-a="ftext">Add text</button></section>`;

  // ---------- drawing the screen ----------
  const lvl = (e?: F.Edge) => { const name = esc(e ? `${e.no} ${e.name}` : 'Black'); return `<span class="thumb end" title="${name}">${e?.level ? F.levelPic(e) : ''}<small>${name}</small></span>`; };
  const wayBtn = (a: string, v: string, way: Way, tip: string) => { const w = F.WAYS[way]; return `<button class="way" data-a="${a}" data-v="${v}" title="${esc(tip)}">${F.icon(w[1])}<span>${w[0]}</span></button>`; };
  function draw() {
    const k = plan.cut(), on = !!k?.pages?.length;
    ($('film').hidden = $('fplay').hidden = !on), plan.root.classList.toggle('making', on);
    if (!on) return (at = undefined), (tab = 'page'), void (pic = 0);
    const p = F.full(page()), n = F.fits(p).length; at = p.id; if (pic >= n) pic = 0;
    $('title').innerHTML = `<i class="tag">${icons.film}</i><span>${esc(k.name)}</span>`; $('epmenu').hidden = $('steps').hidden = $('looks').hidden = $('ways').hidden = true;
    const big = stage(); big.innerHTML = F.pageHtml(p, 'make'); F.weather(big, p.fx); if (tab === 'pic') big.querySelector(`.pan[data-i="${pic}"]`)!.classList.add('picked'); over(big, p);
    const reel = $('reel'), x = reel.scrollLeft, near = plan.near(k), list = pages();
    plan.fill(reel, lvl(near.before) + wayBtn('fedge', 'start', k.start ?? 'fade', 'How it starts') + list.map((q, i) => { const last = i === list.length - 1, left = q.notes?.filter((m) => !m.done).length; return `<span class="pg" data-pg="${q.id}"><button class="thumb" data-a="fpage" data-v="${q.id}" aria-pressed="${q === p}" aria-label="Page ${i + 1}">${F.mini(q)}<b>${i + 1}</b><i>${q.after ? icons.clock : ''}${q.music || q.sound || q.shots.some((s) => s.sound) ? icons.sound : ''}${left ? icons.note : ''}</i></button>${last ? wayBtn('fedge', 'end', k.end ?? 'fade', 'How it ends') : wayBtn('fway', q.id, q.go, `From page ${i + 1} to ${i + 2}`)}</span>`; }).join('') + lvl(near.after));
    reel.scrollLeft = x; const now = reel.querySelector('.thumb[aria-pressed=true]')!.getBoundingClientRect(), b = reel.getBoundingClientRect(); reel.scrollLeft += now.right > b.right - 60 ? now.right - b.right + 60 : now.left < b.left + 60 ? now.left - b.left - 60 : 0;
    const top = $('fset').querySelector('.body')?.scrollTop ?? 0, key = `${tab}${at}${pic}`, stay = shown === key; shown = key;
    plan.fill($('fset'), `<div class="top"><div class="seg">${[['page', `Page ${no(p)}`], ['pic', n > 1 && tab === 'pic' ? `Picture ${pic + 1}` : 'Picture'], ['notes', 'Notes']].map(([v, name]) => `<button data-a="ftab" data-v="${v}" aria-pressed="${v === tab}">${name}</button>`).join('')}</div><button class="tiny" data-a="fmore" aria-label="More for this page">${icons.dots}</button></div><div class="body">${tab === 'page' ? pageSide(p) : tab === 'pic' ? picSide(shot()) : plan.notes({ id: p.id, notes: p.notes ?? [] }, 'write3')}</div>`);
    if (stay) $('fset').querySelector('.body')!.scrollTop = top;
  }
  /** What lies over the page while it is made: a frame round the picture that is picked, or the dots that move the lines. */
  function over(big: HTMLElement, p: Page) {
    big.querySelector('.ring')?.remove(); for (const k of big.querySelectorAll('.knob')) k.remove(); const { pans, cuts } = F.shape(p); if (pans.length < 2) return;
    if (tab === 'pic') { const r = document.createElement('div'); r.className = 'ring'; r.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M${pans[pic].map((c) => c.join(' ')).join('L')}z"/></svg>`; return big.append(r); }
    if (tab !== 'page') return; for (const c of cuts) for (const [e, name] of [['from', 'one end'], ['mid', 'the line'], ['to', 'the other end']]) { const k = document.createElement('button'); (k.className = `knob ${c.way} ${e}`), (k.dataset.i = `${c.i}`), (k.dataset.e = e), (k.ariaLabel = `Move ${c.way === 'in' ? (e === 'mid' ? 'the small picture' : 'its corner') : name}`), big.append(k); }
    dots(big, cuts);
  }
  /** Puts the dots on the lines, and out of each other's way where two lines meet. */
  function dots(big: HTMLElement, cuts: F.Between[]) {
    const far = (a: number[], b: number[]) => Math.hypot((a[0] - b[0]) * 1.78, a[1] - b[1]), rim = (a: number[]) => a[0] < .1 || a[0] > 99.9 || a[1] < .1 || a[1] > 99.9;
    for (const c of cuts) { const on = (k: number) => [c.from[0] + (c.to[0] - c.from[0]) * k, c.from[1] + (c.to[1] - c.from[1]) * k], long = far(c.from, c.to), inn = c.way === 'in' ? 0 : Math.min(.25, 9 / long), ends = cuts.flatMap((o) => (o === c || c.way === 'in' ? [] : [o.from, o.to]));
      const at = { from: on(rim(c.from) ? 0 : inn), to: on(rim(c.to) ? 1 : 1 - inn), mid: on([.5, .3, .7].find((k) => ends.every((q) => far(q, on(k)) > 12)) ?? .5) };
      for (const [e, [x, y]] of Object.entries(at)) { const k = big.querySelector<HTMLElement>(`.knob.${e}[data-i="${c.i}"]`)!; k.style.left = `${x}%`; k.style.top = `${y}%`; } }
  }
  const small = () => { const m = $('reel').querySelector(`[data-pg="${at}"] .page`); if (m) m.outerHTML = F.mini(page()); };
  const again = () => { const k = $('stage').querySelector(`.pan[data-i="${pic}"]`); if (!k) return; k.classList.remove('try'); void (k as HTMLElement).offsetWidth; k.classList.add('try'); };
  /** Shows how one thing gives way to the next, on the spot. */
  async function tryOut(a: Drawn, b: Drawn, way: Way) {
    $('stage').querySelector('.trying')?.remove(); const box = document.createElement('div'); box.className = 'trying'; const one = ([html, fx]: Drawn) => { const e = document.createElement('div'); e.className = 'page live still'; e.innerHTML = html; box.append(e), F.weather(e, fx); return e; };
    const was = one(a); stage().append(box); await new Promise((r) => setTimeout(r, 260)); if (!box.isConnected) return; await F.turn(was, one(b), way); setTimeout(() => box.remove(), 700);
  }
  const whole = (p: Page): Drawn => [F.pageHtml(p, 'play'), p.fx];

  // ---------- moving a line between the pictures ----------
  /** Moves one end of a line, or all of it, by a share of the page. Answers false when a picture would get too small. */
  function shift(p: Page, c: F.Between, e: string, dx: number, dy: number, from: Line[]) {
    const lines = structuredClone(from), lim = (v: number) => Math.max(-60, Math.min(160, v));
    if (c.way === 'in') { const l = lines[c.i] as [P, P], [a, b] = l; if (e === 'mid') { const x = Math.max(1, Math.min(99 - (b[0] - a[0]), a[0] + dx)) - a[0], y = Math.max(1.5, Math.min(98.5 - (b[1] - a[1]), a[1] + dy)) - a[1]; for (const q of l) q[0] += x, q[1] += y; } else { const q = e === 'from' ? a : b; q[0] = Math.max(1, Math.min(99, q[0] + dx)); q[1] = Math.max(1.5, Math.min(98.5, q[1] + dy)); if (b[0] - a[0] < 12 || b[1] - a[1] < 16) return false; } }
    else { const l = lines[c.i] as P, k = c.way === 'v' ? 1 : 0, d = c.way === 'v' ? dx : dy, u = c.from[k], w = c.to[k]; let a = c.from[1 - k] + (e === 'to' ? 0 : d), b = c.to[1 - k] + (e === 'from' ? 0 : d); if (Math.abs(a - b) < 1.5) e === 'to' ? (b = a) : (a = b); const g = (b - a) / (w - u); l[0] = lim(a - g * u); l[1] = lim(a + g * (100 - u)); }
    const q = F.shape({ lay: p.lay, lines }).pans; if (q.length !== F.fits(p).length || q.some((s) => { const xs = s.map((v) => v[0]), ys = s.map((v) => v[1]); return s.length < 3 || Math.max(...xs) - Math.min(...xs) < 11 || Math.max(...ys) - Math.min(...ys) < 15; })) return false;
    const tenth = (n: number) => Math.round(n * 10) / 10;
    p.lines = lines.map((v) => v.map((n) => (Array.isArray(n) ? n.map(tenth) : tenth(n))) as Line);
    return true;
  }
  const reshape = (p: Page) => { const big = stage(), { pans, cuts } = F.shape(p); pans.forEach((q, i) => { const k = big.querySelector<HTMLElement>(`.pan[data-i="${i}"]`)!, x = p.shots[i]; k.style.cssText = `${F.stand(q)};--z:${x.zoom};--ox:${x.x}%;--oy:${x.y}%`; }); dots(big, cuts); };
  const cutAt = (k: HTMLElement) => F.shape(page()).cuts.find((c) => c.i === +k.dataset.i!)!, linesNow = (p: Page) => structuredClone(p.lines ?? F.linesOf(p.lay));

  // ---------- files ----------
  async function files(list: FileList) {
    const where = into, sound = where?.what === 'sound', got: string[] = [];
    let why = '';
    into = undefined;
    for (const f of [...list].filter((f) => f.type.startsWith(sound ? 'audio/' : 'image/'))) try { got.push(await (sound ? plan.sound : plan.picture)(f)); } catch (e) { why = (e as Error).message; }
    if (!plan.cut()?.pages) return;
    if (!got.length) return plan.say(why === 'too big' ? `That ${sound ? 'sound' : 'picture'} is too big to share. ${sound ? 'Use a shorter one, or an MP3' : 'Use a smaller one'}.` : `That file could not be read as a ${sound ? 'sound' : 'picture'}`);
    if (where) return change('', () => { where.set(got[0]); }, where.what);
    change(got.length === 1 ? 'One new page' : `${got.length} new pages`, () => { const n = no(page()), was = blankNow() ? 1 : 0; pages().splice(n - was, was, ...got.map((g) => F.blank(plan.id(), { shots: [F.picture({ pic: g })] }))); (at = pages()[n - was].id), (tab = 'page'), (pic = 0); }, 'new pages');
  }
  const blankNow = () => pages().length === 1 && page().shots.every((x) => !x.pic && !x.back && !x.shows && !x.words.length);
  const ask = (where?: typeof into) => { into = where; const f = $<HTMLInputElement>('ffile'); f.value = ''; f.accept = where?.what === 'sound' ? 'audio/*' : 'image/*'; f.multiple = !where; f.click(); };
  /** A place on a page by name, so it is still the right one after an undo. */
  const here = (key: 'pic' | 'back' | 'shotsound' | 'sound' | 'music') => { const p = at, i = pic; return (v: string | null) => { const q = pages().find((k) => k.id === p); if (!q) return; if (key === 'sound' || key === 'music') q[key] = v; else if (key === 'shotsound') q.shots[i].sound = v; else q.shots[i][key] = v; }; };

  // ---------- what the buttons do ----------
  const addPage = () => { change('', () => { const p = F.blank(plan.id()); pages().splice(no(page()), 0, p); at = p.id; tab = 'page'; pic = 0; }, 'new page'); };
  const move = (from: number, to: number) => change(`Page ${from + 1} is now page ${to + 1}`, () => { const [p] = pages().splice(from, 1); pages().splice(to, 0, p); }, 'move');
  const ways = (b: HTMLElement, now: Way, set: (k: Way) => void, show: (k: Way) => void) => plan.more(b, (Object.entries(F.WAYS) as [Way, string[]][]).map(([k, [n, d]]) => ({ name: n, icon: F.icon(d), on: now === k, run: () => { change('', () => set(k), 'transition'); void show(k); } })));
  const edges = () => plan.near(cut());
  const start = (i: number) => { const k = cut(); F.play($('player'), { name: k.name, pages: k.pages!, start: k.start, end: k.end, ...edges() }, i, (p) => { at = p.id; pic = 0; draw(); }); };
  const pick = (set: (k: string) => void, now: string | null | undefined, list: [string, string][], extra?: () => void): Row[] => [...list.map(([k, n]) => ({ name: n, icon: `<img src="${F.url(k)}" alt="">`, on: now === k, run: () => change('', () => { set(k); extra?.(); }, 'picture') }))];
  const DO: Did = {
    film: (v) => { const k = plan.item(v)!; at = undefined; tab = 'page'; pic = 0; if (!k.pages?.length) plan.change('', () => { k.pages = [F.blank(plan.id())]; plan.open(v); }, false, 'new cutscene'); else plan.open(v); plan.redraw('in'); },
    fgoto: (v) => { const [i, p, n] = v.split('|'); plan.open(i); at = p; tab = n === '' ? 'notes' : 'pic'; pic = +n || 0; plan.redraw('in'); },
    fpage: (v) => { plan.settle(); at = v; if (tab === 'pic') tab = 'page'; pic = 0; draw(); }, ftab: (v) => { plan.settle(); tab = v as typeof tab; draw(); }, fadd: (_, b) => plan.more(b, [{ name: 'New page', icon: icons.plus, run: addPage }, { name: 'Pictures from the computer…', icon: icons.pics, run: () => ask() }]),
    flay: (v) => change('', () => { const p = page(), l = plan.lays().find((k) => `own:${k.id}` === v); p.lay = l?.lay ?? (v as Lay); if (l) p.lines = structuredClone(l.lines); else delete p.lines; F.full(p); }, 'layout'),
    fkeep: () => change('Your layout is kept, for every cutscene', () => { const p = page(); plan.lays().push({ id: plan.id(), lay: p.lay, lines: structuredClone(p.lines!) }); }, 'new layout'),
    feach: (v) => change('', () => { page().each = v === 'each'; }, 'how they come'), ffx: (v) => change('', () => { page().fx = EFFECT.find((k) => k === v)!; }, 'effect'), fgo: (v) => change('', () => { if (v === 'self') page().after ||= 3; else delete page().after; }, 'how it goes on'),
    fmove: (v) => { change('', () => { shot().move = v as Move; }, 'movement'); again(); },
    fway: (v, b) => { const get = () => pages().find((q) => q.id === v)!; ways(b, get().go, (k) => { at = v; get().go = k; }, (k) => tryOut(whole(get()), whole(pages()[pages().indexOf(get()) + 1]), k)); },
    fedge: (v, b) => { const k = cut(), e = edges(); const side = v as 'start' | 'end'; ways(b, k[side] ?? 'fade', (w) => { cut()[side] = w; at = pages().at(v === 'start' ? 0 : -1)!.id; }, (w) => (v === 'start' ? tryOut([F.edge(e.before)], whole(pages()[0]), w) : tryOut(whole(pages().at(-1)!), [F.edge(e.after)], w))); },
    fpic: (_, b) => { const x = shot(), set = here('pic'), calm = () => Object.assign(shot(), { x: 50, y: shot().back ? 100 : 50, zoom: 1 }), l = x.back ? [F.CUTS, F.ART] : [F.ART, F.CUTS], names = x.back ? ['Figures with nothing behind', 'Art from the game'] : ['Art from the game', 'Figures with nothing behind']; plan.more(b, [{ name: 'From the computer…', icon: icons.pics, run: () => ask({ what: 'picture', set }) }, ...(x.pic ? [{ name: 'Take the picture out', run: () => change('', () => set(null), 'picture') }] : []), { name: names[0], head: true }, ...pick(set, x.pic, l[0], calm), { name: names[1], head: true }, ...pick(set, x.pic, l[1], calm)]); },
    fback: (_, b) => { const x = shot(), set = here('back'), first = () => { if (!x.back) Object.assign(shot(), { y: 100, zoom: 1 }); }; plan.more(b, [{ name: 'From the computer…', icon: icons.pics, run: () => ask({ what: 'picture', set: (v) => { set(v); first(); } }) }, ...(x.back ? [{ name: 'No background', run: () => change('', () => { set(null); Object.assign(shot(), { y: 50, zoom: 1 }); }, 'background') }] : []), { name: 'Art from the game', head: true }, ...pick(set, x.back, F.ART, first)]); },
    fsound: (v, b) => { const o = v === 'pic' ? shot() : page(), set = here(v === 'pic' ? 'shotsound' : 'sound'), one = (k: string | null) => { change('', () => set(k), 'sound'); F.listen('sfx', k); }; plan.more(b, [{ name: 'None', on: !o.sound, run: () => one(null) }, { name: 'From the computer…', icon: icons.sound, run: () => ask({ what: 'sound', set }) }, ...Object.entries(F.SOUNDS).map(([k, n], i): Row => ({ name: n, apart: !i, on: o.sound === k, run: () => one(k) }))]); },
    fmusic: (_, b) => { const p = page(), set = here('music'), was = F.musicAt(pages(), pages().indexOf(p) - 1), one = (k: string | null) => { change('', () => set(k), 'music'); F.listen('music', k === 'none' ? null : k); }; plan.more(b, [{ name: was ? `${called(was, F.MUSIC)} goes on` : 'None', on: !p.music, run: () => one(null) }, ...(was ? [{ name: 'Stops here', on: p.music === 'none', run: () => one('none') }] : []), { name: 'From the computer…', icon: icons.sound, run: () => ask({ what: 'sound', set }) }, ...Object.entries(F.MUSIC).map(([k, n], i): Row => ({ name: n, apart: !i, on: p.music === k, run: () => one(k) }))]); },
    ftext: () => { change('', () => { shot().words.push({ who: '', text: '', kind: shot().words.length ? F.styleOf(shot().words.at(-1)!) : 'box' }); }, 'new text'); $(`f-word${shot().words.length - 1}`).focus(); }, funtext: (v) => change('The text is gone', () => { shot().words.splice(+v, 1); }, 'remove text'),
    ftyped: (v) => change('', () => { shot().words[+v].typed = !shot().words[+v].typed; }, 'letter by letter'),
    fcopyart: () => plan.copy([cut()]),
    fmore: (_, b) => { const p = page(), i = pages().indexOf(p), l = pages().length, own = mine(p); plan.more(b, [{ name: 'Play from here', run: () => start(i) }, ...(i ? [{ name: 'Move earlier', run: () => move(i, i - 1) }] : []), ...(i < l - 1 ? [{ name: 'Move later', run: () => move(i, i + 1) }] : []), { name: 'Make a copy', run: () => change('', () => { const c = { ...structuredClone(p), id: plan.id(), notes: [] }; pages().splice(i + 1, 0, c); at = c.id; }, 'copy') }, ...(own ? [{ name: 'Forget this layout', run: () => change('The layout is gone. Pages that use it stay as they are.', () => { plan.lays().splice(plan.lays().findIndex((k) => k.id === own.id), 1); }, 'forget layout') }] : []), ...(missing(cut()).length ? [{ name: 'Copy the list of missing art', run: () => plan.copy([cut()]) }] : []), ...(l > 1 ? [{ name: 'Remove page', apart: true, danger: true, run: () => change('The page is gone', () => { pages().splice(i, 1); at = (pages()[i] ?? pages()[i - 1]).id; tab = 'page'; pic = 0; }, 'remove') }] : [])]); },
    fplay: () => start(0),
  };

  // ---------- on the page: a click picks a picture, a drag moves it, a text, or a line between two pictures ----------
  $('stage').addEventListener('pointerdown', (e) => {
    const t0 = e.target as Element; if (e.button) return; const big = stage(), knob = t0.closest<HTMLElement>('.knob'), w = t0.closest<HTMLElement>('.word1'), pan = knob ?? w ?? t0.closest<HTMLElement>('.pan'); if (!pan) return; e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur();
    const p = page(), i = +pan.dataset.i!, x = p.shots[i], r = big.getBoundingClientRect(), from = { x: e.clientX, y: e.clientY }, off = new AbortController(), { signal } = off; let on = false, go: (dx: number, dy: number) => void;
    const begin = () => {
      plan.begin(knob ? 'layout' : w ? 'move the text' : 'move the picture'); plan.root.classList.add('lifting');
      if (knob) { const c = cutAt(knob), was = linesNow(p); go = (dx, dy) => { if (shift(p, c, knob.dataset.e!, (dx / r.width) * 100, (dy / r.height) * 100, was)) reshape(p); }; return; }
      if (w) { const t = x.words[+w.dataset.n!], a = w.getBoundingClientRect(), x0 = parseFloat(w.style.left), y0 = parseFloat(w.style.top), xm = 99 - (a.width / r.width) * 100, ym = 99 - (a.height / r.height) * 100; go = (dx, dy) => { t.x = Math.max(1, Math.min(xm, x0 + (dx / r.width) * 100)); t.y = Math.max(1, Math.min(ym, y0 + (dy / r.height) * 100)); w.style.left = `${t.x}%`; w.style.top = `${t.y}%`; }; return; }
      const img = pan.querySelector<HTMLImageElement>('.near') ?? pan.querySelector<HTMLImageElement>('.far')!, a = pan.getBoundingClientRect(), k = Math[x.back ? 'min' : 'max'](a.width / img.naturalWidth, a.height / img.naturalHeight) * x.zoom, sx = img.naturalWidth * k - a.width, sy = img.naturalHeight * k - a.height, x0 = x.x, y0 = x.y, lim = (v: number) => Math.max(x.back ? -40 : 0, Math.min(x.back ? 140 : 100, v));
      go = (dx, dy) => { if (Math.abs(sx) > 1) x.x = lim(x0 - (dx / sx) * 100); if (Math.abs(sy) > 1) x.y = lim(y0 - (dy / sy) * 100); pan.style.setProperty('--ox', `${x.x}%`); pan.style.setProperty('--oy', `${x.y}%`); };
    };
    addEventListener('pointermove', (q) => { const dx = q.clientX - from.x, dy = q.clientY - from.y; if (!on) { if (Math.hypot(dx, dy) < 4 || (!knob && !w && !pan.querySelector<HTMLImageElement>('.near')?.naturalWidth)) return; on = true; begin(); } go(dx, dy); }, { signal });
    const end = () => { off.abort(); plan.root.classList.remove('lifting'); if (!knob) { pic = i; tab = 'pic'; } if (on || !knob) plan.redraw(); if (knob) big.querySelector<HTMLElement>(`.knob.${knob.dataset.e}[data-i="${i}"]`)?.focus({ preventScroll: true, focusVisible: false } as FocusOptions); };
    addEventListener('pointerup', end, { signal }); addEventListener('pointercancel', end, { signal });
  });
  $('stage').addEventListener('keydown', (e) => { // the same with the arrow keys
    const k = (e.target as Element).closest<HTMLElement>('.knob'), d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1.8], ArrowDown: [0, 1.8] }[e.key]; if (!k || !d) return; e.preventDefault(); e.stopPropagation(); const p = page(), c = cutAt(k), { i, e: end } = k.dataset;
    plan.begin('layout'); if (shift(p, c, end!, d[0], d[1], linesNow(p))) plan.redraw(), stage().querySelector<HTMLElement>(`.knob.${end}[data-i="${i}"]`)!.focus({ preventScroll: true });
  });
  $('ffile').addEventListener('change', (e) => { e.stopPropagation(), void files((e.target as HTMLInputElement).files!); });
  const hover = (e: { target: EventTarget | null }) => { const p = (e.target as Element).closest?.<HTMLElement>('#gp-stage .pan'); for (const k of $('stage').querySelectorAll('.pan')) k.classList.toggle('into', k === p); return p; };
  $('film').addEventListener('dragover', (e) => { if (e.dataTransfer!.types.includes('Files')) e.preventDefault(), hover(e); });
  $('film').addEventListener('dragleave', () => hover({ target: document.body }));
  $('film').addEventListener('drop', (e) => { const { files: list } = e.dataTransfer!; if (!list.length) return; e.preventDefault(), e.stopPropagation(); const p = hover(e); hover({ target: document.body }); if (p && list.length === 1) (pic = +p.dataset.i!), (into = { what: 'picture', set: here('pic') }); else into = undefined; void files(list); });
  $('film').addEventListener('change', (e) => {
    const { value, dataset: { who, kind } } = e.target as HTMLSelectElement;
    if (who !== undefined) change('', () => { shot().words[+who].who = value; }, 'who says it');
    if (kind !== undefined) change('', () => { const w = shot().words[+kind]; w.kind = value as WordKind; if (!F.spoken(w)) w.who = ''; }, 'kind of text');
  });

  liftable<Drag & { to: number }>($('film'), {
    slides: '.pg', stops: '.pg', scroller: () => $('reel'), pick: (e) => { const t = e.target as Element, g = t.closest<HTMLElement>('.pg'); return g && t.closest('.thumb') && pages().length > 1 ? { item: g, kind: 'pg', id: g.dataset.pg! } : undefined; },
    start: (d) => { const n = d.item.nextElementSibling!; d.back = () => n.before(d.item); }, home: (d) => { d.i0 = [...$('reel').querySelectorAll('.pg')].indexOf(d.item); return `:${d.i0}`; },
    aim: (d) => { const list = [...$('reel').querySelectorAll('.pg')].filter((k) => k !== d.item), r = $('reel').getBoundingClientRect(); if (d.py < r.top - 60 || d.py > r.bottom + 60) return { key: d.home, how: () => d.back?.() };
      const half = d.box.width / 2, i = list.filter((k) => d.at(k).midx < d.x + (d.item.compareDocumentPosition(k) & 2 ? -half : half)).length; return { key: `:${i}`, how: () => { d.to = i; list[i] ? list[i].before(d.item) : list.at(-1)!.after(d.item); } }; },
    drop: (d) => { at = d.id; if (tab === 'pic') tab = 'page'; pic = 0; move(d.i0, d.to); }, land: (d) => $('reel').querySelector(`[data-pg="${d.id}"]`),
  });

  // ---------- pictures nobody has drawn yet ----------
  const FORMS: [number, string][] = [[2.33, 'very wide, 21:9'], [1.78, 'wide, 16:9'], [1.33, 'a little wide, 4:3'], [1, 'square, 1:1'], [.75, 'a little tall, 3:4'], [.56, 'tall, 9:16'], [.4, 'very tall, 2:5']];
  /** Every place without a picture, with what it should show and which shape it has on the page. */
  const missing = (k: Card): Missing[] => (k.pages ?? []).flatMap((p, n) => { const q = F.fits(p); return q.flatMap((s, i) => { const x = p.shots[i] ?? F.picture(); if (x.pic) return []; const xs = s.map((c) => c[0]), ys = s.map((c) => c[1]), f = ((Math.max(...xs) - Math.min(...xs)) * 16) / ((Math.max(...ys) - Math.min(...ys)) * 9); return [{ k, p, i, x, where: `Page ${n + 1}${q.length > 1 ? `, picture ${i + 1}` : ''}`, form: FORMS.reduce((a, b) => (Math.abs(Math.log(b[0] / f)) < Math.abs(Math.log(a[0] / f)) ? b : a))[1] }]; }); });
  return {
    DO, draw, missing,
    /** A field with `data-g` was typed in, or pulled. */
    type(t: HTMLInputElement) {
      const x = shot(), g = t.dataset.g, big = stage(), pan = big.querySelector<HTMLElement>(`.pan[data-i="${pic}"]`)!, w = x.words[+t.dataset.n!], box = () => big.querySelector<HTMLElement>(`.word1[data-i="${pic}"][data-n="${t.dataset.n}"]`)!;
      if (g === 'after') { page().after = +t.value; t.previousElementSibling!.querySelector('b')!.textContent = `${+t.value} s`; }
      if (g === 'zoom') { x.zoom = +t.value; pan.style.setProperty('--z', `${x.zoom}`); small(); }
      if (g === 'size') { w.size = +t.value; box().style.setProperty('--s', `${w.size}`); }
      if (g === 'word') { w.text = t.value; box().querySelector('span')!.textContent = t.value || '…'; }
      if (g === 'shows') { x.shows = t.value; const e = pan.querySelector('p'); if (e) e.textContent = t.value || 'No picture yet', small(); }
    },
    /** Answers whether the key was for this screen. */
    key(e: KeyboardEvent, typing: boolean) { const t = e.target as Element, i = pages().indexOf(page()), to = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (e.key === 'Escape' && !typing && tab !== 'page') { tab = 'page'; draw(); return true; } if (to && !typing && !t.closest('.seg,.lays') && pages()[i + to]) { e.preventDefault(); at = pages()[i + to].id; if (tab === 'pic') tab = 'page'; pic = 0; draw(); if (t.matches('.thumb')) $('reel').querySelector<HTMLElement>('.thumb[aria-pressed=true]')!.focus({ preventScroll: true }); return true; } return false; },
    /** How far a cutscene has come, in words. */
    say: (k: Card) => { const all = k.pages!, n = missing(k).length, l = all.reduce((a, p) => a + F.fits(p).length, 0); return `${many(all.length, 'page')} · ${n ? `${n} of ${many(l, 'picture')} missing` : many(l, 'picture')}`; },
  };
}
