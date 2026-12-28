// The Trail tab of Land: what is drawn, what it should be like, and its options. Nothing in the level changes until "Make the
// trail". What stands where is trail.ts.

import type { Level } from '../world/levelFile';
import type { Cell } from './edit';
import type { LevelDoc } from './document';
import { settleIn } from './landscape';
import { DEFAULT_TRAIL, leastDepth, TRAIL_RANGES, type TrailLook } from './trail';
import { fold, seg, slider } from './widgets';

export interface TrailOptions {
  how: 'trail' | 'gap' | 'less';
  wide: number;
  look: TrailLook;
  line: Set<number>; // tiles of the trail
  gaps: Set<number>; // and of the hidden ways
  past: [number[], number[]][]; // both before each stroke
  turn: number; // counts what was changed, so it is known when to grow it again
  ready: boolean; // the level shows how it would be
}
export const startTrail = (): TrailOptions => ({ how: 'trail', wide: 1, look: { ...DEFAULT_TRAIL }, line: new Set(), gaps: new Set(), past: [], turn: 0, ready: false });
export const drawn = (o: TrailOptions) => o.line.size + o.gaps.size > 0;
export function letTrailGo(o: TrailOptions) { (o.line = new Set()), (o.gaps = new Set()), (o.past = []), o.turn++, (o.ready = false), (o.how = 'trail'); }

export const startStroke = (o: TrailOptions) => o.past.push([[...o.line], [...o.gaps]]);
/** Back to how it was before the last stroke. */
export function strokeBack(o: TrailOptions) { const [line, gaps] = o.past.pop() ?? [[], []]; (o.line = new Set(line)), (o.gaps = new Set(gaps)), o.turn++; }
/** One dab of the brush. */
export function trailDab(o: TrailOptions, w: number, cells: readonly Cell[]) {
  for (const { x, y } of cells) { const k = y * w + x; if (o.how === 'less') o.line.delete(k), o.gaps.delete(k); else if (o.how === 'gap') o.gaps.add(k); else o.line.add(k); }
  o.turn++;
}

/** A click or a drag in it. `made`: the level with it, once it is there. */
export function trailAct(doc: LevelDoc, o: TrailOptions, what: string, v: string, made?: Level) {
  const key = what.slice(6);
  if (key === 'how') o.how = v as TrailOptions['how'];
  if (key === 'wide') o.wide = +v;
  if (key === 'room' || key === 'soft' || key === 'land' || key === 'depth') (o.look = { ...o.look, [key]: +v }), o.turn++;
  if (key === 'other') (o.look = { ...o.look, seed: (o.look.seed * 7 + 13) % 10000 }), o.turn++;
  if (key === 'cancel') letTrailGo(o);
  if (key === 'use' && made) doc.edit((l) => settleIn(l, made)), letTrailGo(o), (o.look = { ...o.look, seed: (o.look.seed + 1) % 10000 });
}
/** What to do now. `key`: what makes the trail. */
export const trailHint = (o: TrailOptions, key = 'Return') => `${o.how === 'gap' ? 'Drag into the forest to leave a hidden way' : o.how === 'less' ? 'Drag over what you drew to take it away' : 'Drag to draw where the squad should walk'}${drawn(o) ? `${key ? `|${key}: makes it` : ''}|Esc lets it go` : ''}`;

const SAYS = {
  trail: 'Drag where the squad should walk. The sides close by themselves, with thick forest, banks and water.',
  gap: 'Drag from the trail into the forest. Only bushes grow there, so the squad can slip through, also through a bank or a stream. A wide brush makes a clearing.',
  less: 'Drag over what you drew to take it away.',
};
export function trailPanel(o: TrailOptions): string {
  const { look } = o;
  return `<section>${seg('trail-how', o.how, [['trail', 'Trail'], ['gap', 'Hidden gap'], ['less', 'Take away']], 'What the brush draws')}<p>${SAYS[o.how]}</p></section>
    <section><h3>Brush</h3>${seg('trail-wide', o.wide, [[1, 'Small'], [3, 'Medium'], [5, 'Large']], 'Brush')}</section>
    <section>${slider('trail-room', 'Open sides', look.room, TRAIL_RANGES.room, 'tiles', 1)}${slider('trail-soft', 'Wander in', look.soft, TRAIL_RANGES.soft, 'tiles', 1)}${slider('trail-land', 'Banks and water', look.land, TRAIL_RANGES.land, 'share', 5)}${slider('trail-depth', 'Forest', Math.max(look.depth, leastDepth(look)), [leastDepth(look), TRAIL_RANGES.depth], 'tiles', 1)}</section>
    ${drawn(o) ? `<section class="last"><p>This is how it will look. It is made when you go on to something else, too.</p><div class="row"><button class="wide go" data-act="trail-use"${o.ready ? '' : ' disabled'}>Make the trail</button><button class="wide" data-act="trail-cancel">Cancel</button></div><button class="wide" data-act="trail-other">Another arrangement</button></section>` : ''}
    <div class="folds">${fold('trail-stays', 'What stays', '<p>Everything you placed stays, with room round it and a narrow way in. So does protected ground, in Nature.</p><p>Trails that were there stay open where they meet this one. Water and cliffs stop the squad by themselves.</p>')}</div>`;
}
