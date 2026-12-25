// The Story tool's options: what can be placed, what is in the level, and the settings of the one that is picked.

import type { Level, Thing } from '../world/levelFile';
import { gateRow, isDoor, isPuzzle, isStory, JOBS, LINE, numberOf, SIZES, SPEAKERS, STEPS, TITLE, unfinished, WAITS, type Start, type Step, type StoryKind } from '../world/story';
import { seek } from '../world/rooms';
import { CATALOGUE } from './tools';
import { acts, card, heading, seg } from './widgets';
import { CTRL, esc } from './html';
import { GRIP } from './sort';

/** What a click on the level will answer: what a puzzle opens, where a step looks, which gate it opens, which puzzle or group starts the scene. */
export type Aim = { what: 'opens' } | { what: 'puzzle' } | { what: 'look' | 'gate'; step: number } | { what: 'group' }
  | { what: 'walk' | 'from' | 'after' }; // the Enemies tool's (enemyTool.ts)

export const nameOf = (things: Thing[], t: Thing) => (isStory(t.kind) || t.kind === 'group' ? `${CATALOGUE[t.kind].name} ${numberOf(things, t)}` : CATALOGUE[t.kind].name);

export const ASK: Record<Aim['what'], [string, string]> = {
  opens: ['Which gates does it open?', 'Click each gate in the level. Gates side by side count as one.'],
  puzzle: ['Which puzzle starts it?', 'Click the puzzle in the level.'],
  group: ['Which group has to be beaten?', 'Click the group in the level.'],
  walk: ['Where does it walk?', 'Click its stops in order. Click a stop again to take it away.'],
  from: ['Where do they come from?', 'Click a spot in the level. Out of the squad\'s sight works best.'],
  after: ['What do they come after?', 'Click a puzzle, a scene or another group in the level.'],
  look: ['Where should the camera look?', 'Click a spot in the level, or an enemy to follow it.'],
  gate: ['Which gate opens?', 'Click the gate in the level.'],
};
export const askText = (a: Aim) => ASK[a.what][1];

const WHEN: Record<Start, [string, string]> = {
  walk: ['The squad walks here', 'The outline in the level shows how close.'],
  begin: ['The level begins', 'It can stand anywhere in the level.'],
  solved: ['A puzzle is solved', ''],
  beaten: ['A group is beaten', ''],
  clear: ['Every enemy is beaten', 'It can stand anywhere in the level.'],
  treats: ['Every cat treat is found', 'It can stand anywhere in the level.'],
  end: ['The squad reaches the exit', 'The level is complete when it ends.'],
};
const DOES: Record<Step['do'], string> = { say: 'Speech', look: 'Camera', title: 'Title', open: 'Gate opens', shake: 'Shake', wait: 'Wait' };
export const button = (act: string, v: string | number, label: string, more = '') => `<button class="wide" data-act="${act}" data-v="${v}"${more}>${label}</button>`;
const small = (act: string, i: number, icon: string, label: string, off = false) => `<button class="tiny" data-act="${act}" data-v="${i}" aria-label="${label}" title="${label}"${off ? ' disabled' : ''}><svg viewBox="0 0 24 24">${icon}</svg></button>`;

