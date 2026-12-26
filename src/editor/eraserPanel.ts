// The eraser's options: how wide it is, and what it takes. The rules are in eraser.ts.

import type { Level } from '../world/levelFile';
import { placeOf, SIZES } from './brushSize';
import { kindsIn, type Eraser } from './eraser';
import { nameFor } from './tools';
import { card, seg, slider } from './widgets';

export function eraserPanel(e: Eraser, l: Level): string {
  const ground = l.room ? 'Floor' : 'Ground';
  const about = { things: 'Everything that stands here goes. The ground stays.', some: 'Only what you choose here goes. ⌥ click something in the level to choose only that.', ground: l.room ? 'Takes up the floor, with what stands on it.' : 'Takes away the ground, with what stands on it. Nobody can walk there. Paint with Land to fill it again.' }[e.what];
  const { drawn } = e, n = drawn?.at.length ?? 0, free = e.shape === 'drawn';
  const size = `<section><h3>Size</h3>${slider('eraser-size', 'Size', placeOf(e.size), [0, SIZES.length - 1], 'brush', 1, true)}<p>${e.size ? '' : `One ${e.what === 'ground' ? 'tile' : 'thing'} at a time. `}Hold ⇧ and drag up or down in the level to change it.</p></section>`;
  const draw = `<p>${drawn?.closed ? 'What is red goes. Drag a corner to change the shape.' : n ? 'Click the first corner to close the shape.' : 'Click in the level to set corners, or hold and draw round what should go.'}</p>${n ? `<div class="row">${drawn!.closed ? '<button class="wide go" data-act="eraser-drawn" data-v="take">Erase this</button>' : `<button class="wide" data-act="eraser-drawn" data-v="close"${n < 3 ? ' disabled' : ''}>Close the shape</button>`}<button class="wide" data-act="eraser-drawn" data-v="drop">Start over</button></div>` : ''}`;
  return `<h2>Erase</h2>${free ? '' : size}
    <section><h3>Shape</h3>${seg('eraser-shape', free || e.size ? e.shape : '', [['round', 'Round'], ['square', 'Square'], ['drawn', 'Draw']], 'Shape')}${free ? draw : ''}</section>
    <section><h3>What goes</h3>${seg('eraser-what', e.what, [['things', 'All things'], ['some', 'Only some'], ['ground', ground]], 'What goes')}<p>${about}</p></section>${e.what === 'some' ? groups(e, l) : ''}`;
}

function groups(e: Eraser, l: Level): string {
  const all = kindsIn(l, e.only);
  if (!all.length) return '<p>There is nothing to erase here yet.</p>';
  const n = e.only.size, chosen = `<section><div class="kinds"><h3>${n ? `${n} chosen` : 'Nothing chosen'}</h3><button data-act="eraser-none" data-v=""${n ? '' : ' disabled'}>Deselect all</button></div></section>`;
  return chosen + all.map(({ name, kinds }) => {
    const on = kinds.every((k) => e.only.has(k.kind));
    return `<section><div class="kinds"><h3>${name}</h3><button data-act="eraser-group" data-v="${name}" aria-pressed="${on}" aria-label="${on ? 'None' : 'All'} of ${name}">${on ? 'None' : 'All'}</button></div><div class="grid">${kinds.map(({ kind, count }) => card('eraser-kind', kind, nameFor(kind, l.look), e.only.has(kind), '', `${count}`)).join('')}</div></section>`;
  }).join('');
}
