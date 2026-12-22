// The Enemies tool's options: what can be placed, a dog's sight and patrol, and who is in a group and when it comes.

import { DOG_KINDS, isDogKind } from '../dogs/kinds';
import { headCount, MOST, MOST_IN_ALL, SEES, STOPS, USUAL_SIGHT } from '../world/enemies';
import type { Level, Thing } from '../world/levelFile';
import { SIZES } from '../world/story';
import { needs, sight } from './enemyTool';
import { ASK, button, esc, nameOf, type Aim } from './storyPanel';
import { CATALOGUE } from './tools';
import { card, seg, slider } from './widgets';

const PLACE = [...DOG_KINDS, 'group'] as const;

export function enemyPalette(l: Level, armed?: string): string {
  const groups = l.things.filter((t) => t.group), dogs = l.things.filter((t) => isDogKind(t.kind)).length;
  return `<section><h2>Enemies</h2><div class="grid">${PLACE.map((k) => card('thing', k, CATALOGUE[k].name, k === armed)).join('')}</div>
      <p>${armed === 'group' ? 'Dogs that aren\'t there at first. They come when the squad walks onto this spot, or after something else.' : armed ? 'Click the level to put it down. Click one that is there to change it.' : 'Pick one, then click the level to put it down. Click one that is there to change what it sees and where it walks.'}</p></section>`
    + (groups.length ? `<section><h3>Groups in this ${l.room ? 'room' : 'level'}</h3>${groups.map((t) => button('goto', t.id ?? 0, `${esc(nameOf(l.things, t))}, ${headCount(t.group!)} dogs${needs(l, t) ? ' <i>not finished</i>' : ''}`, ' style="text-align:left"')).join('')}</section>` : '')
    + (dogs ? `<section><p>${dogs === 1 ? '1 dog is' : `${dogs} dogs are`} there from the start.</p></section>` : '');
}

export function enemyThing(l: Level, t: Thing, aim?: Aim): string {
  const { things } = l, need = needs(l, t), n = t.dog?.walk?.length ?? 0, say = (id?: number) => { const on = things.find((o) => o.id === id); return on && id !== undefined ? esc(nameOf(things, on)) : ''; };
  const head = `<section><div class="bar"><h2>${esc(nameOf(things, t))}</h2><button class="tiny" data-act="done" aria-label="Close" title="Close"><svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>`;
  if (aim) return `${head}<p><b>${ASK[aim.what][0]}</b><br>${ASK[aim.what][1]}</p>${aim.what === 'walk' && n ? `<p>${n} of ${STOPS} stops</p>` : ''}${button('aimed', '', aim.what === 'walk' ? 'Done' : 'Cancel')}</section>`;
  const note = need ? `<ul class="notes"><li>${need}</li></ul>` : '';
  const foot = `<section><div class="row">${button('copy', '', 'Copy')}${button('remove', '', 'Remove')}</div></section>`;

  if (!t.group) return `${head}${note}<h3>Sees</h3>${slider('sees', 'How far it sees', sight(t), SEES, 'tiles', 1, true)}
      <p>The ring in the level shows it. Cliffs, trees and closed gates hide the squad.</p>${t.dog?.sees ? button('usual', '', `Back to ${USUAL_SIGHT} tiles`) : ''}</section>
    <section><h3>Walks</h3>${n > 1 ? seg('round', !!t.dog?.round, [[false, 'Back and forth'], [true, 'Round']], 'How it walks') : ''}
      ${n ? '' : '<p>It stands still until it sees the squad.</p>'}<div class="row">${button('aim', 'walk', n ? 'Change' : 'Choose where it walks')}${n ? button('stay', '', 'Stand still') : ''}</div></section>${foot}`;

  const g = t.group, all = headCount(g);
  const step = (act: string, icon: string, label: string, off: boolean) => `<button class="tiny" data-act="${act}" aria-label="${label}" title="${label}"${off ? ' disabled' : ''}><svg viewBox="0 0 24 24">${icon}</svg></button>`;
  return `${head}${note}<h3>Who comes</h3>${DOG_KINDS.map((k) => {
    const name = CATALOGUE[k].name, has = g.who[k] ?? 0;
    return `<div class="bar count${has ? ' some' : ''}"><b>${name}</b><span>${step(`less:${k}`, '<path d="M6 12h12"/>', `One ${name} less`, !has)}<output>${has}</output>${step(`more:${k}`, '<path d="M6 12h12M12 6v12"/>', `One ${name} more`, has >= MOST || all >= MOST_IN_ALL)}</span></div>`;
  }).join('')}</section>
    <section><h3>Comes</h3>${seg('comes', g.start, [['walk', 'When reached'], ['after', 'After…']], 'Comes')}
      ${g.start === 'walk' ? `<p>When the squad walks here. The outline in the level shows how close.</p>${seg('near', g.size, SIZES.map((s, i) => [s, ['Close', 'Near', 'Wide'][i]]), 'How close')}`
    : `<p>${g.after === undefined ? 'After a puzzle, a scene, or another group is beaten.' : `After ${say(g.after)}`}</p>${button('aim', 'after', g.after === undefined ? 'Choose in the level' : 'Change')}`}</section>
    <section><h3>From</h3>${button('aim', 'from', g.from ? 'Choose another spot' : 'Choose where they come from')}</section>
    <section>${button('watch', '', 'Try it', need ? ' disabled' : '')}</section>${foot}`;
}

/** The marker of a group, which the game doesn't show: a paw on a pin. */
export function paintGroup(): HTMLCanvasElement {
  const c = document.createElement('canvas'), ctx = c.getContext('2d', { willReadFrequently: true })!;
  (c.width = 19), (c.height = 24);
  const r = (colour: string, x: number, y: number, w: number, h: number) => { ctx.fillStyle = colour; ctx.fillRect(x, y, w, h); };
  r('#241520', 1, 0, 17, 15), r('#241520', 0, 1, 19, 13), r('#b4443a', 1, 1, 17, 13);
  r('#241520', 8, 15, 4, 9), r('#b4443a', 9, 14, 2, 9);
  for (const [x, y] of [[4, 5], [7, 3], [10, 3], [13, 5]]) r('#f1e0c6', x, y, 2, 3);
  r('#f1e0c6', 7, 8, 5, 4), r('#f1e0c6', 6, 9, 7, 2);
  return c;
}
