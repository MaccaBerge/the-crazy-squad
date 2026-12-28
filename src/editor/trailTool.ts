// The Trail tab of Land: what is drawn, what it should be like, and its options. Nothing in the level changes until "Make the
// trail". One that was made is opened by a click on it, or by drawing on it, and is worked on like a new one. What stands
// where is trail.ts.

import type { Level } from '../world/levelFile';
import type { Cell } from './edit';
import type { LevelDoc } from './document';
import { settleIn } from './landscape';
import { TRAIL_RANGES, type Trail, type TrailLook } from '../world/trails';
import { DEFAULT_TRAIL, leastDepth } from './trail';
import { fold, seg, slider } from './widgets';

export interface TrailOptions {
  how: 'trail' | 'gap' | 'less';
  wide: number;
  look: TrailLook;
  line: Set<number>; // tiles of the trail
  gaps: Set<number>; // and of the hidden ways
  open?: { id: number; look: TrailLook; mine: TrailLook; turn: number }; // the trail that is worked on again: how it was, how the next new one should be, and `turn` as it was opened
  past: Pick<TrailOptions, 'line' | 'gaps' | 'look' | 'open'>[]; // before each stroke
  turn: number; // counts what was changed, so it is known when to grow it again
  ready: boolean; // the level shows how it would be
  now?: boolean; // it is made as soon as that is worked out
}
export const startTrail = (): TrailOptions => ({ how: 'trail', wide: 1, look: { ...DEFAULT_TRAIL }, line: new Set(), gaps: new Set(), past: [], turn: 0, ready: false });
/** Something here isn't in the level yet. Not so while a trail that was made is open, as long as nothing about it is changed. */
export const drawn = (o: TrailOptions) => (o.open ? o.turn !== o.open.turn : o.line.size + o.gaps.size > 0);
export function letTrailGo(o: TrailOptions) { clear(o), (o.how = 'trail'); }
function clear(o: TrailOptions) { if (o.open) o.look = o.open.mine; (o.line = new Set()), (o.gaps = new Set()), (o.past = []), o.turn++, (o.ready = o.now = false), delete o.open; }

const maps = new WeakMap<readonly Trail[], Map<number, Trail>>();
/** The trail that was made on one of these tiles. */
export function trailOn(l: Level, cells: readonly Cell[]): Trail | undefined {
  if (!l.trails) return;
  let on = maps.get(l.trails);
  if (!on) { maps.set(l.trails, (on = new Map())); for (const t of l.trails) for (const all of [t.line, t.gaps]) for (const k of all) on.set(k, t); }
  for (const c of cells) { const t = on.get(c.y * l.grid.w + c.x); if (t) return t; }
}
/** Works on it again, with what is drawn already. */
function open(o: TrailOptions, t: Trail) {
  const more = o.line.size + o.gaps.size > 0;
  (o.open = { id: t.id, look: t.look, mine: o.look, turn: more ? -1 : ++o.turn }), (o.look = t.look);
  for (const k of t.line) o.line.add(k);
  for (const k of t.gaps) o.gaps.add(k);
}
/** The hand goes down there. True when that opened a trail, so a click only does that and a drag goes on from it. */
export function trailPress(o: TrailOptions, l: Level, cells: readonly Cell[]): boolean {
  if (!drawn(o)) {
    const t = trailOn(l, cells);
    if (t?.id !== o.open?.id) clear(o);
    if (t && !o.open) return open(o, t), true;
  }
  return o.past.push({ line: new Set(o.line), gaps: new Set(o.gaps), look: o.look, open: o.open }), false;
}

/** Back to how it was before the last stroke that did anything. */
export function strokeBack(o: TrailOptions) {
  const size = () => o.line.size + 1e6 * o.gaps.size, was = size();
  let to: TrailOptions['past'][number] | undefined;
  do (to = o.past.pop()), to && Object.assign(o, to); while (to && size() === was);
  if (!to) return clear(o);
  if (++o.turn && o.open && !o.past.length && o.look === o.open.look && o.open.turn >= 0) o.open.turn = o.turn;
}
/** One dab of the brush. A trail that was made is taken up by drawing on to it. */
export function trailDab(o: TrailOptions, l: Level, cells: readonly Cell[]) {
  const { w } = l.grid, t = o.open ? undefined : trailOn(l, cells);
  if (t) open(o, t);
  const size = () => o.line.size + 1e6 * o.gaps.size, was = size();
  for (const { x, y } of cells) { const k = y * w + x; if (o.how === 'less') o.line.delete(k), o.gaps.delete(k); else if (o.how === 'gap') o.gaps.add(k); else o.line.add(k); }
  if (size() !== was) o.turn++;
}

