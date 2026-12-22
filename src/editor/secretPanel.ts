// The Secrets tool's options: what can be placed, and the settings of the secret that is picked. And what those do to the level.

import type { Level, Thing } from '../world/levelFile';
import { disguise, isBlock, isSecret, sameSecret, secretNeeds, type Disguise, type Reward } from '../world/secrets';
import { seek } from '../world/rooms';
import { button, esc, nameOf } from './storyPanel';
import { CATALOGUE } from './tools';
import { card, seg, toggle } from './widgets';

const PLACE = ['hidden', 'wall', 'treat', 'chest'] as const, INDOORS = ['treat', 'chest'] as const;
const ABOUT: Record<string, string> = {
  hidden: 'Looks like a tree or a cliff, but the squad walks right through. Drag to make it longer.',
  wall: 'Blocks the way until the squad breaks it with a few hits. Drag to make it wider.',
  treat: 'Hide them well. The squad collects them, and the level remembers which are found.',
  chest: 'The reward for finding every cat treat in the level. It opens when the squad walks up to it.',
};
const LOOKS: [Disguise, string][] = [['spruce', 'Spruce'], ['birch', 'Birch'], ['rock', 'Cliff']];
const HOLDS: [Reward, string, string][] = [['health', 'Health', 'Everyone gets up again, with full health.'], ['power', 'Power', 'The squad hits twice as hard for the rest of the level.']];

const some = (n: number, one: string, many: string) => (n ? [`${n} ${n === 1 ? one : many}`] : []);
export function secretPalette({ things, room }: Level, armed?: string): string {
  const rows = new Set(things.filter((t) => t.kind === 'hidden' || t.kind === 'wall').map((t) => things.indexOf(sameSecret(things, t).reduce((a, b) => (things.indexOf(a) < things.indexOf(b) ? a : b)))));
  const has = [...some(rows.size, 'secret', 'secrets'), ...some(things.filter((t) => t.kind === 'treat').length, 'cat treat', 'cat treats'), ...some(things.filter((t) => t.kind === 'chest').length, 'chest', 'chests')];
  return `<section><h2>Secrets</h2><div class="grid two">${(room ? INDOORS : PLACE).map((k) => card('thing', k, CATALOGUE[k].name, k === armed)).join('')}</div>
      <p>${armed ? ABOUT[armed] ?? '' : 'Pick one, then click the level to put it down. Click one that is there to change it.'}</p></section>`
    + (has.length ? `<section><h3>${room ? 'In this room' : 'In this level'}</h3><p>${has.join(', ')}</p></section>` : '')
    + '<section><p>A scene can also start when every treat is found, and open a gate. Make it with the Story tool.</p></section>';
}

export function secretThing(l: Level, t: Thing): string {
  const { things } = l, need = secretNeeds(things, t, seek(l)), as = disguise(t), holds = t.secret?.holds ?? 'health';
  return `<section><div class="bar"><h2>${esc(nameOf(things, t))}</h2><button class="tiny" data-act="done" aria-label="Close" title="Close"><svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>
      <p>${ABOUT[t.kind]}</p>${need ? `<ul class="notes"><li>${need}</li></ul>` : ''}</section>`
    + (as ? `<section><h3>Looks like</h3>${seg('as', as, LOOKS)}${toggle('glint', 'Glints now and then', !t.secret?.plain)}<p>${t.secret?.plain ? 'Nothing gives it away.' : 'A small sparkle gives it away to whoever looks closely.'}</p></section>` : '')
    + (isBlock(t) ? '<section><p>It is as tall as the cliff it stands in.</p></section>' : '')
    + (t.kind === 'chest' ? `<section><h3>What is in it</h3>${seg('holds', holds, HOLDS.map(([k, name]) => [k, name]))}<p>${HOLDS.find(([k]) => k === holds)![2]}</p></section>` : '')
    + `<section><div class="row">${button('copy', '', 'Copy')}${button('remove', '', 'Remove')}</div></section>`;
}

/** A click in the panel. A hidden path changes along its whole length. */
export function secretAct(l: Level, t: Thing, what: string, v: string) {
  if (!isSecret(t.kind)) return;
  if (what === 'holds' && t.kind === 'chest') t.secret = { holds: v as Reward };
  if (t.kind !== 'hidden' || (what !== 'as' && what !== 'glint')) return;
  const plain = !t.secret?.plain;
  for (const o of sameSecret(l.things, t)) o.secret = what === 'as' ? { ...o.secret, as: v as Disguise } : { ...o.secret, plain };
}
