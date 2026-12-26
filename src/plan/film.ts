// A cutscene's pages: drawing them, playing them, and what there is to choose from. The maker (maker.ts), the cards and the player all draw a page the same way.
// A page is HTML, so nothing here runs in a frame but rain and the like, and those only while the page is there.

import type { Card, Effect, Lay, Line, Move, Page, Shot, Way, Word, WordKind } from '../../server/plan';
import { LOOP_FILES, MUSIC_FILES } from '../audio/sound';
import { esc } from '../editor/html';
import { MUSIC as TRACKS } from '../editor/soundPanel';

const calm = matchMedia('(prefers-reduced-motion:reduce)');
export const icon = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;

// ---------- what there is to choose from ----------
// A layout is made by cutting the page in two, and then the parts. Every cut is a line from [a] at one edge of the page to [b] at the other,
// so moving a line, or only one end of it, always leaves whole pictures with an even gap.
type P = [number, number];
interface Cut { way: 'v' | 'h' | 'in'; at: Line; one?: Cut; two?: Cut }
/** A line between two pictures, with where it starts and ends on the page. */
export interface Between { i: number; way: Cut['way']; from: P; to: P }
const v = (a: number, b: number, one?: Cut, two?: Cut): Cut => ({ way: 'v', at: [a, b], one, two }), h = (a: number, b: number, one?: Cut, two?: Cut): Cut => ({ way: 'h', at: [a, b], one, two });
export const LAYOUTS: Record<Lay, [name: string, cut?: Cut]> = { one: ['One picture'], two: ['Side by side', v(50, 50)], slant: ['Side by side, slanted', v(56.6, 44.6)], left: ['One big, two small', v(64.5, 64.5, undefined, h(50, 50))], top: ['One wide, two below', h(58, 58, undefined, v(50, 50))], three: ['Three across', v(33.2, 33.2, undefined, v(66.8, 66.8))], fan: ['Three, slanted', v(38.6, 28.6, undefined, v(72.6, 62.6))], four: ['Four', h(50, 50, v(50, 50), v(50, 50))], inset: ['One on top of the other', { way: 'in', at: [[62, 8], [95, 58]] }] };
const GAP = { v: .5, h: .89 }, PAGE: P[] = [[0, 0], [100, 0], [100, 100], [0, 100]];
/** The part of a shape on one side of a line. `f` is under zero there. */
const side = (q: P[], f: (c: P) => number): P[] => q.flatMap((a, i): P[] => { const b = q[(i + 1) % q.length], u = f(a), w = f(b), k = u / (u - w); return [...(u <= 0 ? [a] : []), ...(u * w < 0 ? [[a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k] as P] : [])]; });
export const linesOf = (lay: Lay): Line[] => { const out: Line[] = [], walk = (n?: Cut) => { if (!n) return; out.push(n.at), walk(n.one), walk(n.two); }; walk(LAYOUTS[lay][1]); return out; };
/** The pictures' shapes in percent of the page, in the order they are read, and the lines between them with where they start and end. */
export function shape(p: Pick<Page, 'lay' | 'lines'>): { pans: P[][]; cuts: Between[] } {
  const at = p.lines ?? linesOf(p.lay), pans: P[][] = [], cuts: Between[] = [];
  let n = 0;
  const walk = (node: Cut | undefined, q: P[]) => {
    if (!node) return void pans.push(q);
    const i = n++, { way } = node;
    if (way === 'in') { const [a, b] = at[i] as [P, P]; return pans.push(q, [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]]]), void cuts.push({ i, way, from: a, to: b }); }
    const [a, b] = at[i] as P, f = way === 'v' ? (c: P) => c[0] - a - ((b - a) * c[1]) / 100 : (c: P) => c[1] - a - ((b - a) * c[0]) / 100, g = GAP[way];
    const ends = q.flatMap((c, k): P[] => { const d = q[(k + 1) % q.length], u = f(c), w = f(d); return u * w < 0 ? [[c[0] + ((d[0] - c[0]) * u) / (u - w), c[1] + ((d[1] - c[1]) * u) / (u - w)]] : []; }).sort((c, d) => (way === 'v' ? c[1] - d[1] : c[0] - d[0]));
    cuts.push({ i, way, from: ends[0], to: ends[1] }); walk(node.one, side(q, (c) => f(c) + g)); walk(node.two, side(q, (c) => g - f(c)));
  };
  walk(LAYOUTS[p.lay][1], PAGE);
  return { pans, cuts };
}
export const fits = (p: Pick<Page, 'lay' | 'lines'>) => shape(p).pans;
export const MOVES: Record<Move, string> = { still: 'Still', in: 'Closer', out: 'Further', left: 'To the left', right: 'To the right', shake: 'Shake' };
export const EFFECTS: Record<Effect, string> = { none: 'None', rain: 'Rain', snow: 'Snow', embers: 'Embers', film: 'Old film', speed: 'Speed lines' };
export const WAYS: Record<Way, [name: string, icon: string]> = { cut: ['Straight', '<path d="M12 4v16"/>'], fade: ['Fade', '<path d="M4 12h2M9 12h3M15 12h5"/>'], black: ['Through black', '<circle cx="12" cy="12" r="7" fill="currentColor"/>'], flash: ['Flash', '<path d="M13 3 6 14h5l-1 7 8-11h-6z"/>'], slide: ['Slide', '<path d="M4 12h15M13 6l6 6-6 6"/>'], wipe: ['Slanted wipe', '<path d="M15 4 9 20"/><path d="M19 4l-6 16" opacity=".5"/>'], zoom: ['Into the picture', '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'] };
/** The game's own art, from its title. The second list has nothing behind the figures. */
export const ART: [key: string, name: string][] = [['poster', 'The squad'], ['card-marcus', 'Marcus'], ['card-christian', 'Christian'], ['card-kristian', 'Kristian'], ['card-jonas', 'Jonas']];
export const CUTS: [key: string, name: string][] = [['marcus', 'Marcus'], ['christian', 'Christian'], ['kristian', 'Kristian'], ['jonas', 'Jonas']];
export const STYLES: Record<WordKind, string> = { box: 'Narrator', say: 'Speech', think: 'Thought', shout: 'Shout', whisper: 'Whisper', boom: 'Sound word' }, styleOf = (w: Word): WordKind => w.kind ?? (w.who ? 'say' : 'box'), spoken = (w: Word) => !['box', 'boom'].includes(styleOf(w));
export const MUSIC = Object.fromEntries(Object.entries(TRACKS).map(([k, [name]]) => [k, name]));
/** Simple ones made by code, until there are better. A file in `sounds/` with the same name replaces one. */
export const SOUNDS: Record<string, string> = { bark: 'Bark', boom: 'Boom', clang: 'Clang', door: 'Knock on a door', glass: 'Glass breaks', heart: 'Heartbeat', static: 'Old TV', steps: 'Footsteps', thunder: 'Thunder', whoosh: 'Whoosh' };
const SOUND_FILES = import.meta.glob('./sounds/*.mp3', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const picture = (more?: Partial<Shot>): Shot => ({ pic: null, shows: '', move: 'still', zoom: 1, x: 50, y: 50, words: [], ...more });
export const blank = (id: string, more?: Partial<Page>): Page => ({ id, lay: 'one', each: false, fx: 'none', go: 'fade', shots: [picture()], ...more });
/** Every place on the page has a picture, empty or not. Pictures that have no place are kept for later. */
export const full = (p: Page) => { while (p.shots.length < fits(p).length) p.shots.push(picture()); return p; };

/** Where files from a computer are (files.ts). '' while one is on its way. */
let ownFile: (ref: string) => string = () => '';
export const useFiles = (url: typeof ownFile) => { ownFile = url; };
export const url = (pic: string | null | undefined) => (!pic ? '' : pic.startsWith('u:') ? ownFile(pic) : `${import.meta.env.BASE_URL}assets/title/${pic}.${pic === 'poster' ? 'webp' : 'png'}`);

// ---------- sound ----------
export type Heard = 'music' | 'loop' | 'sfx';
interface Playing { key: string; mute(on: boolean): void; /** Lets it die away. */ off(ms?: number): void }
const heard = new Set<Playing>(), ready = new Map<string, Promise<string>>(); // fetched by hand: the Mac app's own address (squad://) can't feed an <audio> element
let quiet = false;
const from = (src: string) => { if (src.startsWith('blob:')) return Promise.resolve(src); let got = ready.get(src); if (!got) ready.set(src, (got = fetch(src).then((r) => { if (!r.ok) throw new Error(`No sound at ${src}`); return r.blob(); }).then((b) => URL.createObjectURL(b)))), got.catch(() => ready.delete(src)); return got; };
const file = (kind: Heard, key: string) => (key.startsWith('u:') ? ownFile(key) : kind === 'sfx' ? SOUND_FILES[`./sounds/${key}.mp3`] : (kind === 'music' ? MUSIC_FILES : LOOP_FILES)[key]);
/** Starts a sound. Without a file it is silent, never an error. */
function sound(kind: Heard, key: string, { loop = false, loud = 1, soft = 0 } = {}): Playing | undefined {
  const src = file(kind, key);
  if (!src) return;
  const a = new Audio();
  let to = loud, now = soft ? 0 : loud, last = 0, over = false, slow = soft;
  const gone = () => { a.pause(), heard.delete(me); };
  const step = (t: number) => { if (!heard.has(me)) return; const dt = last ? t - last : 16; (last = t), (now = to > now ? Math.min(to, now + (dt / (slow || 1)) * loud) : Math.max(to, now - (dt / (slow || 200)) * loud)), (a.volume = Math.max(0, Math.min(1, now))); if (over && !now) return gone(); if (now !== to) requestAnimationFrame(step); };
  const me: Playing = { key, mute: (on) => { a.muted = on; }, off: (ms = 700) => { (over = true), (to = 0), (slow = ms), (last = 0), requestAnimationFrame(step); } };
  (a.loop = loop), (a.volume = now), (a.muted = quiet), (a.onended = gone), heard.add(me);
  from(src).then((ready) => { if (over || !heard.has(me)) return gone(); a.src = ready; return a.play().then(() => { if (slow) requestAnimationFrame(step); }); }).catch((e) => { heard.delete(me), console.warn('A sound could not be played:', e); });
  return me;
}
export const hush = (ms = 250) => { for (const a of heard) a.off(ms); };
let trial = 0;
/** Hears something that was just chosen. Music only for a while. */
export const listen = (kind: Heard, key?: string | null) => { hush(), clearTimeout(trial); const a = key && sound(kind, key, { loud: kind === 'music' ? .6 : .9 }); if (a && kind === 'music') trial = window.setTimeout(() => a.off(1200), 6000); };

// ---------- drawing a page: the same for the big one, the small ones and the game ----------
/** `make`: in the maker. `play`: as in the game. `''`: small. */
type Live = 'make' | 'play' | '';
/** Where a picture stands on the page, and how it is cut. */
export function stand(q: P[]) { const xs = q.map((c) => c[0]), ys = q.map((c) => c[1]), l = Math.min(...xs), t = Math.min(...ys), w = Math.max(...xs) - l, h = Math.max(...ys) - t; return `left:${l}%;top:${t}%;width:${w}%;height:${h}%;clip-path:polygon(${q.map(([x, y]) => `${((x - l) / w) * 100}% ${((y - t) / h) * 100}%`).join(',')})`; }
function panel(q: P[], x: Shot, i: number, live: Live) {
  const src = url(x.pic), far = url(x.back), img = (s: string, cls: string, alt: string) => (s ? `<img class="${cls}" src="${s}" alt="${alt}" draggable="false">` : '');
  return `<div class="pan${src || far ? '' : ' bare'}${far ? ' two' : ''}" data-i="${i}"${live ? ` data-move="${x.move}"` : ''} style="${stand(q)};--z:${x.zoom};--ox:${x.x}%;--oy:${x.y}%">${img(far, 'far', '')}${img(src, 'near', esc(x.shows))}${src || far ? '' : `<p>${esc(x.shows) || (live === 'make' ? 'No picture yet' : '')}</p>`}</div>`;
}
const spot = (p: Page, i: number, n: number): P => { const q = fits(p)[i], l = Math.min(...q.map((c) => c[0])), t = Math.min(...q.map((c) => c[1])); return [l + 2, t + 3 + n * 16]; };
const word = (p: Page, i: number, w: Word, n: number) => { const [x, y] = w.x === undefined || w.y === undefined ? spot(p, i, n) : [w.x, w.y], k = styleOf(w); return `<div class="word1 ${k}" data-i="${i}" data-n="${n}" style="left:${x}%;top:${y}%;--s:${w.size ?? 1}">${spoken(w) && w.who ? `<b>${esc(w.who)}</b>` : ''}<span>${esc(w.text) || '…'}</span></div>`; };
const words = (p: Page) => fits(p).map((_, i) => p.shots[i].words.map((w, n) => word(p, i, w, n)).join('')).join('');
export const pageHtml = (p: Page, live: Live) => { full(p); return `${fits(p).map((q, i) => panel(q, p.shots[i], i, live)).join('')}${live ? words(p) : ''}`; };
export const mini = (p: Page) => `<div class="page mini" data-fx="${p.fx}">${pageHtml(p, '')}</div>`;

/** Rain and the like, drawn over a page for as long as the page is there. */
export function weather(page: HTMLElement, kind: Effect = 'none') {
  page.querySelector('.air')?.remove(), (page.dataset.fx = kind);
  if (kind === 'none') return;
  const c = document.createElement('canvas'), g = c.getContext('2d')!, W = (c.width = 640), H = (c.height = 360), r = Math.random;
  (c.className = 'air'), page.append(c);
  const bits = Array.from({ length: { rain: 130, snow: 90, embers: 46, film: 4, speed: 0 }[kind] }, () => ({ x: r() * W, y: r() * H, v: .5 + r(), a: r() * 6 })); let was = 0;
  const step = (now: number) => {
    if (!c.isConnected) return; const dt = Math.min(50, now - was) / 16; if (!calm.matches) requestAnimationFrame(step);
    if (['film', 'speed'].includes(kind) && now - was < 80 && was) return; was = now; g.clearRect(0, 0, W, H);
    if (kind === 'rain') { g.strokeStyle = '#cfe0ff77'; g.lineWidth = 1; g.beginPath(); for (const b of bits) { b.y += 13 * b.v * dt; b.x -= 3 * b.v * dt; if (b.y > H) b.y = -20, b.x = r() * (W + 80); g.moveTo(b.x, b.y); g.lineTo(b.x - 4 * b.v, b.y + 16 * b.v); } g.stroke(); }
    if (kind === 'snow') { g.fillStyle = '#ffffffcc'; for (const b of bits) { b.y += .9 * b.v * dt; b.a += .02 * dt; if (b.y > H) b.y = -4, b.x = r() * W; g.beginPath(); g.arc(b.x + Math.sin(b.a) * 12, b.y, 1.6 * b.v, 0, 7); g.fill(); } }
    if (kind === 'embers') for (const b of bits) { b.y -= 1.1 * b.v * dt; b.a += .04 * dt; if (b.y < 0) b.y = H + 4, b.x = r() * W; g.fillStyle = `rgba(255,${120 + 80 * b.v | 0},50,${.35 + .5 * Math.abs(Math.sin(b.a))})`; g.beginPath(); g.arc(b.x + Math.sin(b.a) * 9, b.y, 1.7 * b.v, 0, 7); g.fill(); }
    if (kind === 'film') { for (let i = 0; i < 500; i++) { g.fillStyle = r() > .5 ? '#ffffff22' : '#00000033'; g.fillRect(r() * W, r() * H, 1.5, 1.5); } g.fillStyle = '#fff5'; for (const b of bits) if (r() > .5) g.fillRect(b.x += r() * 6 - 3, 0, .7, H); }
    if (kind === 'speed') { g.fillStyle = '#fffc'; for (let i = 0; i < 46; i++) { const a = r() * 7, d = 225 + r() * 90, w = .006 + r() * .016, x = (q: number, k: number) => W / 2 + Math.cos(q) * k, y = (q: number, k: number) => H / 2 + Math.sin(q) * k * .62; g.beginPath(); g.moveTo(x(a, d), y(a, d)); g.lineTo(x(a - w, 700), y(a - w, 700)); g.lineTo(x(a + w, 700), y(a + w, 700)); g.fill(); } }
  };
  requestAnimationFrame(step);
}

/** From one page to the next. `from` and `to` lie on top of each other in the same frame. */
export function turn(from: HTMLElement | undefined, to: HTMLElement, way: Way): Promise<unknown> {
  const o: KeyframeAnimationOptions = { duration: 420, easing: 'cubic-bezier(.3,.1,.2,1)', fill: 'both' }, frame = to.parentElement!;
  if (!from || way === 'cut') return Promise.resolve(from?.remove());
  if (calm.matches) way = 'fade';
  let list: Animation[] = [];
  if (way === 'fade') list = [to.animate([{ opacity: 0 }, { opacity: 1 }], o)];
  if (way === 'black') list = [from.animate([{ opacity: 1 }, { opacity: 0, offset: .5 }, { opacity: 0 }], { ...o, duration: 900 }), to.animate([{ opacity: 0 }, { opacity: 0, offset: .5 }, { opacity: 1 }], { ...o, duration: 900 })];
  if (way === 'flash') { const f = Object.assign(document.createElement('div'), { className: 'flash' }); frame.append(f); from.style.opacity = '0'; list = [f.animate([{ opacity: 1 }, { opacity: 0 }], { ...o, duration: 520, easing: 'ease-out' })]; list[0].finished.finally(() => f.remove()); }
  if (way === 'slide') list = [to.animate([{ transform: 'translateX(100%)' }, { transform: 'none' }], o), from.animate([{ transform: 'none' }, { transform: 'translateX(-100%)' }], o)];
  if (way === 'wipe') list = [to.animate([{ clipPath: 'polygon(120% 0,120% 0,100% 100%,100% 100%)' }, { clipPath: 'polygon(0 0,120% 0,100% 100%,-20% 100%)' }], { ...o, duration: 560 })];
  if (way === 'zoom') list = [from.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(1.5)', opacity: 0 }], { ...o, duration: 560 }), to.animate([{ opacity: 0 }, { opacity: 1 }], { ...o, duration: 560 })];
  return Promise.allSettled(list.map((a) => a.finished)).then(() => { from.remove(); for (const a of list) a.cancel(); });
}

// ---------- as in the game ----------
/** What comes at each click: all the pictures or one at a time, and after each of them what is said. */
interface Beat { pics: number[]; words: P[] }
function beats(p: Page): Beat[] { const n = fits(p).length, first = (i: number): P[] => (p.shots[i].words.length ? [[i, 0]] : []), rest = (i: number) => p.shots[i].words.slice(1).map((_, k): Beat => ({ pics: [], words: [[i, k + 1]] })), all = [...Array(n).keys()];
  if (p.each && n > 1) return all.flatMap((i) => [{ pics: [i], words: first(i) }, ...rest(i)]);
  const said = all.flatMap((i) => p.shots[i].words.map((_, k): P => [i, k])); return [{ pics: all, words: said.slice(0, 1) }, ...said.slice(1).map((w) => ({ pics: [], words: [w] }))]; }
/** What stands before the first page and after the last: the level itself, or nothing but black. */
export interface Edge { name: string; no: string; /** Its level, and the picture of it. */ level?: string; pic?: string }
/** Without its picture until that is there. */
export const levelPic = (e: Edge, cls = '') => `<img class="${cls}" data-level="${e.level}"${e.pic ? ` src="${e.pic}"` : ''} alt="">`;
export const edge = (e?: Edge) => `<div class="pan on" data-i="0" data-move="still" style="${stand(PAGE)};--z:1;--ox:50%;--oy:50%">${e?.level ? levelPic(e, 'near') : ''}</div>${e?.name ? `<div class="plate"><small>${esc(e.no)}</small>${esc(e.name)}</div>` : ''}`;
const WEATHER: Partial<Record<Effect, string>> = { rain: 'rain', snow: 'wind', embers: 'fire' }; // what the effects sound like
/** Where the music has come to at a page: it goes on until a page changes it. */
export const musicAt = (pages: Page[], i: number) => { const last = pages.slice(0, i + 1).findLast((p) => p.music)?.music; return last === 'none' ? undefined : last ?? undefined; };
export interface Film { name: string; pages: Page[]; start?: Card['start']; end?: Card['end']; before?: Edge; after?: Edge }
let stopNow: (() => void) | undefined;
export const stopFilm = () => stopNow?.();
/** Plays it in `box`, from page `at`. `then` gets the page it ended on. */
export function play(box: HTMLElement, { name, pages, start = 'fade', end: last = 'fade', before: out, after: into }: Film, at: number, then: (p: Page) => void) {
  pages.forEach(full), hush(0);
  const back = document.activeElement as HTMLElement | null, off = new AbortController(), { signal } = off;
  let i = at, b = 0, page: HTMLElement | undefined, busy = false, over = false, wait = 0, typing: (() => void) | undefined, music: Playing | undefined, air: Playing | undefined;
  box.innerHTML = `<div class="frame"></div><div class="where" aria-hidden="true">${pages.map(() => '<i></i>').join('')}</div><div class="tools"><button class="wide mute" aria-pressed="${quiet}">${quiet ? 'Sound on' : 'Sound off'}</button><button class="wide skip">Skip</button></div>${pages[at].after ? '' : '<p class="tellme">Click to go on</p>'}`;
  box.hidden = false;
  const frame = box.querySelector('.frame')!, later = (how: () => void, ms: number) => { clearTimeout(wait), (wait = window.setTimeout(how, ms)); };
  const layer = (html: string, cls = '') => { const e = document.createElement('div'); (e.className = `page live ${cls}`), (e.innerHTML = html), frame.append(e); return e; };
  /** Goes on by itself, if the page is one that does, when everything has been said. */
  const goOn = () => { clearTimeout(wait); const { after } = pages[i]; if (after && !typing && !over) later(next, after * 1000); };
  /** Writes a text letter by letter. The rest is there but not seen, so the box does not grow. */
  const type = (el: Element) => {
    const s = el.querySelector('span')!, text = [...s.textContent!];
    let n = 0;
    const show = () => s.replaceChildren(text.slice(0, n).join(''), Object.assign(document.createElement('i'), { textContent: text.slice(n).join('') }));
    show();
    const t = setInterval(() => { if (++n >= text.length) return typing?.(); show(); }, 32);
    typing = () => { clearInterval(t), (typing = undefined), (s.textContent = text.join('')), goOn(); };
  };
  const reveal = (list: Beat, still = false) => {
    for (const n of list.pics) { page!.querySelector(`.pan[data-i="${n}"]`)?.classList.add('on'); const s = pages[i].shots[n].sound; if (!still && s) sound('sfx', s); }
    for (const [n, k] of list.words) { const e = page!.querySelector(`.word1[data-i="${n}"][data-n="${k}"]`)!; e.classList.add('on'); if (!still && pages[i].shots[n].words[k].typed && !calm.matches) type(e); }
  };
  const tune = () => {
    const m = musicAt(pages, i), w = WEATHER[pages[i].fx];
    if (m !== music?.key) music?.off(1200), (music = m ? sound('music', m, { loop: true, loud: .55, soft: 900 }) : undefined);
    if (w !== air?.key) air?.off(700), (air = w ? sound('loop', w, { loop: true, loud: .5, soft: 700 }) : undefined);
  };
  const show = async (way: Way, whole = false) => {
    clearTimeout(wait);
    const old = page, p = pages[i], list = beats(p);
    (page = layer(pageHtml(p, 'play'), p.each && fits(p).length > 1 ? 'each' : '')), tune();
    if (p.sound && !whole) sound('sfx', p.sound);
    weather(page, p.fx), (b = whole ? list.length - 1 : 0), list.slice(0, b + 1).forEach((l) => reveal(l, whole));
    [...box.querySelectorAll('.where i')].forEach((d, n) => { d.className = n <= i ? 'on' : ''; });
    (busy = true), await turn(old, page, way), (busy = false);
    if (!whole) goOn();
  };
  const finish = async () => {
    (over = true), clearTimeout(wait), music?.off(1500), air?.off(900), box.querySelector('.where')!.remove();
    const old = page;
    (page = layer(edge(into))), (busy = true), await turn(old, page, last), (busy = false);
    if (!signal.aborted) later(end, into ? 1500 : 100);
  };
  const next = () => {
    if (typing) return typing(); // the first click fills in the line
    if (busy) { for (const a of frame.getAnimations({ subtree: true })) if (!(a instanceof CSSAnimation)) a.finish(); return; } // a quick click does not wait
    if (over) return end();
    clearTimeout(wait), box.querySelector('.tellme')?.remove();
    const list = beats(pages[i]);
    if (++b < list.length) return reveal(list[b]), goOn();
    if (i + 1 < pages.length) return i++, void show(pages[i - 1].go);
    void finish();
  };
  const before = () => { if (busy || over || !(i || b)) return; typing?.(), clearTimeout(wait); if (b) return (b = 0), void show('cut'); i--, void show('cut', true); };
  const end = (stopNow = () => {
    if (signal.aborted) return;
    clearTimeout(wait), off.abort(), typing?.(), clearTimeout(wait), (stopNow = undefined), hush(300);
    void box.animate([{ opacity: 1 }, { opacity: 0 }], calm.matches ? 0 : 260).finished.finally(() => { (box.hidden = true), (box.innerHTML = ''); });
    then(pages[i]);
    if (back?.isConnected) back.focus({ preventScroll: true });
  });
  const mute = () => { quiet = !quiet; for (const a of heard) a.mute(quiet); const m = box.querySelector('.mute')!; (m.textContent = quiet ? 'Sound on' : 'Sound off'), m.setAttribute('aria-pressed', String(quiet)); };
  box.addEventListener('click', (e) => { const t = e.target as Element; if (t.closest('.skip')) end(); else if (t.closest('.mute')) mute(); else next(); }, { signal });
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey) return;
    const k = e.key, on = (e.target as Element).closest?.('.tools button');
    e.stopImmediatePropagation();
    if (k === 'Tab') return e.preventDefault(), box.querySelector<HTMLElement>(on?.matches('.skip') ? '.mute' : '.skip')!.focus();
    if (on && ['Enter', ' '].includes(k)) return;
    e.preventDefault();
    if (e.repeat) return;
    if (k === 'Escape') end(); else if (['ArrowLeft', 'Backspace'].includes(k)) before(); else if ([' ', 'Enter', 'ArrowRight'].includes(k)) next(); else if (k.toLowerCase() === 'm') mute();
  }, { signal, capture: true });
  box.focus({ preventScroll: true }), box.setAttribute('aria-label', name), box.animate([{ opacity: 0 }, { opacity: 1 }], calm.matches ? 0 : 220);
  if (at) return void show('cut'); // from here
  if (!out?.level) return (page = layer(edge())), void show(start); // out of the dark
  (page = layer(edge(out))), (busy = true), tune(), later(() => { (busy = false), void show(start); }, 700);
}
