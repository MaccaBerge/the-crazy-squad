// The Size page of Level settings: the size that is planned, what it means for the level, and what the new land is.

import { mostFor, MIN_SIZE, type Level } from '../world/levelFile';
import { TILE } from '../world/constants';
import { project } from '../world/iso';
import { SIDES } from './enlarge';
import { isPlan, LANDS, sized, walkOf, type Land, type Plan, type Standing } from './sizePlan';
import { seg } from './widgets';

/** What is planned. `x`, `y`: how much of the new land goes on the W and N side. */
export interface Sizing { by: Plan; x: number; y: number; land: Land; seed: number; within: ReturnType<Standing['within']>; making: boolean }

const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const LOOKS: Record<Land, [string, string]> = {
  on: ['Carry on', 'M3 17c4 0 4-6 9-6s5-4 9-4M3 21c4 0 5-6 9-6s6-4 9-4'], forest: ['Forest', 'm8 3 5 9H3zM8 12v8M17 8l4 7h-8zM17 15v5'], meadow: ['Meadow', 'M4 20c0-5 0-7-1-10M8 20c0-6 1-9 3-12M13 20c0-4 1-7 4-9M18 20c0-3 1-5 3-6'],
  water: ['Water', 'M3 8c3-3 6 3 9 0s6 3 9 0M3 13c3-3 6 3 9 0s6 3 9 0M3 18c3-3 6 3 9 0s6 3 9 0'], bare: ['Bare grass', 'm12 6 9 6-9 6-9-6z'],
};
const many = (n: number, one: string) => `${n.toLocaleString('en')} ${one}${n === 1 ? '' : 's'}`;
const slides = (l: Level, by: Plan) => { const { w, h } = sized(l.grid, by); return w === l.grid.w && h === l.grid.h && isPlan(by); };
/** Which way a frame of the same size goes, as it is seen. */
const whither = (by: Plan) => { const p = project(by.E * TILE, by.S * TILE); return [p.y < 0 ? 'up' : p.y > 0 ? 'down' : '', p.x < 0 ? 'left' : p.x > 0 ? 'right' : ''].filter(Boolean).join(' and '); };
export const makeText = (l: Level, { by, within, making }: Sizing) => { const { w, h } = sized(l.grid, by); return making ? 'Making it…' : within.stuck ? 'No dry ground here' : slides(l, by) ? 'Move it there' : isPlan(by) ? `Make it ${w} × ${h}` : 'Done'; };

export function sizeSummary(l: Level, { by, within: { lost, of, moves, stuck } }: Sizing): string {
  const { grid: g } = l, { w, h } = sized(g, by), kept = (g.w + Math.min(0, by.W) + Math.min(0, by.E)) * (g.h + Math.min(0, by.N) + Math.min(0, by.S)), more = w * h - kept, rest = of.slice(3).reduce((n, [, k]) => n + k, 0);
  const line = (text: string, kind = '') => `<span${kind && ` class="${kind}"`}>${text}</span>`, went = moves.map(({ t }) => t.kind);
  return `<b>${!isPlan(by) ? `${w} × ${h} tiles` : slides(l, by) ? `Stays ${w} × ${h}, further ${whither(by)}` : `${g.w} × ${g.h} becomes ${w} × ${h}`}</b>`
    + line(`About ${walkOf(Math.max(w, h))} seconds to walk along ${w === h ? 'a side' : 'the longest side'}`)
    + (more ? line(many(more, 'new tile'), 'new') : '')
    + (lost ? line(`${many(lost, 'thing')} ${lost === 1 ? 'goes' : 'go'}: ${of.slice(0, 3).map(([name, n]) => `${n.toLocaleString('en')} ${name.toLowerCase()}`).join(', ')}${rest ? ` and ${rest.toLocaleString('en')} more` : ''}`, 'cut') : '')
    + (stuck ? line(`The ${stuck.kind} has no dry ground to stand on in here. Move the frame or make it bigger.`, 'cut') : '')
    + (went.length ? line(`The ${[...new Set(went)].join(' and the ')} ${went.length > 1 ? 'come' : 'comes'} along to the nearest free place`) : '');
}

export function sizePanel(l: Level, s: Sizing): string {
  const { w, h } = sized(l.grid, s.by), most = mostFor(l.look), ready = [32, 64, 128, 256, 512].filter((n) => n <= most);
  const input = (id: string, value: number, name: string, d: string) => `<label>${svg(d)}<input id="${id}" inputmode="numeric" autocomplete="off" value="${value}" aria-label="${name}"></label>`;
  return `<section><div class="wh">${input('size-w', w, 'Tiles down to the right', 'M7 7l10 10M17 10v7h-7')}<span>×</span>${input('size-h', h, 'Tiles down to the left', 'M17 7 7 17M7 10v7h7')}</div>
    ${seg('size-ready', w === h ? w : 0, ready.map((n) => [n, `${n}`] as [number, string]), 'Ready sizes')}<div class="sum" id="size-sum" role="status">${sizeSummary(l, s)}</div></section>
    <section><h3>Where it grows</h3><div class="stay"><div class="dia">${[0, 0.5, 1].flatMap((y) => [0, 0.5, 1].map((x) => `<button data-act="size-stay" data-v="${x},${y}" aria-pressed="${s.x === x && s.y === y}" aria-label="Today's land ${x === 0.5 && y === 0.5 ? 'in the middle' : `${['up', 'halfway', 'down'][x + y < 1 ? 0 : x + y > 1 ? 2 : 1]}${x > y ? ' to the right' : x < y ? ' to the left' : ''}`}"></button>`)).join('')}</div><p>The light square is where today's land stays when you choose a size here.</p></div></section>
    ${l.look === 'painterly' ? `<section class="newland"><h3>New land</h3><div class="grid">${LANDS.map((k) => `<button class="pic" data-act="size-land" data-v="${k}" aria-pressed="${s.land === k}">${svg(LOOKS[k][1])}${LOOKS[k][0]}</button>`).join('')}<button class="pic" data-act="size-again"${s.land === 'water' || s.land === 'bare' || !SIDES.some((x) => s.by[x] > 0) ? ' disabled' : ''}>${svg('M5 5h14v14H5zM9 9h.1M15 15h.1M12 12h.1M15 9h.1M9 15h.1')}Another one</button></div></section>` : `<p>${MIN_SIZE} to ${most} tiles. Levels in the newest art can be much bigger.</p>`}
    <div class="foot row"><button class="wide" data-act="size-cancel">Cancel</button><button class="wide go" id="size-make" data-act="size-make"${s.within.stuck || s.making ? ' disabled' : ''}>${makeText(l, s)}</button></div>`;
}
/** Only the numbers, while the frame is in the hand. */
export function resay(root: HTMLElement, l: Level, s: Sizing) {
  const { w, h } = sized(l.grid, s.by), set = (id: string, v: number) => { const i = root.querySelector<HTMLInputElement>(id); if (i) i.value = `${v}`; }, sum = root.querySelector('#size-sum'), go = root.querySelector<HTMLButtonElement>('#size-make');
  if (!sum || !go) return;
  set('#size-w', w), set('#size-h', h), (sum.innerHTML = sizeSummary(l, s)), (go.textContent = makeText(l, s)), (go.disabled = !!s.within.stuck || s.making);
  for (const b of root.querySelectorAll<HTMLElement>('[data-act=size-ready]')) b.setAttribute('aria-pressed', String(w === h && +b.dataset.v! === w));
}
