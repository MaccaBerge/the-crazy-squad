// Copying with the Select tool: the area that is picked, the copy in the hand, and the areas saved to use again.

import { isEnemy } from '../world/enemies';
import { isPlant, type Level, type Thing } from '../world/levelFile';
import { sizeOf, thingsIn, type Area, type Stamp } from './area';
import { ONLY_ONE } from './edit';
import { button } from './storyPanel';
import { heading, toggle } from './widgets';
import { esc } from './html';

/** An area of the level that is picked, or a copy of one. */
export interface Copying {
  area?: Area; // picked in the level
  stamp?: Stamp; // in the hand: a click puts it down
  ground: boolean; // its land and water come along
  deleting?: boolean; // asked once whether to delete the saved area in the hand
}
export const NAME = 24;

/** What is in an area, in words: "2 enemies, 5 plants and 1 other thing". */
export function contents(things: Thing[]): string {
  const enemies = things.filter((t) => isEnemy(t.kind)).length, plants = things.filter((t) => isPlant(t.kind)).length, rest = things.length - enemies - plants;
  const parts = [enemies && `${enemies} ${enemies === 1 ? 'enemy' : 'enemies'}`, plants && `${plants} ${plants === 1 ? 'plant' : 'plants'}`, rest && `${rest} ${enemies || plants ? 'other ' : ''}${rest === 1 ? 'thing' : 'things'}`].filter(Boolean);
  return parts.length ? parts.join(', ').replace(/, ([^,]*)$/, ' and $1') : 'Only land';
}

export function areaPanel(c: Copying, l: Level, stamps: Stamp[]): string {
  const s = c.stamp, kept = !!s && stamps.includes(s);
  if (s) {
    const { w, h } = sizeOf(s), spare = s.things.find((t) => ONLY_ONE.includes(t.kind) && l.things.some((o) => o.kind === t.kind));
    return `<section>${heading(kept ? 'Saved area' : 'Copy')}<div class="pic"><canvas data-art="stamp:hand"></canvas></div><p>${w} × ${h} tiles. ${contents(s.things)}.</p></section>
      <section>${toggle('ground', 'Bring the ground', c.ground)}<p>${c.ground ? 'Its land, water and paths replace what is there.' : 'The land stays as it is. What doesn\'t fit is left out.'}</p>${button('mirror', '', 'Mirror')}${spare ? `<p>A level has one ${spare.kind}, so it stays where it is.</p>` : ''}</section>
      ${kept ? `<section><label for="stampname"><h3>Name</h3></label><input id="stampname" maxlength="${NAME}" data-act="stampname" value="${esc(s.name)}">${button('forget', '', c.deleting ? 'Really delete it?' : 'Delete it', c.deleting ? ' style="color:#ffb3a3"' : '')}</section>` : `<section>${button('keep', '', 'Save for later')}</section>`}
      ${button('done', '', 'Done')}`;
  }
  const a = c.area!;
  return `<section>${heading('Picked area')}<p>${a.w} × ${a.h} tiles. ${contents(thingsIn(l, a))}.</p>${button('take', '', 'Copy')}${button('keep', '', 'Save for later')}</section>${savedAreas(stamps)}`;
}
export const savedAreas = (stamps: Stamp[]) => `<section><h3>Saved areas</h3>${stamps.length ? `<div class="grid two">${stamps.map((k, i) => `<button class="pic" data-act="stamp" data-v="${i}"><canvas data-art="stamp:${i}"></canvas>${esc(k.name)}</button>`).join('')}</div>` : '<p>Areas you save show up here, for every level.</p>'}</section>`;
