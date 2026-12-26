// Level settings: what is true for the whole level, and not for one spot in it. While the game runs the same panel changes it live.

import { roomFor, SIDES, spare, type Side } from './enlarge';
import { LOOKS, mostFor, type Level, type Look } from '../world/levelFile';
import type { SettingsTab } from './find';
import { brightness, skyPanel } from './lightPanel';
import type { Options } from './panel';
import { musicPanel } from './soundPanel';
import { weatherPanel } from './weatherPanel';
import { card, heading, seg, tabs } from './widgets';

const LOOK_NAMES: Record<Look, string> = { valley: 'Valley', summer: 'Summer', twilight: 'Twilight', painterly: '' };

/** A Painterly Twilight level keeps its look: its ground and plants exist in no other. */
export const settingsTabs = (look: Look): [SettingsTab, string][] => [['sky', 'Sky'], ['weather', 'Weather'], ['sound', 'Sound'], ['size', 'Size'], ['plan', 'Plan'], ...(look === 'painterly' ? [] : [['look', 'Look']] as [SettingsTab, string][])];

export function settingsPanel(o: Options, l: Level): string {
  if (l.room) return `${heading('Room settings')}<section><h3>Made of</h3><div class="grid two">${card('look', 'wood', 'Wood', l.room.look === 'wood')}${card('look', 'stone', 'Stone', l.room.look === 'stone')}</div></section>
    <section><h3>Light</h3>${brightness(l.room)}<p>Lamps and fireplaces show best when it is dim or dark. The hour and the weather outside don't reach in here.</p></section>`;
  const list = settingsTabs(l.look).filter(([k]) => !o.live || !['look', 'size', 'plan'].includes(k)), now = list.some(([k]) => k === o.settings) ? o.settings : 'sky';
  return heading('Level settings') + tabs('settings', now, list) + { sky: () => skyPanel(o, l), weather: () => weatherPanel(l), sound: () => musicPanel(o, l), size: () => sizePanel(o, l), look: () => lookPanel(l), plan: () => '<div id="planned"></div>' /* main.ts puts the plan in it */ }[now]();
}

const lookPanel = (l: Level) => `<section>${seg('level-look', l.look, LOOKS.filter((k) => k !== 'painterly').map((k) => [k, LOOK_NAMES[k]]), 'Look')}</section>
  <section><h3>Newest art</h3><button class="wide" data-act="level-copy">Make a Painterly Twilight copy</button><p>This level stays as it is.</p></section>`;

const TO: Record<Side, [name: string, arrow: string]> = { W: ['Up left', 'M17 17 7 7M7 15V7h8'], N: ['Up right', 'M7 17 17 7M9 7h8v8'], S: ['Down left', 'M17 7 7 17M7 9v8h8'], E: ['Down right', 'M7 7l10 10M17 9v8H9'] };
function sizePanel(o: Options, l: Level): string {
  const most = mostFor(l.look), can = { enlarge: (s: Side) => !!roomFor(l, s), cut: (s: Side) => !!spare(l, s) };
  const button = (act: 'enlarge' | 'cut', v: Side | 'all', name: string) => { const says = `${act === 'cut' ? 'Cut land away' : 'Add land'}: ${name.toLowerCase()}`; return `<button data-act="${act}" data-v="${v}" title="${says}" aria-label="${says}"${(v === 'all' ? SIDES : [v]).some(can[act]) ? '' : ' disabled'}><svg viewBox="0 0 24 24"><path d="${act === 'cut' ? 'M6 12h12' : 'M6 12h12M12 6v12'}"/></svg></button>`; };
  const row = (v: Side | 'all', name: string, icon: string) => `<div class="side"><svg viewBox="0 0 24 24"><path d="${icon}"/></svg><span>${name}</span>${button('cut', v, name)}${button('enlarge', v, name)}</div>`;
  return `<section><b class="measure">${l.grid.w} × ${l.grid.h} tiles</b><p>Drag an edge or a corner in the level. Out adds land, in cuts it away.</p></section>
    <section><h3>Or one step at a time</h3>${seg('grow-by', o.growBy ?? 16, (l.look === 'painterly' ? [1, 8, 16, 64] : [1, 8, 16]).map((n) => [n, `${n}`] as [number, string]), 'How many tiles')}
    <div class="edges">${SIDES.map((s) => row(s, ...TO[s])).join('')}${row('all', 'All the way round', 'M5 9V5h4M15 5h4v4M19 15v4h-4M9 19H5v-4')}</div></section>
    <section><p>Rivers, paths and hills run on into new land. What stands on land you cut away goes with it, and Undo brings it back.</p>
    <p>${most}&nbsp;×&nbsp;${most} is the most.${l.look === 'painterly' ? '' : ' Levels in the newest art can be much bigger.'}</p></section>`;
}