/** A click or a drag in it. `made`: the level with it, once it is there. */
export function trailAct(doc: LevelDoc, o: TrailOptions, what: string, v: string, made?: Level) {
  const key = what.slice(6);
  if (key === 'how') o.how = v as TrailOptions['how'];
  if (key === 'wide') o.wide = +v;
  if (key === 'room' || key === 'soft' || key === 'land' || key === 'depth') (o.look = { ...o.look, [key]: +v }), o.turn++;
  if (key === 'other') (o.look = { ...o.look, seed: (o.look.seed * 7 + 13) % 10000 }), o.turn++;
  if (key === 'cancel') letTrailGo(o);
  if (key === 'away') (o.line = new Set()), (o.gaps = new Set()), (o.past = []), o.turn++, (o.now = true);
  if (key === 'use' && made) doc.edit((l) => settleIn(l, made)), letTrailGo(o), (o.look = { ...o.look, seed: (o.look.seed + 1) % 10000 });
}
/** What to do now. `key`: what makes the trail. */
export const trailHint = (o: TrailOptions, key = 'Return') => `${o.how === 'gap' ? 'Drag into the forest to leave a hidden way' : o.how === 'less' ? 'Drag over a trail to take that part away' : o.open ? 'Drag from the trail to go on with it' : 'Drag to draw where the squad should walk|Click a trail to work on it again'}${drawn(o) ? `${key ? `|${key}: makes it` : ''}|Esc lets it go` : o.open ? '|Esc lets it go' : ''}`;

const SAYS = {
  trail: 'Drag where the squad should walk. The sides close by themselves, with thick forest, banks and water.',
  gap: 'Drag from the trail into the forest. Only bushes grow there, so the squad can slip through, also through a bank or a stream. A wide brush makes a clearing.',
  less: 'Drag over a trail to take that part of it away.',
};
export function trailPanel(o: TrailOptions): string {
  const { look } = o;
  return `<section>${seg('trail-how', o.how, [['trail', 'Trail'], ['gap', 'Hidden gap'], ['less', 'Take away']], 'What the brush draws')}<p>${SAYS[o.how]}</p></section>
    <section><h3>Brush</h3>${seg('trail-wide', o.wide, [[1, 'Small'], [3, 'Medium'], [5, 'Large']], 'Brush')}</section>
    <section>${slider('trail-room', 'Open sides', look.room, TRAIL_RANGES.room, 'tiles', 1)}${slider('trail-soft', 'Wander in', look.soft, TRAIL_RANGES.soft, 'tiles', 1)}${slider('trail-land', 'Banks and water', look.land, TRAIL_RANGES.land, 'share', 5)}${slider('trail-depth', 'Forest', Math.max(look.depth, leastDepth(look)), [leastDepth(look), TRAIL_RANGES.depth], 'tiles', 1)}</section>
    ${o.open && !drawn(o) ? `<section class="last"><p>This trail is open. Drag from it to go on with it, or change it here.</p><div class="row"><button class="wide" data-act="trail-other">Another arrangement</button><button class="wide" data-act="trail-cancel">Done</button></div><button class="wide" data-act="trail-away">Take the whole trail away</button></section>` : ''}${drawn(o) ? `<section class="last"><p>This is how it will look. It is ${o.open ? 'kept' : 'made'} when you go on to something else, too.</p><div class="row"><button class="wide go" data-act="trail-use"${o.ready ? '' : ' disabled'}>${o.open ? 'Keep the changes' : 'Make the trail'}</button><button class="wide" data-act="trail-cancel">Cancel</button></div><button class="wide" data-act="trail-other">Another arrangement</button></section>` : ''}
    <div class="folds">${fold('trail-stays', 'What stays', '<p>Everything you placed stays, with room round it and a narrow way in. So does protected ground, in Nature.</p><p>Click a trail you made to work on it again. Trails that meet grow together as one, and taking a trail away brings back what was there. Water and cliffs stop the squad by themselves.</p>')}</div>`;
}