export function storyPalette(l: Level, armed?: string): string {
  const { things } = l;
  const made = things.filter((t) => t.scene || isPuzzle(t.kind));
  const cards = (title: string, kinds: readonly StoryKind[]) => `<section><h3>${title}</h3><div class="grid">${kinds.filter((k) => !l.room || k !== 'crossing').map((k) => card('thing', k, CATALOGUE[k].name, k === armed)).join('')}</div></section>`;
  return `<h2>Story</h2>${cards('Tell something', ['scene'])}${cards('Puzzles', ['hack', 'repair', 'freeze'])}${cards('What they open', ['gate', 'crossing'])}
      <p>${armed ? ABOUT[armed] : 'Pick one, then click the level to put it down.'}</p>`
    + (made.length ? `<section><h3>${l.room ? 'In this room' : 'In this level'}</h3>${made.map((t) => button('goto', t.id ?? 0, `${esc(nameOf(things, t))}${unfinished(things, t, seek(l)) ? ' <i>not finished</i>' : ''}`, ' style="text-align:left"')).join('')}</section>` : '');
}
const ABOUT: Record<string, string> = {
  scene: 'A moment in the story: someone speaks, the camera shows something, a gate opens.',
  hack: `A puzzle only ${JOBS.hack} can solve.`,
  repair: `A puzzle only ${JOBS.repair} can solve.`,
  freeze: `A puzzle only ${JOBS.freeze} can solve, also from a distance with ice.`,
  gate: 'Blocks the way until a puzzle or a scene opens it. Drag to make it wider.',
  crossing: 'Water that freezes into a path when a puzzle or a scene opens it.',
};

const chosenSteps = (n: number, all: number) => `<section class="chosenbar"><div class="told"><p role="status">${n === 1 ? '1 step' : `${n} steps`} chosen</p>${button('steps', 'every', n === all ? 'Choose none' : 'Choose all').replace('wide', 'wide small')}${button('steps', 'done', 'Done').replace('wide', 'wide small')}</div><div class="row">${button('steps', 'twice', 'Copy', n && all < STEPS ? '' : ' disabled')}${button('steps', 'drop', 'Remove', n ? '' : ' disabled')}</div></section>`;

