// The No-go areas tab of Story: how one is drawn, who says what at the one that is picked, and all there are in the level.

import type { Limit } from '../world/limits';
import { LINE, SPEAKERS } from '../world/story';
import { howButtons } from './eraserPanel';
import { esc } from './html';
import { button } from './storyPanel';
import { acts, heading } from './widgets';

/** `on`: the one that is picked, or -1. `start`: the squad begins in it. */
export interface LimitsShown { how: 'box' | 'shape'; all: readonly Limit[]; on: number; start: boolean }

const nameOf = (n: number) => `No-go area ${n + 1}`;
export function limitThing({ all, on, start }: LimitsShown): string {
  const { who, says } = all[on];
  return `<section>${heading(nameOf(on))}${acts('remove')}<p>The squad can't walk in here. Dogs can.</p>${start ? "<ul class=\"notes\"><li>The squad starts in here, so it can walk about in it and out of it.</li></ul>" : ''}</section>
    <section><h3>When the squad tries</h3><select id="limit-who" data-act="limit-who" aria-label="Who speaks"><option value="*"${who === undefined ? ' selected' : ''}>Whoever you play</option>${SPEAKERS.map(([id, name]) => `<option value="${id}"${id === who ? ' selected' : ''}>${name}</option>`).join('')}</select>
      <textarea id="limit-says" data-act="limit-says" maxlength="${LINE}" rows="3" placeholder="What do they say?" aria-label="What they say">${esc(says)}</textarea><p>Leave it empty to stop the squad without a word.</p></section>`;
}
export function limitPalette({ how, all }: LimitsShown): string {
  return `<section>${howButtons('limit-how', how, ['box', 'shape'])}<p>${how === 'box' ? 'Drag a box where the squad can\'t go.' : 'Hold and draw round where the squad can\'t go, or click corner by corner.'}</p></section>`
    + (all.length ? `<section><h3>In this level</h3>${all.map((l, n) => button('limit-goto', n, `${nameOf(n)}<br><small>${esc(l.says) || 'Says nothing'}</small>`, ' style="text-align:left;height:auto;padding:8px 12px"')).join('')}</section>` : '');
}
