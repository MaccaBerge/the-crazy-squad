// The No-go areas tab of Story: how one is drawn, who says what at the one that is picked, and all there are in the level.

import type { Limit } from '../world/limits';
import { LINE, SPEAKERS } from '../world/story';
import { howButtons } from './brushPanel';
import { esc } from './html';
import { button } from './storyPanel';
import { acts, heading, seg } from './widgets';

/** `stay`: the next one is to stay inside. `on`: the one that is picked, or -1. `start`: the squad begins in it. */
export interface LimitsShown { how: 'box' | 'shape'; stay: boolean; all: readonly Limit[]; on: number; start: boolean }

export const nameOf = (l: Limit, n: number) => `${l.stay ? 'Stay-inside' : 'No-go'} area ${n + 1}`;
const kinds = (stay = false) => seg('limit-stay', stay, [[false, 'Keep out'], [true, 'Stay inside']], 'What it does');
export function limitThing({ all, on, start }: LimitsShown): string {
  const { who, says, stay } = all[on];
  return `<section>${heading(nameOf(all[on], on))}${acts('remove')}${kinds(stay)}<p>${stay ? "The squad can't walk out of here. Dogs can." : "The squad can't walk in here. Dogs can."}</p>${start === !!stay ? '' : `<ul class="notes"><li>${stay ? 'The squad starts outside, so it is only kept inside once it has walked in.' : 'The squad starts in here, so it can walk about in it and out of it.'}</li></ul>`}</section>
    <section><h3>When the squad tries</h3><select id="limit-who" data-act="limit-who" aria-label="Who speaks"><option value="*"${who === undefined ? ' selected' : ''}>Whoever you play</option>${SPEAKERS.map(([id, name]) => `<option value="${id}"${id === who ? ' selected' : ''}>${name}</option>`).join('')}</select>
      <textarea id="limit-says" data-act="limit-says" maxlength="${LINE}" rows="3" placeholder="What do they say?" aria-label="What they say">${esc(says)}</textarea><p>Leave it empty to stop the squad without a word.</p></section>`;
}
export function limitPalette({ how, stay, all }: LimitsShown): string {
  return `<section>${kinds(stay)}${howButtons('limit-how', how, ['box', 'shape'])}<p>${how === 'box' ? 'Drag a box' : 'Hold and draw'} ${how === 'box' && !stay ? 'over' : 'round'} where the squad ${stay ? 'has to stay' : 'can\'t go'}${how === 'box' ? '' : ', or click corner by corner'}.</p>${stay ? button('limit-round', '', 'Round the whole level') : ''}</section>`
    + (all.length ? `<section><h3>In this level</h3>${all.map((l, n) => button('limit-goto', n, `${nameOf(l, n)}<br><small>${esc(l.says) || 'Says nothing'}</small>`, ' style="text-align:left;height:auto;padding:8px 12px"')).join('')}</section>` : '');
}
