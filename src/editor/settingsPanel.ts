// Level settings: what is true for the whole level, and not for one spot in it. While the game runs the same panel changes it live.

import { roomFor, SIDES, type Side } from './enlarge';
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
  const most = mostFor(l.look), full = SIDES.every((s) => !roomFor(l, s));
  return `<section><h3>Make it bigger</h3><p>This level is ${l.grid.w} × ${l.grid.h} tiles. ${full ? 'It can\'t get any bigger.' : `It can be ${most}&nbsp;×&nbsp;${most}.`}</p>
    ${full ? '' : `${seg('grow-by', o.growBy ?? 16, (l.look === 'painterly' ? [8, 16, 32, 64, 128] : [8, 16, 32]).map((n) => [n, `${n}`] as [number, string]), 'How many tiles')}
    <div class="grid two sides">${SIDES.map((s) => `<button class="wide" data-act="enlarge" data-v="${s}"${roomFor(l, s) ? '' : ' disabled'}><svg viewBox="0 0 24 24"><path d="${TO[s][1]}"/></svg>${TO[s][0]}</button>`).join('')}</div>
    <button class="wide" data-act="enlarge" data-v="all">All the way round</button>
    <p>Everything you have made stays. Rivers, paths and hills run on into the new land.</p>`}
    ${l.look === 'painterly' ? '' : '<p>Levels in the newest art can be much bigger.</p>'}</section>`;
}
