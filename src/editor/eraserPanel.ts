// The eraser's options: how it works, and what goes. The rules are in eraser.ts.

import type { Level } from '../world/levelFile';
import { placeOf, SIZES } from './brushSize';
import type { Placeable } from './edit';
import { GOALS, grouped, rides, wants, type Eraser } from './eraser';
import { esc } from './html';
import { nameFor } from './tools';
import { seg, slider, toggle } from './widgets';

/** What there is of each kind. `all`: in the whole level. `here`: in what is marked, and how much of it goes. `crop`: the level can be cut down to it. */
export interface What { all: ReadonlyMap<Placeable, number>; here?: { count: ReadonlyMap<Placeable, number>; going: ReadonlyMap<Placeable, number> }; crop: boolean }

const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const TICK = '<path d="m5 12.5 4.5 4.5L19 7.5"/>', SOME = '<path d="M6 12h12"/>', DOWN = '<path d="m6 9 6 6 6-6"/>';
const HOWS = [
  ['brush', 'Brush', '<circle cx="12" cy="12" r="7.5" stroke-dasharray="3 3"/><circle cx="12" cy="12" r="1"/>', 'Hold and rub. It goes at once.'],
  ['box', 'Box', '<path d="m12 5 9 6-9 6-9-6z"/>', 'Drag a box along the tiles.'],
  ['shape', 'Shape', '<path d="M5 17 7 6l7 3 5-4 1 13-8-3z"/>', 'Hold and draw round it, or click corner by corner.'],
  ['patch', 'Patch', '<path d="m7 4 4 7H3zM17 4l4 7h-8zM12 12l4 8H8z"/>', 'Point at a tree to get all that stand close to it. Click to mark them.'],
] as const;
/** The pictures to choose how it is drawn. */
export const howButtons = (act: string, now: string, which: readonly string[] = HOWS.map(([v]) => v)) => `<div class="hows" role="group" aria-label="How">${HOWS.filter(([v]) => which.includes(v)).map(([v, name, icon]) => `<button data-act="${act}" data-v="${v}" aria-pressed="${now === v}">${svg(icon)}${name}</button>`).join('')}</div>`;
const open = new Set<string>(); // the groups that show each kind
export const unfold = (name: string) => { if (!open.delete(name)) open.add(name); };

/** "3 of 5" when only some of them go. */
function numberOf({ all, here }: What, kinds: readonly { kind: Placeable }[]) {
  const sum = (m: ReadonlyMap<Placeable, number>) => kinds.reduce((n, k) => n + (m.get(k.kind) ?? 0), 0);
  if (!here) return `${sum(all)}`;
  const n = sum(here.count), go = sum(here.going);
  return go === n ? `${n}` : `${go} of ${n}`;
}
/** Only the numbers, while something is dragged. */
export function recount(root: HTMLElement, w: What) {
  const set = (id: string, text: string) => { const o = root.querySelector(`[data-n="${CSS.escape(id)}"]`); if (o && o.textContent !== text) o.textContent = text; };
  for (const g of grouped(w.all)) { set(g.name, numberOf(w, g.kinds)); if (open.has(g.name)) for (const k of g.kinds) set(k.kind, numberOf(w, [k])); }
}

function goes(e: Eraser, l: Level, w: What): string {
  const row = (act: string, id: string, name: string, state: string, off: boolean, n: string, more: string, kid = false) => `<div class="g${kid ? ' kid' : ''}"><button class="t" role="checkbox" aria-checked="${state}" data-act="${act}" data-v="${esc(id)}"${off ? ' disabled' : ''}><i>${svg(state === 'mixed' ? SOME : TICK)}</i><span>${esc(name)}</span>${n && `<output data-n="${esc(id)}">${n}</output>`}</button>${more}</div>`, none = '<span class="none"></span>';
  /** With the ground goes all that stands on it, so there is nothing to choose. */
  const rows = grouped(w.all).map((g) => {
    const on = (kind: Placeable) => (e.ground && rides(kind)) || wants(e, kind), n = g.kinds.filter((k) => on(k.kind)).length, all = e.ground && g.kinds.every((k) => rides(k.kind));
    return row('eraser-group', g.name, g.name, !n ? 'false' : n === g.kinds.length ? 'true' : 'mixed', all, numberOf(w, g.kinds), `<button class="f" data-act="eraser-open" data-v="${esc(g.name)}" aria-expanded="${open.has(g.name)}" title="Show each kind" aria-label="Kinds of ${esc(g.name.toLowerCase())}">${svg(DOWN)}</button>`)
      + (open.has(g.name) ? g.kinds.map((k) => row('eraser-kind', k.kind, nameFor(k.kind, l.look), `${on(k.kind)}`, e.ground && rides(k.kind), numberOf(w, [k]), none, true)).join('') : '');
  });
  return `<div class="goes">${rows.join('')}${rows.length ? '<hr>' : ''}${row('eraser-ground', '', l.room ? 'The floor too' : 'The ground too', `${e.ground}`, false, '', none)}</div>`;
}

export function eraserPanel(e: Eraser, l: Level, w: What): string {
  const marked = !!w.here, less = e.only || [...e.kinds].some((k) => !GOALS.has(k));
  return `<h2>Erase</h2>
    <section>${howButtons('eraser-how', e.how)}<p>${HOWS.find(([v]) => v === e.how)![3]}</p></section>
    ${e.how === 'brush' ? `<section><h3>Size</h3>${slider('eraser-size', 'Size', placeOf(e.size), [0, SIZES.length - 1], 'brush', 1, true)}${seg('eraser-round', e.size ? e.round : '', [[true, 'Round'], [false, 'Square']], 'Form')}</section>` : ''}
    ${e.how === 'patch' ? `<section><h3>How far apart they may stand</h3>${slider('eraser-loose', 'How far apart', e.loose, [1, 9], 'loose', 1, true)}${seg('eraser-alike', e.alike, [[true, 'All of that sort'], [false, 'Only that kind']], 'Which')}</section>` : ''}
    <section><div class="kinds"><h3>${marked ? 'What goes, in this area' : 'What goes'}</h3><button data-act="eraser-all" data-v="${less ? 'all' : ''}">${less ? 'Choose all' : 'Choose none'}</button></div>${goes(e, l, w)}${e.ground ? `<p>${l.room ? 'Takes up the floor, with all that stands on it.' : 'Leaves a hole nobody can walk over. All that stands there goes with it, but not the start.'}</p>` : ''}</section>
    ${e.ground ? '' : `<section><h3>How much of it</h3>${slider('eraser-part', 'How much of it', e.part, [10, 100], 'part', 5, true)}<p>${e.part >= 100 ? 'Turn it down to thin things out.' : 'Some are left standing here and there.'}</p></section>`}
    ${marked ? `<section>${toggle('eraser-outside', 'Erase outside it instead', e.outside)}${w.crop ? '<button class="wide" data-act="eraser-crop">Cut the level down to this area</button>' : ''}</section>` : ''}`;
}
