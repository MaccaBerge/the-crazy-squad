// Level settings: what is true for the whole level, and not for one spot in it. While the game runs the same panel changes it live.

import { LOOKS, type Level, type Look } from '../world/levelFile';
import type { SettingsTab } from './find';
import { freshDoor, freshPanel } from './fresh';
import { brightness, skyPanel } from './lightPanel';
import type { Options } from './panel';
import { sizePanel } from './sizePanel';
import { musicPanel } from './soundPanel';
import { weatherPanel } from './weatherPanel';
import { card, heading, seg, tabs } from './widgets';

const LOOK_NAMES: Record<Look, string> = { valley: 'Valley', summer: 'Summer', twilight: 'Twilight', painterly: '' };

/** A Painterly Twilight level keeps its look: its ground and plants exist in no other. */
export const settingsTabs = (look: Look): [SettingsTab, string][] => [['sky', 'Sky'], ['weather', 'Weather'], ['sound', 'Sound'], ['size', 'Size'], ['plan', 'Plan'], ...(look === 'painterly' ? [] : [['look', 'Look']] as [SettingsTab, string][])];

export function settingsPanel(o: Options, l: Level): string {
  if (l.room) return `${heading('Room settings')}<section><h3>Made of</h3><div class="grid two">${card('look', 'wood', 'Wood', l.room.look === 'wood')}${card('look', 'stone', 'Stone', l.room.look === 'stone')}</div></section>
    <section><h3>Light</h3>${brightness(l.room)}<p>Lamps and fireplaces show best when it is dim or dark. The hour and the weather outside don't reach in here.</p></section>`;
  if (o.settings === 'fresh' && !o.live) return freshPanel(o, l);
  const list = settingsTabs(l.look).filter(([k]) => !o.live || !['look', 'size', 'plan'].includes(k)), now = list.some(([k]) => k === o.settings) ? o.settings as Exclude<SettingsTab, 'fresh'> : 'sky';
  return heading('Level settings') + (o.live ? '' : freshDoor(o.offers!())) + tabs('settings', now, list) + { sky: () => skyPanel(o, l), weather: () => weatherPanel(l), sound: () => musicPanel(o, l), size: () => sizePanel(l, o.sized!()), look: () => lookPanel(l), plan: () => '<div id="planned"></div>' /* main.ts puts the plan in it */ }[now]();
}

const lookPanel = (l: Level) => `<section>${seg('level-look', l.look, LOOKS.filter((k) => k !== 'painterly').map((k) => [k, LOOK_NAMES[k]]), 'Look')}</section>
  <section><h3>Newest art</h3><button class="wide" data-act="level-copy">Make a Painterly Twilight copy</button><p>This level stays as it is.</p></section>`;