export function storyThing(l: Level, t: Thing, aim?: Aim, /** The steps that are chosen, while several can be. */ chosen?: ReadonlySet<string>): string {
  const { things } = l, need = unfinished(things, t, seek(l)), say = (id?: number) => { const on = things.find((o) => o.id === id); return on && id !== undefined ? esc(nameOf(things, on)) : ''; };
  const title = `<section>${heading(esc(nameOf(things, t)))}`;
  if (aim) return `${title}<p><b>${ASK[aim.what][0]}</b><br>${ASK[aim.what][1]}</p>${aim.what === 'opens' && t.opens?.length ? `<p>Chosen: ${t.opens.map(say).join(', ')}</p>` : ''}${button('aimed', '', aim.what === 'opens' ? 'Done' : 'Cancel')}</section>`;
  const head = `${title}${acts(t.kind === 'gate' && 'flip', 'copy', 'remove')}`;
  const note = `<ul class="notes" id="need"${need ? '' : ' hidden'}><li>${need ?? ''}</li></ul>`;

  if (isPuzzle(t.kind)) {
    const scenes = things.filter((o) => o.scene?.start === 'solved' && o.scene.puzzle === t.id && t.id !== undefined || o.group?.after === t.id && t.id !== undefined);
    return `${head}<p>${ABOUT[t.kind]}</p>${note}</section><section><h3>Opens</h3>${t.opens?.length ? `<p>${t.opens.map(say).join(', ')}</p>` : ''}${button('aim', 'opens', t.opens?.length ? 'Change' : 'Choose gates in the level')}</section>`
      + (scenes.length ? `<section><h3>Starts</h3>${scenes.map((o) => button('goto', o.id ?? 0, esc(nameOf(things, o)))).join('')}</section>` : '');
  }
  if (isDoor(t.kind)) {
    const row = gateRow(things, t.id).map((g) => g.id), by = things.filter((o) => o.opens?.some((id) => row.includes(id)) || o.scene?.steps.some((s) => s.do === 'open' && row.includes(s.gate)));
    return `${head}<p>${ABOUT[t.kind]}</p>${note}</section>${by.length ? `<section><h3>Opened by</h3>${by.map((o) => button('goto', o.id ?? 0, esc(nameOf(things, o)))).join('')}</section>` : ''}`;
  }

  const { start, size, puzzle, group, steps } = t.scene!;
  const row = (s: Step, i: number) => {
    const inside = {
      say: () => s.do === 'say' ? `<select id="who${i}" data-act="who:${i}" aria-label="Who speaks">${SPEAKERS.map(([id, name]) => `<option value="${id}"${id === s.who ? ' selected' : ''}>${name}</option>`).join('')}</select>
        <textarea id="words${i}" data-act="words:${i}" maxlength="${LINE}" rows="3" placeholder="What do they say?" aria-label="What they say">${esc(s.text)}</textarea>` : '',
      title: () => s.do === 'title' ? `<input id="words${i}" data-act="words:${i}" maxlength="${TITLE}" placeholder="The dog mafia" aria-label="The title" value="${esc(s.text)}">` : '',
      look: () => s.do === 'look' ? `<p>${s.x === undefined ? 'At the squad' : s.on !== undefined ? `At ${say(s.on)}` : 'At a spot in the level'}</p><div class="row">${button('aim', `look:${i}`, 'Choose')}${s.x === undefined ? '' : button('squad', i, 'The squad')}</div>` : '',
      open: () => s.do === 'open' ? `${s.gate === undefined ? '' : `<p>${say(s.gate)}</p>`}${button('aim', `gate:${i}`, s.gate === undefined ? 'Choose the gate' : 'Change')}` : '',
      wait: () => s.do === 'wait' ? seg(`secs:${i}`, s.s, WAITS.map((n) => [n, n === 1 ? '1 second' : `${n} s`]), 'How long') : '',
      shake: () => '',
    }[s.do]();
    return `<li data-sort="step:${i}" data-name="${i + 1}. ${DOES[s.do]}"><div class="bar" data-grab>${steps.length > 1 ? GRIP : ''}${chosen ? `<button class="tick" aria-pressed="${chosen.has(`${i}`)}" aria-label="Choose step ${i + 1}"></button>` : ''}<b>${i + 1}. ${DOES[s.do]}</b>${chosen ? '' : `<span>${small('up', i, '<path d="m6 15 6-6 6 6"/>', 'Earlier', !i)}${small('down', i, '<path d="m6 9 6 6 6-6"/>', 'Later', i === steps.length - 1)}${small('drop', i, '<path d="m6 6 12 12M18 6 6 18"/>', 'Remove this step')}</span>`}</div>${inside}</li>`;
  };
  return `${head}${note}<h3>Starts when</h3><select id="start" data-act="start" aria-label="Starts when">${Object.entries(WHEN).map(([k, [name]]) => `<option value="${k}"${k === start ? ' selected' : ''}>${name}</option>`).join('')}</select>`
    + (start === 'walk' ? seg('near', size, SIZES.map((n, i) => [n, ['Close', 'Near', 'Wide'][i]]), 'How close') : '')
    + (start === 'solved' ? `${puzzle === undefined ? '' : `<p>${say(puzzle)}</p>`}${button('aim', 'puzzle', puzzle === undefined ? 'Choose the puzzle' : 'Change')}`
      : start === 'beaten' ? `${group === undefined ? '' : `<p>${say(group)}</p>`}${button('aim', 'group', group === undefined ? 'Choose the group' : 'Change')}` : `<p>${WHEN[start][1]}</p>`)
    + `</section><section><div class="told"><h3>What happens</h3>${steps.length > 1 && !chosen ? `<button class="wide small" data-act="steps" data-v="some" title="Or hold ${CTRL} or Shift and click them">Choose several</button>` : ''}</div>${steps.length ? `<ol class="steps">${steps.map(row).join('')}</ol>` : ''}`
    + (chosen ? '' : steps.length < STEPS ? `<h3>Add</h3><div class="grid">${Object.entries(DOES).map(([k, name]) => button('add', k, k === 'open' ? 'Gate' : name)).join('')}</div>` : '')
    + `</section>${chosen ? chosenSteps(chosen.size, steps.length) : ''}<section>${button('watch', '', 'Watch this scene', steps.length ? '' : ' disabled')}</section>`;
}
