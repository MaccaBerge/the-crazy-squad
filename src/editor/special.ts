// Special things: a sign over every enemy, goal, story piece, effect and the like, whatever tool is in use, and the list of
// them all. What is special is worked out once for each version of the level; a frame only lays finished signs down.

import type { Vec } from '../movement';
import { TILE } from '../world/constants';
import { project, STEP, tileAt } from '../world/iso';
import type { Level, Thing } from '../world/levelFile';
import type { Limit } from '../world/limits';
import { isLight } from '../world/lighting';
import { spotOf } from '../world/offGrid';
import { isAir } from '../world/painterly/air';
import { flora, isFlora } from '../world/painterly/pack';
import { disguise, riseOf, sameSecret } from '../world/secrets';
import { gateRow, isDoor, isStory } from '../world/story';
import type { Camera } from './camera';
import { esc } from './html';
import { nameOf as limitName } from './limitPanel';
import { button, nameOf } from './storyPanel';
import { CATALOGUE, nameFor, TOOLS, type Category } from './tools';
import { fold, heading, toggle } from './widgets';

const icon = (tool: string) => TOOLS.find((t) => t.id === tool)!.icon;
/** The kinds, in the order of the list. What lies later is drawn first, so enemies are on top. */
export const SORTS = {
  enemies: { name: 'Enemies', colour: '#ff6a55', icon: icon('enemies') },
  goals: { name: 'The way through', colour: '#ffd75e', icon: icon('goals') },
  finds: { name: 'Treats and secrets', colour: '#ff9fd6', icon: '<path d="M5 10h14v9H5zM5 10c0-3 2-5 7-5s7 2 7 5M12 10v4"/>' },
  story: { name: 'Story', colour: '#c3a6ff', icon: icon('story') },
  limits: { name: 'No-go areas', colour: '#ff5a4a', icon: '' }, // drawn as the areas they are
  air: { name: 'Light and air', colour: '#7fd6ff', icon: icon('effects') },
  sounds: { name: 'Sounds', colour: '#8fdc6a', icon: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>' },
  lamps: { name: 'Lamps', colour: '#ffab4a', icon: '<path d="M12 3v3M8 6h8l1.5 12h-11zM5 21h14M12 10v4"/>' },
} as const;
export type Sort = keyof typeof SORTS;
const ALL = Object.keys(SORTS) as Sort[];
const OF: Partial<Record<Category, Sort>> = { Enemies: 'enemies', Squad: 'goals', Secrets: 'finds', Story: 'story', Air: 'air', Sound: 'sounds' };
export const sortOf = (k: Thing['kind']): Sort | undefined => (k === 'heal' ? 'finds' : isLight(k) ? 'lamps' : isFlora(k) ? undefined : OF[CATALOGUE[k].category]);

/** One of them: where its sign points, in px of the level. A wide gate or a long hidden path is one. */
export interface Special { t: Thing; sort: Sort; x: number; y: number }

/** How far over its foot a thing's name and its sign stand, in px of the level. */
export function nameOver(l: Pick<Level, 'grid' | 'things'>, t: Thing): number {
  const { kind: k } = t;
  if (k === 'hidden' || k === 'wall') return disguise(t) === 'spruce' || disguise(t) === 'birch' ? 44 : riseOf(l.grid, l.things, t) * STEP + 4;
  if (k === 'start' || k === 'scene' || k === 'gate' || k === 'group') return 26;
  return isStory(k) && k !== 'crossing' ? 19 : 11;
}
export function signOver(l: Pick<Level, 'grid' | 'things'>, t: Thing): number {
  if (isFlora(t.kind)) { const a = flora(t.kind); return a.anchor[1] - a.bounds[1]; }
  const { category } = CATALOGUE[t.kind];
  return isAir(t.kind) ? 0 : t.kind === 'group' ? 26 : category === 'Enemies' ? 34 : isLight(t.kind) || category === 'Sound' || t.kind === 'checkpoint' ? 24 : nameOver(l, t);
}

/** `things`: what is in the level but its plants. `lamps`: what gives light, also from the art library. */
export function specials(l: Level, things: Thing[], lamps: readonly Thing[]): Special[] {
  const out: Special[] = [], named = new Set<Thing>(), of = { grid: l.grid, things };
  const add = (t: Thing, sort: Sort) => { const f = spotOf(t), p = project(f.x, f.y, (tileAt(l.grid, t.x, t.y)?.h ?? 0) * STEP); out.push({ t, sort, x: p.x, y: p.y - signOver(of, t) }); };
  for (const t of things) {
    const sort = sortOf(t.kind);
    if (!sort || sort === 'lamps' || named.has(t)) continue;
    if (t.kind === 'hidden' || t.kind === 'wall') sameSecret(things, t).forEach((s) => named.add(s));
    else if (isDoor(t.kind) && t.id !== undefined) gateRow(things, t.id).forEach((g) => named.add(g));
    add(t, sort);
  }
  for (const t of lamps) add(t, 'lamps');
  return out;
}

// ---------- which show ----------
const KEY = 'crazy-squad/editor-special';
export interface Shown { on: boolean; /** The kinds that are switched off. */ off: Set<Sort> }
export function readShown(storage: Pick<Storage, 'getItem'>): Shown {
  try { const { on, off } = JSON.parse(storage.getItem(KEY) ?? '{}'); return { on: on === true, off: new Set(ALL.filter((s) => Array.isArray(off) && off.includes(s))) }; } catch { return { on: false, off: new Set() }; }
}
export const writeShown = (storage: Pick<Storage, 'setItem'>, { on, off }: Shown) => storage.setItem(KEY, JSON.stringify({ on, off: [...off] }));

// ---------- the signs ----------
const DOT = 10, LIFT = 32; // px of the window between a thing's head and the middle of its sign: room for the name it may have
const sizeAt = (cam: Pick<Camera, 'scale' | 'dpr'>) => { const s = cam.scale / cam.dpr; return s >= 0.9 ? 24 : s >= 0.4 ? 18 : DOT; }; // from far away a dot is all there is room for
const middleOf = (o: Special, origin: Vec, cam: Pick<Camera, 'scale' | 'dpr'>): Vec => ({ x: origin.x + o.x * cam.scale, y: origin.y + o.y * cam.scale - (sizeAt(cam) > DOT ? LIFT * cam.dpr : 0) });

const drawn = new Map<string, HTMLCanvasElement>();
function sign(sort: Sort, size: number, dpr: number): HTMLCanvasElement {
  const key = `${sort} ${size} ${dpr}`, had = drawn.get(key);
  if (had) return had;
  const c = document.createElement('canvas'), ctx = c.getContext('2d')!, tail = 6;
  (c.width = Math.ceil((size + 4) * dpr)), (c.height = Math.ceil((size + 4 + tail) * dpr)), ctx.scale(dpr, dpr);
  const r = size / 2, m = r + 2, shape = new Path2D();
  // A round sign with a point under it, which says what it belongs to.
  shape.arc(m, m, r, 0.7 * Math.PI, 0.3 * Math.PI), shape.lineTo(m, m + r + tail), shape.closePath();
  (ctx.fillStyle = SORTS[sort].colour), (ctx.strokeStyle = '#241520'), (ctx.lineWidth = 3), (ctx.lineJoin = 'round');
  ctx.stroke(shape), ctx.fill(shape);
  const k = (size * 0.7) / 24;
  ctx.translate(m - 12 * k, m - 12 * k), ctx.scale(k, k), (ctx.lineWidth = 2.4), (ctx.lineCap = 'round');
  for (const [, d] of SORTS[sort].icon.matchAll(/ d="([^"]+)"/g)) ctx.stroke(new Path2D(d));
  drawn.set(key, c);
  return c;
}
export function drawSigns(ctx: CanvasRenderingContext2D, all: readonly Special[], shows: (o: Special) => boolean, origin: Vec, cam: Camera) {
  const size = sizeAt(cam), off = (size / 2 + 2) * cam.dpr, side = Math.round(7 * cam.dpr), rim = Math.round(1.5 * cam.dpr);
  for (let i = all.length - 1; i >= 0; i--) {
    const o = all[i], { x, y } = middleOf(o, origin, cam);
    if (x < -off || y < -off - 8 * cam.dpr || x > cam.w + off || y > cam.h + off || !shows(o)) continue;
    // A big level can have thousands in view from far away, and squares are the quickest there is to draw.
    if (size === DOT) { const l = Math.round(x - side / 2), t = Math.round(y - side / 2); (ctx.fillStyle = '#241520'), ctx.fillRect(l - rim, t - rim, side + 2 * rim, side + 2 * rim), (ctx.fillStyle = SORTS[o.sort].colour), ctx.fillRect(l, t, side, side); continue; }
    ctx.drawImage(sign(o.sort, size, cam.dpr), Math.round(x - off), Math.round(y - off));
  }
}
/** The one whose sign is at this point of the window, in CSS px. */
export function signAt(at: Vec, all: readonly Special[], shows: (o: Special) => boolean, origin: Vec, cam: Pick<Camera, 'scale' | 'dpr'>, reach = 0): Thing | undefined {
  const r = (sizeAt(cam) / 2 + reach) * cam.dpr;
  return all.find((o) => { const p = middleOf(o, origin, cam); return Math.hypot(p.x - at.x * cam.dpr, p.y - at.y * cam.dpr) <= r && shows(o); })?.t;
}

// ---------- the list ----------
const MOST = 200; // rows of one kind
const EYE = '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.5"/>', SHUT = '<path d="M3 10c2.5 3 5.5 4.5 9 4.5s6.5-1.5 9-4.5M12 14.5V18M6 13l-2 3M18 13l2 3"/>';

/** What each is called in the list. Two of a kind have numbers. */
export function namesOf(all: readonly Special[], things: Thing[], look: Level['look']): string[] {
  const names = all.map(({ t }) => t.air?.name || (isStory(t.kind) || t.kind === 'group' ? nameOf(things, t) : nameFor(t.kind, look))), many = new Map<string, number>(), nth = new Map<string, number>();
  for (const n of names) many.set(n, (many.get(n) ?? 0) + 1);
  return names.map((n) => { if (many.get(n) === 1) return n; const k = (nth.get(n) ?? 0) + 1; nth.set(n, k); return `${n} ${k}`; });
}
export function specialPanel(all: readonly Special[], names: readonly string[], limits: readonly Limit[], { on, off }: Shown, picked?: Thing): string {
  const part = (sort: Sort) => {
    const { name, colour } = SORTS[sort], hidden = off.has(sort), rows = sort === 'limits' ? limits.map((l, n) => button('special-limit', n, `${limitName(l, n)}${l.says ? `<small>${esc(l.says)}</small>` : ''}`).replace('class="wide"', 'class="wide lv"')) : all.flatMap(({ t, sort: s }, i) => (s === sort ? [`<button class="wide lv" data-act="special-go" data-v="${i}" aria-pressed="${t === picked}">${esc(names[i])}</button>`] : []));
    if (!rows.length) return '';
    const label = `${hidden ? 'Show' : 'Hide'} ${name.toLowerCase()} on the level`, eye = `<button class="tiny" data-act="special-sort" data-v="${sort}" aria-pressed="${!hidden}" aria-label="${label}" title="${label}"${on ? '' : ' disabled'}><svg viewBox="0 0 24 24">${hidden ? SHUT : EYE}</svg></button>`;
    return fold(`special-${sort}`, `<span style="--dot:${colour}">${name}</span><i>${rows.length}</i>${eye}`, rows.slice(0, MOST).join('') + (rows.length > MOST ? `<p>And ${rows.length - MOST} more on the level.</p>` : ''));
  };
  const parts = ALL.map(part).join('');
  return `${heading('Special things')}${toggle('special-show', 'Signs on the level', on)}<p>Click one to go there, and once more to change it.</p>${parts ? `<div class="folds special">${parts}</div>` : '<p>There is nothing special in here yet.</p>'}`;
}
